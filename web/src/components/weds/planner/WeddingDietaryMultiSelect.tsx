'use client';

import React, {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronDown, Plus } from 'lucide-react';
import { TAHOE_GLASS_MENU_SURFACE } from '@/components/shared/ToolbarCompactContext';

export function normalizeDietaryOptionLabel(raw: string): string {
  return String(raw || '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 60);
}

export function mergeDedupeDietaryLabels(
  ...groups: Array<ReadonlyArray<string> | undefined | null>
): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  for (const group of groups) {
    if (!Array.isArray(group)) continue;
    for (const raw of group) {
      if (typeof raw !== 'string') continue;
      const clean = normalizeDietaryOptionLabel(raw);
      if (!clean) continue;
      const key = clean.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      out.push(clean);
    }
  }
  return out;
}

/**
 * Reads `dietaryPresets: string[]` with seamless backwards compatibility for legacy
 * single-string `dietaryPreset` values (`pure_veg`, `jain`, `non_veg_bar`).
 */
export function resolveWeddingDietaryLabels(wedding: any): string[] {
  if (Array.isArray(wedding?.dietaryPresets) && wedding.dietaryPresets.length > 0) {
    return mergeDedupeDietaryLabels(wedding.dietaryPresets);
  }
  switch (String(wedding?.dietaryPreset || '').trim()) {
    case 'pure_veg':
      return ['Pure Veg'];
    case 'jain':
      return ['Jain'];
    case 'non_veg_bar':
      return ['Non-Veg + Bar'];
    default:
      return [];
  }
}

/**
 * Dynamically gathers dietary options from agency MongoDB catalog + existing agency weddings +
 * current selections + in-session additions with zero hardcoded defaults.
 */
export function collectAgencyDietaryPool(
  agency: any,
  weddings: any[],
  currentSelected: string[],
  sessionCustom: string[]
): string[] {
  const catalogLabels = Array.isArray(agency?.catalogs?.dietaryOptions)
    ? agency.catalogs.dietaryOptions
        .filter((d: any) => d && d.enabled !== false && typeof d.label === 'string')
        .map((d: any) => String(d.label))
    : [];

  const weddingLabels: string[] = [];
  for (const w of weddings || []) {
    if (!w || w.isDemo) continue;
    weddingLabels.push(...resolveWeddingDietaryLabels(w));
  }

  return mergeDedupeDietaryLabels(catalogLabels, weddingLabels, currentSelected, sessionCustom);
}

interface WeddingDietaryMultiSelectProps {
  id?: string;
  value: string[];
  availableOptions: string[];
  onChange: (next: string[]) => void;
  onAddCustomOption?: (label: string) => void;
  placeholder?: string;
  ariaLabel?: string;
  disabled?: boolean;
}

