'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

export interface WeddingScrollRailSection {
  id: string;
  indexLabel: string;
  title: string;
  shortLabel?: string;
  tier?: 'major' | 'standard';
}

interface WeddingSectionScrollRailProps {
  sections: WeddingScrollRailSection[];
  scrollContainerRef: React.RefObject<HTMLElement | null>;
  /** Highlighted / editor-synced section override (e.g. clicked inside iPhone preview) */
  externalActiveId?: string | null;
  onJumpToSection?: (sectionId: string) => void;
  className?: string;
}

function getRelativeOffsetTop(el: HTMLElement, container: HTMLElement): number {
  let top = 0;
  let cur: HTMLElement | null = el;
  while (cur && cur !== container) {
    top += cur.offsetTop;
    cur = cur.offsetParent as HTMLElement | null;
  }
  if (cur !== container) {
    const elRect = el.getBoundingClientRect();
    const containerRect = container.getBoundingClientRect();
    return elRect.top - containerRect.top + container.scrollTop;
  }
  return top;
}

/**
 * Antigravity-inspired ultra-slim (~20px) vertical section scrubber rail for long Wedding forms:
 * - Minimal dot/dash landmarks keep zero visual noise or horizontal squeeze
 * - Live scroll-spy tracks reading position smoothly; respects `prefers-reduced-motion`
 * - Hover / keyboard focus shows a single portaled Tahoe frosted label (`03 · Couple & Families`)
 * - Click or vertical drag-scrub jumps straight to any section; renders horizontal pills on `< md` touch screens
 */
