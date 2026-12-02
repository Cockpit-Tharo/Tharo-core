'use client';

import React, { useId } from 'react';

export interface TahoeSwitchProps {
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
  size?: 'regular' | 'mini';
  accent?: 'teal' | 'emerald';
  disabled?: boolean;
  id?: string;
  className?: string;
}

/**
 * macOS 26 Tahoe toggle switch conforming to Apple HIG Toggles & Accessibility:
 * - Supports `regular` (40x22px emphasized settings) and `mini` (32x18px compact form rows)
 * - Includes non-color I / O state glyphs inside the track
 * - Expands touch/pointer hit region cleanly via `::after`
 * - Respects `prefers-reduced-motion` (`motion-reduce:transition-none`)
 */
export const TahoeSwitch: React.FC<TahoeSwitchProps> = ({
  checked,
  onChange,
  label,
  size = 'regular',
  accent = 'teal',
  disabled = false,
  id,
  className = '',
}) => {
  const isMini = size === 'mini';

  const trackDimensions = isMini ? 'w-8 h-[18px]' : 'w-10 h-[22px]';
  const thumbDimensions = isMini ? 'w-[14px] h-[14px]' : 'w-[18px] h-[18px]';
  const thumbTranslate = isMini
    ? checked
      ? 'translate-x-[14px]'
      : 'translate-x-0'
    : checked
    ? 'translate-x-[18px]'
    : 'translate-x-0';

  const checkedTrackColor =
    accent === 'emerald'
      ? 'bg-[#008069] dark:bg-[#00a884]'
      : 'bg-[#0f766e] dark:bg-teal-600';

  const trackStateClasses = checked
    ? `${checkedTrackColor} shadow-[inset_0_1px_1px_rgba(0,0,0,0.12),inset_0_0_0_1px_rgba(15,23,42,0.08)] dark:shadow-[inset_0_1px_1px_rgba(0,0,0,0.28),inset_0_0_0_1px_rgba(255,255,255,0.14)]`
    : 'bg-slate-300/90 dark:bg-white/[0.16] shadow-[inset_0_1px_2px_rgba(15,23,42,0.12),inset_0_0_0_1px_rgba(15,23,42,0.08)] dark:shadow-[inset_0_1px_2px_rgba(0,0,0,0.45),inset_0_0_0_1px_rgba(255,255,255,0.12)]';

  return (
    <button
      id={id}
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={(e) => {
        e.stopPropagation();
        if (!disabled) onChange(!checked);
      }}
      className={`group/switch relative inline-flex items-center p-[2px] rounded-full shrink-0 transition-colors duration-[180ms] ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-500/50 focus-visible:ring-offset-2 focus-visible:ring-offset-white dark:focus-visible:ring-offset-[#14161c] after:content-[''] after:absolute after:-inset-2 md:after:-inset-1 ${
        disabled ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'
      } ${trackDimensions} ${trackStateClasses} ${className}`}
    >
      {/* Non-color macOS state glyphs inside track */}
      <span
        aria-hidden="true"
        className={`pointer-events-none absolute ${
          isMini ? 'left-[5px] w-[1px] h-[6px]' : 'left-[6.5px] w-[1.5px] h-[7px]'
        } rounded-full bg-white/85 transition-opacity duration-150 motion-reduce:transition-none ${
          checked ? 'opacity-100' : 'opacity-0'
        }`}
      />
      <span
        aria-hidden="true"
        className={`pointer-events-none absolute ${
          isMini ? 'right-[4.5px] w-[5px] h-[5px]' : 'right-[5.5px] w-[6px] h-[6px]'
        } rounded-full border-[1.25px] border-slate-500/75 dark:border-zinc-300/65 transition-opacity duration-150 motion-reduce:transition-none ${
          checked ? 'opacity-0' : 'opacity-100'
        }`}
      />

      {/* Specular macOS Thumb */}
      <span
        aria-hidden="true"
        className={`relative z-10 block rounded-full bg-white shadow-[0_1px_3px_rgba(15,23,42,0.24),0_0_0_0.5px_rgba(15,23,42,0.08)] transition-transform duration-[180ms] ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
          !disabled ? 'group-active/switch:scale-[0.94]' : ''
        } ${thumbDimensions} ${thumbTranslate}`}
      />
    </button>
  );
};

export interface TahoeSwitchRowProps {
  checked: boolean;
  onChange: (next: boolean) => void;
  title: React.ReactNode;
  description?: React.ReactNode;
  ariaLabel?: string;
  size?: 'regular' | 'mini';
  accent?: 'teal' | 'emerald';
  disabled?: boolean;
  className?: string;
  tooltip?: string;
}

/**
 * macOS grouped settings row with leading text and trailing TahoeSwitch.
 */
export const TahoeSwitchRow: React.FC<TahoeSwitchRowProps> = ({
  checked,
  onChange,
  title,
  description,
  ariaLabel,
  size = 'mini',
  accent = 'teal',
  disabled = false,
  className = '',
  tooltip,
}) => {
  const controlId = useId();
  const labelText = ariaLabel || (typeof title === 'string' ? title : 'Toggle setting');

  return (
    <div
      data-tahoe-tooltip={tooltip}
      onClick={() => {
        if (!disabled) onChange(!checked);
      }}
      className={`flex items-center justify-between gap-3 ${
        disabled ? 'opacity-60 cursor-not-allowed' : 'cursor-pointer'
      } select-none ${className}`}
    >
      <label htmlFor={controlId} onClick={(e) => e.preventDefault()} className="min-w-0 flex-1 cursor-inherit">
        <span className="block text-xs font-semibold text-slate-800 dark:text-slate-100 leading-snug">
          {title}
        </span>
        {description && (
          <span className="block text-[11px] text-slate-500 dark:text-zinc-400 leading-snug mt-0.5">
            {description}
          </span>
        )}
      </label>
      <TahoeSwitch
        id={controlId}
        checked={checked}
        onChange={onChange}
        label={labelText}
        size={size}
        accent={accent}
        disabled={disabled}
      />
    </div>
  );
};
