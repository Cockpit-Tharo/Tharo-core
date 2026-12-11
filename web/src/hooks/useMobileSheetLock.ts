'use client';

import { useEffect } from 'react';

let activeMobileSheetLocks = 0;
let savedBodyOverflow = '';

/**
 * Coordinates mobile sheet locks (`data-salon-sheet-open`, background scroll lock)
 * safely across nested or sequential overlays (`SalonSplitInspector`, `SalonAdaptiveFilterDrawer`, etc.).
 */
export function useMobileSheetLock(active: boolean): void {
  useEffect(() => {
    if (!active || typeof document === 'undefined') return;

    if (activeMobileSheetLocks === 0) {
      savedBodyOverflow = document.body.style.overflow;
      document.body.style.overflow = 'hidden';
      document.documentElement.dataset.salonSheetOpen = 'true';
    }
    activeMobileSheetLocks += 1;

    return () => {
      activeMobileSheetLocks = Math.max(0, activeMobileSheetLocks - 1);
      if (activeMobileSheetLocks === 0) {
        document.body.style.overflow = savedBodyOverflow;
        delete document.documentElement.dataset.salonSheetOpen;
      }
    };
  }, [active]);
}
