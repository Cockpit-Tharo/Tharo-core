'use client';

import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion, MotionConfig, type PanInfo } from 'framer-motion';

export type WeddingPopoverPlacement =
  | 'bottom-end'
  | 'bottom-start'
  | 'top-end'
  | 'top-start'
  | 'auto';

export interface WeddingAnchoredPopoverProps {
  open: boolean;
  onClose: () => void;
  anchorEl?: HTMLElement | null;
  anchorRect?: DOMRect | null;
  preferredPlacement?: WeddingPopoverPlacement;
  width?: number;
  maxHeight?: number;
  mobileMode?: 'sheet' | 'popover';
  showArrow?: boolean;
  closeOnOutsideClick?: boolean;
  closeOnEscape?: boolean;
  zIndex?: number;
  ariaLabel: string;
  role?: 'dialog' | 'menu' | 'alertdialog';
  rootClassName?: string;
  className?: string;
  children: React.ReactNode;
}

interface ComputedPopoverLayout {
  isMobileSheet: boolean;
  isDark: boolean;
  top: number;
  left: number;
  width: number;
  maxHeight: number;
  openUp: boolean;
  arrowLeft: number | null;
}

const POPOVER_SPRING = {
  type: 'spring' as const,
  stiffness: 460,
  damping: 36,
  mass: 0.8,
};

const SHEET_SPRING = {
  type: 'spring' as const,
  stiffness: 420,
  damping: 34,
  mass: 0.85,
};

const CORNER_RADIUS = 16;
const CARET_HALF_WIDTH = 5;

function resolveAnchorRect(
  anchorEl?: HTMLElement | null,
  anchorRect?: DOMRect | null
): DOMRect | null {
  if (anchorEl && anchorEl.isConnected) {
    const r = anchorEl.getBoundingClientRect();
    if (r.width > 0 || r.height > 0) return r;
  }
  if (anchorRect && (anchorRect.width > 0 || anchorRect.height > 0)) {
    return anchorRect;
  }
  return null;
}

/**
 * Wedding-owned dynamic-caret anchored popover.
 * Observes `anchorEl`, its parent toolbar row, `document.body`, resize, scroll,
 * and CSS width transitions (e.g., expanding Wallet label on hover) so the
 * pointer caret always tracks dead-center on its real trigger button.
 */
