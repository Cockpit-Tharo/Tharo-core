'use client';

import React, { useEffect, useState } from 'react';
import { Check, X } from 'lucide-react';

export const WEDDING_SLATE_INPUT_CLASS =
  'w-full h-9 rounded-xl bg-white dark:bg-[#17181b] border border-slate-200/85 dark:border-white/[0.12] px-3 text-base md:text-xs text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-zinc-500 outline-none focus:outline-none focus-visible:outline-none focus:border-slate-400 dark:focus:border-slate-500 transition';

export const WEDDING_SLATE_TEXTAREA_CLASS =
  'w-full rounded-xl bg-white dark:bg-[#17181b] border border-slate-200/85 dark:border-white/[0.12] p-2.5 text-base md:text-xs text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-zinc-500 outline-none focus:outline-none focus-visible:outline-none focus:border-slate-400 dark:focus:border-slate-500 transition';

export function pluralize(count: number, singular: string, plural?: string): string {
  return count === 1 ? singular : plural || `${singular}s`;
}

/**
 * Isolated Wedding OS wrapper for `view`-only Planner admins.
 * Keeps browsing, search, filters, pagination, and inspection interactive while blocking
 * form submissions, switches, and mutating controls (`data-wedding-mutating="true"`).
 */
export function WeddingReadOnlyGuard({
  isReadOnly,
  children,
  className = 'flex-1 min-h-0 flex flex-col lg:overflow-hidden',
}: {
  isReadOnly: boolean;
  children: React.ReactNode;
  className?: string;
}) {
  if (!isReadOnly) {
    return <div className={className}>{children}</div>;
  }
  return (
    <div
      data-wedding-readonly="true"
      onSubmitCapture={(e) => {
        e.preventDefault();
        e.stopPropagation();
      }}
      onClickCapture={(e) => {
        const target = e.target as HTMLElement | null;
        if (!target) return;
        const blocked = target.closest(
          'button[type="submit"], button[role="switch"], input[type="file"], [data-wedding-mutating="true"]'
        );
        if (blocked) {
          e.preventDefault();
          e.stopPropagation();
        }
      }}
      onChangeCapture={(e) => {
        const target = e.target as HTMLElement | null;
        if (!target) return;
        if (target.closest('input[type="file"], [data-wedding-mutating="true"]')) {
          e.preventDefault();
          e.stopPropagation();
        }
      }}
      className={`${className} [&_button[type="submit"]]:opacity-45 [&_button[type="submit"]]:pointer-events-none [&_button[role="switch"]]:opacity-50 [&_button[role="switch"]]:pointer-events-none [&_input[type="file"]]:pointer-events-none [&_[data-wedding-mutating="true"]]:opacity-45 [&_[data-wedding-mutating="true"]]:pointer-events-none`}
    >
      {children}
    </div>
  );
}

export interface WeddingTahoeToggleProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label: string;
  description?: string;
  disabled?: boolean;
  compact?: boolean;
  className?: string;
}

/**
 * Accessible macOS 26 Tahoe switch control replacing all raw HTML `<input type="checkbox">` inputs
 * across Wedding OS operational forms and setup views.
 */