export const WeddingSectionScrollRail: React.FC<WeddingSectionScrollRailProps> = ({
  sections,
  scrollContainerRef,
  externalActiveId,
  onJumpToSection,
  className = '',
}) => {
  const [activeId, setActiveId] = useState<string>(() => sections[0]?.id || '');
  const [hoveredItem, setHoveredItem] = useState<{
    section: WeddingScrollRailSection;
    top: number;
    left: number;
    isDark: boolean;
  } | null>(null);
  const [isScrubbing, setIsScrubbing] = useState(false);
  const railRef = useRef<HTMLElement | null>(null);
  const listRef = useRef<HTMLDivElement | null>(null);
  const markerRefs = useRef<Map<string, HTMLButtonElement>>(new Map());
  const manualLockUntilRef = useRef<number>(0);

  const visibleSections = useMemo(() => sections.filter((s) => Boolean(s.id)), [sections]);

  useEffect(() => {
    if (externalActiveId && visibleSections.some((s) => s.id === externalActiveId)) {
      setActiveId(externalActiveId);
    }
  }, [externalActiveId, visibleSections]);

  const computeActiveFromScroll = useCallback(() => {
    if (Date.now() < manualLockUntilRef.current) return;
    const container = scrollContainerRef.current;
    if (!container || visibleSections.length === 0) return;

    const { scrollTop, clientHeight, scrollHeight } = container;
    if (scrollTop <= 8) {
      setActiveId(visibleSections[0].id);
      return;
    }
    if (scrollTop + clientHeight >= scrollHeight - 14) {
      setActiveId(visibleSections[visibleSections.length - 1].id);
      return;
    }

    const threshold = scrollTop + Math.min(132, Math.max(48, clientHeight * 0.24));
    let matchedId = visibleSections[0].id;
    for (const sec of visibleSections) {
      const el = document.getElementById(sec.id);
      if (!el) continue;
      const top = getRelativeOffsetTop(el, container);
      if (top <= threshold) {
        matchedId = sec.id;
      } else {
        break;
      }
    }
    setActiveId(matchedId);
  }, [scrollContainerRef, visibleSections]);

  useEffect(() => {
    const container = scrollContainerRef.current;
    if (!container) return;

    let rafId = 0;
    const schedule = () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      rafId = window.requestAnimationFrame(() => {
        rafId = 0;
        computeActiveFromScroll();
      });
    };

    computeActiveFromScroll();
    container.addEventListener('scroll', schedule, { passive: true });
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(schedule) : null;
    ro?.observe(container);
    window.addEventListener('resize', schedule, { passive: true });

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      container.removeEventListener('scroll', schedule);
      ro?.disconnect();
      window.removeEventListener('resize', schedule);
    };
  }, [computeActiveFromScroll, scrollContainerRef]);

  const showHoverLabelForButton = useCallback(
    (section: WeddingScrollRailSection, btn: HTMLButtonElement | null) => {
      if (!btn || typeof window === 'undefined') return;
      const rect = btn.getBoundingClientRect();
      const isDark = Boolean(
        btn.closest('.dark') || document.documentElement.classList.contains('dark')
      );
      const clampedTop = Math.max(
        16,
        Math.min(window.innerHeight - 28, rect.top + rect.height / 2)
      );
      setHoveredItem({
        section,
        top: clampedTop,
        left: rect.right + 10,
        isDark,
      });
    },
    []
  );

  const jumpTo = useCallback(
    (section: WeddingScrollRailSection, instant = false) => {
      setActiveId(section.id);
      const container = scrollContainerRef.current;
      const targetEl = document.getElementById(section.id);
      if (container && targetEl) {
        const reduced =
          typeof window !== 'undefined' &&
          window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
        const targetTop = Math.max(0, getRelativeOffsetTop(targetEl, container) - 4);
        manualLockUntilRef.current = Date.now() + (instant || reduced ? 80 : 480);
        container.scrollTo({
          top: targetTop,
          behavior: instant || reduced ? 'auto' : 'smooth',
        });
      } else if (targetEl) {
        targetEl.scrollIntoView({ behavior: instant ? 'auto' : 'smooth', block: 'start' });
      }
      onJumpToSection?.(section.id);
    },
    [onJumpToSection, scrollContainerRef]
  );

  const pickSectionAtPointerY = useCallback(
    (clientY: number): WeddingScrollRailSection | null => {
      const target = listRef.current || railRef.current;
      if (!target || visibleSections.length === 0) return null;
      const rect = target.getBoundingClientRect();
      if (rect.height <= 0) return null;
      const ratio = Math.max(0, Math.min(0.9999, (clientY - rect.top) / rect.height));
      const idx = Math.floor(ratio * visibleSections.length);
      return visibleSections[idx] || null;
    },
    [visibleSections]
  );

  useEffect(() => {
    if (!isScrubbing) return;
    const onMove = (e: PointerEvent) => {
      const sec = pickSectionAtPointerY(e.clientY);
      if (!sec) return;
      jumpTo(sec, true);
      showHoverLabelForButton(sec, markerRefs.current.get(sec.id) || null);
    };
    const onUp = () => {
      setIsScrubbing(false);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
    };
  }, [isScrubbing, jumpTo, pickSectionAtPointerY, showHoverLabelForButton]);

  if (visibleSections.length === 0) return null;

  const activeIndex = visibleSections.findIndex((s) => s.id === activeId);

  return (
    <>
      {/* Desktop / Tablet: Ultra-Slim Antigravity Section Scrubber Rail (~20px wide) */}
      <nav
        ref={railRef}
        aria-label="Theme and invite card sections"
        data-testid="theme-section-scroll-rail"
        onMouseLeave={() => {
          if (!isScrubbing) setHoveredItem(null);
        }}
        className={`hidden md:flex flex-col items-start justify-center w-5 shrink-0 select-none self-stretch py-1 ${className}`}
      >
        <div
          ref={listRef}
          role="list"
          className="flex flex-col items-start gap-0.5 py-1"
          onPointerDown={(e) => {
            if (e.button !== 0) return;
            setIsScrubbing(true);
            const sec = pickSectionAtPointerY(e.clientY);
            if (sec) {
              jumpTo(sec, true);
              showHoverLabelForButton(sec, markerRefs.current.get(sec.id) || null);
            }
          }}
        >
          {visibleSections.map((sec, idx) => {
            const isActive = sec.id === activeId;
            const isMajor = sec.tier === 'major';
            const isNearActive =
              activeIndex !== -1 && Math.abs(idx - activeIndex) === 1;

            return (
              <button
                key={sec.id}
                ref={(node) => {
                  if (node) markerRefs.current.set(sec.id, node);
                  else markerRefs.current.delete(sec.id);
                }}
                type="button"
                role="listitem"
                aria-label={`${sec.indexLabel}. ${sec.title}`}
                aria-current={isActive ? 'location' : undefined}
                data-section-id={sec.id}
                onMouseEnter={(e) => showHoverLabelForButton(sec, e.currentTarget)}
                onFocus={(e) => showHoverLabelForButton(sec, e.currentTarget)}
                onBlur={() => setHoveredItem(null)}
                onClick={() => jumpTo(sec)}
                onKeyDown={(e) => {
                  if (e.key === 'ArrowDown' || e.key === 'ArrowRight') {
                    e.preventDefault();
                    const next = visibleSections[(idx + 1) % visibleSections.length];
                    const nextBtn = markerRefs.current.get(next.id);
                    nextBtn?.focus();
                    jumpTo(next);
                  } else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') {
                    e.preventDefault();
                    const prev =
                      visibleSections[
                        (idx - 1 + visibleSections.length) % visibleSections.length
                      ];
                    const prevBtn = markerRefs.current.get(prev.id);
                    prevBtn?.focus();
                    jumpTo(prev);
                  } else if (e.key === 'Home') {
                    e.preventDefault();
                    const first = visibleSections[0];
                    markerRefs.current.get(first.id)?.focus();
                    jumpTo(first);
                  } else if (e.key === 'End') {
                    e.preventDefault();
                    const last = visibleSections[visibleSections.length - 1];
                    markerRefs.current.get(last.id)?.focus();
                    jumpTo(last);
                  }
                }}
                className="group relative w-5 h-[22px] flex items-center justify-start cursor-pointer focus:outline-none focus-visible:ring-1 focus-visible:ring-teal-500 rounded-sm"
              >
                <span
                  aria-hidden="true"
                  className={`block rounded-full transition-all duration-150 ease-out motion-reduce:transition-none ${
                    isActive
                      ? 'w-[16px] h-[5px] bg-teal-700 dark:bg-white shadow-[0_0_8px_rgba(15,118,110,0.35)] dark:shadow-[0_0_8px_rgba(255,255,255,0.28)]'
                      : isMajor
                      ? isNearActive
                        ? 'w-[11px] h-[3.5px] bg-slate-500/80 dark:bg-zinc-400/85 group-hover:w-[14px] group-hover:bg-slate-800 dark:group-hover:bg-zinc-100'
                        : 'w-[10px] h-[3px] bg-slate-400/70 dark:bg-zinc-500/75 group-hover:w-[14px] group-hover:bg-slate-800 dark:group-hover:bg-zinc-100'
                      : isNearActive
                      ? 'w-[6px] h-[6px] bg-slate-400/85 dark:bg-zinc-400/80 group-hover:w-[12px] group-hover:h-[4px] group-hover:bg-slate-700 dark:group-hover:bg-zinc-100'
                      : 'w-[5px] h-[5px] bg-slate-300/90 dark:bg-zinc-600/85 group-hover:w-[12px] group-hover:h-[4px] group-hover:bg-slate-700 dark:group-hover:bg-zinc-100'
                  }`}
                />
              </button>
            );
          })}
        </div>
      </nav>

      {/* Portaled Floating Hover / Focus Section Label Popover */}
      {hoveredItem &&
        typeof document !== 'undefined' &&
        createPortal(
          <div className={hoveredItem.isDark ? 'dark' : ''}>
            <div
              role="tooltip"
              style={{
                position: 'fixed',
                top: `${hoveredItem.top}px`,
                left: `${hoveredItem.left}px`,
                transform: 'translateY(-50%)',
                zIndex: 1300,
              }}
              className="pointer-events-none select-none max-w-[240px] rounded-xl px-2.5 py-1.5 backdrop-blur-xl bg-white/92 dark:bg-[#14151a]/94 border border-slate-200/90 dark:border-white/[0.14] shadow-[0_10px_28px_-8px_rgba(15,23,42,0.22)] dark:shadow-[0_14px_32px_-8px_rgba(0,0,0,0.65)] flex items-center gap-2 transition-opacity duration-100"
            >
              <span className="font-mono text-[10px] font-bold tracking-tight px-1.5 py-0.5 rounded-md bg-slate-900/[0.06] dark:bg-white/[0.10] text-slate-700 dark:text-zinc-200 tabular-nums shrink-0">
                {hoveredItem.section.indexLabel}
              </span>
              <span className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                {hoveredItem.section.title}
              </span>
            </div>
          </div>,
          document.body
        )}
    </>
  );
};

