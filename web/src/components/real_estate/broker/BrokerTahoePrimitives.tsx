'use client';

import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion, MotionConfig, useDragControls } from 'framer-motion';
import { ArrowUpRight } from 'lucide-react';
import {
  notifyFloatingInspectorOpened,
  useAdaptiveWorkspaceLayout,
  type WorkspaceId
} from '@/hooks/useAdaptiveWorkspaceLayout';
import {
  CompactSegmentedLayersButton,
  ToolbarCompactProvider,
  useToolbarCompact,
} from '@/components/shared/ToolbarCompactContext';

const THUMB_EASE = 'cubic-bezier(0.22, 1, 0.36, 1)';
const THUMB_TRANSITION = `transform 200ms ${THUMB_EASE}, width 200ms ${THUMB_EASE}, height 200ms ${THUMB_EASE}`;

/**
 * Shared Tailwind tokens for Channel Partner OS adhering strictly to macOS Tahoe
 * two-layer material discipline and Apple HIG legibility standards.
 */
export const CP_LABEL =
  'block text-[11.5px] font-medium text-slate-600 dark:text-zinc-400 mb-1.5';

export const CP_FIELD_CELL = 'flex flex-col justify-end';

export const CP_CONTENT_SURFACE =
  'rounded-2xl bg-white dark:bg-[#14151a] border border-slate-200/80 dark:border-white/[0.08] shadow-2xs';

export const CP_CONTENT_CARD =
  'rounded-2xl bg-white dark:bg-[#14151a] border border-slate-200/80 dark:border-white/[0.08] shadow-2xs transition-colors';

export const CP_SUBTLE_PANEL =
  'rounded-xl bg-slate-50/90 dark:bg-white/[0.03] border border-slate-200/70 dark:border-white/[0.07]';

export const CP_INPUT =
  'w-full px-3 py-2 rounded-xl bg-white/82 focus:bg-white border border-slate-200/85 text-slate-900 placeholder:text-slate-400 text-xs font-medium outline-none transition-colors focus:border-slate-400/90 dark:bg-white/[0.06] dark:focus:bg-white/[0.09] dark:border-white/10 dark:focus:border-white/25 dark:text-zinc-100 dark:placeholder:text-zinc-500';

export const CP_TABLE_TH =
  'px-3.5 py-2.5 text-[11.5px] font-semibold text-slate-600 dark:text-zinc-400 whitespace-nowrap';

export const CP_TABLE_TD =
  'px-3.5 py-3 text-xs text-slate-700 dark:text-zinc-200 whitespace-normal align-middle';

export const CP_PRIMARY_BTN =
  'inline-flex items-center justify-center gap-1.5 h-8 px-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 active:scale-[0.98] text-white text-xs font-semibold shadow-2xs transition-all disabled:opacity-50 disabled:pointer-events-none cursor-pointer whitespace-nowrap shrink-0';

export const CP_SECONDARY_BTN =
  'inline-flex items-center justify-center gap-1.5 h-8 px-3 rounded-xl bg-white/90 hover:bg-white border border-slate-200/90 text-slate-700 text-xs font-medium transition-all dark:bg-white/[0.05] dark:hover:bg-white/[0.09] dark:border-white/[0.1] dark:text-zinc-200 cursor-pointer whitespace-nowrap shrink-0';

export const CP_ICON_BTN =
  'inline-flex items-center justify-center h-8 w-8 rounded-xl border border-slate-200/80 bg-white/85 hover:bg-white text-slate-700 dark:border-white/[0.1] dark:bg-white/[0.05] dark:hover:bg-white/[0.1] dark:text-zinc-200 transition-colors disabled:opacity-50 disabled:pointer-events-none cursor-pointer shrink-0';

interface BrokerWorkspaceShellProps {
  children: React.ReactNode;
  className?: string;
}

/**
 * Adaptive Tahoe workspace container for Channel Partner OS views.
 * Provides reduced-motion support, container queries, and live toolbar compaction
 * based on workspace width and Pipo AI panel visibility.
 */
