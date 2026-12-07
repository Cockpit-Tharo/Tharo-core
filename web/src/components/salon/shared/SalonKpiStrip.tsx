'use client';

import React from 'react';
import { AnimatePresence, motion, MotionConfig } from 'framer-motion';
import { ArrowUpRight } from 'lucide-react';
import bentoStyles from '@/components/widgets/SalonBento.module.css';

export type SalonKpiTone =
  | 'blue'
  | 'purple'
  | 'pink'
  | 'teal'
  | 'sky'
  | 'coral'
  | 'amber'
  | 'mint'
  | 'rose'
  | 'indigo'
  | 'neutral';

interface SalonKpiStripProps {
  visible: boolean;
  columns?: 4 | 5;
  className?: string;
  children: React.ReactNode;
}

/**
 * Shared stationary, collapsible 60fps Bento KPI strip rendered full-width above the lower workspace
 * across all operational Salon views (Dashboard remains independent).
 */
export const SalonKpiStrip: React.FC<SalonKpiStripProps> = ({
  visible,
  columns = 4,
  className = '',
  children,
}) => {
  const gridClass =
    columns === 5
      ? 'grid gap-2 @[640px]:gap-2.5 grid-cols-1 min-[320px]:grid-cols-2 @[480px]:grid-cols-3 @[760px]:grid-cols-5'
      : 'grid gap-2 @[640px]:gap-3 grid-cols-1 min-[320px]:grid-cols-2 @[580px]:grid-cols-4';

  return (
    <MotionConfig reducedMotion="user">
      <AnimatePresence initial={false}>
        {visible && (
          <motion.div
            key="salon-kpi-strip"
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
            className="shrink-0 overflow-hidden"
          >
            <div className={`pt-0.5 px-0.5 pb-3 ${gridClass} ${className}`}>{children}</div>
          </motion.div>
        )}
      </AnimatePresence>
    </MotionConfig>
  );
};

interface SalonKpiCardProps {
  label: string;
  value: React.ReactNode;
  subtext?: React.ReactNode;
  /** @deprecated Kept for backwards compatibility; Salon Bento KPI cards omit decorative icon badges. */
  icon?: React.ReactNode;
  iconContainerClassName?: string;
  hideIcon?: boolean;
  tone?: SalonKpiTone;
  badge?: React.ReactNode;
  badgeTone?: SalonKpiTone;
  tooltip?: string;
  microVisual?: React.ReactNode;
  bottomVisual?: React.ReactNode;
  onClick?: () => void;
  isActive?: boolean;
  className?: string;
  labelClassName?: string;
  valueClassName?: string;
  subtextClassName?: string;
}

const TONE_SURFACE: Record<SalonKpiTone, string> = {
  neutral: bentoStyles.kpiToneNeutral,
  blue: bentoStyles.kpiToneBlue,
  purple: bentoStyles.kpiTonePurple,
  pink: bentoStyles.kpiTonePink,
  teal: bentoStyles.kpiToneTeal,
  sky: bentoStyles.kpiToneSky,
  coral: bentoStyles.kpiToneCoral,
  amber: bentoStyles.kpiToneAmber,
  mint: bentoStyles.kpiToneTeal,
  rose: bentoStyles.kpiToneCoral,
  indigo: bentoStyles.kpiTonePurple,
};

const TONE_DOT_COLOR: Record<SalonKpiTone, string> = {
  neutral: '#94A3B8',
  blue: '#2563EB',
  purple: '#7C3AED',
  pink: '#DB2777',
  teal: '#0D9488',
  sky: '#0284C7',
  coral: '#E11D48',
  amber: '#D97706',
  mint: '#0D9488',
  rose: '#E11D48',
  indigo: '#7C3AED',
};

/**
 * Compact 60fps Bento Micro-Visual KPI card with Domain Colour Parity,
 * calm neutral monochrome pills (subtle 5px domain dot — zero clashing neon pills),
 * crisp tabular typography, micro-chart slot, and instant hover telemetry.
 */