interface WeddingSectionMobileChipsProps {
  sections: WeddingScrollRailSection[];
  scrollContainerRef: React.RefObject<HTMLElement | null>;
  externalActiveId?: string | null;
  onJumpToSection?: (sectionId: string) => void;
}

/**
 * Compact touch-friendly horizontal quick-jump bar shown on `< md` mobile widths
 * where pointer hover tooltips are unavailable.
 */
export const WeddingSectionMobileChips: React.FC<WeddingSectionMobileChipsProps> = ({
  sections,
  scrollContainerRef,
  externalActiveId,
  onJumpToSection,
}) => {
  const [activeId, setActiveId] = useState<string>(() => sections[0]?.id || '');

  useEffect(() => {
    if (externalActiveId) setActiveId(externalActiveId);
  }, [externalActiveId]);

  if (sections.length === 0) return null;

  return (
    <div
      aria-label="Jump to section"
      className="flex md:hidden items-center gap-1.5 overflow-x-auto scrollbar-none pb-1 shrink-0"
    >
      {sections.map((sec) => {
        const isActive = sec.id === activeId;
        return (
          <button
            key={sec.id}
            type="button"
            onClick={() => {
              setActiveId(sec.id);
              const container = scrollContainerRef.current;
              const target = document.getElementById(sec.id);
              if (container && target) {
                const top = Math.max(0, getRelativeOffsetTop(target, container) - 4);
                container.scrollTo({ top, behavior: 'smooth' });
              } else {
                target?.scrollIntoView({ behavior: 'smooth', block: 'start' });
              }
              onJumpToSection?.(sec.id);
            }}
            className={`tahoe-touch-target relative h-7 px-2.5 rounded-lg text-[11px] font-semibold whitespace-nowrap inline-flex items-center gap-1 cursor-pointer shrink-0 transition-colors ${
              isActive
                ? 'bg-teal-700 text-white dark:bg-teal-600'
                : 'bg-white/90 dark:bg-[#17181b] border border-slate-200/85 dark:border-white/10 text-slate-700 dark:text-zinc-200'
            }`}
          >
            <span className="font-mono text-[10px] opacity-75">{sec.indexLabel}</span>
            <span>{sec.shortLabel || sec.title}</span>
          </button>
        );
      })}
    </div>
  );
};