export const BrokerWorkspaceShell: React.FC<BrokerWorkspaceShellProps> = ({
  children,
  className = '',
}) => {
  const layout = useAdaptiveWorkspaceLayout('broker-os-workspace');

  return (
    <MotionConfig reducedMotion="user">
      <ToolbarCompactProvider value={{ isCompact: layout.isToolbarCompact }}>
        <div
          className={`flex-1 flex flex-col min-h-0 overflow-y-auto overflow-x-hidden lg:overflow-hidden px-3 sm:px-5 pt-2.5 sm:pt-3 pb-3 sm:pb-4 space-y-3 lg:space-y-0 lg:gap-3 @container ${className}`}
        >
          {children}
        </div>
      </ToolbarCompactProvider>
    </MotionConfig>
  );
};

interface BrokerTahoeToolbarProps {
  title?: string;
  leading?: React.ReactNode;
  center?: React.ReactNode;
  trailing?: React.ReactNode;
  className?: string;
}

/**
 * Single-row floating Liquid Glass toolbar adhering to macOS Tahoe Layer-4 rules.
 */
export const BrokerTahoeToolbar: React.FC<BrokerTahoeToolbarProps> = ({
  title,
  leading,
  center,
  trailing,
  className = '',
}) => {
  return (
    <header
      className={`sticky top-0 z-30 flex items-center justify-between gap-2.5 min-h-[48px] px-3.5 py-2 rounded-2xl bg-white/88 dark:bg-[#14151a]/88 backdrop-blur-xl border border-slate-200/80 dark:border-white/10 shadow-2xs flex-nowrap min-w-0 ${className}`}
    >
      <div className="flex items-center gap-2.5 min-w-0">
        {title && (
          <h1 className="text-[14px] font-semibold text-slate-900 dark:text-zinc-100 truncate">
            {title}
          </h1>
        )}
        {leading}
      </div>
      {center && (
        <div className="flex items-center justify-center min-w-0 shrink-0">{center}</div>
      )}
      {trailing && (
        <div className="flex items-center justify-end gap-2 min-w-0 shrink-0">{trailing}</div>
      )}
    </header>
  );
};

export interface BrokerSegmentedOption<T extends string> {
  value: T;
  label: string;
  ariaLabel?: string;
  icon?: React.ReactNode;
  iconOnly?: boolean;
}

interface BrokerSegmentedControlProps<T extends string> {
  layoutId: string;
  options: readonly BrokerSegmentedOption<T>[];
  value: T;
  onChange: (value: T) => void;
  ariaLabel: string;
  equalWidth?: boolean;
  compact?: boolean;
  className?: string;
}

/**
 * Apple HIG Tahoe segmented control using the global Liquid Glass track and
 * sliding spring thumb, automatically collapsing to a compact Layers switcher
 * when workspace width becomes constrained.
 */
