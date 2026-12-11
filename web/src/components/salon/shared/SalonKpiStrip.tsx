'use client';

import React from 'react';
import { AnimatePresence, motion, MotionConfig } from 'framer-motion';
import { ArrowUpRight } from 'lucide-react';
import bentoStyles from '@/components/widgets/SalonBento.module.css';
import { SALON_BENTO_STATUS_SURFACES } from './SalonStatusTheme';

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

const TONE_BADGE_SURFACE: Record<SalonKpiTone, string> = {
  neutral: SALON_BENTO_STATUS_SURFACES.slate,
  blue: SALON_BENTO_STATUS_SURFACES.cerulean,
  purple: SALON_BENTO_STATUS_SURFACES.lavender,
  pink: SALON_BENTO_STATUS_SURFACES.lavender,
  teal: SALON_BENTO_STATUS_SURFACES.teal,
  sky: SALON_BENTO_STATUS_SURFACES.cerulean,
  coral: SALON_BENTO_STATUS_SURFACES.cancelled,
  amber: SALON_BENTO_STATUS_SURFACES.pastelYellow,
  mint: SALON_BENTO_STATUS_SURFACES.mint,
  rose: SALON_BENTO_STATUS_SURFACES.cancelled,
  indigo: SALON_BENTO_STATUS_SURFACES.lavender,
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
  const badgeSurface = TONE_BADGE_SURFACE[badgeTone || tone];
  const surfaceClass = TONE_SURFACE[tone];

  const baseClass = `@container/kpi ${bentoStyles.salonBentoSurface} ${surfaceClass} px-2.5 py-2 @[230px]/kpi:px-3.5 @[230px]/kpi:py-2.5 rounded-[18px] border flex flex-col justify-between min-h-[82px] @[230px]/kpi:min-h-[88px] text-left min-w-0 ${isActive
    ? 'ring-1 ring-slate-900/18 dark:ring-white/25 border-slate-400/75 dark:border-white/25'
    : ''
    } ${onClick ? 'group cursor-pointer hover:-translate-y-[1px]' : ''} ${className}`;

  const content = (
    <div className="relative z-10 flex flex-col justify-between h-full min-w-0 gap-1">
      {/* Row 1: Editorial title + standardized translucent Bento status pill */}
      <div className="flex items-start justify-between gap-1.5 min-w-0">
        <span
          title={label}
          className={`text-[10.5px] @[220px]/kpi:text-[11px] @[260px]/kpi:text-[11.5px] font-medium leading-tight whitespace-normal break-words tracking-[-0.005em] ${labelClassName}`}
        >
          {label}
        </span>
        {badge ? (
          <span
            className={`shrink-0 inline-flex items-center px-1.5 @[240px]/kpi:px-2 py-[1px] rounded-md border text-[9.5px] @[240px]/kpi:text-[10px] font-semibold tabular-nums leading-4 whitespace-nowrap ${badgeSurface}`}
          >
            {badge}
          </span>
        ) : !hideIcon && icon ? (
          <span
            className={`shrink-0 flex items-center justify-center dark:opacity-80 ${iconContainerClassName || 'w-4 h-4'
              }`}
          >
            {icon}
          </span>
        ) : null}
      </div>

      {/* Row 2: Hero figure + optional right-side Dashboard-grade micro-visual */}
      <div className="flex items-end justify-between gap-1.5 min-w-0">
        <div className="min-w-0 flex-1">
          <div className={`text-[15px] @[210px]/kpi:text-[17px] @[255px]/kpi:text-[19px] @[300px]/kpi:text-[20px] font-bold tabular-nums leading-tight tracking-[-0.02em] whitespace-nowrap ${valueClassName}`}>
            {value}
          </div>
          {(subtext !== undefined && subtext !== null) || onClick ? (
            <div className="mt-0.5 flex items-start gap-1 min-w-0">
              <div className={`text-[9.5px] @[220px]/kpi:text-[10.5px] font-medium leading-snug whitespace-normal break-words ${subtextClassName}`}>
                {subtext}
              </div>
              {onClick && (
                <ArrowUpRight className="w-3 h-3 shrink-0 mt-0.5 text-slate-400 dark:text-zinc-500 opacity-0 group-hover:opacity-80 [@media(pointer:coarse)]:opacity-70 transition-opacity" />
              )}
            </div>
          ) : null}
        </div>
        {microVisual && (
          <div className="shrink-0 hidden @[170px]/kpi:flex items-end justify-end">{microVisual}</div>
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