export function WeddingTahoeToggle({
  checked,
  onChange,
  label,
  description,
  disabled = false,
  compact = false,
  className = '',
}: WeddingTahoeToggleProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      disabled={disabled}
      onClick={() => {
        if (!disabled) onChange(!checked);
      }}
      className={`w-full text-left flex items-center justify-between gap-3 rounded-xl transition cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
        compact
          ? 'px-2.5 py-2 bg-white/95 dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 hover:bg-white dark:hover:bg-[#202227]'
          : 'px-3 py-2.5 bg-white/95 dark:bg-[#17181b] border border-slate-200/85 dark:border-white/10 hover:bg-white dark:hover:bg-[#202227]'
      } ${className}`}
    >
      <span className="min-w-0 flex-1">
        <span className="block text-xs font-semibold text-slate-800 dark:text-zinc-100 leading-snug whitespace-normal break-words">
          {label}
        </span>
        {description && (
          <span className="block text-[11px] text-slate-500 dark:text-zinc-400 mt-0.5 leading-snug whitespace-normal break-words">
            {description}
          </span>
        )}
      </span>
      <span
        aria-hidden="true"
        className={`relative inline-flex shrink-0 items-center rounded-full transition-colors duration-200 ${
          compact ? 'h-5 w-9' : 'h-[22px] w-10'
        } ${
          checked
            ? 'bg-teal-600 dark:bg-teal-500'
            : 'bg-slate-300/90 dark:bg-white/20'
        }`}
      >
        <span
          className={`inline-block rounded-full bg-white shadow-sm transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] ${
            compact
              ? `h-4 w-4 ${checked ? 'translate-x-[18px]' : 'translate-x-[2px]'}`
              : `h-[18px] w-[18px] ${checked ? 'translate-x-[20px]' : 'translate-x-[2px]'}`
          }`}
        />
      </span>
    </button>
  );
}

export interface DressColorSwatchItem {
  label: string;
  hex: string;
}

export interface DressCodePaletteOption extends DressColorSwatchItem {
  isLight?: boolean;
  isMetallic?: boolean;
  metallicGradient?: string;
}

/**
 * Concise 9×3 Dress Code Palette (22 everyday colors + 5 metallics at the end).
 * Zero custom hex inputs exposed in UI; each color maps cleanly to a recognizable name.
 */
export const DRESS_CODE_SWATCH_PALETTE: readonly DressCodePaletteOption[] = [
  // Row 1 — Warm hues & Cream
  { label: 'Maroon', hex: '#7F1D1D' },
  { label: 'Crimson', hex: '#BE123C' },
  { label: 'Red', hex: '#DC2626' },
  { label: 'Pink', hex: '#EC4899', isLight: true },
  { label: 'Coral', hex: '#FB7185', isLight: true },
  { label: 'Peach', hex: '#FDBA74', isLight: true },
  { label: 'Orange', hex: '#F97316', isLight: true },
  { label: 'Yellow', hex: '#FACC15', isLight: true },
  { label: 'Cream', hex: '#F6EFE2', isLight: true },
  // Row 2 — Greens, Blues & Purples
  { label: 'Mint', hex: '#86EFAC', isLight: true },
  { label: 'Green', hex: '#15803D' },
  { label: 'Olive', hex: '#5A6E2A' },
  { label: 'Teal', hex: '#0F766E' },
  { label: 'Sky Blue', hex: '#38BDF8', isLight: true },
  { label: 'Blue', hex: '#2563EB' },
  { label: 'Navy Blue', hex: '#1E3A8A' },
  { label: 'Lavender', hex: '#C4B5FD', isLight: true },
  { label: 'Purple', hex: '#7E22CE' },
  // Row 3 — Neutrals & Metallics
  { label: 'White', hex: '#FFFFFF', isLight: true },
  { label: 'Grey', hex: '#6B7280' },
  { label: 'Black', hex: '#171717' },
  { label: 'Brown', hex: '#78350F' },
  {
    label: 'Gold',
    hex: '#D4AF37',
    isLight: true,
    isMetallic: true,
    metallicGradient: 'linear-gradient(135deg, #FCE786 0%, #D4AF37 52%, #A67C00 100%)',
  },
  {
    label: 'Silver',
    hex: '#C0C5CE',
    isLight: true,
    isMetallic: true,
    metallicGradient: 'linear-gradient(135deg, #F3F4F6 0%, #C0C5CE 52%, #8A919E 100%)',
  },
  {
    label: 'Rose Gold',
    hex: '#D89A8E',
    isLight: true,
    isMetallic: true,
    metallicGradient: 'linear-gradient(135deg, #FADAD1 0%, #D89A8E 52%, #B56E61 100%)',
  },
  {
    label: 'Bronze',
    hex: '#8E5E30',
    isMetallic: true,
    metallicGradient: 'linear-gradient(135deg, #CC9B68 0%, #8E5E30 52%, #633D18 100%)',
  },
  {
    label: 'Copper',
    hex: '#A85330',
    isMetallic: true,
    metallicGradient: 'linear-gradient(135deg, #DF916E 0%, #A85330 52%, #7A371D 100%)',
  },
];

