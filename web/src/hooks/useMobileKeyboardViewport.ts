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

      // Difference between full window inner height and active visual viewport height
      const insetHeight = Math.max(0, window.innerHeight - viewport.height);
      document.documentElement.style.setProperty('--keyboard-inset', `${insetHeight}px`);
    };

    window.visualViewport.addEventListener('resize', handleResize);
    window.visualViewport.addEventListener('scroll', handleResize);

    // Initial measurement
    handleResize();

    return () => {
      window.visualViewport?.removeEventListener('resize', handleResize);
      window.visualViewport?.removeEventListener('scroll', handleResize);
      document.documentElement.style.removeProperty('--keyboard-inset');
    };
  }, []);
}
