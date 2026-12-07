'use client';

import { useEffect } from 'react';

/**
 * Listens to window.visualViewport resize events to calculate soft keyboard insets.
 * Solves the critical iOS Safari WebKit bug where 100dvh does not shrink when the software keyboard opens,
 * dynamically updating the CSS variable `--keyboard-inset` on document.documentElement.
 */
export function useMobileKeyboardViewport() {
  useEffect(() => {
    if (typeof window === 'undefined' || !window.visualViewport) return;

    const handleResize = () => {
      const viewport = window.visualViewport;
      if (!viewport) return;

      // Ignore visualViewport shrinks triggered purely by pinch-to-zoom
      if (viewport.scale > 1.05) {
        document.documentElement.style.setProperty('--keyboard-inset', '0px');
        document.documentElement.style.setProperty('--visual-viewport-height', `${window.innerHeight}px`);
        document.documentElement.dataset.keyboardOpen = 'false';
        return;
      }

      // Account for visualViewport offsetTop + height so mobile browser chrome & iOS Safari stay aligned
      const insetHeight = Math.max(
        0,
        Math.round(window.innerHeight - viewport.height - viewport.offsetTop)
      );
      document.documentElement.style.setProperty('--keyboard-inset', `${insetHeight}px`);
      document.documentElement.style.setProperty('--visual-viewport-height', `${Math.round(viewport.height)}px`);
      document.documentElement.dataset.keyboardOpen = insetHeight > 120 ? 'true' : 'false';
    };

    window.visualViewport.addEventListener('resize', handleResize);
    window.visualViewport.addEventListener('scroll', handleResize);

    // Initial measurement
    handleResize();

    return () => {
      window.visualViewport?.removeEventListener('resize', handleResize);
      window.visualViewport?.removeEventListener('scroll', handleResize);
      document.documentElement.style.removeProperty('--keyboard-inset');
      document.documentElement.style.removeProperty('--visual-viewport-height');
      delete document.documentElement.dataset.keyboardOpen;
    };
  }, []);
}
