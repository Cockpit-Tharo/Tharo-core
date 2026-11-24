'use client';

import React from 'react';
import { LayoutGroup, MotionConfig, motion } from 'framer-motion';
import {
  CompactSegmentedLayersButton,
  useToolbarCompact,
} from '@/components/shared/ToolbarCompactContext';

const TAB_SPRING = {
  type: 'spring',
  stiffness: 500,
  damping: 36,
} as const;

export interface SalonSegmentedOption<T extends string> {
  value: T;
  label: React.ReactNode;
  title?: string;
  ariaLabel?: string;
  activeTextClassName?: string;
}

export interface SalonSegmentedControlProps<T extends string> {
  layoutId: string;
  options: SalonSegmentedOption<T>[];
  value: T;
  onChange: (value: T) => void;
  ariaLabel: string;
  compact?: boolean;
  className?: string;
  buttonClassName?: string;
  equalWidth?: boolean;
  prefixNode?: React.ReactNode;
}

export function SalonSegmentedControl<T extends string>({
  layoutId,
  options,
  value,
  onChange,
  ariaLabel,
  compact,
  className = '',
  buttonClassName = '',
  equalWidth = true,
  prefixNode,
}: SalonSegmentedControlProps<T>) {
  const isToolbarCompact = useToolbarCompact();
  const useCompactLayers = compact ?? isToolbarCompact;

  if (useCompactLayers) {
    return (
      <CompactSegmentedLayersButton<T>
        options={options}
        value={value}
        onChange={onChange}
        ariaLabel={ariaLabel}
      />
    );
  }

  return (
    <MotionConfig reducedMotion="user">
      <LayoutGroup id={layoutId}>
        <div
          role="tablist"
          aria-label={ariaLabel}
          style={
            equalWidth && !prefixNode
              ? { gridTemplateColumns: `repeat(${Math.max(1, options.length)}, minmax(0, 1fr))` }
              : undefined
          }
          className={`${
            equalWidth && !prefixNode ? 'grid' : 'inline-flex'
          } items-center p-0.5 rounded-full salon-tahoe-track relative select-none ${className}`}
        >
          {prefixNode}
          {options.map((opt) => {
            const isSelected = value === opt.value;
            const activeText =
              opt.activeTextClassName || 'text-[#0f766e] dark:text-teal-300';

            return (
              <button
                key={opt.value}
                type="button"
                role="tab"
                data-salon-select="true"
                aria-selected={isSelected}
                aria-label={opt.ariaLabel}
                title={opt.title ?? (typeof opt.label === 'string' ? opt.label : undefined)}
                onClick={() => onChange(opt.value)}
                className={`relative h-[28px] ${
                  equalWidth ? 'px-1.5 min-w-0 overflow-hidden' : 'px-3 shrink-0'
                } rounded-full text-[11.5px] tracking-normal whitespace-nowrap text-center transition-colors duration-150 cursor-pointer select-none focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-400/70 dark:focus-visible:ring-white/35 tabular-nums inline-flex items-center justify-center ${
                  isSelected
                    ? `font-semibold ${activeText}`
                    : 'font-medium text-slate-600 dark:text-white/65 hover:text-slate-900 dark:hover:text-white'
                } ${buttonClassName}`}
              >
                {isSelected && (
                  <motion.span
                    layoutId={layoutId}
                    initial={false}
                    transition={TAB_SPRING}
                    className="absolute inset-0 rounded-full salon-tahoe-thumb"
                  />
                )}
                <span className="relative z-10 inline-flex items-center justify-center gap-1.5 min-w-0 max-w-full">
                  {typeof opt.label === 'string' ? (
                    <span className="truncate">{opt.label}</span>
                  ) : (
                    opt.label
                  )}
                </span>
              </button>
            );
          })}
        </div>
      </LayoutGroup>
    </MotionConfig>
  );
}

export default SalonSegmentedControl;