export const WeddingAnchoredPopover: React.FC<WeddingAnchoredPopoverProps> = ({
  open,
  onClose,
  anchorEl = null,
  anchorRect = null,
  preferredPlacement = 'bottom-end',
  width = 320,
  maxHeight = 460,
  mobileMode = 'sheet',
  showArrow = true,
  closeOnOutsideClick = true,
  closeOnEscape = true,
  zIndex = 270,
  ariaLabel,
  role = 'dialog',
  rootClassName = '',
  className = '',
  children,
}) => {
  const popoverRef = useRef<HTMLDivElement>(null);
  const [layout, setLayout] = useState<ComputedPopoverLayout | null>(null);
  const [vvHeight, setVvHeight] = useState<number | null>(null);
  const [vvOffsetBottom, setVvOffsetBottom] = useState<number>(0);
  const wasOpenRef = useRef(false);

  useLayoutEffect(() => {
    if (!open || typeof window === 'undefined') {
      return;
    }

    const computeLayout = () => {
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const isDark = Boolean(
        anchorEl?.closest('.dark') ||
          document.documentElement.classList.contains('dark')
      );

      if (vw < 640 && mobileMode === 'sheet') {
        setLayout({
          isMobileSheet: true,
          isDark,
          top: 0,
          left: 0,
          width: vw,
          maxHeight: Math.round(vh * 0.84),
          openUp: true,
          arrowLeft: null,
        });
        return;
      }

      const margin = 12;
      const effectiveWidth = Math.min(width, Math.max(220, vw - margin * 2));
      const rect = resolveAnchorRect(anchorEl, anchorRect);

      if (!rect) {
        setLayout({
          isMobileSheet: false,
          isDark,
          top: 64,
          left: Math.max(margin, vw - effectiveWidth - 16),
          width: effectiveWidth,
          maxHeight: Math.max(160, Math.min(maxHeight, vh - 80)),
          openUp: false,
          arrowLeft: null,
        });
        return;
      }

      const spaceBelow = vh - rect.bottom - 16;
      const spaceAbove = rect.top - 16;
      const openUp =
        preferredPlacement.startsWith('top') ||
        (preferredPlacement !== 'bottom-start' &&
          preferredPlacement !== 'bottom-end' &&
          spaceBelow < 180 &&
          spaceAbove > spaceBelow) ||
        (spaceBelow < 180 && spaceAbove > spaceBelow);

      const alignStart =
        preferredPlacement === 'bottom-start' ||
        preferredPlacement === 'top-start';
      const anchorCenterX = rect.left + rect.width / 2;
      const idealLeft = alignStart ? rect.left : rect.right - effectiveWidth;
      const clampedLeft = Math.max(
        margin,
        Math.min(idealLeft, vw - effectiveWidth - margin)
      );

      const availableSpace = openUp ? spaceAbove : spaceBelow;
      const computedMaxHeight = Math.max(
        140,
        Math.min(maxHeight, availableSpace - 10)
      );

      const gap = showArrow ? 10 : 6;
      const top = openUp
        ? Math.max(12, rect.top - gap)
        : Math.min(vh - 60, rect.bottom + gap);

      const minArrowX = CORNER_RADIUS + CARET_HALF_WIDTH;
      const maxArrowX = Math.max(minArrowX, effectiveWidth - CORNER_RADIUS - CARET_HALF_WIDTH);
      const arrowLeft = showArrow
        ? Math.max(minArrowX, Math.min(anchorCenterX - clampedLeft, maxArrowX))
        : null;

      setLayout((prev) => {
        if (
          prev &&
          prev.isMobileSheet === false &&
          prev.isDark === isDark &&
          Math.abs(prev.top - top) < 0.5 &&
          Math.abs(prev.left - clampedLeft) < 0.5 &&
          Math.abs(prev.width - effectiveWidth) < 0.5 &&
          Math.abs(prev.maxHeight - computedMaxHeight) < 0.5 &&
          prev.openUp === openUp &&
          (prev.arrowLeft === arrowLeft ||
            (prev.arrowLeft !== null &&
              arrowLeft !== null &&
              Math.abs(prev.arrowLeft - arrowLeft) < 0.5))
        ) {
          return prev;
        }
        return {
          isMobileSheet: false,
          isDark,
          top,
          left: clampedLeft,
          width: effectiveWidth,
          maxHeight: computedMaxHeight,
          openUp,
          arrowLeft,
        };
      });
    };

    computeLayout();

    let rafId = 0;
    let trackingUntil = 0;
    let trackRaf = 0;

    const scheduleUpdate = () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      rafId = window.requestAnimationFrame(computeLayout);
    };

    const startTransitionTrack = (durationMs = 280) => {
      trackingUntil = Math.max(trackingUntil, performance.now() + durationMs);
      if (trackRaf) return;
      const step = () => {
        computeLayout();
        if (performance.now() < trackingUntil) {
          trackRaf = window.requestAnimationFrame(step);
        } else {
          trackRaf = 0;
        }
      };
      trackRaf = window.requestAnimationFrame(step);
    };

    const handleScroll = (e: Event) => {
      const target = e.target as Node | null;
      if (target && popoverRef.current?.contains(target)) return;
      scheduleUpdate();
    };

    const handleTransition = () => startTransitionTrack(260);

    window.addEventListener('resize', scheduleUpdate);
    window.addEventListener('scroll', handleScroll, true);

    const parentRow = anchorEl?.parentElement || null;
    if (anchorEl) {
      anchorEl.addEventListener('transitionrun', handleTransition, true);
      anchorEl.addEventListener('transitionend', scheduleUpdate, true);
      anchorEl.addEventListener('pointerenter', handleTransition);
      anchorEl.addEventListener('pointerleave', handleTransition);
    }
    if (parentRow) {
      parentRow.addEventListener('transitionrun', handleTransition, true);
      parentRow.addEventListener('transitionend', scheduleUpdate, true);
      parentRow.addEventListener('pointerenter', handleTransition);
      parentRow.addEventListener('pointerleave', handleTransition);
    }

    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(scheduleUpdate);
      ro.observe(document.body);
      if (anchorEl) ro.observe(anchorEl);
      if (parentRow) ro.observe(parentRow);
    }

    // Track initial layout settle (e.g., if trigger button expands right on click/hover)
    startTransitionTrack(260);

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      if (trackRaf) window.cancelAnimationFrame(trackRaf);
      window.removeEventListener('resize', scheduleUpdate);
      window.removeEventListener('scroll', handleScroll, true);
      if (anchorEl) {
        anchorEl.removeEventListener('transitionrun', handleTransition, true);
        anchorEl.removeEventListener('transitionend', scheduleUpdate, true);
        anchorEl.removeEventListener('pointerenter', handleTransition);
        anchorEl.removeEventListener('pointerleave', handleTransition);
      }
      if (parentRow) {
        parentRow.removeEventListener('transitionrun', handleTransition, true);
        parentRow.removeEventListener('transitionend', scheduleUpdate, true);
        parentRow.removeEventListener('pointerenter', handleTransition);
        parentRow.removeEventListener('pointerleave', handleTransition);
      }
      ro?.disconnect();
    };
  }, [open, anchorEl, anchorRect, preferredPlacement, width, maxHeight, mobileMode, showArrow]);

  useEffect(() => {
    if (!open || typeof window === 'undefined') return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && closeOnEscape) {
        e.stopPropagation();
        onClose();
      }
    };

    const syncVisualViewport = () => {
      const vv = window.visualViewport;
      if (!vv) {
        setVvHeight(null);
        setVvOffsetBottom(0);
        return;
      }
      setVvHeight(Math.round(vv.height * 0.84));
      const obscured = Math.max(0, Math.round(window.innerHeight - (vv.height + vv.offsetTop)));
      setVvOffsetBottom(obscured);
    };

    const handlePointerDown = (e: PointerEvent) => {
      if (!closeOnOutsideClick) return;
      const target = e.target as Node | null;
      if (!target) return;
      if (popoverRef.current?.contains(target)) return;
      if ((target as HTMLElement)?.closest?.('[data-tahoe-popover-child="true"]')) return;
      if (anchorEl && anchorEl.isConnected && anchorEl.contains(target)) return;
      onClose();
    };

    syncVisualViewport();
    window.visualViewport?.addEventListener('resize', syncVisualViewport);
    window.visualViewport?.addEventListener('scroll', syncVisualViewport);
    window.addEventListener('keydown', handleKeyDown, true);
    const frame = window.requestAnimationFrame(() => {
      document.addEventListener('pointerdown', handlePointerDown);
    });

    return () => {
      window.cancelAnimationFrame(frame);
      window.visualViewport?.removeEventListener('resize', syncVisualViewport);
      window.visualViewport?.removeEventListener('scroll', syncVisualViewport);
      window.removeEventListener('keydown', handleKeyDown, true);
      document.removeEventListener('pointerdown', handlePointerDown);
    };
  }, [open, anchorEl, closeOnEscape, closeOnOutsideClick, onClose]);

  useEffect(() => {
    if (open) {
      wasOpenRef.current = true;
    } else if (wasOpenRef.current) {
      wasOpenRef.current = false;
      if (anchorEl && anchorEl.isConnected && typeof anchorEl.focus === 'function') {
        anchorEl.focus({ preventScroll: true });
      }
    }
  }, [open, anchorEl]);

  if (typeof document === 'undefined') return null;

  const handleDragEnd = (
    _event: MouseEvent | TouchEvent | PointerEvent,
    info: PanInfo
  ) => {
    if (!closeOnOutsideClick) return;
    if (info.offset.y > 80 || info.velocity.y > 450) {
      onClose();
    }
  };

  return createPortal(
    <MotionConfig reducedMotion="user">
      <AnimatePresence>
        {open && layout && (
          <div className={`${layout.isDark ? 'dark' : ''} ${rootClassName}`.trim()}>
            {layout.isMobileSheet ? (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.14 }}
                style={{ zIndex }}
                onClick={() => closeOnOutsideClick && onClose()}
                className="fixed inset-0 bg-black/[0.20] dark:bg-black/[0.38] flex items-end justify-center p-0"
              >
                <motion.div
                  ref={popoverRef}
                  role={role}
                  aria-modal="true"
                  aria-label={ariaLabel}
                  initial={{ y: '100%' }}
                  animate={{ y: 0 }}
                  exit={{ y: '100%' }}
                  transition={SHEET_SPRING}
                  drag={closeOnOutsideClick ? 'y' : false}
                  dragConstraints={{ top: 0 }}
                  dragElastic={{ top: 0, bottom: 0.45 }}
                  onDragEnd={handleDragEnd}
                  onClick={(e) => e.stopPropagation()}
                  style={
                    vvHeight !== null
                      ? {
                          maxHeight: `${vvHeight}px`,
                          marginBottom: vvOffsetBottom > 0 ? `${vvOffsetBottom}px` : undefined,
                        }
                      : undefined
                  }
                  className={`w-full max-h-[84dvh] flex flex-col rounded-t-[24px] rounded-b-none salon-liquid-glass shadow-2xl overflow-hidden pb-[max(1.25rem,calc(env(safe-area-inset-bottom)+0.75rem))] ${className}`}
                >
                  <div className="flex justify-center pt-2.5 pb-1 shrink-0 cursor-grab active:cursor-grabbing">
                    <span className="w-9 h-1 rounded-full bg-slate-300/90 dark:bg-white/25" />
                  </div>
                  <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain scrollbar-none">
                    {children}
                  </div>
                </motion.div>
              </motion.div>
            ) : (
              <div
                style={{
                  position: 'fixed',
                  top: layout.top,
                  left: layout.left,
                  width: layout.width,
                  transform: layout.openUp ? 'translateY(-100%)' : 'translateY(0)',
                  zIndex,
                }}
                className="pointer-events-auto"
              >
                <motion.div
                  ref={popoverRef}
                  role={role}
                  aria-label={ariaLabel}
                  initial={{ opacity: 0, scale: 0.97, y: layout.openUp ? 4 : -4 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.97, y: layout.openUp ? 3 : -3 }}
                  transition={POPOVER_SPRING}
                  onClick={(e) => e.stopPropagation()}
                  className={`relative rounded-2xl salon-liquid-glass text-slate-900 dark:text-zinc-100 ${className}`}
                >
                  {layout.arrowLeft !== null && (
                    <div
                      aria-hidden="true"
                      style={{ left: layout.arrowLeft }}
                      className={`absolute w-2.5 h-2.5 -translate-x-1/2 rotate-45 bg-white/95 dark:bg-[#1C1C22]/95 border-slate-200/80 dark:border-white/15 pointer-events-none ${
                        layout.openUp
                          ? '-bottom-[5px] border-r border-b'
                          : '-top-[5px] border-l border-t'
                      }`}
                    />
                  )}
                  <div
                    style={{ maxHeight: layout.maxHeight }}
                    className="relative z-10 overflow-y-auto overscroll-contain scrollbar-none rounded-2xl"
                  >
                    {children}
                  </div>
                </motion.div>
              </div>
            )}
          </div>
        )}
      </AnimatePresence>
    </MotionConfig>,
    document.body
  );
};
