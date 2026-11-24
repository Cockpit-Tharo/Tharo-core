'use client';

import React from 'react';
import { LayoutGroup, MotionConfig, motion } from 'framer-motion';
import { TAB_SPRING } from './DentalMotionAndUI';
import {
  CompactSegmentedLayersButton,
  useToolbarCompact,
} from '@/components/shared/ToolbarCompactContext';

export interface DentalSegmentedOption<T extends string> {
  value: T;
  label: React.ReactNode;
  title?: string;
  ariaLabel?: string;
  activeTextClassName?: string;
}

export interface DentalSegmentedControlProps<T extends string> {
  layoutId: string;
  options: DentalSegmentedOption<T>[];
  value: T;
  onChange: (value: T) => void;
  ariaLabel: string;
  compact?: boolean;
  className?: string;
  buttonClassName?: string;
  equalWidth?: boolean;
  prefixNode?: React.ReactNode;
}

/**
 * macOS 26 Tahoe Liquid Glass capsule segmented control with spring-interpolated thumb
 * matching Salon OS's SalonSegmentedControl physics, collapsing to the Image-6 Layers switcher in compact toolbars.
 */
export function DentalSegmentedControl<T extends string>({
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
}: DentalSegmentedControlProps<T>) {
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
                data-dental-segmented-tab="true"
                aria-selected={isSelected}
                aria-label={opt.ariaLabel}
                title={opt.title ?? (typeof opt.label === 'string' ? opt.label : undefined)}
                onClick={() => onChange(opt.value)}
                className={`relative h-[28px] ${
                  equalWidth ? 'px-2.5 min-w-0 overflow-hidden' : 'px-3 shrink-0'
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

export default DentalSegmentedControl;
