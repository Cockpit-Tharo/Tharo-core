'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, MotionConfig, motion } from 'framer-motion';
import { Eye, EyeOff, MoreHorizontal } from 'lucide-react';
import { WeddingAnchoredPopover } from '../shell/WeddingAnchoredPopover';
import {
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

const HEADER_WIDGET_AURA_SPECS: Record<
  WeddingHeaderWidgetSectionKey,
  {
    lightBg: string;
    lightBorder: string;
    lightTrack: string;
    lightDots: string[];
    darkBg: string;
    darkDots: string[];
  }
> = {
  // households: Subtle Centered Focal Glow · Light Whisper Orange / Dark Whisper Emerald
  households: {
    lightBg: 'radial-gradient(ellipse 68% 95% at 50% 50%, #FFE8D6 0%, #FFF7F0 52%, #FFFFFF 100%)',
    lightBorder: '1px solid rgba(194, 65, 12, 0.09)',
    lightTrack: 'rgba(194, 65, 12, 0.10)',
    lightDots: ['#C2410C', '#EA580C', '#FB923C'],
    darkBg:
      'radial-gradient(ellipse 68% 95% at 50% 50%, rgba(52, 211, 153, 0.11) 0%, rgba(5, 150, 105, 0.05) 52%, #14151A 100%)',
    darkDots: ['#A7F3D0', '#34D399', '#10B981'],
  },
  // rooms: Subtle Centered Focal Glow · Light Whisper Red-Coral / Dark Whisper Cobalt Blue
  rooms: {
    lightBg: 'radial-gradient(ellipse 68% 95% at 50% 50%, #FFE6E3 0%, #FFF6F5 52%, #FFFFFF 100%)',
    lightBorder: '1px solid rgba(185, 28, 28, 0.09)',
    lightTrack: 'rgba(185, 28, 28, 0.10)',
    lightDots: ['#B91C1C', '#EF4444', '#FB7185'],
    darkBg:
      'radial-gradient(ellipse 68% 95% at 50% 50%, rgba(96, 165, 250, 0.11) 0%, rgba(29, 78, 216, 0.05) 52%, #14151A 100%)',
    darkDots: ['#BFDBFE', '#60A5FA', '#3B82F6'],
  },
  // pickups: Subtle Centered Focal Glow · Light Whisper Yellow-Gold / Dark Whisper Sky Cyan
  pickups: {
    lightBg: 'radial-gradient(ellipse 68% 95% at 50% 50%, #FEF6C3 0%, #FEFCE8 52%, #FFFFFF 100%)',
    lightBorder: '1px solid rgba(161, 98, 7, 0.10)',
    lightTrack: 'rgba(161, 98, 7, 0.10)',
    lightDots: ['#A16207', '#CA8A04', '#EAB308'],
    darkBg:
      'radial-gradient(ellipse 68% 95% at 50% 50%, rgba(56, 189, 248, 0.11) 0%, rgba(14, 116, 144, 0.05) 52%, #14151A 100%)',
    darkDots: ['#BAE6FD', '#38BDF8', '#0EA5E9'],
  },
  // contacts: Subtle Centered Focal Glow · Light Whisper Amber / Dark Whisper Indigo
  contacts: {
    lightBg: 'radial-gradient(ellipse 68% 95% at 50% 50%, #FEF0C7 0%, #FFFCF2 52%, #FFFFFF 100%)',
    lightBorder: '1px solid rgba(180, 83, 9, 0.10)',
    lightTrack: 'rgba(180, 83, 9, 0.10)',
    lightDots: ['#B45309', '#D97706', '#F59E0B'],
    darkBg:
      'radial-gradient(ellipse 68% 95% at 50% 50%, rgba(129, 140, 248, 0.12) 0%, rgba(55, 48, 163, 0.05) 52%, #14151A 100%)',
    darkDots: ['#DDD6FE', '#818CF8', '#6366F1'],
  },
};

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
  const [isDarkMode, setIsDarkMode] = useState<boolean>(false);

  useEffect(() => {
    if (typeof document === 'undefined') return;
    const sync = () => setIsDarkMode(document.documentElement.classList.contains('dark'));
    sync();
    const observer = new MutationObserver(sync);
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
    return () => observer.disconnect();
  }, []);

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
  const spec = HEADER_WIDGET_AURA_SPECS[sectionKey] || HEADER_WIDGET_AURA_SPECS.households;
  const paletteSwatches = isDarkMode ? spec.darkDots : spec.lightDots;
  const trackColor = isDarkMode ? 'rgba(255, 255, 255, 0.10)' : spec.lightTrack;
  const chipIdleCls = isDarkMode
    ? 'bg-white/[0.06] hover:bg-white/[0.11] border border-white/[0.08] text-slate-100'
    : 'bg-white/75 hover:bg-white/95 border border-slate-900/[0.08] text-slate-800';
  const chipActiveCls = isDarkMode
    ? 'bg-white text-[#0F172A] border border-white'
    : 'bg-[#0F172A] text-white border border-[#0F172A]';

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
            style={{
              backgroundColor: isDarkMode ? '#14151A' : '#FFFFFF',
              backgroundImage: isDarkMode ? spec.darkBg : spec.lightBg,
              border: isDarkMode ? '1px solid rgba(255, 255, 255, 0.08)' : spec.lightBorder,
              backdropFilter: 'none',
              WebkitBackdropFilter: 'none',
            }}
            className="group/hdrwidget relative overflow-visible rounded-2xl shadow-[0_1px_3px_rgba(15,23,42,0.05)] dark:shadow-none px-3.5 py-2 min-w-[272px] sm:min-w-[310px] max-w-full"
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
              className={`tahoe-touch-target absolute -top-2 -right-2 z-20 w-6 h-6 rounded-full border flex items-center justify-center transition-opacity duration-150 cursor-pointer focus:outline-none focus-visible:ring-2 ${
                isDarkMode
                  ? menuOpen
                    ? 'opacity-100 bg-white border-white text-[#0F172A] shadow-xs focus-visible:ring-white/60'
                    : 'opacity-80 group-hover/hdrwidget:opacity-100 focus-visible:opacity-100 [@media(pointer:coarse)]:opacity-100 bg-[#1c1c22] border-white/[0.10] text-white/80 hover:text-white shadow-xs focus-visible:ring-white/60'
                  : menuOpen
                    ? 'opacity-100 bg-[#0F172A] border-[#0F172A] text-white shadow-xs focus-visible:ring-slate-900/40'
                    : 'opacity-80 group-hover/hdrwidget:opacity-100 focus-visible:opacity-100 [@media(pointer:coarse)]:opacity-100 bg-white border-slate-900/[0.10] text-slate-600 hover:text-[#0F172A] shadow-xs focus-visible:ring-slate-900/40'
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
                    className={`inline-flex items-baseline gap-1.5 min-w-0 text-left rounded-lg px-1 -mx-1 py-0.5 transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 ${
                      isDarkMode
                        ? 'hover:bg-white/[0.08] focus-visible:ring-white/40'
                        : 'hover:bg-slate-900/[0.04] focus-visible:ring-slate-900/25'
                    }`}
                  >
                    <span
                      className={`text-[16px] font-semibold tabular-nums leading-none tracking-[-0.02em] ${
                        isDarkMode ? 'text-[#F8FAFC]' : 'text-[#0F172A]'
                      }`}
                    >
                      {total}
                    </span>
                    <span
                      className={`text-[12px] font-semibold whitespace-nowrap ${
                        isDarkMode ? 'text-[#F8FAFC]' : 'text-[#0F172A]'
                      }`}
                    >
                      {title}
                    </span>
                    {subtitle && (
                      <span
                        className={`text-[11px] font-medium tabular-nums whitespace-nowrap ${
                          isDarkMode ? 'text-[#94A3B8]' : 'text-[#475569]'
                        }`}
                      >
                        · {subtitle}
                      </span>
                    )}
                  </button>
                ) : (
                  <div className="inline-flex items-baseline gap-1.5 min-w-0 py-0.5">
                    <span
                      className={`text-[16px] font-semibold tabular-nums leading-none tracking-[-0.02em] ${
                        isDarkMode ? 'text-[#F8FAFC]' : 'text-[#0F172A]'
                      }`}
                    >
                      {total}
                    </span>
                    <span
                      className={`text-[12px] font-semibold whitespace-nowrap ${
                        isDarkMode ? 'text-[#F8FAFC]' : 'text-[#0F172A]'
                      }`}
                    >
                      {title}
                    </span>
                    {subtitle && (
                      <span
                        className={`text-[11px] font-medium tabular-nums whitespace-nowrap ${
                          isDarkMode ? 'text-[#94A3B8]' : 'text-[#475569]'
                        }`}
                      >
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
                          className={`h-6 px-2 rounded-[7px] text-[11px] font-semibold inline-flex items-center gap-1 tabular-nums whitespace-nowrap transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 ${
                            act.isActive ? chipActiveCls : chipIdleCls
                          } ${isDarkMode ? 'focus-visible:ring-white/40' : 'focus-visible:ring-slate-900/25'}`}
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
                className="flex h-[5px] w-full rounded-[4px] overflow-hidden gap-[2px]"
                style={{ backgroundColor: trackColor }}
                role="group"
                aria-label={`${title} breakdown bar`}
              >
                {safeTotal === 0 ? (
                  <div className="h-full w-full" style={{ backgroundColor: trackColor }} />
                ) : (
                  segments.map((seg, idx) => {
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
                        style={{
                          width: `${widthPct}%`,
                          backgroundColor: paletteSwatches[idx % paletteSwatches.length],
                        }}
                        className={`h-full transition-[opacity,filter] duration-200 ease-out motion-reduce:transition-none cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-slate-900/40 dark:focus-visible:ring-white/60 hover:brightness-105 ${
                          seg.isActive ? 'opacity-100' : 'opacity-90 hover:opacity-100'
                        }`}
                      />
                    );
                  })
                )}
              </div>

              {/* Row 3: Full-Word Clickable Filter Pills */}
              <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                {segments.map((seg, idx) => {
                  const pct = clampPct(seg.count, safeTotal);
                  const dotHex = paletteSwatches[idx % paletteSwatches.length];
                  return (
                    <button
                      key={`${seg.id}-pill`}
                      type="button"
                      onClick={seg.onSelect}
                      aria-label={`Filter by ${seg.label}: ${seg.count}`}
                      aria-pressed={Boolean(seg.isActive)}
                      title={`${seg.label}: ${seg.count} (${pct}%)`}
                      className={`tahoe-touch-target min-h-[26px] sm:min-h-[22px] px-2 rounded-[7px] inline-flex items-center gap-1.5 text-[11px] font-medium tabular-nums whitespace-nowrap transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 ${
                        seg.isActive ? chipActiveCls : chipIdleCls
                      } ${isDarkMode ? 'focus-visible:ring-white/40' : 'focus-visible:ring-slate-900/25'}`}
                    >
                      <span
                        className="w-1.5 h-1.5 rounded-[2px] shrink-0"
                        style={{
                          backgroundColor: seg.isActive
                            ? isDarkMode
                              ? '#0F172A'
                              : '#FFFFFF'
                            : dotHex,
                        }}
                        aria-hidden="true"
                      />
                      <span>{seg.label}</span>
                      <span
                        className={`font-bold ${
                          seg.isActive
                            ? isDarkMode
                              ? 'text-[#0F172A]'
                              : 'text-white'
                            : isDarkMode
                              ? 'text-[#F8FAFC]'
                              : 'text-[#0F172A]'
                        }`}
                      >
                        {seg.count}
                      </span>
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
            style={{
              backgroundColor: isDarkMode ? '#14151A' : '#FFFFFF',
              backgroundImage: isDarkMode ? spec.darkBg : spec.lightBg,
              border: isDarkMode ? '1px solid rgba(255, 255, 255, 0.08)' : spec.lightBorder,
            }}
            className={`tahoe-touch-target h-8 px-3 rounded-xl text-[12px] font-semibold inline-flex items-center gap-1.5 shadow-[0_1px_3px_rgba(15,23,42,0.05)] transition-opacity hover:opacity-90 cursor-pointer whitespace-nowrap focus:outline-none focus-visible:ring-2 ${
              isDarkMode ? 'text-[#F8FAFC] focus-visible:ring-white/40' : 'text-[#0F172A] focus-visible:ring-slate-900/25'
            }`}
          >
            <Eye className="w-3.5 h-3.5 shrink-0" />
            <span>Show Widget</span>
          </motion.button>
        )}
      </AnimatePresence>
    </MotionConfig>
  );

  return portalTarget ? createPortal(widgetContent, portalTarget) : widgetContent;
};