export function BrokerSegmentedControl<T extends string>({
  layoutId,
  options,
  value,
  onChange,
  ariaLabel,
  equalWidth = false,
  compact,
  className = '',
}: BrokerSegmentedControlProps<T>) {
  const toolbarCompact = useToolbarCompact();
  const isCompact = compact ?? toolbarCompact;

  const trackRef = useRef<HTMLDivElement>(null);
  const thumbRef = useRef<HTMLSpanElement>(null);
  const buttonRefs = useRef<Partial<Record<T, HTMLButtonElement | null>>>({});

  const optionsKey = options.map((opt) => opt.value).join('\u0000');

  useLayoutEffect(() => {
    if (isCompact) return;
    const track = trackRef.current;
    const thumb = thumbRef.current;
    if (!track || !thumb) return;

    const syncThumb = (animate: boolean) => {
      const activeBtn = buttonRefs.current[value];
      if (!activeBtn) {
        thumb.style.opacity = '0';
        return;
      }

      const x = activeBtn.offsetLeft;
      const y = activeBtn.offsetTop;
      const width = activeBtn.offsetWidth;
      const height = activeBtn.offsetHeight;
      if (width <= 0 || height <= 0) return;

      const prefersReducedMotion =
        typeof window !== 'undefined' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      const isAlreadyVisible = thumb.style.opacity === '1';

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
  }, [value, optionsKey, isCompact]);

  const compactOptions = useMemo(
    () =>
      options.map((opt) => ({
        value: opt.value,
        label: opt.label,
      })),
    [options]
  );

  if (isCompact) {
    return (
      <CompactSegmentedLayersButton
        options={compactOptions}
        value={value}
        onChange={(next) => onChange(next as T)}
        ariaLabel={ariaLabel}
        className={className}
      />
    );
  }

  return (
    <div
      ref={trackRef}
      role="tablist"
      aria-label={ariaLabel}
      data-segmented-id={layoutId}
      style={
        equalWidth
          ? { gridTemplateColumns: `repeat(${Math.max(1, options.length)}, minmax(0, 1fr))` }
          : undefined
      }
      className={`${
        equalWidth ? 'grid' : 'inline-flex'
      } items-center h-8 p-[3px] rounded-xl salon-tahoe-track relative select-none shrink-0 ${className}`}
    >
      <span
        ref={thumbRef}
        aria-hidden="true"
        style={{ opacity: 0 }}
        className="pointer-events-none absolute top-0 left-0 rounded-[9px] salon-tahoe-thumb z-0"
      />
      {options.map((option) => {
        const isActive = option.value === value;
        const isIconOnly = Boolean(option.icon && option.iconOnly);
        return (
          <button
            key={option.value}
            ref={(el) => {
              buttonRefs.current[option.value] = el;
            }}
            type="button"
            role="tab"
            aria-selected={isActive}
            aria-label={option.ariaLabel ?? option.label}
            data-tahoe-tooltip={isIconOnly ? option.label : undefined}
            onClick={() => onChange(option.value)}
            className={`relative z-10 h-[26px] ${
              isIconOnly
                ? 'w-7 px-0'
                : equalWidth
                  ? 'px-1.5 min-w-0 overflow-hidden'
                  : 'px-3 shrink-0'
            } rounded-[9px] text-[11.5px] font-semibold tracking-normal whitespace-nowrap text-center transition-colors duration-150 cursor-pointer select-none focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-400/70 dark:focus-visible:ring-white/35 tabular-nums inline-flex items-center justify-center gap-1.5 ${
              isActive
                ? 'text-[#0f766e] dark:text-teal-300'
                : 'text-slate-600 dark:text-white/65 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            {option.icon}
            {!isIconOnly && <span className="whitespace-nowrap">{option.label}</span>}
          </button>
        );
      })}
    </div>
  );
}

interface BrokerKpiStripProps {
  visible?: boolean;
  columns?: 4 | 5;
  className?: string;
  children: React.ReactNode;
}

/**
 * Stationary, collapsible responsive KPI strip with generous outer inset so
 * hover lifts and focus rings never clip.
 */
export const BrokerKpiStrip: React.FC<BrokerKpiStripProps> = ({
  visible = true,
  columns = 4,
  className = '',
  children,
}) => {
  const gridClass =
    columns === 5
      ? 'grid gap-2 @[640px]:gap-2.5 grid-cols-2 @[480px]:grid-cols-3 @[760px]:grid-cols-5'
      : 'grid gap-2 @[640px]:gap-3 grid-cols-2 @[580px]:grid-cols-4';

  return (
    <MotionConfig reducedMotion="user">
      <AnimatePresence initial={false}>
        {visible && (
          <motion.div
            key="broker-kpi-strip"
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
            className="@container w-full shrink-0 overflow-hidden"
          >
            <div className={`pt-0.5 px-0.5 pb-3 ${gridClass} ${className}`}>
              {children}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </MotionConfig>
  );
};

interface BrokerKpiCardProps {
  label: string;
  value: React.ReactNode;
  subtext?: React.ReactNode;
  valueClassName?: string;
  subtextClassName?: string;
  icon?: React.ReactNode;
  iconContainerClassName?: string;
  onClick?: () => void;
  isActive?: boolean;
  className?: string;
}

/**
 * Balanced compact KPI summary card matching Salon OS (`SalonKpiCard`) density,
 * top-right icon anatomy, and Apple HIG interactive states.
 */
export const BrokerKpiCard: React.FC<BrokerKpiCardProps> = ({
  label,
  value,
  subtext,
  valueClassName = 'text-slate-900 dark:text-white',
  subtextClassName = 'text-slate-500 dark:text-slate-400',
  icon,
  iconContainerClassName = '',
  onClick,
  isActive = false,
  className = '',
}) => {
  const baseClass = `p-2.5 @[680px]:p-3 @[960px]:p-3.5 rounded-2xl border shadow-2xs flex flex-col justify-between min-h-[68px] @[680px]:min-h-[76px] text-left transition-all duration-150 min-w-0 ${
    isActive
      ? 'bg-slate-900/[0.035] dark:bg-white/[0.07] border-slate-300/95 dark:border-white/22 shadow-xs'
      : 'bg-white dark:bg-[#0f172a] border-slate-200/80 dark:border-slate-800'
  } ${
    onClick
      ? 'group cursor-pointer hover:-translate-y-[1px] hover:border-slate-300 dark:hover:border-slate-700 hover:shadow-xs'
      : ''
  } ${className}`;

  const content = (
    <>
      <div className="flex items-center justify-between gap-1.5 @[680px]:gap-2 min-w-0">
        <span
          title={label}
          className="text-[11px] @[680px]:text-[11.5px] font-medium text-slate-500 dark:text-slate-400 truncate"
        >
          {label}
        </span>
        {icon && (
          <span
            className={`shrink-0 flex items-center justify-center ${
              iconContainerClassName || 'w-4 h-4'
            }`}
          >
            {icon}
          </span>
        )}
      </div>
      <div className="mt-1 @[680px]:mt-1.5 min-w-0">
        <div
          className={`text-base @[680px]:text-lg @[960px]:text-xl font-bold tabular-nums leading-tight truncate ${valueClassName}`}
        >
          {value}
        </div>
        {(subtext !== undefined && subtext !== null) || onClick ? (
          <div className="mt-0.5 flex items-center justify-between gap-1.5 min-w-0">
            <div className={`text-[10.5px] @[680px]:text-[11px] font-medium truncate ${subtextClassName}`}>
              {subtext}
            </div>
            {onClick && (
              <ArrowUpRight className="w-3 h-3 shrink-0 text-slate-400 dark:text-slate-500 opacity-0 group-hover:opacity-75 transition-opacity" />
            )}
          </div>
        ) : null}
      </div>
    </>
  );

  if (onClick) {
    return (
      <button type="button" onClick={onClick} className={baseClass}>
        {content}
      </button>
    );
  }

  return <div className={baseClass}>{content}</div>;
};

interface BrokerIconButtonProps {
  label: string;
  onClick: (e: React.MouseEvent<HTMLButtonElement>) => void;
  disabled?: boolean;
  isActive?: boolean;
  className?: string;
  children: React.ReactNode;
}

/**
 * Icon-only toolbar or card control with Apple HIG `>= 28x28px` hit target
 * and instant Tahoe hover pill tooltip (no native browser `title` attribute).
 */
export const BrokerIconButton: React.FC<BrokerIconButtonProps> = ({
  label,
  onClick,
  disabled = false,
  isActive = false,
  className = '',
  children,
}) => {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      data-tahoe-tooltip={label}
      className={`${CP_ICON_BTN} ${
        isActive
          ? 'bg-emerald-50 border-emerald-200 text-emerald-700 dark:bg-emerald-500/15 dark:border-emerald-500/35 dark:text-emerald-300'
          : ''
      } ${className}`}
    >
      {children}
    </button>
  );
};

interface BrokerCrossfadeProps {
  viewKey: string;
  className?: string;
  children: React.ReactNode;
}

/**
 * Subtle `0.12s` crossfade wrapper for sub-page / view-mode transitions inside
 * a stationary shell.
 */
export const BrokerCrossfade: React.FC<BrokerCrossfadeProps> = ({
  viewKey,
  className = '',
  children,
}) => {
  return (
    <AnimatePresence mode="wait" initial={false}>
      <motion.div
        key={viewKey}
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.12 }}
        className={className}
      >
        {children}
      </motion.div>
    </AnimatePresence>
  );
};

export const BROKER_INSPECTOR_SPRING = {
  type: 'spring',
  stiffness: 420,
  damping: 36,
  mass: 0.85,
} as const;

export type BrokerInspectorSize = 'compact' | 'standard' | 'wide';

const BROKER_INSPECTOR_SIZE_MAP: Record<BrokerInspectorSize, string> = {
  compact: 'w-[288px] xl:w-[310px] max-w-[33vw]',
  standard: 'w-[316px] xl:w-[348px] max-w-[35vw]',
  wide: 'w-[340px] xl:w-[380px] max-w-[38vw]',
};

export type BrokerInspectorSurface = 'default' | 'slate';

interface BrokerSplitInspectorProps {
  isOpen: boolean;
  panelKey: string | null;
  onClose: () => void;
  ariaLabel?: string;
  size?: BrokerInspectorSize;
  surface?: BrokerInspectorSurface;
  workspaceId?: WorkspaceId;
  widthClassName?: string;
  heightClassName?: string;
  children: React.ReactNode;
}

/**
 * Adaptive macOS 26 Tahoe Inspector for Real Estate Workspaces (mirrors SalonSplitInspector):
 * - Spacious desktop workspace (>= 1060px, Pipo AI closed): Inline docked push split from right.
 * - Constrained desktop workspace (Pipo AI open or < 1060px): Layer-0 non-dimming floating
 *   right overlay anchored to `#broker-os-workspace` / `#developer-os-workspace`.
 * - Mobile / < 1024px: Swipe-to-dismiss Apple HIG bottom sheet.
 */
export const BrokerSplitInspector: React.FC<BrokerSplitInspectorProps> = ({
  isOpen,
  panelKey,
  onClose,
  ariaLabel = 'Properties Inspector Panel',
  size = 'standard',
  surface = 'default',
  workspaceId = 'broker-os-workspace',
  widthClassName,
  heightClassName = 'max-h-full',
  children,
}) => {
  const resolvedWidthClass = widthClassName || BROKER_INSPECTOR_SIZE_MAP[size];
  const anchorRef = useRef<HTMLSpanElement>(null);
  const [isDark, setIsDark] = useState(false);
  const dragControls = useDragControls();

  const {
    workspaceEl,
    isMounted,
    rightInspectorMode,
  } = useAdaptiveWorkspaceLayout(workspaceId, {
    isRightInspectorOpen: isOpen,
  });

  useEffect(() => {
    if (typeof document === 'undefined') return;
    const syncDark = () => {
      setIsDark(
        Boolean(
          anchorRef.current?.closest('.dark') ||
            document.documentElement.classList.contains('dark')
        )
      );
    };
    const rafId = window.requestAnimationFrame(syncDark);
    const obs = new MutationObserver(syncDark);
    obs.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
    return () => {
      window.cancelAnimationFrame(rafId);
      obs.disconnect();
    };
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  useEffect(() => {
    if (isOpen && rightInspectorMode === 'floating') {
      notifyFloatingInspectorOpened(workspaceId);
    }
  }, [isOpen, rightInspectorMode, workspaceId]);

  // MODE 1: Spacious desktop docked split
  if (rightInspectorMode === 'docked') {
    return (
      <>
        <span ref={anchorRef} className="hidden" aria-hidden="true" />
        <MotionConfig reducedMotion="user">
          <AnimatePresence initial={false}>
            {isOpen && (
              <motion.aside
                key="broker-shared-right-inspector"
                data-paged-form-root="true"
                aria-label={ariaLabel}
                initial={
                  surface === 'slate'
                    ? { width: 0, marginLeft: 0, opacity: 0, x: 12 }
                    : { opacity: 0, x: 16 }
                }
                animate={
                  surface === 'slate'
                    ? { width: 'auto', marginLeft: 12, opacity: 1, x: 0 }
                    : { opacity: 1, x: 0 }
                }
                exit={
                  surface === 'slate'
                    ? { width: 0, marginLeft: 0, opacity: 0, x: 12 }
                    : { opacity: 0, x: 12 }
                }
                transition={{
                  duration: surface === 'slate' ? 0.2 : 0.16,
                  ease: [0.22, 1, 0.36, 1],
                }}
                className={
                  surface === 'slate'
                    ? 'hidden lg:flex lg:flex-col self-start sticky top-0 h-fit max-h-full min-h-0 shrink-0 overflow-hidden z-30'
                    : `hidden lg:flex lg:flex-col self-start sticky top-0 h-fit max-h-full min-h-0 ml-3 shrink-0 rounded-2xl overflow-hidden z-30 ${resolvedWidthClass}`
                }
              >
                <div
                  className={`${
                    surface === 'slate' ? `${resolvedWidthClass} shrink-0` : 'w-full'
                  } min-w-0 h-fit ${heightClassName} flex flex-col flex-initial rounded-2xl ${
                    surface === 'slate'
                      ? 'bg-[#eef1f6]/95 dark:bg-[#14161c]/95 border border-slate-200/80 dark:border-white/10 shadow-2xs'
                      : 'bg-white/95 dark:bg-[#14151a]/95 backdrop-blur-xl border border-slate-200/80 dark:border-white/15 shadow-2xs'
                  } overflow-hidden`}
                >
                  <AnimatePresence mode="wait" initial={false}>
                    <motion.div
                      key={panelKey || 'empty'}
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      exit={{ opacity: 0 }}
                      transition={{ duration: 0.12 }}
                      className={`flex flex-col flex-initial w-full min-w-0 ${heightClassName} overflow-hidden`}
                    >
                      {children}
                    </motion.div>
                  </AnimatePresence>
                </div>
              </motion.aside>
            )}
          </AnimatePresence>
        </MotionConfig>
      </>
    );
  }

  // MODE 2: Adaptive Tahoe Layer-0 Floating Overlay (when Pipo AI opens or workspace shrinks)
  if (rightInspectorMode === 'floating') {
    if (!isMounted || typeof document === 'undefined') {
      return <span ref={anchorRef} className="hidden" aria-hidden="true" />;
    }
    const overlayTarget =
      workspaceEl ||
      document.getElementById(workspaceId) ||
      document.getElementById('tharo-bento-viewport') ||
      document.body;

    return (
      <>
        <span ref={anchorRef} className="hidden" aria-hidden="true" />
        {createPortal(
          <MotionConfig reducedMotion="user">
            <AnimatePresence>
              {isOpen && (
                <motion.aside
                  key="broker-floating-right-inspector"
                  data-adaptive-right-inspector="true"
                  data-paged-form-root="true"
                  aria-label={ariaLabel}
                  initial={{ opacity: 0, x: 20, scale: 0.99 }}
                  animate={{ opacity: 1, x: 0, scale: 1 }}
                  exit={{ opacity: 0, x: 16, scale: 0.99 }}
                  transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
                  className={`${
                    isDark ? 'dark' : ''
                  } hidden lg:flex flex-col absolute top-3 right-3 h-fit max-h-[calc(100%-1.5rem)] z-[45] w-[360px] max-w-[calc(100%-1.5rem)] rounded-2xl ${
                    surface === 'slate'
                      ? 'bg-[#f8fafc]/98 dark:bg-[#181920]/98 backdrop-blur-2xl border border-slate-200/95 dark:border-white/15 shadow-[0_16px_40px_rgba(15,23,42,0.14),0_2px_8px_rgba(15,23,42,0.06)] dark:shadow-[0_20px_48px_rgba(0,0,0,0.62)]'
                      : 'bg-white/96 dark:bg-[#14151a]/96 backdrop-blur-2xl border border-slate-200/95 dark:border-white/15 shadow-[inset_0_1px_0_rgba(255,255,255,0.96),-12px_16px_42px_rgba(15,23,42,0.16)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.16),-16px_20px_48px_rgba(0,0,0,0.62)]'
                  } overflow-hidden`}
                >
                  <AnimatePresence mode="wait" initial={false}>
                    <motion.div
                      key={panelKey || 'empty'}
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      exit={{ opacity: 0 }}
                      transition={{ duration: 0.12 }}
                      className="flex flex-col flex-initial w-full min-w-0 max-h-full overflow-hidden"
                    >
                      {children}
                    </motion.div>
                  </AnimatePresence>
                </motion.aside>
              )}
            </AnimatePresence>
          </MotionConfig>,
          overlayTarget
        )}
      </>
    );
  }

  // MODE 3: Mobile / < 1024px swipe-to-dismiss Apple HIG bottom sheet
  if (!isMounted || typeof document === 'undefined') {
    return <span ref={anchorRef} className="hidden" aria-hidden="true" />;
  }
  const portalTarget = document.getElementById('tharo-bento-viewport') || document.body;

  return (
    <>
      <span ref={anchorRef} className="hidden" aria-hidden="true" />
      {createPortal(
        <MotionConfig reducedMotion="user">
          <AnimatePresence>
            {isOpen && (
              <motion.div
                key="broker-shared-mobile-sheet"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.16 }}
                onClick={onClose}
                className={`${
                  isDark ? 'dark' : ''
                } fixed inset-0 z-[100] lg:hidden bg-black/[0.08] flex items-end justify-center p-0`}
              >
                <motion.div
                  data-paged-form-root="true"
                  initial={{ y: '100%' }}
                  animate={{ y: 0 }}
                  exit={{ y: '100%' }}
                  transition={BROKER_INSPECTOR_SPRING}
                  drag="y"
                  dragControls={dragControls}
                  dragListener={false}
                  dragConstraints={{ top: 0, bottom: 0 }}
                  dragElastic={{ top: 0, bottom: 0.45 }}
                  onDragEnd={(_, info) => {
                    if (info.offset.y > 90 || info.velocity.y > 500) {
                      onClose();
                    }
                  }}
                  onClick={(e) => e.stopPropagation()}
                  className={`w-full h-fit max-h-[86dvh] flex flex-col rounded-t-[24px] rounded-b-none ${
                    surface === 'slate'
                      ? 'bg-[#f4f6fa]/97 dark:bg-[#14151a]/97'
                      : 'bg-white/96 dark:bg-[#14151a]/96'
                  } backdrop-blur-xl border-t border-x border-slate-200/90 dark:border-white/15 shadow-2xl overflow-hidden pb-[env(safe-area-inset-bottom)]`}
                >
                  <div
                    onPointerDown={(e) => dragControls.start(e)}
                    className="pt-2.5 pb-1 flex justify-center shrink-0 cursor-grab active:cursor-grabbing touch-none"
                    aria-hidden="true"
                  >
                    <div className="w-9 h-1 rounded-full bg-slate-300 dark:bg-white/25" />
                  </div>
                  <div className="flex flex-col flex-initial min-h-0 max-h-[calc(86dvh-1.75rem)] overflow-hidden">
                    {children}
                  </div>
                </motion.div>
              </motion.div>
            )}
          </AnimatePresence>
        </MotionConfig>,
        portalTarget
      )}
    </>
  );
};
