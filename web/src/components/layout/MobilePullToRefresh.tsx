'use client';

import React, { useState, useEffect, useRef } from 'react';
import { RefreshCw, ArrowDown } from 'lucide-react';

interface MobilePullToRefreshProps {
  onRefresh: () => Promise<void> | void;
}

export const MobilePullToRefresh: React.FC<MobilePullToRefreshProps> = ({ onRefresh }) => {
  const [pullDistance, setPullDistance] = useState(0);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const touchStartRef = useRef<{ y: number; isEligible: boolean } | null>(null);
  const pullDistanceRef = useRef(0);
  const isRefreshingRef = useRef(false);
  const onRefreshRef = useRef(onRefresh);

  useEffect(() => {
    onRefreshRef.current = onRefresh;
  }, [onRefresh]);

  useEffect(() => {
    // Only activate on mobile/touch screens
    const isTouchDevice = typeof window !== 'undefined' && (
      window.innerWidth < 1024 || window.matchMedia('(pointer: coarse)').matches
    );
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

    const isInsideInteractiveOrSheet = (target: HTMLElement | null): boolean => {
      if (document.documentElement.dataset.salonSheetOpen === 'true') return true;
      if (!target) return false;
      return Boolean(
        target.closest(
          'input, textarea, select, [contenteditable="true"], [role="dialog"], [data-inspector-mode="sheet"], [data-salon-mobile-modal="true"], [data-salon-os-sheet="true"]'
        )
      );
    };

    const setDistance = (next: number) => {
      if (pullDistanceRef.current === next) return;
      pullDistanceRef.current = next;
      setPullDistance(next);
    };

    const handleTouchStart = (e: TouchEvent) => {
      if (isRefreshingRef.current || e.touches.length !== 1) return;
      const target = e.target as HTMLElement | null;
      if (isInsideInteractiveOrSheet(target)) {
        touchStartRef.current = null;
        return;
      }
      const scrollParent = target ? findScrollParent(target) : null;

      // Only eligible if at the very top of scroll container (or no scroll container)
      const isAtTop = !scrollParent || scrollParent.scrollTop <= 0;

      if (isAtTop) {
        touchStartRef.current = {
          y: e.touches[0].clientY,
          isEligible: true
        };
      } else {
        touchStartRef.current = null;
      }
    };

    const handleTouchMove = (e: TouchEvent) => {
      if (!touchStartRef.current || !touchStartRef.current.isEligible || isRefreshingRef.current) return;
      const target = e.target as HTMLElement | null;
      if (e.touches.length !== 1 || isInsideInteractiveOrSheet(target)) {
        touchStartRef.current = null;
        setDistance(0);
        return;
      }
      const currentY = e.touches[0].clientY;
      const deltaY = currentY - touchStartRef.current.y;

      // Only pull down when dragging downwards from top
      if (deltaY > 10) {
        const scrollParent = target ? findScrollParent(target) : null;
        if (scrollParent && scrollParent.scrollTop > 0) {
          // Scrolled down, cancel pull
          touchStartRef.current = null;
          setDistance(0);
          return;
        }

        // Apply progressive elastic damping curve
        const damped = Math.min(Math.pow(deltaY - 10, 0.85) * 2.2, 85);
        setDistance(damped);
      } else if (deltaY < 0) {
        setDistance(0);
      }
    };

    const handleTouchEnd = async () => {
      if (!touchStartRef.current || isRefreshingRef.current) return;
      const currentDistance = pullDistanceRef.current;
      touchStartRef.current = null;

      if (currentDistance >= 50) {
        isRefreshingRef.current = true;
        setIsRefreshing(true);
        setDistance(55);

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
            setDistance(0);
          }, 600);
        }
      } else {
        setDistance(0);
      }
    };

    const handleTouchCancel = () => {
      touchStartRef.current = null;
      isRefreshingRef.current = false;
      setDistance(0);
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
  }, []);

  if (pullDistance === 0 && !isRefreshing) return null;

  return (
    <div
      className="fixed left-1/2 -translate-x-1/2 z-50 pointer-events-none transition-all duration-150 ease-out"
      style={{
        top: `${Math.max(pullDistance * 0.7, 12)}px`,
        opacity: Math.min(pullDistance / 35, 1)
      }}
    >
      <div className="bg-white/95 dark:bg-[#111b21]/95 backdrop-blur-md border border-slate-200/90 dark:border-slate-700/80 rounded-full px-3.5 py-1.5 shadow-2xl flex items-center gap-2 text-xs font-semibold text-[#008069] dark:text-emerald-400 select-none">
        {isRefreshing ? (
          <>
            <RefreshCw className="w-3.5 h-3.5 animate-spin text-[#008069] dark:text-emerald-400" />
            <span className="text-[11px] text-slate-700 dark:text-slate-200">Updating...</span>
          </>
        ) : pullDistance >= 50 ? (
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
            <span className="text-[11px] text-slate-500 dark:text-slate-400">Pull to refresh</span>
          </>
        )}
      </div>
    </div>
  );
};

