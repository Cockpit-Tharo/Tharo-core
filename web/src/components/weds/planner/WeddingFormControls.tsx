'use client';

import React, { useState } from 'react';
import { Check, Palette, Plus, X } from 'lucide-react';

export const WEDDING_SLATE_INPUT_CLASS =
  'w-full h-9 rounded-xl bg-white/82 dark:bg-white/[0.06] border border-slate-200/85 dark:border-white/[0.12] px-3 text-base md:text-xs text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-zinc-500 focus:outline-none focus:border-slate-400 dark:focus:border-slate-500 transition';

export const WEDDING_SLATE_TEXTAREA_CLASS =
  'w-full rounded-xl bg-white/82 dark:bg-white/[0.06] border border-slate-200/85 dark:border-white/[0.12] p-2.5 text-base md:text-xs text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-zinc-500 focus:outline-none focus:border-slate-400 dark:focus:border-slate-500 transition';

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

const PRESET_SWATCHES: DressColorSwatchItem[] = [
  { label: 'Marigold', hex: '#D97706' },
  { label: 'Emerald', hex: '#0F766E' },
  { label: 'Ivory', hex: '#F5EFE6' },
  { label: 'Sindoor', hex: '#991B1B' },
  { label: 'Gold', hex: '#B45309' },
  { label: 'Blush', hex: '#F472B6' },
  { label: 'Midnight', hex: '#1E293B' },
  { label: 'Sage', hex: '#6B8E78' },
];

const SWATCH_PICKER_OPTIONS: readonly string[] = [
  '#F59E0B',
  '#B45309',
  '#9D174D',
  '#E11D48',
  '#0F766E',
  '#15803D',
  '#1D4ED8',
  '#1E293B',
  '#6B7280',
  '#D4AF37',
  '#9F1239',
  '#FFF8E7',
];

function computeHexContrastOnWhite(hex: string): number {
  const clean = hex.replace('#', '').trim();
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => `${c}${c}`)
          .join('')
      : clean.slice(0, 6);
  if (!/^[0-9a-fA-F]{6}$/.test(full)) return 1;
  const r = parseInt(full.slice(0, 2), 16) / 255;
  const g = parseInt(full.slice(2, 4), 16) / 255;
  const b = parseInt(full.slice(4, 6), 16) / 255;
  const toLin = (c: number) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  const L = 0.2126 * toLin(r) + 0.7152 * toLin(g) + 0.0722 * toLin(b);
  return (1.0 + 0.05) / (L + 0.05);
}