export const WeddingDietaryMultiSelect: React.FC<WeddingDietaryMultiSelectProps> = ({
  id,
  value,
  availableOptions,
  onChange,
  onAddCustomOption,
  placeholder = 'Select or add dietary options',
  ariaLabel = 'Dietary Options',
  disabled = false,
}) => {
  const listboxId = useId();
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const [isOpen, setIsOpen] = useState(false);
  const [draftOption, setDraftOption] = useState('');
  const [isDark, setIsDark] = useState(false);
  const [menuPosition, setMenuPosition] = useState<{
    top?: number;
    bottom?: number;
    left: number;
    minWidth: number;
    maxWidth: number;
    maxHeight: number;
    openUp: boolean;
  } | null>(null);

  const mergedOptions = useMemo(
    () => mergeDedupeDietaryLabels(availableOptions, value),
    [availableOptions, value]
  );

  const selectedLowerSet = useMemo(
    () => new Set(value.map((v) => normalizeDietaryOptionLabel(v).toLowerCase())),
    [value]
  );

  const updateMenuPosition = useCallback(() => {
    const triggerEl = triggerRef.current;
    if (!triggerEl || typeof window === 'undefined') return;

    const rect = triggerEl.getBoundingClientRect();
    const vvH = window.visualViewport?.height || window.innerHeight;
    const vvW = window.visualViewport?.width || window.innerWidth;
    const vvOffsetTop = window.visualViewport?.offsetTop || 0;
    const vvOffsetLeft = window.visualViewport?.offsetLeft || 0;

    const spaceBelow = vvH + vvOffsetTop - rect.bottom - 12;
    const spaceAbove = rect.top - vvOffsetTop - 12;
    const openUp = spaceBelow < 220 && spaceAbove > spaceBelow;
    const maxHeight = Math.max(150, Math.min(340, openUp ? spaceAbove : spaceBelow));

    const viewportMax = Math.max(220, vvW - 24);
    const minWidth = Math.min(viewportMax, Math.max(rect.width, 260));
    const maxWidth = Math.min(viewportMax, Math.max(420, rect.width));
    const menuWidth = Math.min(maxWidth, minWidth);

    const minLeft = vvOffsetLeft + 12;
    const maxLeft = Math.max(minLeft, vvOffsetLeft + vvW - menuWidth - 12);
    const left = Math.min(maxLeft, Math.max(minLeft, rect.left));

    setMenuPosition({
      ...(openUp
        ? { bottom: window.innerHeight - rect.top + 4 }
        : { top: rect.bottom + 4 }),
      left,
      minWidth,
      maxWidth,
      maxHeight,
      openUp,
    });
  }, []);

  useLayoutEffect(() => {
    if (!isOpen) return;
    if (triggerRef.current && typeof document !== 'undefined') {
      setIsDark(
        Boolean(
          triggerRef.current.closest('.dark') ||
            document.documentElement.classList.contains('dark')
        )
      );
    }
    updateMenuPosition();
  }, [isOpen, updateMenuPosition]);

  useEffect(() => {
    if (!isOpen) return;

    const handlePointerDown = (e: MouseEvent | PointerEvent | TouchEvent) => {
      const target = e.target as Node | null;
      if (triggerRef.current?.contains(target) || menuRef.current?.contains(target)) {
        return;
      }
      setIsOpen(false);
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        setIsOpen(false);
        triggerRef.current?.focus({ preventScroll: true });
      }
    };

    const handleScroll = (e: Event) => {
      if (menuRef.current?.contains(e.target as Node)) return;
      updateMenuPosition();
    };

    const handleResize = () => updateMenuPosition();

    document.addEventListener('pointerdown', handlePointerDown, true);
    document.addEventListener('mousedown', handlePointerDown, true);
    document.addEventListener('touchstart', handlePointerDown, { capture: true, passive: true });
    document.addEventListener('keydown', handleKeyDown, true);
    window.addEventListener('scroll', handleScroll, true);
    window.addEventListener('resize', handleResize);
    window.visualViewport?.addEventListener('resize', handleResize);
    window.visualViewport?.addEventListener('scroll', handleResize);

    return () => {
      document.removeEventListener('pointerdown', handlePointerDown, true);
      document.removeEventListener('mousedown', handlePointerDown, true);
      document.removeEventListener('touchstart', handlePointerDown, true);
      document.removeEventListener('keydown', handleKeyDown, true);
      window.removeEventListener('scroll', handleScroll, true);
      window.removeEventListener('resize', handleResize);
      window.visualViewport?.removeEventListener('resize', handleResize);
      window.visualViewport?.removeEventListener('scroll', handleResize);
    };
  }, [isOpen, updateMenuPosition]);

  const toggleOption = (optionLabel: string) => {
    const clean = normalizeDietaryOptionLabel(optionLabel);
    if (!clean) return;
    const targetLower = clean.toLowerCase();
    if (selectedLowerSet.has(targetLower)) {
      onChange(value.filter((v) => normalizeDietaryOptionLabel(v).toLowerCase() !== targetLower));
    } else {
      onChange(mergeDedupeDietaryLabels(value, [clean]));
    }
  };

  const handleAddCustom = () => {
    const clean = normalizeDietaryOptionLabel(draftOption);
    if (!clean) return;
    const matchedExisting = mergedOptions.find(
      (opt) => opt.toLowerCase() === clean.toLowerCase()
    );
    const canonical = matchedExisting || clean;
    if (!matchedExisting) {
      onAddCustomOption?.(canonical);
    }
    if (!selectedLowerSet.has(canonical.toLowerCase())) {
      onChange(mergeDedupeDietaryLabels(value, [canonical]));
    }
    setDraftOption('');
    window.requestAnimationFrame(() => inputRef.current?.focus({ preventScroll: true }));
  };

  const triggerText = useMemo(() => {
    if (value.length === 0) return placeholder;
    if (value.length === 1) return value[0];
    const joined = value.join(', ');
    if (value.length === 2 && joined.length <= 34) return joined;
    return `${value.length} selected (${value[0]} + ${value.length - 1} more)`;
  }, [value, placeholder]);

  return (
    <>
      <button
        id={id}
        ref={triggerRef}
        type="button"
        disabled={disabled}
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        aria-controls={isOpen ? listboxId : undefined}
        aria-label={ariaLabel}
        title={value.length > 0 ? value.join(', ') : undefined}
        data-tahoe-tooltip={value.length > 2 ? value.join(', ') : undefined}
        onClick={() => {
          if (disabled) return;
          setIsOpen((prev) => !prev);
        }}
        className="tahoe-touch-target min-h-[44px] lg:min-h-[36px] w-full rounded-xl bg-white/85 focus:bg-white dark:bg-[#17181b] dark:focus:bg-[#202227] border border-slate-200/80 dark:border-white/10 px-2.5 py-1.5 text-base md:text-xs flex items-center justify-between gap-2 text-left transition cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
      >
        <span
          className={`flex-1 min-w-0 whitespace-normal break-words leading-snug ${
            value.length === 0
              ? 'text-slate-400 dark:text-zinc-500 font-normal'
              : 'text-slate-900 dark:text-white font-medium'
          }`}
        >
          {triggerText}
        </span>
        <ChevronDown
          className={`w-3.5 h-3.5 text-slate-400 dark:text-zinc-400 shrink-0 transition-transform duration-150 ${
            isOpen ? 'rotate-180' : ''
          }`}
        />
      </button>

      {isOpen &&
        menuPosition &&
        typeof document !== 'undefined' &&
        createPortal(
          <div className={isDark ? 'dark' : ''}>
            <div
              ref={menuRef}
              style={{
                position: 'fixed',
                top: menuPosition.top !== undefined ? `${menuPosition.top}px` : undefined,
                bottom: menuPosition.bottom !== undefined ? `${menuPosition.bottom}px` : undefined,
                left: `${menuPosition.left}px`,
                minWidth: `${menuPosition.minWidth}px`,
                maxWidth: `${menuPosition.maxWidth}px`,
                maxHeight: `${menuPosition.maxHeight}px`,
                zIndex: 225,
              }}
              className={`rounded-2xl ${TAHOE_GLASS_MENU_SURFACE} flex flex-col overflow-hidden select-none`}
            >
              {/* Inline Custom Dietary Add Row */}
              <div className="p-2 border-b border-slate-200/70 dark:border-white/[0.08] flex items-center gap-1.5 shrink-0">
                <input
                  ref={inputRef}
                  type="text"
                  value={draftOption}
                  onChange={(e) => setDraftOption(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      e.stopPropagation();
                      handleAddCustom();
                    }
                  }}
                  placeholder="Add dietary option"
                  aria-label="Add dietary option"
                  className="min-h-[40px] lg:min-h-[32px] flex-1 min-w-0 rounded-xl bg-white/90 dark:bg-white/[0.07] border border-slate-200/85 dark:border-white/12 px-2.5 text-base md:text-xs text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-zinc-500 focus:outline-none"
                />
                <button
                  type="button"
                  disabled={!normalizeDietaryOptionLabel(draftOption)}
                  onClick={handleAddCustom}
                  className="tahoe-touch-target min-h-[40px] lg:min-h-[32px] px-2.5 rounded-xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 text-white text-xs font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-40 shrink-0"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add</span>
                </button>
              </div>

              {/* Dynamic Multi-Select Listbox */}
              <div
                id={listboxId}
                role="listbox"
                aria-multiselectable="true"
                aria-label={ariaLabel}
                className="flex-1 min-h-0 overflow-y-auto overscroll-contain scrollbar-none p-1.5 space-y-0.5"
              >
                {mergedOptions.length === 0 ? (
                  <p className="px-2.5 py-3 text-center text-[11.5px] text-slate-500 dark:text-zinc-400 leading-snug">
                    No saved dietary options yet. Type an option above and select Add.
                  </p>
                ) : (
                  mergedOptions.map((optionLabel) => {
                    const checked = selectedLowerSet.has(optionLabel.toLowerCase());
                    return (
                      <button
                        key={optionLabel.toLowerCase()}
                        type="button"
                        role="option"
                        aria-selected={checked}
                        onClick={() => toggleOption(optionLabel)}
                        className={`group w-full min-h-[44px] lg:min-h-[34px] px-2.5 py-1.5 rounded-xl flex items-center justify-between gap-2.5 text-left text-xs transition-colors cursor-pointer ${
                          checked
                            ? 'bg-slate-900/[0.06] dark:bg-white/[0.11] font-semibold text-slate-950 dark:text-white hover:bg-[#80ef80] hover:text-slate-950 dark:hover:bg-[#80ef80] dark:hover:text-slate-950'
                            : 'font-medium text-slate-700 dark:text-zinc-200 hover:bg-[#80ef80] hover:text-slate-950 dark:hover:bg-[#80ef80] dark:hover:text-slate-950'
                        }`}
                      >
                        <span className="flex-1 min-w-0 whitespace-normal break-words leading-snug">
                          {optionLabel}
                        </span>
                        <span
                          className={`w-4 h-4 rounded-[5px] border flex items-center justify-center shrink-0 transition-colors ${
                            checked
                              ? 'bg-[#0f766e] dark:bg-teal-500 border-[#0f766e] dark:border-teal-400 text-white group-hover:bg-slate-950 group-hover:border-slate-950 group-hover:text-white'
                              : 'border-slate-300 dark:border-white/25 bg-white/80 dark:bg-white/[0.05] group-hover:border-slate-900/50'
                          }`}
                        >
                          {checked && <Check className="w-3 h-3 stroke-[2.5]" />}
                        </span>
                      </button>
                    );
                  })
                )}
              </div>

              {value.length > 0 && (
                <div className="px-2.5 py-1.5 border-t border-slate-200/70 dark:border-white/[0.08] flex items-center justify-between gap-2 text-[11px] shrink-0">
                  <span className="text-slate-500 dark:text-zinc-400 tabular-nums font-medium">
                    {value.length} selected
                  </span>
                  <button
                    type="button"
                    onClick={() => onChange([])}
                    className="tahoe-touch-target min-h-[36px] lg:min-h-[26px] px-2 rounded-lg text-rose-600 dark:text-rose-400 font-semibold hover:bg-rose-500/10 cursor-pointer"
                  >
                    Clear all
                  </button>
                </div>
              )}
            </div>
          </div>,
          document.body
        )}
    </>
  );
};
