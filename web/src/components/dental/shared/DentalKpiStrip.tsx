'use client';

import React from 'react';
import { AnimatePresence, MotionConfig, motion } from 'framer-motion';
import { ArrowUpRight } from 'lucide-react';

interface DentalKpiStripProps {
  visible: boolean;
  children: React.ReactNode;
  className?: string;
  columns?: 4 | 5;
}

/**
 * Collapsible executive KPI bar placed cleanly above Dental OS subview split workspaces
 * so toggling Hide/Show Widgets in the Dental header never squeezes neighboring cards.
 */
export const DentalKpiStrip: React.FC<DentalKpiStripProps> = ({
  visible,
  children,
  className = '',
  columns = 4,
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
            key="dental-kpi-strip"
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
            className="shrink-0 overflow-hidden"
          >
            <div className={`pt-1 px-0.5 pb-3 lg:pb-3.5 ${gridClass} ${className}`}>{children}</div>
          </motion.div>
        )}
      </AnimatePresence>
    </MotionConfig>
  );
};

interface DentalKpiCardProps {
  label: string;
  value: React.ReactNode;
  subtext?: React.ReactNode;
  icon?: React.ReactNode;
  iconContainerClassName?: string;
  onClick?: () => void;
  isActive?: boolean;
  className?: string;
  labelClassName?: string;
  valueClassName?: string;
  subtextClassName?: string;
}

/**
 * Stationary compact KPI widget card matching Salon OS & Apple HIG widget density
 * across full desktop and split-inspector-constrained canvas widths.
 */
export const DentalKpiCard: React.FC<DentalKpiCardProps> = ({
  label,
  value,
  subtext,
  icon,
  iconContainerClassName = '',
  onClick,
  isActive = false,
  className = '',
  labelClassName = 'text-slate-500 dark:text-zinc-400',
  valueClassName = 'text-slate-900 dark:text-white',
  subtextClassName = 'text-slate-500 dark:text-zinc-400',
}) => {
  const baseClass = `p-2.5 @[680px]:p-3 @[960px]:p-3.5 rounded-2xl border shadow-2xs flex flex-col justify-between min-h-[68px] @[680px]:min-h-[76px] text-left transition-all duration-150 min-w-0 ${
    isActive
      ? 'bg-slate-900/[0.035] dark:bg-white/[0.07] border-slate-300/95 dark:border-white/22 shadow-xs'
      : 'bg-white dark:bg-[#1C1C22] border-slate-200/80 dark:border-white/[0.08]'
  } ${onClick ? 'group cursor-pointer hover:-translate-y-[1px] hover:border-slate-300 dark:hover:border-white/20 hover:shadow-xs' : ''} ${className}`;

  const content = (
    <>
      <div className="flex items-center justify-between gap-1.5 @[680px]:gap-2 min-w-0">
        <span
          title={label}
          className={`text-[11px] @[680px]:text-[11.5px] font-medium truncate ${labelClassName}`}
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
            <div
              className={`text-[10px] @[680px]:text-[10.5px] font-medium truncate ${subtextClassName}`}
            >
              {subtext}
            </div>
            {onClick && (
              <ArrowUpRight className="w-3 h-3 shrink-0 text-slate-400 dark:text-zinc-500 opacity-0 group-hover:opacity-75 transition-opacity" />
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