const PALETTE_BY_KEY = new Map<string, DressCodePaletteOption>();
for (const entry of DRESS_CODE_SWATCH_PALETTE) {
  PALETTE_BY_KEY.set(entry.label.toLowerCase(), entry);
  PALETTE_BY_KEY.set(entry.hex.toLowerCase(), entry);
}
const navyOption = PALETTE_BY_KEY.get('navy blue');
if (navyOption) PALETTE_BY_KEY.set('navy', navyOption);
const greyOption = PALETTE_BY_KEY.get('grey');
if (greyOption) PALETTE_BY_KEY.set('gray', greyOption);

/** Resolves a stored swatch without ever surfacing raw #hex codes as user-visible text. */
export function resolveBasicDressSwatch(
  raw: { label?: string; hex?: string } | string,
  fallbackIndex = 0
): DressCodePaletteOption {
  const rawLabel = typeof raw === 'string' ? raw.trim() : String(raw?.label || '').trim();
  const rawHex =
    typeof raw === 'string'
      ? /^#[0-9a-fA-F]{3,8}$/.test(rawLabel)
        ? rawLabel
        : ''
      : String(raw?.hex || '').trim();

  const matched =
    PALETTE_BY_KEY.get(rawLabel.toLowerCase()) ||
    PALETTE_BY_KEY.get(rawHex.toLowerCase());

  const isGenericOrHexLabel =
    !rawLabel ||
    /^#[0-9a-fA-F]{3,8}$/.test(rawLabel) ||
    /^(?:shade|tone|palette|color)\s*\d*$/i.test(rawLabel);

  if (matched) {
    return {
      ...matched,
      label: isGenericOrHexLabel ? matched.label : rawLabel,
    };
  }

  return {
    label: isGenericOrHexLabel ? `Color ${fallbackIndex + 1}` : rawLabel,
    hex: /^#[0-9a-fA-F]{3,8}$/.test(rawHex) ? rawHex : '#D4AF37',
  };
}

export function getDressSwatchSurfaceStyle(swatch: {
  hex: string;
  metallicGradient?: string;
}): React.CSSProperties {
  return swatch.metallicGradient
    ? { backgroundColor: swatch.hex, backgroundImage: swatch.metallicGradient }
    : { backgroundColor: swatch.hex };
}

