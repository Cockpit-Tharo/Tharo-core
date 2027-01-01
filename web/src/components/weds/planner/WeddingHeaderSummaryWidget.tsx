'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, MotionConfig, motion } from 'framer-motion';
import { Eye, EyeOff, MoreHorizontal } from 'lucide-react';
import { WeddingAnchoredPopover } from '../shell/WeddingAnchoredPopover';
import {
  WEDDING_KPI_TONE_ACTIVE_CHIP,
  WEDDING_KPI_TONE_DOT,
  WEDDING_KPI_TONE_FILL,
  clampPct,
  type WeddingKpiTone,
} from './WeddingKpiVisuals';

export type WeddingHeaderWidgetSectionKey = 'households' | 'rooms' | 'pickups' | 'contacts';

export const WEDDING_HEADER_WIDGET_VISIBILITY_EVENT = 'tharo:wedding-header-widget-visibility';

export interface WeddingHeaderSegment {
  id: string;
  label: string;
  count: number;
  tone: WeddingKpiTone;
  isActive?: boolean;
  onSelect: () => void;
}

export interface WeddingHeaderSecondaryAction {
  id?: string;
  label: string;
  count?: number;
  isActive?: boolean;
  tone?: 'amber' | 'teal';
  onClick: () => void;
}

export interface WeddingHeaderSummaryWidgetProps {
  sectionKey: WeddingHeaderWidgetSectionKey;
  /** Header slot DOM container; when `null` waits for mount, when `undefined` renders inline */
  portalTarget?: HTMLDivElement | null;
  title: string;
  total: number;
  subtitle?: string;
  isAllActive?: boolean;
  onResetFilter?: () => void;
  segments: WeddingHeaderSegment[];
  secondaryAction?: WeddingHeaderSecondaryAction;
  secondaryActions?: WeddingHeaderSecondaryAction[];
}

function getStorageKey(sectionKey: WeddingHeaderWidgetSectionKey): string {
  return `tharo_wedding_header_widget_visible_${sectionKey}`;
}

