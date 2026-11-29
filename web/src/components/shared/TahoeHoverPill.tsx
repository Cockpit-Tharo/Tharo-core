'use client';

import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

interface ActiveTooltipState {
  label: string;
  anchorRect: {
    top: number;
    left: number;
    right: number;
    bottom: number;
    width: number;
    height: number;
  };
  isDark: boolean;
}

const TAHOE_PILL_LIGHT_STYLE: React.CSSProperties = {
  backgroundColor: 'rgba(255, 255, 255, 0.96)',
  color: '#0f172a',
  border: '1px solid rgba(15, 23, 42, 0.1)',
  boxShadow:
    'inset 0 1px 0 0 rgba(255, 255, 255, 0.98), 0 6px 18px rgba(15, 23, 42, 0.12)',
};

const TAHOE_PILL_DARK_STYLE: React.CSSProperties = {
  backgroundColor: 'rgba(36, 36, 42, 0.96)',
  color: 'rgba(255, 255, 255, 0.95)',
  border: '1px solid rgba(255, 255, 255, 0.16)',
  boxShadow:
    'inset 0 1px 0 0 rgba(255, 255, 255, 0.16), 0 8px 22px rgba(0, 0, 0, 0.45)',
};

function restoreNativeTitle(el: HTMLElement | null) {
  if (!el) return;
  const saved = el.getAttribute('data-tahoe-saved-title');
  if (saved !== null) {
    if (!el.hasAttribute('title')) {
      el.setAttribute('title', saved);
    }
    el.removeAttribute('data-tahoe-saved-title');
  }
}

let activeTahoeTooltipOwner: symbol | null = null;

/**
 * Delegated instant macOS Tahoe floating pill tooltip controller (Image 8 style).
 * Replaces slow native ~1s browser `title` popups across all toolbars, headers,
 * pagination controls, compact switchers, and tables inside Salon OS and Clinic OS.
 */
