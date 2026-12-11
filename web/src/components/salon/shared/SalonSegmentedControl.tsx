'use client';

import React, { useLayoutEffect, useRef } from 'react';
import {
  CompactSegmentedLayersButton,
  useToolbarCompact,
} from '@/components/shared/ToolbarCompactContext';

const THUMB_EASE = 'cubic-bezier(0.22, 1, 0.36, 1)';
const THUMB_TRANSITION = `transform 240ms ${THUMB_EASE}, width 240ms ${THUMB_EASE}, height 240ms ${THUMB_EASE}`;

export interface SalonSegmentedOption<T extends string> {
  value: T;
  label: React.ReactNode;
  title?: string;
  ariaLabel?: string;
  activeTextClassName?: string;
  onDoubleClick?: () => void;
}

export interface SalonSegmentedControlProps<T extends string> {
  layoutId: string;
  options: SalonSegmentedOption<T>[];
  value: T;
  onChange: (value: T) => void;
  ariaLabel: string;
  compact?: boolean;
  shape?: 'default' | 'rect';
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
  shape = 'default',
  className = '',
  buttonClassName = '',
  equalWidth = true,
  prefixNode,
}: SalonSegmentedControlProps<T>) {
  const isToolbarCompact = useToolbarCompact();
  const useCompactLayers = compact ?? isToolbarCompact;

  const trackRef = useRef<HTMLDivElement>(null);
  const thumbRef = useRef<HTMLSpanElement>(null);
  const buttonRefs = useRef<Partial<Record<T, HTMLButtonElement | null>>>({});
  const lastThumbGeomRef = useRef<{ x: number; y: number; width: number; height: number } | null>(null);

  const optionsKey = options.map((opt) => opt.value).join('\u0000');

  useLayoutEffect(() => {
    if (useCompactLayers) {
      lastThumbGeomRef.current = null;
      return;
    }
    const track = trackRef.current;
    const thumb = thumbRef.current;
    if (!track || !thumb) return;

    const syncThumb = (animate: boolean) => {
      const activeBtn = buttonRefs.current[value];
      if (!activeBtn) {
        lastThumbGeomRef.current = null;
        thumb.style.opacity = '0';
        return;
      }

      const x = activeBtn.offsetLeft;
      const y = activeBtn.offsetTop;
      const width = activeBtn.offsetWidth;
      const height = activeBtn.offsetHeight;

      if (width <= 0 || height <= 0) return;

      const isAlreadyVisible = thumb.style.opacity === '1';
      const prevGeom = lastThumbGeomRef.current;
      const sameGeom =
        prevGeom !== null &&
        prevGeom.x === x &&
        prevGeom.y === y &&
        prevGeom.width === width &&
        prevGeom.height === height;
      if (isAlreadyVisible && sameGeom) return;

      lastThumbGeomRef.current = { x, y, width, height };

      const prefersReducedMotion =
        typeof window !== 'undefined' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches;

      thumb.style.transition =
        animate && isAlreadyVisible && !prefersReducedMotion ? THUMB_TRANSITION : 'none';
      thumb.style.width = `${width}px`;
      thumb.style.height = `${height}px`;
      thumb.style.transform = `translate3d(${x}px, ${y}px, 0)`;
      thumb.style.opacity = '1';
    };

    syncThumb(true);

    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(() => syncThumb(false));
    observer.observe(track);
    const activeBtn = buttonRefs.current[value];
    if (activeBtn) observer.observe(activeBtn);

    return () => observer.disconnect();
  }, [value, optionsKey, useCompactLayers, shape]);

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

  const hasPaddingOverride = /\bpx-/.test(buttonClassName);
  const hasHeightOverride = /\bh-(?:\[[^\]]+\]|\S+)/.test(buttonClassName);
  const trackRadiusCls = shape === 'rect' ? 'rounded-lg' : 'rounded-xl';
  const itemRadiusCls = shape === 'rect' ? 'rounded-[5px]' : 'rounded-[9px]';

  return (
    <div
      ref={trackRef}
      role="tablist"
      aria-label={ariaLabel}
      data-segmented-id={layoutId}
      data-segmented-shape={shape}
      style={
        equalWidth && !prefixNode
          ? { gridTemplateColumns: `repeat(${Math.max(1, options.length)}, minmax(0, 1fr))` }
          : undefined
      }
      className={`${
        equalWidth && !prefixNode ? 'grid' : 'inline-flex'
      } items-center ${hasHeightOverride ? 'h-auto' : 'h-8'} p-[3px] ${trackRadiusCls} salon-tahoe-track relative select-none max-w-full min-w-0 ${className}`}
    >
      <span
        ref={thumbRef}
        aria-hidden="true"
        style={{ opacity: 0 }}
        className={`pointer-events-none absolute top-0 left-0 ${itemRadiusCls} salon-tahoe-thumb z-0`}
      />
      {prefixNode}
      {options.map((opt) => {
        const isSelected = value === opt.value;
        const activeText = opt.activeTextClassName || 'text-[#0f766e] dark:text-teal-300';

        return (
          <button
            key={opt.value}
            ref={(el) => {
              buttonRefs.current[opt.value] = el;
            }}
            type="button"
            role="tab"
            data-salon-select="true"
            aria-selected={isSelected}
            aria-label={opt.ariaLabel}
            title={opt.title ?? (typeof opt.label === 'string' ? opt.label : undefined)}
            onClick={() => onChange(opt.value)}
            onDoubleClick={opt.onDoubleClick ? () => opt.onDoubleClick?.() : undefined}
            className={`relative z-10 ${hasHeightOverride ? '' : 'h-[26px] [@media(pointer:coarse)]:h-[34px] [@media(pointer:coarse)]:min-h-[34px]'} ${
              equalWidth
                ? hasPaddingOverride
                  ? 'min-w-0 overflow-hidden'
                  : 'px-1.5 min-w-0 overflow-hidden'
                : hasPaddingOverride
                ? 'shrink-0'
                : 'px-3 shrink-0'
            } ${itemRadiusCls} text-[11.5px] font-semibold tracking-normal whitespace-nowrap text-center transition-colors duration-150 cursor-pointer select-none focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-400/70 dark:focus-visible:ring-white/35 tabular-nums inline-flex items-center justify-center ${
              isSelected
                ? activeText
                : 'text-slate-600 dark:text-white/65 hover:text-slate-900 dark:hover:text-white'
            } ${buttonClassName}`}
          >
            <span className="inline-flex items-center justify-center gap-1.5 min-w-0 max-w-full">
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
  );
}

export default SalonSegmentedControl;
