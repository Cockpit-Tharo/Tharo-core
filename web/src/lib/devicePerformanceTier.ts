'use client';

export type DevicePerfTier = 'high' | 'balanced' | 'lite';

export const SALON_PERF_TIER_STORAGE_KEY = 'tharo_salon_perf_tier_v1';

const TIER_RANK: Record<DevicePerfTier, number> = {
  lite: 0,
  balanced: 1,
  high: 2,
};

function isValidPerfTier(val: string | null): val is DevicePerfTier {
  return val === 'high' || val === 'balanced' || val === 'lite';
}

function readCachedPerfTier(): DevicePerfTier | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.sessionStorage.getItem(SALON_PERF_TIER_STORAGE_KEY);
    return isValidPerfTier(raw) ? raw : null;
  } catch {
    return null;
  }
}

function persistPerfTier(tier: DevicePerfTier): void {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.setItem(SALON_PERF_TIER_STORAGE_KEY, tier);
  } catch {
    // Ignore storage errors in private browsing
  }
}

function prefersReducedCompositing(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
  try {
    return (
      window.matchMedia('(prefers-reduced-motion: reduce)').matches ||
      window.matchMedia('(prefers-reduced-transparency: reduce)').matches
    );
  } catch {
    return false;
  }
}

function computeHardwareTier(): DevicePerfTier {
  if (typeof window === 'undefined') return 'high';
  if (prefersReducedCompositing()) return 'lite';

  const nav = window.navigator as Navigator & { deviceMemory?: number };
  const isCoarse =
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(pointer: coarse)').matches;
  const hwCores = typeof nav.hardwareConcurrency === 'number' ? nav.hardwareConcurrency : 8;
  const devMem = typeof nav.deviceMemory === 'number' ? nav.deviceMemory : undefined;

  if (isCoarse && (hwCores <= 4 || (typeof devMem === 'number' && devMem <= 3))) {
    return 'lite';
  }

  const ua = nav.userAgent || '';
  const isIosWebKit =
    /iP(hone|ad|od)/i.test(ua) ||
    (nav.platform === 'MacIntel' && (nav.maxTouchPoints || 0) > 1);

  if (isIosWebKit || (isCoarse && window.innerWidth <= 767)) {
    return 'balanced';
  }

  return 'high';
}

export function detectInitialPerfTier(): DevicePerfTier {
  const hardwareTier = computeHardwareTier();
  if (hardwareTier === 'lite') return 'lite';
  const cached = readCachedPerfTier();
  if (cached && TIER_RANK[cached] < TIER_RANK[hardwareTier]) {
    return cached;
  }
  return hardwareTier;
}

function stepDownTier(current: DevicePerfTier): DevicePerfTier {
  if (current === 'high') return 'balanced';
  return 'lite';
}

export function subscribeAdaptivePerfTier(
  onTierChange: (tier: DevicePerfTier) => void
): () => void {
  if (typeof window === 'undefined') return () => {};

  let currentTier = detectInitialPerfTier();
  let stopped = false;
  let rafId: number | null = null;
  let startTimerId: number | null = null;
  const deltas: number[] = [];
  let sampleStartTs = 0;
  let lastFrameTs = 0;
  let hasSampled = false;

  const emitTier = (next: DevicePerfTier, persist = false) => {
    if (stopped || next === currentTier) return;
    currentTier = next;
    if (persist) {
      persistPerfTier(next);
    }
    onTierChange(next);
  };

  const motionMql =
    typeof window.matchMedia === 'function'
      ? window.matchMedia('(prefers-reduced-motion: reduce)')
      : null;
  const transparencyMql =
    typeof window.matchMedia === 'function'
      ? window.matchMedia('(prefers-reduced-transparency: reduce)')
      : null;

  const handleAccessibilityChange = () => {
    if (prefersReducedCompositing()) {
      emitTier('lite', false);
    }
  };

  motionMql?.addEventListener?.('change', handleAccessibilityChange);
  transparencyMql?.addEventListener?.('change', handleAccessibilityChange);

  const runRafSampling = () => {
    if (stopped || hasSampled || currentTier === 'lite') return;
    if (window.innerWidth > 767) return;
    if (document.visibilityState !== 'visible') return;

    hasSampled = true;
    deltas.length = 0;
    sampleStartTs = 0;
    lastFrameTs = 0;

    const tick = (now: number) => {
      if (stopped) return;
      if (window.innerWidth > 767 || document.visibilityState !== 'visible') {
        rafId = null;
        return;
      }
      if (sampleStartTs === 0) {
        sampleStartTs = now;
        lastFrameTs = now;
        rafId = window.requestAnimationFrame(tick);
        return;
      }

      const dt = now - lastFrameTs;
      lastFrameTs = now;
      // Ignore single huge background-tab suspension pauses (> 250ms)
      if (dt > 0 && dt < 250) {
        deltas.push(dt);
      }

      if (now - sampleStartTs < 800) {
        rafId = window.requestAnimationFrame(tick);
        return;
      }

      rafId = null;
      if (deltas.length >= 6 && window.innerWidth <= 767) {
        const sorted = deltas.slice().sort((a, b) => a - b);
        const mid = Math.floor(sorted.length / 2);
        const median =
          sorted.length % 2 === 0
            ? (sorted[mid - 1] + sorted[mid]) / 2
            : sorted[mid];
        if (median > 28) {
          const downgraded = stepDownTier(currentTier);
          emitTier(downgraded, true);
        }
      }
    };

    rafId = window.requestAnimationFrame(tick);
  };

  const triggerOnFirstInteraction = () => {
    if (hasSampled || stopped) return;
    if (startTimerId !== null) {
      window.clearTimeout(startTimerId);
      startTimerId = null;
    }
    runRafSampling();
  };

  if (currentTier !== 'lite') {
    window.addEventListener('touchstart', triggerOnFirstInteraction, { passive: true, once: true });
    window.addEventListener('pointerdown', triggerOnFirstInteraction, { passive: true, once: true });
    window.addEventListener('scroll', triggerOnFirstInteraction, { passive: true, once: true, capture: true });
    // Also run an initial 800ms sample shortly after mount on <= 767px
    startTimerId = window.setTimeout(() => {
      startTimerId = null;
      runRafSampling();
    }, 250);
  }

  return () => {
    stopped = true;
    if (startTimerId !== null) window.clearTimeout(startTimerId);
    if (rafId !== null) window.cancelAnimationFrame(rafId);
    window.removeEventListener('touchstart', triggerOnFirstInteraction);
    window.removeEventListener('pointerdown', triggerOnFirstInteraction);
    window.removeEventListener('scroll', triggerOnFirstInteraction, true);
    motionMql?.removeEventListener?.('change', handleAccessibilityChange);
    transparencyMql?.removeEventListener?.('change', handleAccessibilityChange);
  };
}