export const TahoeDelegatedTooltips: React.FC = () => {
  const [tooltip, setTooltip] = useState<ActiveTooltipState | null>(null);
  const [coords, setCoords] = useState<{ left: number; top: number; ready: boolean }>({
    left: 0,
    top: 0,
    ready: false,
  });
  const pillRef = useRef<HTMLDivElement>(null);
  const activeElRef = useRef<HTMLElement | null>(null);
  const showTimerRef = useRef<number | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof document === 'undefined') return;
    if (activeTahoeTooltipOwner !== null) return;
    const ownerToken = Symbol('tahoe-tooltip-owner');
    activeTahoeTooltipOwner = ownerToken;
    const finePointer = window.matchMedia?.('(hover: hover) and (pointer: fine)')?.matches ?? true;
    if (!finePointer) {
      if (activeTahoeTooltipOwner === ownerToken) activeTahoeTooltipOwner = null;
      return;
    }

    const clearPendingTimer = () => {
      if (showTimerRef.current !== null) {
        window.clearTimeout(showTimerRef.current);
        showTimerRef.current = null;
      }
    };

    const dismiss = () => {
      clearPendingTimer();
      if (activeElRef.current) {
        restoreNativeTitle(activeElRef.current);
        activeElRef.current = null;
      }
      setTooltip(null);
    };

    const handlePointerOver = (e: PointerEvent) => {
      if (e.pointerType && e.pointerType !== 'mouse') return;
      const target = e.target as HTMLElement | null;
      if (!target) return;

      const trigger = target.closest(
        'button, [role="button"], [role="tab"], [data-tahoe-tooltip]'
      ) as HTMLElement | null;

      if (!trigger || trigger.hasAttribute('data-no-tahoe-pill')) {
        if (activeElRef.current) dismiss();
        return;
      }

      const inManagedScope = Boolean(
        trigger.closest(
          '#salon-os-workspace, .dental-os-root, #dental-os-workspace, [data-paged-form-root="true"], [data-tahoe-tooltip-scope="true"], [role="dialog"], [role="menu"]'
        ) || trigger.hasAttribute('data-tahoe-tooltip')
      );
      if (!inManagedScope) {
        if (activeElRef.current) dismiss();
        return;
      }

      if (activeElRef.current === trigger) return;

      clearPendingTimer();
      if (activeElRef.current && activeElRef.current !== trigger) {
        restoreNativeTitle(activeElRef.current);
      }

      const rawLabel =
        trigger.getAttribute('data-tahoe-tooltip') ||
        trigger.getAttribute('data-tahoe-saved-title') ||
        trigger.getAttribute('title');

      if (!rawLabel || !rawLabel.trim()) {
        activeElRef.current = null;
        setTooltip(null);
        return;
      }

      if (trigger.hasAttribute('title')) {
        const nativeTitle = trigger.getAttribute('title') || '';
        trigger.setAttribute('data-tahoe-saved-title', nativeTitle);
        trigger.removeAttribute('title');
      }

      activeElRef.current = trigger;
      const rect = trigger.getBoundingClientRect();
      if (rect.width === 0 && rect.height === 0) return;

      const isDark = Boolean(
        trigger.closest('.dark') || document.documentElement.classList.contains('dark')
      );

      showTimerRef.current = window.setTimeout(() => {
        if (activeElRef.current !== trigger || !document.contains(trigger)) return;
        const freshRect = trigger.getBoundingClientRect();
        setCoords({ left: freshRect.left + freshRect.width / 2, top: freshRect.top, ready: false });
        setTooltip({
          label: rawLabel.trim(),
          anchorRect: {
            top: freshRect.top,
            left: freshRect.left,
            right: freshRect.right,
            bottom: freshRect.bottom,
            width: freshRect.width,
            height: freshRect.height,
          },
          isDark,
        });
      }, 55);
    };

    const handlePointerOut = (e: PointerEvent) => {
      const current = activeElRef.current;
      if (!current) return;
      const related = e.relatedTarget as HTMLElement | null;
      if (related && current.contains(related)) return;
      dismiss();
    };

    document.addEventListener('pointerover', handlePointerOver, true);
    document.addEventListener('pointerout', handlePointerOut, true);
    window.addEventListener('pointerdown', dismiss, true);
    window.addEventListener('scroll', dismiss, true);
    window.addEventListener('keydown', dismiss, true);

    return () => {
      clearPendingTimer();
      if (activeElRef.current) restoreNativeTitle(activeElRef.current);
      document.removeEventListener('pointerover', handlePointerOver, true);
      document.removeEventListener('pointerout', handlePointerOut, true);
      window.removeEventListener('pointerdown', dismiss, true);
      window.removeEventListener('scroll', dismiss, true);
      window.removeEventListener('keydown', dismiss, true);
      activeTahoeTooltipOwner = null;
    };
  }, []);

  useLayoutEffect(() => {
    if (!tooltip || !pillRef.current || typeof window === 'undefined') return;
    const pillRect = pillRef.current.getBoundingClientRect();
    const { anchorRect } = tooltip;
    const margin = 8;

    let left = anchorRect.left + anchorRect.width / 2 - pillRect.width / 2;
    left = Math.max(margin, Math.min(left, window.innerWidth - pillRect.width - margin));

    let top = anchorRect.top - pillRect.height - 8;
    if (top < margin) {
      top = Math.min(
        window.innerHeight - pillRect.height - margin,
        anchorRect.bottom + 8
      );
    }

    setCoords({ left: Math.round(left), top: Math.round(top), ready: true });
  }, [tooltip]);

  if (!tooltip || typeof document === 'undefined') return null;

  return createPortal(
    <div
      ref={pillRef}
      role="tooltip"
      aria-hidden="true"
      style={{
        position: 'fixed',
        left: `${coords.left}px`,
        top: `${coords.top}px`,
        zIndex: 320,
        opacity: coords.ready ? 1 : 0,
        transition: 'opacity 110ms ease-out',
        ...(tooltip.isDark ? TAHOE_PILL_DARK_STYLE : TAHOE_PILL_LIGHT_STYLE),
      }}
      className="pointer-events-none select-none rounded-full px-3 py-1 text-[12px] font-medium leading-[1.25] whitespace-nowrap max-w-[260px] truncate backdrop-blur-xl"
    >
      {tooltip.label}
    </div>,
    document.body
  );
};