export function WeddingDressSwatchesEditor({
  swatches,
  onChange,
}: {
  swatches: Array<{ label: string; hex: string }>;
  onChange: (next: Array<{ label: string; hex: string }>) => void;
}) {
  const [limitNotice, setLimitNotice] = useState(false);

  useEffect(() => {
    if (!limitNotice) return;
    const timer = window.setTimeout(() => setLimitNotice(false), 2400);
    return () => window.clearTimeout(timer);
  }, [limitNotice]);

  const findSwatchIndex = (preset: DressCodePaletteOption) =>
    swatches.findIndex(
      (s) =>
        s.label.trim().toLowerCase() === preset.label.toLowerCase() ||
        s.hex.trim().toLowerCase() === preset.hex.toLowerCase()
    );

  const togglePreset = (preset: DressCodePaletteOption) => {
    const existingIdx = findSwatchIndex(preset);
    if (existingIdx >= 0) {
      setLimitNotice(false);
      onChange(swatches.filter((_, idx) => idx !== existingIdx));
      return;
    }
    if (swatches.length >= 6) {
      setLimitNotice(true);
      return;
    }
    setLimitNotice(false);
    onChange([...swatches, { label: preset.label, hex: preset.hex }]);
  };

  return (
    <div className="space-y-2">
      {/* Selected swatches strip */}
      <div className="flex flex-wrap items-center gap-1.5 min-h-[26px]">
        {swatches.map((swatch, idx) => {
          const resolved = resolveBasicDressSwatch(swatch, idx);
          return (
            <span
              key={`${resolved.label}-${idx}`}
              className="inline-flex items-center gap-1.5 h-6 pl-2 pr-1 rounded-full text-[11px] font-medium bg-white dark:bg-[#17181b] border border-slate-200/85 dark:border-white/[0.12] text-slate-800 dark:text-zinc-100"
            >
              <span
                className={`w-3 h-3 rounded-[4px] border shrink-0 ${
                  resolved.isLight
                    ? 'border-slate-300 dark:border-white/25'
                    : 'border-black/20 dark:border-white/20'
                }`}
                style={getDressSwatchSurfaceStyle(resolved)}
              />
              <span>{resolved.label}</span>
              <button
                type="button"
                data-wedding-mutating="true"
                onClick={() => {
                  setLimitNotice(false);
                  onChange(swatches.filter((_, i) => i !== idx));
                }}
                aria-label={`Remove ${resolved.label}`}
                data-tahoe-tooltip={`Remove ${resolved.label}`}
                className="tahoe-touch-target relative w-4 h-4 rounded-full hover:bg-slate-200/80 dark:hover:bg-white/15 inline-flex items-center justify-center text-slate-500 dark:text-zinc-400 cursor-pointer"
              >
                <X className="w-2.5 h-2.5 pointer-events-none" />
              </button>
            </span>
          );
        })}
        {swatches.length === 0 && (
          <span className="text-[11px] text-slate-500 dark:text-zinc-400">
            Click colors below to pick up to 6. Optional.
          </span>
        )}
      </div>

      {/* Compact 9×3 grid of basic colors + metallics (hover reveals name; click toggles) */}
      <div className="rounded-xl bg-white dark:bg-[#17181b] border border-slate-200/85 dark:border-white/[0.12] p-2">
        <div className="grid grid-cols-9 gap-1.5" role="group" aria-label="Dress code color palette">
          {DRESS_CODE_SWATCH_PALETTE.map((preset) => {
            const isSelected = findSwatchIndex(preset) >= 0;
            return (
              <button
                key={preset.label}
                type="button"
                data-wedding-mutating="true"
                data-tahoe-tooltip={preset.label}
                data-tahoe-always="true"
                aria-label={
                  isSelected
                    ? `${preset.label} selected — click to remove`
                    : `Select ${preset.label}`
                }
                aria-pressed={isSelected}
                onClick={() => togglePreset(preset)}
                className={`relative h-7 w-full rounded-[7px] border flex items-center justify-center cursor-pointer transition-transform duration-150 hover:scale-[1.07] active:scale-[0.95] motion-reduce:transform-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 dark:focus-visible:ring-white focus-visible:ring-offset-1 focus-visible:ring-offset-white dark:focus-visible:ring-offset-[#17181b] ${
                  isSelected
                    ? 'ring-2 ring-slate-900 dark:ring-white ring-offset-1 ring-offset-white dark:ring-offset-[#17181b] border-transparent'
                    : preset.isLight
                      ? 'border-slate-300/90 dark:border-white/25'
                      : 'border-black/20 dark:border-white/20'
                }`}
                style={getDressSwatchSurfaceStyle(preset)}
              >
                {isSelected && (
                  <Check
                    aria-hidden="true"
                    className={`pointer-events-none w-3.5 h-3.5 stroke-[2.6] ${
                      preset.isLight
                        ? 'text-slate-950'
                        : 'text-white drop-shadow-[0_1px_1px_rgba(0,0,0,0.45)]'
                    }`}
                  />
                )}
              </button>
            );
          })}
        </div>
        {limitNotice && (
          <p className="mt-1.5 text-[11px] font-medium text-amber-700 dark:text-amber-300">
            Up to 6 colors — click any selected color to remove one first.
          </p>
        )}
      </div>
    </div>
  );
}
