'use client';

import React, { useEffect, useId, useRef, useState } from 'react';
import { Check, ChevronDown, Search, X } from 'lucide-react';
import type { HostPillTone } from './hostViewModel';

export function HostStatusPill({
  label,
  tone = 'neutral',
  className = '',
}: {
  label: string;
  tone?: HostPillTone;
  className?: string;
}) {
  return (
    <span className={`weds-host-pill weds-host-pill-${tone} host-fs-pill ${className}`}>
      {label}
    </span>
  );
}

export function HostSearchInput({
  value,
  onChange,
  placeholder,
  ariaLabel,
}: {
  value: string;
  onChange: (next: string) => void;
  placeholder: string;
  ariaLabel?: string;
}) {
  return (
    <div className="relative flex items-center w-full min-w-0">
      <Search
        className="w-4 h-4 text-[#78716C] pointer-events-none absolute left-3.5 shrink-0"
        aria-hidden="true"
      />
      <input
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        aria-label={ariaLabel || placeholder}
        className="w-full min-h-[44px] pl-10 pr-10 rounded-xl bg-[#F4F1EA] border border-[#E7E2D8] text-base md:text-sm text-[#1C1917] placeholder:text-[#78716C] focus:bg-white focus:border-[#8C5A2B] focus:outline-none transition-colors"
      />
      {value.trim().length > 0 && (
        <button
          type="button"
          onClick={() => onChange('')}
          aria-label="Clear search"
          className="absolute right-1 min-w-[36px] min-h-[36px] rounded-lg inline-flex items-center justify-center text-[#57534E] hover:text-[#1C1917] hover:bg-[#E7E2D8]/55 cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      )}
    </div>
  );
}

export interface HostFilterOption {
  value: string;
  label: string;
  meta?: string;
  dividerAbove?: boolean;
}

export function HostFilterDropdown({
  prefixLabel,
  selectedValue,
  selectedLabel,
  options,
  onSelect,
  align = 'left',
}: {
  prefixLabel: string;
  selectedValue: string;
  selectedLabel: string;
  options: HostFilterOption[];
  onSelect: (value: string) => void;
  align?: 'left' | 'right';
}) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const listboxId = useId();

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setOpen(false);
      }
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown, true);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown, true);
    };
  }, [open]);

  const isFiltered = selectedValue !== 'all';

  return (
    <div ref={rootRef} className="relative min-w-0 flex-1 md:flex-initial" data-host-popover={open ? 'true' : undefined}>
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        aria-controls={listboxId}
        className={`w-full min-h-[44px] px-3 rounded-xl border text-left inline-flex items-center justify-between gap-2 transition-colors cursor-pointer min-w-0 ${
          isFiltered
            ? 'bg-[#F5EFE6] border-[#DECBB3] text-[#1C1917]'
            : 'bg-[#F4F1EA] border-[#E7E2D8] text-[#1C1917] hover:bg-[#EFEAE0]'
        }`}
      >
        <span className="min-w-0 truncate host-fs-meta">
          <span className="text-[#78716C] font-medium">{prefixLabel}: </span>
          <span className="font-semibold text-[#1C1917]">{selectedLabel}</span>
        </span>
        <ChevronDown
          className={`w-4 h-4 text-[#57534E] shrink-0 transition-transform duration-150 ${
            open ? 'rotate-180' : ''
          }`}
          aria-hidden="true"
        />
      </button>

      {open && (
        <div
          id={listboxId}
          role="listbox"
          className={`absolute z-40 mt-1.5 min-w-[210px] max-w-[calc(100vw-2rem)] max-h-[300px] overflow-y-auto rounded-2xl bg-white border border-[#E7E2D8] p-1.5 shadow-xl ${
            align === 'right' ? 'right-0' : 'left-0'
          }`}
        >
          {options.map((opt) => {
            const active = opt.value === selectedValue;
            return (
              <React.Fragment key={opt.value}>
                {opt.dividerAbove && <div className="my-1 border-t border-[#E7E2D8]" />}
                <button
                  type="button"
                  role="option"
                  aria-selected={active}
                  onClick={() => {
                    onSelect(opt.value);
                    setOpen(false);
                  }}
                  className={`w-full min-h-[44px] px-3 py-2 rounded-xl text-left flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                    active
                      ? 'bg-[#F5EFE6] text-[#1C1917]'
                      : 'text-[#1C1917] hover:bg-[#F7F5F0]'
                  }`}
                >
                  <span className="min-w-0 flex-1">
                    <span className="block host-fs-meta font-semibold truncate">{opt.label}</span>
                    {opt.meta && (
                      <span className="block text-[11.5px] text-[#78716C] host-tabular truncate">
                        {opt.meta}
                      </span>
                    )}
                  </span>
                  {active && <Check className="w-4 h-4 text-[#8C5A2B] shrink-0" />}
                </button>
              </React.Fragment>
            );
          })}
        </div>
      )}
    </div>
  );
}

export function HostAccordionCard({
  expanded,
  onToggle,
  header,
  children,
}: {
  expanded: boolean;
  onToggle: () => void;
  header: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div className="weds-host-card rounded-2xl overflow-hidden transition-colors">
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={expanded}
        className="w-full min-h-[64px] px-4 py-3 text-left flex items-center justify-between gap-3 cursor-pointer hover:bg-[#FAF8F4] transition-colors"
      >
        <div className="min-w-0 flex-1">{header}</div>
        <ChevronDown
          className={`w-4 h-4 text-[#78716C] shrink-0 transition-transform duration-150 ${
            expanded ? 'rotate-180 text-[#8C5A2B]' : ''
          }`}
          aria-hidden="true"
        />
      </button>
      {expanded && (
        <div className="px-4 pb-4 pt-2.5 border-t border-[#EFECE5] space-y-3 bg-[#FCFBF8]">
          {children}
        </div>
      )}
    </div>
  );
}

export function HostSegmentedControl<T extends string>({
  value,
  onChange,
  options,
}: {
  value: T;
  onChange: (next: T) => void;
  options: Array<{ value: T; label: string }>;
}) {
  return (
    <div
      role="tablist"
      className="w-full rounded-2xl bg-[#F4F1EA] border border-[#E7E2D8] p-1 grid grid-cols-2 gap-1"
    >
      {options.map((opt) => {
        const active = opt.value === value;
        return (
          <button
            key={opt.value}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(opt.value)}
            className={`min-h-[44px] px-3 rounded-xl font-semibold host-fs-meta host-tabular transition-all cursor-pointer truncate ${
              active
                ? 'bg-white text-[#1C1917] shadow-xs border border-[#E7E2D8]'
                : 'text-[#57534E] hover:text-[#1C1917] border border-transparent'
            }`}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}
