export interface AnchoredRectSnapshot {
  top: number;
  left: number;
  right: number;
  bottom: number;
  width: number;
  height: number;
}

export interface AnchoredMenuPlacement {
  top: number;
  left: number;
  maxHeight: number;
  openUp: boolean;
}

export interface LeftCascadePlacement {
  top: number;
  left: number;
  width: number;
  maxHeight: number;
  side: 'left' | 'right';
}

export function snapshotDomRect(el: HTMLElement | null): AnchoredRectSnapshot | null {
  if (!el) return null;
  const r = el.getBoundingClientRect();
  return {
    top: Math.round(r.top),
    left: Math.round(r.left),
    right: Math.round(r.right),
    bottom: Math.round(r.bottom),
    width: Math.round(r.width),
    height: Math.round(r.height),
  };
}

/**
 * Returns viewport and safe dashboard canvas boundaries so floating widget menus
 * and cascading Smart Stack panels never tuck beneath the left sidebar rail or clip off-screen.
 */
export function getDashboardSafeBounds(margin = 12): {
  vw: number;
  vh: number;
  offsetLeft: number;
  offsetTop: number;
  safeLeft: number;
  safeTop: number;
  rightLimit: number;
  bottomLimit: number;
} {
  if (typeof window === 'undefined') {
    return {
      vw: 1280,
      vh: 800,
      offsetLeft: 0,
      offsetTop: 0,
      safeLeft: margin,
      safeTop: 52,
      rightLimit: 1280 - margin,
      bottomLimit: 800 - margin,
    };
  }
  const vv = window.visualViewport;
  const vw = vv?.width || window.innerWidth;
  const vh = vv?.height || window.innerHeight;
  const offsetLeft = vv?.offsetLeft || 0;
  const offsetTop = vv?.offsetTop || 0;

  let sidebarRight = offsetLeft + margin;
  if (vw >= 1024 && typeof document !== 'undefined') {
    const aside = document
      .querySelector('[data-testid="features-collapse-toggle"]')
      ?.closest('aside');
    if (aside) {
      const aRect = aside.getBoundingClientRect();
      if (aRect.width > 20 && aRect.right > 0 && aRect.right < vw - 220) {
        sidebarRight = Math.max(sidebarRight, Math.round(aRect.right) + 8);
      }
    }
  }

  let headerBottom = offsetTop + 48;
  if (typeof document !== 'undefined') {
    const header = document.querySelector('header');
    if (header) {
      const hRect = header.getBoundingClientRect();
      if (hRect.height > 20 && hRect.bottom > 0 && hRect.bottom < 120) {
        headerBottom = Math.max(headerBottom, Math.round(hRect.bottom) + 6);
      }
    }
  }

  return {
    vw,
    vh,
    offsetLeft,
    offsetTop,
    safeLeft: sidebarRight,
    safeTop: headerBottom,
    rightLimit: offsetLeft + vw - margin,
    bottomLimit: offsetTop + vh - (vw < 1024 ? Math.max(margin, 86) : margin),
  };
}

/**
 * Anchors the widget or Hero `...` popover cleanly below the `...` trigger button
 * (right-aligned to `triggerRect.right`), using actual measured height once mounted and
 * flipping upward only when space below cannot comfortably display the menu.
 */
export function computeAnchoredMenuPosition(
  triggerRect: AnchoredRectSnapshot,
  menuWidth: number,
  measuredHeight: number
): AnchoredMenuPlacement {
  const { safeLeft, safeTop, rightLimit, bottomLimit } = getDashboardSafeBounds(12);
  const gap = 6;

  const clampedLeft = Math.max(
    safeLeft,
    Math.min(triggerRect.right - menuWidth, rightLimit - menuWidth)
  );

  const spaceBelow = Math.max(120, bottomLimit - (triggerRect.bottom + gap));
  const spaceAbove = Math.max(120, triggerRect.top - gap - safeTop);
  const effectiveH = Math.max(120, measuredHeight);
  const openUp = spaceBelow < Math.min(effectiveH, 168) && spaceAbove > spaceBelow;

  const maxHeight = Math.max(140, Math.min(440, openUp ? spaceAbove : spaceBelow));
  const renderH = Math.min(effectiveH, maxHeight);
  const rawTop = openUp ? triggerRect.top - gap - renderH : triggerRect.bottom + gap;
  const top = Math.max(safeTop, Math.min(rawTop, bottomLimit - renderH));

  return {
    top: Math.round(top),
    left: Math.round(clampedLeft),
    maxHeight: Math.round(maxHeight),
    openUp,
  };
}

/**
 * Anchors the Smart Stack panel directly to the LEFT of the open `...` widget menu
 * (mirroring macOS cascading settings sheets with an 8px horizontal gutter).
 * Falls back cleanly to the right side or narrow mobile bounds only if the left edge is constrained.
 */
export function computeLeftCascadePosition(
  menuRect: AnchoredRectSnapshot,
  preferredWidth = 312,
  measuredHeight = 340
): LeftCascadePlacement {
  const { vw, safeLeft, safeTop, rightLimit, bottomLimit } = getDashboardSafeBounds(12);
  const gutter = 8;
  const width = Math.max(220, Math.min(preferredWidth, vw - 24));

  const fitsLeft = menuRect.left - gutter - width >= safeLeft;
  const fitsRight = menuRect.right + gutter + width <= rightLimit;
  const availH = Math.max(180, Math.min(440, bottomLimit - safeTop));
  const rawEffectiveH = Math.min(Math.max(160, measuredHeight), availH);

  let side: 'left' | 'right' = 'left';
  let left = menuRect.left - gutter - width;
  let top = Math.max(safeTop, Math.min(menuRect.top, bottomLimit - rawEffectiveH));
  let maxHeight = availH;

  if (!fitsLeft) {
    if (fitsRight) {
      side = 'right';
      left = menuRect.right + gutter;
    } else {
      // Narrow mobile / constrained viewport where side-by-side would overlap the menu:
      // cascade cleanly above or below `menuRect` with zero horizontal menu overlap.
      const availAbove = Math.floor(menuRect.top - gutter - safeTop);
      const availBelow = Math.floor(bottomLimit - (menuRect.bottom + gutter));
      const alignedLeft = Math.max(safeLeft, Math.min(menuRect.right - width, rightLimit - width));

      if (availAbove >= Math.min(rawEffectiveH, 180) && (availAbove >= availBelow || availBelow < 220)) {
        side = 'left';
        left = alignedLeft;
        maxHeight = Math.max(160, Math.min(440, availAbove));
        const clampedH = Math.min(Math.max(160, measuredHeight), maxHeight);
        top = Math.max(safeTop, menuRect.top - gutter - clampedH);
      } else if (availBelow >= 160) {
        side = 'left';
        left = alignedLeft;
        maxHeight = Math.max(160, Math.min(440, availBelow));
        top = menuRect.bottom + gutter;
      } else {
        const leftSpace = menuRect.left - gutter - safeLeft;
        const rightSpace = rightLimit - (menuRect.right + gutter);
        if (rightSpace > leftSpace) {
          side = 'right';
          left = Math.max(safeLeft, Math.min(menuRect.right + gutter, rightLimit - width));
        } else {
          side = 'left';
          left = Math.max(12, Math.min(menuRect.left - gutter - width, rightLimit - width));
        }
      }
    }
  }

  return {
    top: Math.round(top),
    left: Math.round(left),
    width: Math.round(width),
    maxHeight: Math.round(maxHeight),
    side,
  };
}