export const WeddingHeaderSummaryWidget: React.FC<WeddingHeaderSummaryWidgetProps> = ({
  sectionKey,
  portalTarget,
  title,
  total,
  subtitle,
  isAllActive = true,
  onResetFilter,
  segments,
  secondaryAction,
  secondaryActions,
}) => {
  const [isVisible, setIsVisible] = useState<boolean>(true);
  const [hydrated, setHydrated] = useState<boolean>(false);
  const [menuOpen, setMenuOpen] = useState<boolean>(false);
  const [menuAnchorEl, setMenuAnchorEl] = useState<HTMLButtonElement | null>(null);

  useEffect(() => {
    setMenuOpen(false);
    let initialVisible = true;
    try {
      const saved = window.localStorage.getItem(getStorageKey(sectionKey));
      initialVisible = saved !== 'false';
    } catch {
      initialVisible = true;
    }
    setIsVisible(initialVisible);
    setHydrated(true);
    try {
      window.dispatchEvent(
        new CustomEvent(WEDDING_HEADER_WIDGET_VISIBILITY_EVENT, {
          detail: { sectionKey, visible: initialVisible },
        })
      );
    } catch {}
  }, [sectionKey]);

  const setVisibility = useCallback(
    (next: boolean) => {
      setMenuOpen(false);
      setIsVisible(next);
      try {
        window.localStorage.setItem(getStorageKey(sectionKey), String(next));
      } catch {
        // Ignore storage restrictions
      }
      try {
        window.dispatchEvent(
          new CustomEvent(WEDDING_HEADER_WIDGET_VISIBILITY_EVENT, {
            detail: { sectionKey, visible: next },
          })
        );
      } catch {}
    },
    [sectionKey]
  );

  // If parent expects a header portal target that is not attached yet, wait cleanly without flicker
  if (portalTarget === null || !hydrated) return null;

  const safeTotal = total > 0 && Number.isFinite(total) ? total : 0;

  const widgetContent = (
    <MotionConfig reducedMotion="user">
      <AnimatePresence mode="wait" initial={false}>
        {isVisible ? (
          <motion.div
            key={`header-widget-${sectionKey}`}
            initial={{ opacity: 0, scale: 0.96, y: -3 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: -3 }}
            transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
            data-testid={`header-summary-widget-${sectionKey}`}
            className="group/hdrwidget relative overflow-visible rounded-2xl bg-white dark:bg-[#14151a] border border-slate-200/85 dark:border-white/[0.11] shadow-[0_1px_3px_rgba(15,23,42,0.04)] dark:shadow-none px-3.5 py-2 min-w-[272px] sm:min-w-[310px] max-w-full"
          >
            {/* Stationary Apple-style Corner Three-Dots Menu Trigger */}
            <button
              ref={setMenuAnchorEl}
              type="button"
              onClick={() => setMenuOpen((prev) => !prev)}
              aria-label="Widget options"
              aria-haspopup="menu"
              aria-expanded={menuOpen}
              data-testid={`header-widget-menu-btn-${sectionKey}`}
              className={`tahoe-touch-target absolute -top-2 -right-2 z-20 w-6 h-6 rounded-full border flex items-center justify-center transition-opacity duration-150 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-500/60 ${
                menuOpen
                  ? 'opacity-100 bg-slate-900 border-slate-900 text-white dark:bg-white dark:border-white dark:text-slate-900 shadow-xs'
                  : 'opacity-75 group-hover/hdrwidget:opacity-100 focus-visible:opacity-100 [@media(pointer:coarse)]:opacity-100 bg-white dark:bg-[#1c1c22] border-slate-200/90 dark:border-white/[0.14] text-slate-500 dark:text-zinc-300 hover:text-slate-900 dark:hover:text-white shadow-xs'
              }`}
            >
              <MoreHorizontal className="w-3.5 h-3.5" />
            </button>

            <WeddingAnchoredPopover
              open={menuOpen}
              onClose={() => setMenuOpen(false)}
              anchorEl={menuAnchorEl}
              preferredPlacement="bottom-end"
              width={156}
              mobileMode="popover"
              showArrow={false}
              zIndex={260}
              ariaLabel="Widget options"
              role="menu"
            >
              <div className="p-1.5">
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => setVisibility(false)}
                  data-testid={`header-widget-hide-btn-${sectionKey}`}
                  className="tahoe-touch-target w-full min-h-[36px] sm:min-h-0 sm:h-8 px-2.5 rounded-xl flex items-center gap-2 text-xs font-medium text-slate-800 dark:text-zinc-100 hover:bg-slate-900/[0.06] dark:hover:bg-white/[0.08] transition-colors cursor-pointer text-left"
                >
                  <EyeOff className="w-3.5 h-3.5 text-slate-500 dark:text-zinc-400 shrink-0" />
                  <span>Hide Widget</span>
                </button>
              </div>
            </WeddingAnchoredPopover>

            <div className="space-y-1.5 min-w-0">
              {/* Row 1: Primary Headline Count + Section Title + Subtitle + Secondary Action Chip */}
              <div className="flex flex-wrap items-center justify-between gap-2 min-w-0 pr-3">
                {onResetFilter ? (
                  <button
                    type="button"
                    onClick={onResetFilter}
                    aria-pressed={isAllActive}
                    title={`Show all ${title.toLowerCase()} (${total})`}
                    className="inline-flex items-baseline gap-1.5 min-w-0 text-left rounded-lg px-1 -mx-1 py-0.5 hover:bg-slate-900/[0.04] dark:hover:bg-white/[0.06] transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-500/50"
                  >
                    <span className="text-[16px] font-bold tabular-nums leading-none tracking-[-0.02em] text-slate-950 dark:text-white">
                      {total}
                    </span>
                    <span className="text-[12px] font-semibold text-slate-700 dark:text-zinc-200 whitespace-nowrap">
                      {title}
                    </span>
                    {subtitle && (
                      <span className="text-[11px] font-medium text-slate-500 dark:text-zinc-400 tabular-nums whitespace-nowrap">
                        · {subtitle}
                      </span>
                    )}
                  </button>
                ) : (
                  <div className="inline-flex items-baseline gap-1.5 min-w-0 py-0.5">
                    <span className="text-[16px] font-bold tabular-nums leading-none tracking-[-0.02em] text-slate-950 dark:text-white">
                      {total}
                    </span>
                    <span className="text-[12px] font-semibold text-slate-700 dark:text-zinc-200 whitespace-nowrap">
                      {title}
                    </span>
                    {subtitle && (
                      <span className="text-[11px] font-medium text-slate-500 dark:text-zinc-400 tabular-nums whitespace-nowrap">
                        · {subtitle}
                      </span>
                    )}
                  </div>
                )}

                {(() => {
                  const actions =
                    secondaryActions && secondaryActions.length > 0
                      ? secondaryActions
                      : secondaryAction
                      ? [secondaryAction]
                      : [];
                  if (actions.length === 0) return null;
                  return (
                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      {actions.map((act, idx) => (
                        <button
                          key={act.id || `${act.label}-${idx}`}
                          type="button"
                          onClick={act.onClick}
                          aria-pressed={act.isActive}
                          className={`h-6 px-2 rounded-full text-[11px] font-semibold inline-flex items-center gap-1 tabular-nums whitespace-nowrap transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-500/50 ${
                            act.isActive
                              ? 'bg-teal-600 text-white'
                              : act.tone === 'amber'
                              ? 'bg-amber-500/14 text-amber-900 dark:text-amber-200 hover:bg-amber-500/22'
                              : 'bg-teal-600/12 text-teal-800 dark:text-teal-200 hover:bg-teal-600/20'
                          }`}
                        >
                          <span>{act.label}</span>
                          {typeof act.count === 'number' && (
                            <span className="font-bold">{act.count}</span>
                          )}
                        </button>
                      ))}
                    </div>
                  );
                })()}
              </div>

              {/* Row 2: Proportional Clickable Segmented Bar */}
              <div
                className="flex h-[5px] w-full rounded-full overflow-hidden bg-slate-200/85 dark:bg-white/[0.08] gap-[1.5px]"
                role="group"
                aria-label={`${title} breakdown bar`}
              >
                {safeTotal === 0 ? (
                  <div className="h-full w-full bg-slate-200/60 dark:bg-white/[0.06]" />
                ) : (
                  segments.map((seg) => {
                    if (seg.count <= 0) return null;
                    const widthPct = Math.max(3, Math.min(100, (seg.count / safeTotal) * 100));
                    const labelPct = clampPct(seg.count, safeTotal);
                    return (
                      <button
                        key={seg.id}
                        type="button"
                        onClick={seg.onSelect}
                        aria-label={`${seg.label}: ${seg.count} (${labelPct}%)`}
                        aria-pressed={Boolean(seg.isActive)}
                        title={`${seg.label}: ${seg.count} (${labelPct}%)`}
                        data-tahoe-tooltip={`${seg.label}: ${seg.count} (${labelPct}%)`}
                        style={{ width: `${widthPct}%` }}
                        className={`h-full transition-[opacity,filter] duration-200 ease-out motion-reduce:transition-none cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-slate-900/50 dark:focus-visible:ring-white/60 hover:brightness-110 ${
                          WEDDING_KPI_TONE_FILL[seg.tone]
                        } ${seg.isActive ? 'opacity-100' : 'opacity-85 hover:opacity-100'}`}
                      />
                    );
                  })
                )}
              </div>

              {/* Row 3: Full-Word Clickable Filter Pills */}
              <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                {segments.map((seg) => {
                  const pct = clampPct(seg.count, safeTotal);
                  return (
                    <button
                      key={`${seg.id}-pill`}
                      type="button"
                      onClick={seg.onSelect}
                      aria-label={`Filter by ${seg.label}: ${seg.count}`}
                      aria-pressed={Boolean(seg.isActive)}
                      title={`${seg.label}: ${seg.count} (${pct}%)`}
                      className={`tahoe-touch-target min-h-[26px] sm:min-h-[22px] px-2 rounded-lg inline-flex items-center gap-1.5 text-[11px] font-medium tabular-nums whitespace-nowrap transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-500/50 ${
                        seg.isActive
                          ? WEDDING_KPI_TONE_ACTIVE_CHIP[seg.tone]
                          : 'text-slate-700 dark:text-zinc-300 bg-slate-900/[0.035] dark:bg-white/[0.045] hover:bg-slate-900/[0.075] dark:hover:bg-white/[0.09]'
                      }`}
                    >
                      <span
                        className={`w-1.5 h-1.5 rounded-full shrink-0 ${WEDDING_KPI_TONE_DOT[seg.tone]}`}
                        aria-hidden="true"
                      />
                      <span>{seg.label}</span>
                      <span className="font-bold text-slate-950 dark:text-white">{seg.count}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </motion.div>
        ) : (
          <motion.button
            key={`header-show-widget-${sectionKey}`}
            type="button"
            initial={{ opacity: 0, scale: 0.96, y: -2 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: -2 }}
            transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
            onClick={() => setVisibility(true)}
            data-testid={`header-widget-show-btn-${sectionKey}`}
            className="tahoe-touch-target h-8 px-3 rounded-xl bg-white dark:bg-[#17181b] border border-slate-200/85 dark:border-white/[0.12] hover:bg-slate-50 dark:hover:bg-[#1f2026] text-[12px] font-semibold text-slate-700 dark:text-zinc-200 inline-flex items-center gap-1.5 shadow-2xs transition-colors cursor-pointer whitespace-nowrap focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-500/60"
          >
            <Eye className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400 shrink-0" />
            <span>Show Widget</span>
          </motion.button>
        )}
      </AnimatePresence>
    </MotionConfig>
  );

  return portalTarget ? createPortal(widgetContent, portalTarget) : widgetContent;
};