export function WeddingDressSwatchesEditor({
  swatches,
  onChange,
}: {
  swatches: Array<{ label: string; hex: string }>;
  onChange: (next: Array<{ label: string; hex: string }>) => void;
}) {
  const [customLabel, setCustomLabel] = useState('');
  const [customHex, setCustomHex] = useState('#0F766E');
  const [pickerOpen, setPickerOpen] = useState(false);

  const validHex = /^#[0-9a-fA-F]{6}$/.test(customHex.trim()) ? customHex.trim().toUpperCase() : '#0F766E';
  const contrastWhite = computeHexContrastOnWhite(validHex);
  const wcagOk = contrastWhite >= 4.5;

  const addSwatch = (swatch: { label: string; hex: string }) => {
    if (swatches.length >= 6) return;
    if (swatches.some((s) => s.hex.toLowerCase() === swatch.hex.toLowerCase() && s.label.toLowerCase() === swatch.label.toLowerCase())) {
      return;
    }
    onChange([...swatches, swatch]);
  };

  return (
    <div className="space-y-2 relative">
      {/* Selected swatches */}
      <div className="flex flex-wrap gap-1.5">
        {swatches.map((swatch, idx) => (
          <span
            key={`${swatch.label}-${swatch.hex}-${idx}`}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-medium bg-white/90 dark:bg-white/[0.08] border border-slate-200/80 dark:border-white/12 text-slate-800 dark:text-zinc-100"
          >
            <span
              className="w-3.5 h-3.5 rounded-full border border-black/15 shrink-0"
              style={{ backgroundColor: swatch.hex }}
            />
            <span>{swatch.label}</span>
            <button
              type="button"
              onClick={() => onChange(swatches.filter((_, i) => i !== idx))}
              aria-label={`Remove ${swatch.label} color`}
              data-tahoe-tooltip="Remove color swatch"
              className="tahoe-touch-target relative w-4 h-4 rounded-full hover:bg-slate-200/80 dark:hover:bg-white/15 inline-flex items-center justify-center text-slate-500 dark:text-zinc-400 cursor-pointer"
            >
              <X className="w-2.5 h-2.5" />
            </button>
          </span>
        ))}
        {swatches.length === 0 && (
          <span className="text-[11px] text-slate-500 dark:text-zinc-400">
            No custom swatches — defaults to theme palette automatically.
          </span>
        )}
      </div>

      {/* Quick preset chips */}
      <div className="flex flex-wrap gap-1">
        {PRESET_SWATCHES.map((preset) => {
          const added = swatches.some((s) => s.hex.toLowerCase() === preset.hex.toLowerCase());
          return (
            <button
              key={preset.label}
              type="button"
              disabled={added || swatches.length >= 6}
              onClick={() => addSwatch(preset)}
              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[10.5px] font-medium bg-white/70 dark:bg-white/[0.04] border border-slate-200/75 dark:border-white/10 text-slate-700 dark:text-zinc-300 hover:bg-white dark:hover:bg-white/10 disabled:opacity-40 cursor-pointer transition"
            >
              <span
                className="w-2.5 h-2.5 rounded-full border border-black/15"
                style={{ backgroundColor: preset.hex }}
              />
              <span>{preset.label}</span>
            </button>
          );
        })}
      </div>

      {/* Custom swatch adder — Tahoe popover swatch + hex input + live WCAG contrast indicator */}
      {swatches.length < 6 && (
        <div className="relative">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              data-wedding-mutating="true"
              onClick={() => setPickerOpen((prev) => !prev)}
              aria-label="Pick custom dress code color"
              aria-expanded={pickerOpen}
              className="tahoe-touch-target relative h-9 px-2.5 rounded-xl border border-slate-200/85 dark:border-white/12 bg-white/82 dark:bg-white/[0.06] inline-flex items-center gap-1.5 cursor-pointer shrink-0 hover:border-slate-400 dark:hover:border-slate-500 transition"
            >
              <span
                className="w-4 h-4 rounded-md border border-black/15 dark:border-white/25 shrink-0"
                style={{ backgroundColor: validHex }}
              />
              <Palette className="w-3.5 h-3.5 text-slate-500 dark:text-zinc-400" />
            </button>
            <input
              type="text"
              value={customLabel}
              onChange={(e) => setCustomLabel(e.target.value)}
              placeholder="Custom shade (e.g. Pastel Peach)"
              className={`${WEDDING_SLATE_INPUT_CLASS} flex-1`}
            />
            <button
              type="button"
              data-wedding-mutating="true"
              onClick={() => {
                const label = customLabel.trim() || validHex;
                addSwatch({ label, hex: validHex });
                setCustomLabel('');
                setPickerOpen(false);
              }}
              className="tahoe-touch-target relative h-9 px-3 rounded-xl salon-tahoe-control-pill text-slate-800 dark:text-zinc-100 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add</span>
            </button>
          </div>

          {pickerOpen && (
            <div className="absolute left-0 top-11 z-40 w-64 rounded-2xl bg-white dark:bg-[#17181b] border border-slate-200/90 dark:border-white/14 shadow-xl p-3 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-semibold text-slate-700 dark:text-zinc-200">
                  Swatch &amp; Hex
                </span>
                <span
                  className={`text-[10px] font-semibold px-1.5 py-0.5 rounded-full tabular-nums ${
                    wcagOk
                      ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
                      : 'bg-amber-500/14 text-amber-800 dark:text-amber-300'
                  }`}
                >
                  {contrastWhite.toFixed(1)}:1 {wcagOk ? 'AA Pass' : 'Low vs White'}
                </span>
              </div>
              <div className="grid grid-cols-6 gap-1.5">
                {SWATCH_PICKER_OPTIONS.map((hex) => {
                  const active = validHex.toUpperCase() === hex.toUpperCase();
                  return (
                    <button
                      key={hex}
                      type="button"
                      onClick={() => setCustomHex(hex)}
                      aria-label={`Select color ${hex}`}
                      className={`h-7 rounded-lg border flex items-center justify-center cursor-pointer transition ${
                        active
                          ? 'ring-2 ring-teal-500 border-white dark:border-zinc-900'
                          : 'border-black/15 dark:border-white/20 hover:scale-105'
                      }`}
                      style={{ backgroundColor: hex }}
                    >
                      {active && <Check className="w-3 h-3 text-white drop-shadow" />}
                    </button>
                  );
                })}
              </div>
              <div className="flex items-center gap-1.5">
                <input
                  type="text"
                  value={customHex}
                  onChange={(e) => setCustomHex(e.target.value)}
                  maxLength={7}
                  placeholder="#0F766E"
                  aria-label="Hex color code"
                  className={`${WEDDING_SLATE_INPUT_CLASS} font-mono uppercase`}
                />
                <button
                  type="button"
                  onClick={() => setPickerOpen(false)}
                  className="h-9 px-3 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold cursor-pointer shrink-0"
                >
                  Done
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
