'use client';

import { useEffect } from 'react';

function isEditableElementFocused(): boolean {
  if (typeof document === 'undefined') return false;
  const el = document.activeElement as HTMLElement | null;
  if (!el) return false;
  if (el.isContentEditable) return true;
  if (el.tagName === 'TEXTAREA' || el.tagName === 'SELECT') return true;
  if (el.tagName === 'INPUT') {
    const type = (el as HTMLInputElement).type?.toLowerCase();
    return type !== 'checkbox' && type !== 'radio' && type !== 'range' && type !== 'button' && type !== 'submit';
  }
  return false;
}

/**
 * Listens to window.visualViewport resize/scroll & orientationchange events to detect soft keyboards
 * across both iOS (overlay viewport where 100dvh stays tall) and Android (`resizes-content`).
 * Updates `--keyboard-inset`, `--visual-viewport-height`, and `html[data-keyboard-open]`.
 */
export function useMobileKeyboardViewport() {
  useEffect(() => {
    if (typeof window === 'undefined' || !window.visualViewport) return;

    const baselineByOrientation: Record<'portrait' | 'landscape', number> = {
      portrait: window.innerHeight >= window.innerWidth ? window.innerHeight : 0,
      landscape: window.innerWidth > window.innerHeight ? window.innerHeight : 0,
    };

    let rafId: number | null = null;
    let orientTimerId: number | null = null;
    let lastAppliedInset = -1;
    let lastAppliedVvHeight = -1;
    let lastAppliedOpen: 'true' | 'false' | '' = '';
    let lastRawVvHeight = Math.round(window.visualViewport.height);

    const applyMetrics = () => {
      rafId = null;
      const viewport = window.visualViewport;
      if (!viewport) return;

      const currentVvHeight = Math.round(viewport.height);
      lastRawVvHeight = currentVvHeight;

      const orientKey: 'portrait' | 'landscape' =
        window.innerWidth > window.innerHeight ? 'landscape' : 'portrait';
      if (!isEditableElementFocused() && window.innerHeight > baselineByOrientation[orientKey]) {
        baselineByOrientation[orientKey] = window.innerHeight;
      }

      // iOS WebKit: layout window.innerHeight remains full height while visualViewport.height shrinks
      const iosInset = Math.max(0, Math.round(window.innerHeight - viewport.height));
      // Android Chrome (resizes-content): both window.innerHeight and visualViewport.height shrink together
      const baseline = baselineByOrientation[orientKey] || window.innerHeight;
      const androidShrink = isEditableElementFocused()
        ? Math.max(0, Math.round(baseline - viewport.height))
        : 0;

      // Only suppress pure pinch-zoom when no keyboard shrink is active
      if (viewport.scale > 1.05 && iosInset < 80 && androidShrink < 80) {
        const nextVv = window.innerHeight;
        if (lastAppliedInset !== 0 || lastAppliedVvHeight !== nextVv || lastAppliedOpen !== 'false') {
          lastAppliedInset = 0;
          lastAppliedVvHeight = nextVv;
          lastAppliedOpen = 'false';
          document.documentElement.style.setProperty('--keyboard-inset', '0px');
          document.documentElement.style.setProperty('--visual-viewport-height', `${nextVv}px`);
          document.documentElement.dataset.keyboardOpen = 'false';
        }
        return;
      }

      const isKeyboardOpen: 'true' | 'false' =
        iosInset > 80 || androidShrink > 110 ? 'true' : 'false';

      // Avoid tiny 1–2px Safari/Chrome toolbar jitter from thrashing CSS vars during typing
      const insetChanged = Math.abs(iosInset - lastAppliedInset) >= 4 || (iosInset === 0 && lastAppliedInset !== 0);
      const vvChanged = Math.abs(currentVvHeight - lastAppliedVvHeight) >= 6;
      const openChanged = isKeyboardOpen !== lastAppliedOpen;

      if (!insetChanged && !vvChanged && !openChanged) return;

      lastAppliedInset = iosInset;
      lastAppliedVvHeight = currentVvHeight;
      lastAppliedOpen = isKeyboardOpen;

      document.documentElement.style.setProperty('--keyboard-inset', `${iosInset}px`);
      document.documentElement.style.setProperty('--visual-viewport-height', `${currentVvHeight}px`);
      document.documentElement.dataset.keyboardOpen = isKeyboardOpen;
    };

    const scheduleResize = () => {
      if (rafId !== null) return;
      rafId = window.requestAnimationFrame(applyMetrics);
    };

    const handleScroll = () => {
      const viewport = window.visualViewport;
      if (!viewport) return;
      // Ignore pure caret-pan scroll ticks when visual viewport height hasn't materially changed
      if (Math.abs(Math.round(viewport.height) - lastRawVvHeight) < 8) return;
      scheduleResize();
    };

    const handleOrientation = () => {
      const orientKey: 'portrait' | 'landscape' =
        window.innerWidth > window.innerHeight ? 'landscape' : 'portrait';
      baselineByOrientation[orientKey] = 0;
      if (orientTimerId !== null) window.clearTimeout(orientTimerId);
      orientTimerId = window.setTimeout(applyMetrics, 120);
    };

    window.visualViewport.addEventListener('resize', scheduleResize);
    window.visualViewport.addEventListener('scroll', handleScroll);
    window.addEventListener('orientationchange', handleOrientation);
    window.addEventListener('focusin', scheduleResize);
    window.addEventListener('focusout', scheduleResize);

    applyMetrics();

    return () => {
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      if (orientTimerId !== null) window.clearTimeout(orientTimerId);
      window.visualViewport?.removeEventListener('resize', scheduleResize);
      window.visualViewport?.removeEventListener('scroll', handleScroll);
      window.removeEventListener('orientationchange', handleOrientation);
      window.removeEventListener('focusin', scheduleResize);
      window.removeEventListener('focusout', scheduleResize);
      document.documentElement.style.removeProperty('--keyboard-inset');
      document.documentElement.style.removeProperty('--visual-viewport-height');
      delete document.documentElement.dataset.keyboardOpen;
    };
  }, []);
}
