'use client';

import React, { useState, useEffect, useRef } from 'react';
import { RefreshCw, ArrowDown } from 'lucide-react';

interface MobilePullToRefreshProps {
  onRefresh: () => Promise<void> | void;
  activeVertical?: string;
}

const SALON_PTR_ARM_RAW_PX = 135;

export const MobilePullToRefresh: React.FC<MobilePullToRefreshProps> = ({
  onRefresh,
  activeVertical,
}) => {
  const [pullDistance, setPullDistance] = useState(0);
  const [isArmed, setIsArmed] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const touchStartRef = useRef<{
    x: number;
    y: number;
    isEligible: boolean;
    salonMode: boolean;
    rejected: boolean;
  } | null>(null);
  const pullDistanceRef = useRef(0);
  const rawPullRef = useRef(0);
  const isArmedRef = useRef(false);
  const isRefreshingRef = useRef(false);
  const onRefreshRef = useRef(onRefresh);
  const activeVerticalRef = useRef(activeVertical);

  useEffect(() => {
    onRefreshRef.current = onRefresh;
  }, [onRefresh]);

  useEffect(() => {
    activeVerticalRef.current = activeVertical;
  }, [activeVertical]);

  useEffect(() => {
    // Only activate on mobile/touch screens
    const isTouchDevice =
      typeof window !== 'undefined' &&
      (window.innerWidth < 1024 || window.matchMedia('(pointer: coarse)').matches);
    if (!isTouchDevice) return;

    const findScrollParent = (el: HTMLElement | null): HTMLElement | null => {
      let current = el;
      while (current && current !== document.body && current !== document.documentElement) {
        const overflowY = window.getComputedStyle(current).overflowY;
        if (overflowY === 'auto' || overflowY === 'scroll') {
          return current;
        }
        current = current.parentElement;
      }
      return null;
    };

    const isFocusedEditable = (): boolean => {
      const el = document.activeElement as HTMLElement | null;
      if (!el) return false;
      if (el.isContentEditable) return true;
      return el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT';
    };

    const isInsideHorizontalStripOrNoPtr = (target: HTMLElement | null): boolean => {
      let current = target;
      while (current && current !== document.body && current !== document.documentElement) {
        if (current.getAttribute('data-no-ptr') === 'true') return true;
        const style = window.getComputedStyle(current);
        const ox = style.overflowX;
        if ((ox === 'auto' || ox === 'scroll') && current.scrollWidth > current.clientWidth + 2) {
          return true;
        }
        current = current.parentElement;
      }
      return false;
    };

    const hasVisibleOpenOverlay = (): boolean => {
      const candidates = document.querySelectorAll<HTMLElement>(
        '[role="dialog"], [role="listbox"], [role="menu"], [data-tahoe-popover-child="true"], [data-inspector-mode="sheet"], [data-salon-mobile-modal="true"], [data-salon-os-sheet="true"]'
      );
      for (let i = 0; i < candidates.length; i += 1) {
        const el = candidates[i];
        const style = window.getComputedStyle(el);
        if (
          style.display === 'none' ||
          style.visibility === 'hidden' ||
          style.pointerEvents === 'none' ||
          style.opacity === '0'
        ) {
          continue;
        }
        const rect = el.getBoundingClientRect();
        if (
          rect.width > 0 &&
          rect.height > 0 &&
          rect.right > 0 &&
          rect.left < window.innerWidth &&
          rect.bottom > 0 &&
          rect.top < window.innerHeight
        ) {
          return true;
        }
      }
      return false;
    };

    const isInsideInteractiveOrSheet = (target: HTMLElement | null, salonMode: boolean): boolean => {
      if (document.documentElement.dataset.salonSheetOpen === 'true') return true;
      if (salonMode) {
        if (isFocusedEditable()) return true;
        if (hasVisibleOpenOverlay()) return true;
        if (isInsideHorizontalStripOrNoPtr(target)) return true;
      }
      if (!target) return false;
      return Boolean(
        target.closest(
          'input, textarea, select, [contenteditable="true"], [role="dialog"], [role="listbox"], [role="menu"], [data-tahoe-popover-child="true"], [data-inspector-mode="sheet"], [data-salon-mobile-modal="true"], [data-salon-os-sheet="true"]'
        )
      );
    };

    const setDistance = (next: number, armed: boolean, raw = 0) => {
      rawPullRef.current = raw;
      if (pullDistanceRef.current !== next) {
        pullDistanceRef.current = next;
        setPullDistance(next);
      }
      if (isArmedRef.current !== armed) {
        isArmedRef.current = armed;
        setIsArmed(armed);
      }
    };

    const handleTouchStart = (e: TouchEvent) => {
      if (isRefreshingRef.current || e.touches.length !== 1) return;
      const salonMode =
        activeVerticalRef.current === 'salon' && window.innerWidth <= 767;
      const target = e.target as HTMLElement | null;
      if (isInsideInteractiveOrSheet(target, salonMode)) {
        touchStartRef.current = null;
        return;
      }
      const scrollParent = target ? findScrollParent(target) : null;

      // Only eligible if at the very top of scroll container (or document)
      const isAtTop = scrollParent
        ? scrollParent.scrollTop <= 0
        : (typeof window.scrollY === 'number' ? window.scrollY <= 0 : true);

      if (isAtTop) {
        touchStartRef.current = {
          x: e.touches[0].clientX,
          y: e.touches[0].clientY,
          isEligible: true,
          salonMode,
          rejected: false,
        };
      } else {
        touchStartRef.current = null;
      }
    };

    const handleTouchMove = (e: TouchEvent) => {
      const start = touchStartRef.current;
      if (!start || !start.isEligible || start.rejected || isRefreshingRef.current) return;
      const target = e.target as HTMLElement | null;
      if (e.touches.length !== 1 || isInsideInteractiveOrSheet(target, start.salonMode)) {
        touchStartRef.current = null;
        setDistance(0, false, 0);
        return;
      }

      const currentX = e.touches[0].clientX;
      const currentY = e.touches[0].clientY;
      const deltaX = currentX - start.x;
      const deltaY = currentY - start.y;

      if (start.salonMode) {
        const scrollParent = target ? findScrollParent(target) : null;
        const atTop = scrollParent
          ? scrollParent.scrollTop <= 0
          : (typeof window.scrollY === 'number' ? window.scrollY <= 0 : true);
        if (!atTop) {
          start.rejected = true;
          setDistance(0, false, 0);
          return;
        }

        // Enforce strict vertical swipe dominance once gesture moves > 10px
        if (Math.abs(deltaX) > 10 || Math.abs(deltaY) > 10) {
          if (deltaY <= 0 || Math.abs(deltaY) <= Math.abs(deltaX) * 1.8) {
            start.rejected = true;
            setDistance(0, false, 0);
            return;
          }
        }

        if (deltaY > 12) {
          // Heavy rubber-band damping; armed only once raw pull >= 135px
          const damped = Math.min(Math.pow(deltaY - 12, 0.72) * 1.75, 76);
          setDistance(damped, deltaY >= SALON_PTR_ARM_RAW_PX, deltaY);
        } else {
          setDistance(0, false, 0);
        }
        return;
      }

      // Non-Salon or >= 768px legacy behavior (100% preserved)
      if (deltaY > 10) {
        const scrollParent = target ? findScrollParent(target) : null;
        if (scrollParent && scrollParent.scrollTop > 0) {
          touchStartRef.current = null;
          setDistance(0, false, 0);
          return;
        }

        const damped = Math.min(Math.pow(deltaY - 10, 0.85) * 2.2, 85);
        setDistance(damped, damped >= 50, deltaY);
      } else if (deltaY < 0) {
        setDistance(0, false, 0);
      }
    };

    const handleTouchEnd = async () => {
      const start = touchStartRef.current;
      if (!start || isRefreshingRef.current) return;
      const currentDistance = pullDistanceRef.current;
      const currentRaw = rawPullRef.current;
      const wasSalonMode = start.salonMode;
      const wasRejected = start.rejected;
      touchStartRef.current = null;

      if (wasSalonMode) {
        if (!wasRejected && currentRaw >= SALON_PTR_ARM_RAW_PX) {
          isRefreshingRef.current = true;
          setIsRefreshing(true);
          setDistance(55, true, currentRaw);

          if (typeof navigator !== 'undefined' && navigator.vibrate) {
            try { navigator.vibrate(18); } catch {}
          }

          try {
            // Soft revalidation ONLY (never window.location.reload())
            await Promise.resolve(onRefreshRef.current());
            if (typeof window !== 'undefined') {
              window.dispatchEvent(new CustomEvent('salon-data-updated'));
              window.dispatchEvent(new CustomEvent('salon-inventory-updated'));
            }
          } catch (err) {
            console.error('[PullToRefresh] Soft revalidation failed:', err);
          } finally {
            setTimeout(() => {
              isRefreshingRef.current = false;
              setIsRefreshing(false);
              setDistance(0, false, 0);
            }, 600);
          }
        } else {
          setDistance(0, false, 0);
        }
        return;
      }

      if (currentDistance >= 50) {
        isRefreshingRef.current = true;
        setIsRefreshing(true);
        setDistance(55, true, currentRaw);

        if (typeof navigator !== 'undefined' && navigator.vibrate) {
          try { navigator.vibrate(18); } catch {}
        }

        try {
          if (currentDistance >= 80) {
            // Hard pull: trigger full browser reload
            window.location.reload();
            return;
          }

          // Gentle pull: soft refresh application state
          await Promise.resolve(onRefreshRef.current());
        } catch (err) {
          console.error('[PullToRefresh] Refresh failed:', err);
        } finally {
          setTimeout(() => {
            isRefreshingRef.current = false;
            setIsRefreshing(false);
            setDistance(0, false, 0);
          }, 600);
        }
      } else {
        setDistance(0, false, 0);
      }
    };

    const handleTouchCancel = () => {
      touchStartRef.current = null;
      isRefreshingRef.current = false;
      setDistance(0, false, 0);
      setIsRefreshing(false);
    };

    window.addEventListener('touchstart', handleTouchStart, { passive: true });
    window.addEventListener('touchmove', handleTouchMove, { passive: true });
    window.addEventListener('touchend', handleTouchEnd);
    window.addEventListener('touchcancel', handleTouchCancel);

    return () => {
      window.removeEventListener('touchstart', handleTouchStart);
      window.removeEventListener('touchmove', handleTouchMove);
      window.removeEventListener('touchend', handleTouchEnd);
      window.removeEventListener('touchcancel', handleTouchCancel);
    };
  }, [activeVertical]);

  if (pullDistance === 0 && !isRefreshing) return null;

  return (
    <div
      className="fixed left-1/2 -translate-x-1/2 z-50 pointer-events-none transition-all duration-150 ease-out"
      style={{
        top: `${Math.max(pullDistance * 0.7, 12)}px`,
        opacity: Math.min(pullDistance / 35, 1),
      }}
    >
      <div className="bg-white/95 dark:bg-[#111b21]/95 backdrop-blur-md border border-slate-200/90 dark:border-slate-700/80 rounded-full px-3.5 py-1.5 shadow-2xl flex items-center gap-2 text-xs font-semibold text-[#008069] dark:text-emerald-400 select-none">
        {isRefreshing ? (
          <>
            <RefreshCw className="w-3.5 h-3.5 animate-spin text-[#008069] dark:text-emerald-400" />
            <span className="text-[11px] text-slate-700 dark:text-slate-200">Updating...</span>
          </>
        ) : isArmed ? (
          <>
            <RefreshCw className="w-3.5 h-3.5 text-[#008069] dark:text-emerald-400 rotate-180 transition-transform duration-200" />
            <span className="text-[11px] text-[#008069] dark:text-emerald-400 font-bold">Release to refresh</span>
          </>
        ) : (
          <>
            <ArrowDown
              className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500 transition-transform"
              style={{ transform: `rotate(${Math.min(pullDistance * 3.6, 180)}deg)` }}
            />
            <span className="text-[11px] text-slate-500 dark:text-slate-400">
              {activeVertical === 'salon' ? 'Pull further to refresh' : 'Pull to refresh'}
            </span>
          </>
        )}
      </div>
    </div>
  );
};