export const SalonKpiCard: React.FC<SalonKpiCardProps> = ({
  label,
  value,
  subtext,
  icon,
  iconContainerClassName = '',
  hideIcon = true,
  tone = 'neutral',
  badge,
  badgeTone,
  tooltip,
  microVisual,
  bottomVisual,
  onClick,
  isActive = false,
  className = '',
  labelClassName = 'text-slate-600 dark:text-zinc-300',
  valueClassName = 'text-slate-950 dark:text-white',
  subtextClassName = 'text-slate-500 dark:text-zinc-400',
}) => {
  const effectiveDotColor = TONE_DOT_COLOR[badgeTone || tone];
  const surfaceClass = TONE_SURFACE[tone];

  const baseClass = `${bentoStyles.salonBentoSurface} ${surfaceClass} px-3 py-2.5 @[680px]:px-3.5 @[680px]:py-2.5 rounded-[18px] border flex flex-col justify-between min-h-[82px] @[680px]:min-h-[88px] text-left min-w-0 ${
    isActive
      ? 'ring-1 ring-slate-900/18 dark:ring-white/25 border-slate-400/75 dark:border-white/25'
      : ''
  } ${onClick ? 'group cursor-pointer hover:-translate-y-[1px]' : ''} ${className}`;

  const content = (
    <div className="relative z-10 flex flex-col justify-between h-full min-w-0 gap-1">
      {/* Row 1: Editorial title + calm neutral monochrome pill with subtle 5px domain dot */}
      <div className="flex items-center justify-between gap-1.5 min-w-0">
        <span
          title={label}
          className={`text-[11px] @[680px]:text-[11.5px] font-medium truncate tracking-[-0.005em] ${labelClassName}`}
        >
          {label}
        </span>
        {badge ? (
          <span className="shrink-0 inline-flex items-center gap-1 px-2 py-[1.5px] rounded-full text-[9.5px] font-semibold tabular-nums leading-4 whitespace-nowrap bg-slate-900/[0.055] dark:bg-white/[0.08] text-slate-700 dark:text-zinc-200">
            <span
              className="w-[5px] h-[5px] rounded-full shrink-0"
              style={{ backgroundColor: effectiveDotColor }}
            />
            <span>{badge}</span>
          </span>
        ) : !hideIcon && icon ? (
          <span
            className={`shrink-0 flex items-center justify-center dark:opacity-80 ${
              iconContainerClassName || 'w-4 h-4'
            }`}
          >
            {icon}
          </span>
        ) : null}
      </div>

      {/* Row 2: Hero figure + optional right-side Dashboard-grade micro-visual */}
      <div className="flex items-end justify-between gap-2 min-w-0">
        <div className="min-w-0 flex-1">
          <div className={`text-[17px] @[680px]:text-[19px] @[960px]:text-[20px] font-bold tabular-nums leading-tight tracking-[-0.02em] truncate ${valueClassName}`}>
            {value}
          </div>
          {(subtext !== undefined && subtext !== null) || onClick ? (
            <div className="mt-0.5 flex items-center gap-1 min-w-0">
              <div className={`text-[10px] @[680px]:text-[10.5px] font-medium truncate ${subtextClassName}`}>
                {subtext}
              </div>
              {onClick && (
                <ArrowUpRight className="w-3 h-3 shrink-0 text-slate-400 dark:text-zinc-500 opacity-0 group-hover:opacity-80 [@media(pointer:coarse)]:opacity-70 transition-opacity" />
              )}
            </div>
          ) : null}
        </div>
        {microVisual && (
          <div className="shrink-0 flex items-end justify-end">{microVisual}</div>
        )}
      </div>

      {bottomVisual && <div className="mt-1 w-full">{bottomVisual}</div>}
    </div>
  );

  const tooltipProps = tooltip
    ? { 'data-tahoe-tooltip': tooltip, title: tooltip }
    : {};

  if (onClick) {
    return (
      <button type="button" onClick={onClick} className={baseClass} {...tooltipProps}>
        {content}
      </button>
    );
  }

  return (
    <div className={baseClass} {...tooltipProps}>
      {content}
    </div>
  );
};
