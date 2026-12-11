'use client';

import React, {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';
import { AnimatePresence, motion, MotionConfig } from 'framer-motion';
import { ChevronRight, Grid3x3 } from 'lucide-react';
import { SalonSegmentedControl } from './SalonSegmentedControl';
import {
  SALON_BENTO_STATUS_SURFACES,
  SALON_STATUS_BADGE_BASE,
} from './SalonStatusTheme';

export type AtlasGroupDimension = 'domain' | 'alpha' | 'date' | 'page';

export interface SalonAtlasItem {
  id: string;
  index: number;
  title: string;
  titleClassName?: string;
  titleTooltip?: string;
  subtitle?: string;
  metric?: string;
  statusLabel?: string;
  statusBadgeClass?: string;
  secondaryBadge?: string;
  secondaryBadgeClass?: string;
  statusTone?: 'neutral' | 'teal' | 'amber' | 'rose';
  domainGroup: string;
  dateValue?: string | Date | number | null;
  isSelected?: boolean;
}

export interface SalonAtlasCluster {
  key: string;
  label: string;
  items: SalonAtlasItem[];
}

export interface SalonViewOptionItem {
  value: string;
  label: string;
  icon: React.ReactNode;
  title?: string;
  enableAtlasDoubleClick?: boolean;
}

export interface SalonActiveAtlasMeta {
  layoutId: string;
  itemCount: number;
  clusterCount: number;
}

// ── Shared External Stores for Atlas Metadata (Toolbar Pill) & Filter-Drawer Grouping ──
let currentActiveAtlasMeta: SalonActiveAtlasMeta | null = null;
const atlasMetaListeners = new Set<() => void>();

function emitAtlasMeta() {
  atlasMetaListeners.forEach((cb) => cb());
}

export function publishActiveAtlasMeta(meta: SalonActiveAtlasMeta | null): void {
  if (
    currentActiveAtlasMeta?.layoutId === meta?.layoutId &&
    currentActiveAtlasMeta?.itemCount === meta?.itemCount &&
    currentActiveAtlasMeta?.clusterCount === meta?.clusterCount
  ) {
    return;
  }
  currentActiveAtlasMeta = meta;
  emitAtlasMeta();
}

export function useSalonActiveAtlasMeta(): SalonActiveAtlasMeta | null {
  return useSyncExternalStore(
    (cb) => {
      atlasMetaListeners.add(cb);
      return () => atlasMetaListeners.delete(cb);
    },
    () => currentActiveAtlasMeta,
    () => null
  );
}

const atlasGroupByState = new Map<string, AtlasGroupDimension>();
const atlasGroupListeners = new Set<() => void>();

export function setSalonAtlasGroupBy(layoutId: string, dim: AtlasGroupDimension): void {
  if (atlasGroupByState.get(layoutId) === dim) return;
  atlasGroupByState.set(layoutId, dim);
  atlasGroupListeners.forEach((cb) => cb());
}

export function useSalonAtlasGroupBy(
  layoutId: string,
  defaultGroupBy: AtlasGroupDimension = 'domain'
): [AtlasGroupDimension, (next: AtlasGroupDimension) => void] {
  const value = useSyncExternalStore(
    (cb) => {
      atlasGroupListeners.add(cb);
      return () => atlasGroupListeners.delete(cb);
    },
    () => atlasGroupByState.get(layoutId) ?? defaultGroupBy,
    () => defaultGroupBy
  );
  const setValue = useCallback(
    (next: AtlasGroupDimension) => setSalonAtlasGroupBy(layoutId, next),
    [layoutId]
  );
  return [value, setValue];
}

export const SALON_ATLAS_VIEW_OPTION = {
  value: 'atlas' as const,
  label: 'Atlas Zoom View',
  icon: <Grid3x3 className="w-3.5 h-3.5 shrink-0" />,
};

/**
 * Merges Atlas Zoom into the existing Grid View button (double-click Grid to toggle Atlas)
 * without adding a separate 3rd toolbar icon.
 */
export function appendAtlasViewOption<
  T extends { value: string; label: string; icon: React.ReactNode },
>(options: T[]): Array<T & Partial<SalonViewOptionItem>> {
  return options.map((opt) =>
    opt.value === 'grid'
      ? {
        ...opt,
        title: 'Grid View (Double-click for Atlas Zoom)',
        enableAtlasDoubleClick: true,
      }
      : opt
  );
}

export function computeAtlasTargetPage(index: number, gridPageSize: number): number {
  const safeSize = Math.max(1, gridPageSize);
  return Math.floor(Math.max(0, index) / safeSize) + 1;
}

function parseMonthBucket(raw?: string | Date | number | null): {
  key: string;
  label: string;
  sortTs: number;
} {
  if (!raw) {
    return { key: '__undated__', label: 'Other Records', sortTs: -1 };
  }
  const dt = raw instanceof Date ? raw : new Date(raw);
  if (Number.isNaN(dt.getTime())) {
    return { key: '__undated__', label: 'Other Records', sortTs: -1 };
  }
  const monthStart = new Date(dt.getFullYear(), dt.getMonth(), 1).getTime();
  const label = dt.toLocaleDateString('en-IN', { month: 'short', year: 'numeric' });
  return {
    key: `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`,
    label,
    sortTs: monthStart,
  };
}

export function groupAtlasItems(
  items: SalonAtlasItem[],
  groupBy: AtlasGroupDimension,
  gridPageSize: number = 9
): SalonAtlasCluster[] {
  if (items.length === 0) return [];

  if (groupBy === 'page') {
    const safeSize = Math.max(1, gridPageSize);
    const totalPages = Math.max(1, Math.ceil(items.length / safeSize));
    const clusters: SalonAtlasCluster[] = [];
    for (let page = 1; page <= totalPages; page++) {
      const startIdx = (page - 1) * safeSize;
      const slice = items.slice(startIdx, startIdx + safeSize);
      if (slice.length === 0) continue;
      clusters.push({
        key: String(page),
        label: `Page ${page} · ${startIdx + 1}–${startIdx + slice.length}`,
        items: slice,
      });
    }
    return clusters;
  }

  if (groupBy === 'alpha') {
    const map = new Map<string, SalonAtlasItem[]>();
    items.forEach((item) => {
      const ch = String(item.title || '').trim().charAt(0).toUpperCase();
      const key = /^[A-Z]$/.test(ch) ? ch : '#';
      const bucket = map.get(key) || [];
      bucket.push(item);
      map.set(key, bucket);
    });
    return Array.from(map.entries())
      .sort(([a], [b]) => {
        if (a === '#') return 1;
        if (b === '#') return -1;
        return a.localeCompare(b);
      })
      .map(([key, bucket]) => ({
        key,
        label: key === '#' ? 'Numbers & Symbols' : `Starts with ${key}`,
        items: bucket,
      }));
  }

  if (groupBy === 'date') {
    const map = new Map<string, { label: string; sortTs: number; items: SalonAtlasItem[] }>();
    items.forEach((item) => {
      const b = parseMonthBucket(item.dateValue);
      const curr = map.get(b.key) || { label: b.label, sortTs: b.sortTs, items: [] };
      curr.items.push(item);
      map.set(b.key, curr);
    });
    return Array.from(map.entries())
      .sort(([, a], [, b]) => b.sortTs - a.sortTs)
      .map(([key, val]) => ({
        key,
        label: val.label,
        items: val.items,
      }));
  }

  // 'domain' grouping
  const domainMap = new Map<string, SalonAtlasItem[]>();
  items.forEach((item) => {
    const key = String(item.domainGroup || 'General').trim() || 'General';
    const bucket = domainMap.get(key) || [];
    bucket.push(item);
    domainMap.set(key, bucket);
  });

  return Array.from(domainMap.entries())
    .sort(([ka, a], [kb, b]) => {
      if (b.length !== a.length) return b.length - a.length;
      return ka.localeCompare(kb);
    })
    .map(([key, bucket]) => ({
      key,
      label: key,
      items: bucket,
    }));
}

export function useSalonAtlasReturnPulse(durationMs: number = 1300) {
  const [highlightedId, setHighlightedId] = useState<string | null>(null);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current) {
        window.clearTimeout(timerRef.current);
      }
    };
  }, []);

  const triggerHighlight = useCallback(
    (id: string) => {
      setHighlightedId(id);
      if (timerRef.current) {
        window.clearTimeout(timerRef.current);
      }
      timerRef.current = window.setTimeout(() => {
        setHighlightedId((prev) => (prev === id ? null : prev));
      }, durationMs);
    },
    [durationMs]
  );

  return [highlightedId, triggerHighlight] as const;
}

export interface UseSalonAnchorPageOptions<T> {
  items: readonly T[];
  getItemId: (item: T, index: number) => string;
  activeId?: string | null;
  pageSize: number;
  currentPage: number;
  onPageChange: (nextPage: number) => void;
  isActive?: boolean;
}

/**
 * Keeps the user's selected/active card OR top visible item anchored to the correct
 * pagination page whenever `dynamicPageSize` changes (for example when opening or closing
 * the Filter Rail or Right Inspector Drawer), preventing any card shuffling or page jumps.
 */
export function useSalonAnchorPage<T>({
  items,
  getItemId,
  activeId,
  pageSize,
  currentPage,
  onPageChange,
  isActive = true,
}: UseSalonAnchorPageOptions<T>): void {
  const prevPageSizeRef = useRef<number>(pageSize);
  const prevPageRef = useRef<number>(currentPage);
  const lastTrackedActiveIdRef = useRef<string | null>(null);
  const getItemIdRef = useRef(getItemId);
  const onPageChangeRef = useRef(onPageChange);

  useLayoutEffect(() => {
    getItemIdRef.current = getItemId;
    onPageChangeRef.current = onPageChange;
  });

  useLayoutEffect(() => {
    const prevSize = prevPageSizeRef.current;
    const prevPage = prevPageRef.current;
    prevPageSizeRef.current = pageSize;
    prevPageRef.current = currentPage;

    if (!isActive || items.length === 0 || pageSize <= 0) return;

    const totalPages = Math.max(1, Math.ceil(items.length / pageSize));
    const safeCurrent = Math.min(Math.max(1, currentPage), totalPages);
    const sizeChanged = prevSize !== pageSize && prevSize > 0;

    if (activeId) {
      const idx = items.findIndex((item, i) => getItemIdRef.current(item, i) === activeId);
      const activeJustActivated = lastTrackedActiveIdRef.current !== activeId;
      lastTrackedActiveIdRef.current = activeId;

      if (idx >= 0) {
        const targetPage = Math.floor(idx / pageSize) + 1;
        if (activeJustActivated) {
          if (targetPage !== safeCurrent) {
            onPageChangeRef.current(targetPage);
            return;
          }
        } else if (sizeChanged) {
          const prevStart = Math.max(0, (prevPage - 1) * prevSize);
          const prevEnd = prevPage * prevSize;
          if (idx >= prevStart && idx < prevEnd) {
            if (targetPage !== safeCurrent) {
              onPageChangeRef.current(targetPage);
            }
            return;
          }
          const anchorIndex = Math.min(items.length - 1, prevStart);
          const fallbackPage = Math.floor(anchorIndex / pageSize) + 1;
          if (fallbackPage !== safeCurrent) {
            onPageChangeRef.current(fallbackPage);
          }
          return;
        }
      }
    } else {
      lastTrackedActiveIdRef.current = null;
      if (sizeChanged) {
        const anchorIndex = Math.min(items.length - 1, Math.max(0, (prevPage - 1) * prevSize));
        const targetPage = Math.floor(anchorIndex / pageSize) + 1;
        if (targetPage !== safeCurrent) {
          onPageChangeRef.current(targetPage);
          return;
        }
      }
    }

    if (safeCurrent !== currentPage) {
      onPageChangeRef.current(safeCurrent);
    }
  }, [activeId, currentPage, isActive, items, pageSize]);
}

/**
 * Smoothly keeps a selected grid card (`data-salon-selected="true"`) inside the scroll
 * container's visible bounds whenever drawer reflow moves cards across rows.
 */
export function useSalonScrollSelectedIntoView(
  containerRef: React.RefObject<HTMLElement | null>,
  selectedKey: string | null | undefined,
  isActive: boolean = true
): void {
  const lastScrolledKeyRef = useRef<string | null>(null);

  useEffect(() => {
    if (!isActive || !selectedKey) {
      lastScrolledKeyRef.current = null;
      return;
    }
    if (lastScrolledKeyRef.current === selectedKey) return;
    lastScrolledKeyRef.current = selectedKey;

    const scrollSelectedIntoView = () => {
      const container = containerRef.current;
      if (!container) return;
      const selectedEl = Array.from(
        container.querySelectorAll<HTMLElement>('[data-salon-selected="true"]')
      ).find((el) => el.offsetParent !== null && el.getBoundingClientRect().height > 0);
      if (!selectedEl) return;

      // Resolve the nearest actual scrollable container up to (and including) containerRef
      let scrollHost: HTMLElement | null = null;
      let cursor: HTMLElement | null = selectedEl.parentElement;
      while (cursor) {
        if (cursor.scrollHeight > cursor.clientHeight + 2) {
          const ovY = window.getComputedStyle(cursor).overflowY;
          if (ovY === 'auto' || ovY === 'scroll') {
            scrollHost = cursor;
            break;
          }
        }
        if (cursor === container) break;
        cursor = cursor.parentElement;
      }
      if (!scrollHost && container.scrollHeight > container.clientHeight + 2) {
        scrollHost = container;
      }
      if (!scrollHost) return;

      const cRect = scrollHost.getBoundingClientRect();
      const eRect = selectedEl.getBoundingClientRect();
      if (eRect.height <= 0) return;
      if (eRect.top < cRect.top + 6) {
        scrollHost.scrollTo({
          top: Math.max(0, scrollHost.scrollTop + (eRect.top - cRect.top) - 8),
          behavior: 'smooth',
        });
      } else if (eRect.bottom > cRect.bottom - 6) {
        scrollHost.scrollTo({
          top: scrollHost.scrollTop + (eRect.bottom - cRect.bottom) + 12,
          behavior: 'smooth',
        });
      }
    };

    const rafId = window.requestAnimationFrame(scrollSelectedIntoView);
    const timerId = window.setTimeout(scrollSelectedIntoView, 235);
    return () => {
      window.cancelAnimationFrame(rafId);
      window.clearTimeout(timerId);
    };
  }, [containerRef, isActive, selectedKey]);
}

export interface UseSalonGridZoomGestureOptions {
  containerRef: React.RefObject<HTMLElement | null>;
  isGrid: boolean;
  isAtlas: boolean;
  onZoomOut: () => void;
  onZoomIn: () => void;
}

interface WebKitGestureEvent extends UIEvent {
  scale?: number;
  clientX?: number;
  clientY?: number;
}

interface PinchTargetSnapshot {
  clientX: number | null;
  clientY: number | null;
  target: EventTarget | null;
}

type AtlasClusterFocusHandler = (clusterKey?: string | null) => void;

const ATLAS_ZOOM_COOLDOWN_MS = 420;
const WHEEL_IDLE_RESET_MS = 180;
const WHEEL_PINCH_THRESHOLD = 32;
const GESTURE_ZOOM_IN_SCALE = 1.15;
const GESTURE_ZOOM_OUT_SCALE = 0.85;
const TOUCH_PINCH_IN_RATIO = 1.16;
const TOUCH_PINCH_OUT_RATIO = 0.84;

const atlasClusterFocusRegistry = new WeakMap<HTMLElement, AtlasClusterFocusHandler>();
const handledPinchZoomEvents = new WeakSet<Event>();
let sharedZoomCooldownUntil = 0;

function readTouchPinchMetrics(touches: TouchList): {
  distance: number;
  midX: number;
  midY: number;
} | null {
  if (touches.length !== 2) return null;
  const t0 = touches[0];
  const t1 = touches[1];
  const dx = t1.clientX - t0.clientX;
  const dy = t1.clientY - t0.clientY;
  return {
    distance: Math.hypot(dx, dy),
    midX: (t0.clientX + t1.clientX) / 2,
    midY: (t0.clientY + t1.clientY) / 2,
  };
}

function triggerAtlasClusterFocus(
  hostEl: HTMLElement,
  snapshot: PinchTargetSnapshot
): boolean {
  const { clientX, clientY, target } = snapshot;
  const targetEl =
    target instanceof Element
      ? target
      : target instanceof Node
      ? target.parentElement
      : null;

  const hitEl =
    typeof clientX === 'number' &&
    typeof clientY === 'number' &&
    Number.isFinite(clientX) &&
    Number.isFinite(clientY) &&
    (clientX > 0 || clientY > 0)
      ? document.elementFromPoint(clientX, clientY)
      : targetEl;

  const clusterEl =
    hitEl?.closest<HTMLElement>('[data-salon-atlas-cluster]') ??
    targetEl?.closest<HTMLElement>('[data-salon-atlas-cluster]') ??
    null;

  const atlasEl =
    hostEl.hasAttribute('data-salon-atlas-root')
      ? hostEl
      : hitEl?.closest<HTMLElement>('[data-salon-atlas-root]') ??
        targetEl?.closest<HTMLElement>('[data-salon-atlas-root]') ??
        hostEl.querySelector<HTMLElement>('[data-salon-atlas-root]');

  if (!atlasEl) return false;
  const focusHandler = atlasClusterFocusRegistry.get(atlasEl);
  if (!focusHandler) return false;

  const clusterKey = clusterEl?.getAttribute('data-salon-atlas-cluster') ?? null;
  focusHandler(clusterKey);
  return true;
}

function attachPinchZoomListeners(
  el: HTMLElement,
  options: {
    isGrid: boolean;
    isAtlas: boolean;
    onZoomOut: () => void;
    onZoomIn: (snapshot: PinchTargetSnapshot) => void;
  }
): () => void {
  let deltaAccum = 0;
  let lastWheelTs = 0;
  let wheelAnchor: PinchTargetSnapshot | null = null;
  let gestureAnchor: PinchTargetSnapshot | null = null;
  let touchStartDist = 0;
  let touchAnchor: PinchTargetSnapshot | null = null;

  const performZoomOut = () => {
    sharedZoomCooldownUntil = Date.now() + ATLAS_ZOOM_COOLDOWN_MS;
    deltaAccum = 0;
    wheelAnchor = null;
    gestureAnchor = null;
    touchStartDist = 0;
    touchAnchor = null;
    options.onZoomOut();
  };

  const performZoomIn = (snapshot: PinchTargetSnapshot) => {
    sharedZoomCooldownUntil = Date.now() + ATLAS_ZOOM_COOLDOWN_MS;
    deltaAccum = 0;
    wheelAnchor = null;
    gestureAnchor = null;
    touchStartDist = 0;
    touchAnchor = null;
    options.onZoomIn(snapshot);
  };

  const handleWheel = (e: WheelEvent) => {
    // Chromium encodes trackpad pinch-to-zoom as WheelEvent with ctrlKey=true & metaKey=false
    if (!e.ctrlKey || e.metaKey) return;
    e.preventDefault();
    if (handledPinchZoomEvents.has(e)) return;
    handledPinchZoomEvents.add(e);

    const now = Date.now();
    if (now < sharedZoomCooldownUntil) return;

    if (
      now - lastWheelTs > WHEEL_IDLE_RESET_MS ||
      (deltaAccum > 0 && e.deltaY < 0) ||
      (deltaAccum < 0 && e.deltaY > 0)
    ) {
      deltaAccum = 0;
      wheelAnchor = null;
    }
    lastWheelTs = now;

    if (!wheelAnchor) {
      wheelAnchor = {
        clientX: e.clientX,
        clientY: e.clientY,
        target: e.target,
      };
    }

    deltaAccum += e.deltaY;
    if (deltaAccum > WHEEL_PINCH_THRESHOLD && options.isGrid) {
      performZoomOut();
    } else if (deltaAccum < -WHEEL_PINCH_THRESHOLD && options.isAtlas) {
      const snap = wheelAnchor ?? {
        clientX: e.clientX,
        clientY: e.clientY,
        target: e.target,
      };
      performZoomIn(snap);
    }
  };

  const handleGestureStart = (e: Event) => {
    const ge = e as WebKitGestureEvent;
    e.preventDefault();
    if (handledPinchZoomEvents.has(e)) return;
    handledPinchZoomEvents.add(e);
    gestureAnchor = {
      clientX: typeof ge.clientX === 'number' ? ge.clientX : null,
      clientY: typeof ge.clientY === 'number' ? ge.clientY : null,
      target: e.target,
    };
  };

  const handleGestureChange = (e: Event) => {
    const ge = e as WebKitGestureEvent;
    e.preventDefault();
    if (handledPinchZoomEvents.has(e)) return;
    handledPinchZoomEvents.add(e);

    const now = Date.now();
    if (now < sharedZoomCooldownUntil || typeof ge.scale !== 'number') return;

    if (ge.scale < GESTURE_ZOOM_OUT_SCALE && options.isGrid) {
      performZoomOut();
    } else if (ge.scale > GESTURE_ZOOM_IN_SCALE && options.isAtlas) {
      performZoomIn(
        gestureAnchor ?? {
          clientX: typeof ge.clientX === 'number' ? ge.clientX : null,
          clientY: typeof ge.clientY === 'number' ? ge.clientY : null,
          target: e.target,
        }
      );
    }
  };

  const handleGestureEnd = () => {
    gestureAnchor = null;
  };

  const handleTouchStart = (e: TouchEvent) => {
    if (e.touches.length !== 2) {
      touchStartDist = 0;
      touchAnchor = null;
      return;
    }
    if (handledPinchZoomEvents.has(e)) return;
    handledPinchZoomEvents.add(e);

    const metrics = readTouchPinchMetrics(e.touches);
    if (!metrics || metrics.distance <= 8) return;
    touchStartDist = metrics.distance;
    touchAnchor = {
      clientX: metrics.midX,
      clientY: metrics.midY,
      target: e.target,
    };
  };

  const handleTouchMove = (e: TouchEvent) => {
    if (e.touches.length !== 2 || touchStartDist <= 8) return;
    e.preventDefault();
    if (handledPinchZoomEvents.has(e)) return;
    handledPinchZoomEvents.add(e);

    const now = Date.now();
    if (now < sharedZoomCooldownUntil) return;

    const metrics = readTouchPinchMetrics(e.touches);
    if (!metrics) return;
    const ratio = metrics.distance / touchStartDist;

    if (ratio < TOUCH_PINCH_OUT_RATIO && options.isGrid) {
      performZoomOut();
    } else if (ratio > TOUCH_PINCH_IN_RATIO && options.isAtlas) {
      performZoomIn(
        touchAnchor ?? {
          clientX: metrics.midX,
          clientY: metrics.midY,
          target: e.target,
        }
      );
    }
  };

  const handleTouchEnd = (e: TouchEvent) => {
    if (e.touches.length < 2) {
      touchStartDist = 0;
      touchAnchor = null;
    }
  };

  el.addEventListener('wheel', handleWheel, { passive: false });
  el.addEventListener('gesturestart', handleGestureStart, { passive: false });
  el.addEventListener('gesturechange', handleGestureChange, { passive: false });
  el.addEventListener('gestureend', handleGestureEnd, { passive: true });
  el.addEventListener('touchstart', handleTouchStart, { passive: true });
  el.addEventListener('touchmove', handleTouchMove, { passive: false });
  el.addEventListener('touchend', handleTouchEnd, { passive: true });
  el.addEventListener('touchcancel', handleTouchEnd, { passive: true });

  return () => {
    el.removeEventListener('wheel', handleWheel);
    el.removeEventListener('gesturestart', handleGestureStart);
    el.removeEventListener('gesturechange', handleGestureChange);
    el.removeEventListener('gestureend', handleGestureEnd);
    el.removeEventListener('touchstart', handleTouchStart);
    el.removeEventListener('touchmove', handleTouchMove);
    el.removeEventListener('touchend', handleTouchEnd);
    el.removeEventListener('touchcancel', handleTouchEnd);
  };
}

/**
 * Connects macOS trackpad pinch gestures (`ctrlKey` wheel / WebKit `GestureEvent`),
 * two-finger touch pinch gestures, and accessible keyboard shortcuts (`Alt + -` to zoom out,
 * `Alt + =` / `Esc` to return to Grid), focusing the targeted Atlas cluster on pinch-in.
 */
export function useSalonGridZoomGesture({
  containerRef,
  isGrid,
  isAtlas,
  onZoomOut,
  onZoomIn,
}: UseSalonGridZoomGestureOptions): void {
  const onZoomOutRef = useRef(onZoomOut);
  const onZoomInRef = useRef(onZoomIn);

  useLayoutEffect(() => {
    onZoomOutRef.current = onZoomOut;
    onZoomInRef.current = onZoomIn;
  });

  useEffect(() => {
    const el = containerRef.current;
    if (!el || (!isGrid && !isAtlas)) return;

    return attachPinchZoomListeners(el, {
      isGrid,
      isAtlas,
      onZoomOut: () => onZoomOutRef.current(),
      onZoomIn: (snapshot) => {
        if (!triggerAtlasClusterFocus(el, snapshot)) {
          onZoomInRef.current();
        }
      },
    });
  }, [containerRef, isGrid, isAtlas]);

  useEffect(() => {
    if (!isGrid && !isAtlas) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }

      if (e.altKey && !e.metaKey && !e.ctrlKey && e.key === '-' && isGrid) {
        e.preventDefault();
        onZoomOut();
      } else if (
        e.altKey &&
        !e.metaKey &&
        !e.ctrlKey &&
        (e.key === '=' || e.key === '+') &&
        isAtlas
      ) {
        e.preventDefault();
        onZoomIn();
      } else if (e.key === 'Escape' && isAtlas) {
        if (document.querySelector('[role="dialog"], [role="menu"]')) return;
        e.preventDefault();
        onZoomIn();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isGrid, isAtlas, onZoomOut, onZoomIn]);
}

const ATLAS_NEUTRAL_BADGE_CLASS = `${SALON_STATUS_BADGE_BASE} ${SALON_BENTO_STATUS_SURFACES.slate}`;

function resolveFallbackAtlasBadgeClass(tone: SalonAtlasItem['statusTone']): string {
  switch (tone) {
    case 'teal':
      return `${SALON_STATUS_BADGE_BASE} ${SALON_BENTO_STATUS_SURFACES.sage}`;
    case 'amber':
      return `${SALON_STATUS_BADGE_BASE} ${SALON_BENTO_STATUS_SURFACES.pastelYellow}`;
    case 'rose':
      return `${SALON_STATUS_BADGE_BASE} ${SALON_BENTO_STATUS_SURFACES.cancelled}`;
    default:
      return ATLAS_NEUTRAL_BADGE_CLASS;
  }
}

const CLUSTER_RENDER_CAP = 120;

export interface SalonSemanticAtlasProps {
  layoutId: string;
  items: SalonAtlasItem[];
  gridPageSize: number;
  domainLabel?: string;
  onSelectItem: (item: SalonAtlasItem, targetPage: number) => void;
  onFocusGroup?: (groupKey: string, groupBy: AtlasGroupDimension) => void;
  onExitAtlas: () => void;
  defaultGroupBy?: AtlasGroupDimension;
  className?: string;
}

export interface SalonAtlasFilterSectionProps {
  layoutId: string;
  domainLabel?: string;
  hasDateValues?: boolean;
  isVisible: boolean;
  defaultGroupBy?: AtlasGroupDimension;
}

/**
 * Grouping pills (`Segment / Category / Status | A–Z | Month | Pages`) mounted directly inside
 * the Left Filter Drawer whenever Atlas View is active, keeping the Atlas canvas ultra-clean.
 */
export const SalonAtlasFilterSection: React.FC<SalonAtlasFilterSectionProps> = ({
  layoutId,
  domainLabel = 'Group',
  hasDateValues = false,
  isVisible,
  defaultGroupBy = 'domain',
}) => {
  const [groupBy, setGroupBy] = useSalonAtlasGroupBy(layoutId, defaultGroupBy);

  if (!isVisible) return null;

  const options: Array<{ value: AtlasGroupDimension; label: string }> = [
    { value: 'domain', label: domainLabel },
    { value: 'alpha', label: 'A–Z' },
    ...(hasDateValues ? [{ value: 'date' as const, label: 'Month' }] : []),
    { value: 'page', label: 'Pages' },
  ];

  return (
    <div className="rounded-xl bg-white/70 dark:bg-white/[0.04] border border-slate-200/80 dark:border-white/[0.08] p-2 space-y-1.5">
      <div className="px-1 flex items-center justify-between gap-2">
        <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300 tracking-tight">
          Group Atlas By
        </span>
      </div>
      <SalonSegmentedControl<AtlasGroupDimension>
        layoutId={`${layoutId}-filter-groupby`}
        ariaLabel="Group Atlas By"
        compact={false}
        equalWidth
        className="w-full"
        buttonClassName="px-1.5 text-[11px]"
        value={groupBy === 'date' && !hasDateValues ? 'domain' : groupBy}
        onChange={setGroupBy}
        options={options}
      />
    </div>
  );
};

/**
 * macOS 26 Tahoe & Golden Gate Semantic Zoom Atlas view for scanning hundreds of records in
 * grouped translucent clusters and micro-tiles, with deterministic 1-click zoom to any target card.
 */
export const SalonSemanticAtlas: React.FC<SalonSemanticAtlasProps> = ({
  layoutId,
  items,
  gridPageSize,
  onSelectItem,
  onFocusGroup,
  onExitAtlas,
  defaultGroupBy = 'domain',
  className = '',
}) => {
  const hasDateValues = useMemo(
    () => items.some((it) => Boolean(it.dateValue)),
    [items]
  );

  const [selectedGroupBy] = useSalonAtlasGroupBy(layoutId, defaultGroupBy);
  const [expandedClusters, setExpandedClusters] = useState<Record<string, boolean>>({});

  const effectiveGroupBy: AtlasGroupDimension =
    selectedGroupBy === 'date' && !hasDateValues ? 'domain' : selectedGroupBy;

  const clusters = useMemo(
    () => groupAtlasItems(items, effectiveGroupBy, gridPageSize),
    [items, effectiveGroupBy, gridPageSize]
  );

  useEffect(() => {
    publishActiveAtlasMeta({
      layoutId,
      itemCount: items.length,
      clusterCount: clusters.length,
    });
    return () => {
      publishActiveAtlasMeta(null);
    };
  }, [layoutId, items.length, clusters.length]);

  const handleClusterHeaderClick = useCallback(
    (cluster: SalonAtlasCluster) => {
      if (effectiveGroupBy === 'page') {
        const firstItem = cluster.items[0];
        if (firstItem) {
          onSelectItem(firstItem, computeAtlasTargetPage(firstItem.index, gridPageSize));
        }
        return;
      }
      if (onFocusGroup && effectiveGroupBy === 'domain') {
        onFocusGroup(cluster.key, effectiveGroupBy);
        return;
      }
      const firstItem = cluster.items[0];
      if (firstItem) {
        onSelectItem(firstItem, computeAtlasTargetPage(firstItem.index, gridPageSize));
      }
    },
    [effectiveGroupBy, gridPageSize, onFocusGroup, onSelectItem]
  );

  const atlasRootRef = useRef<HTMLDivElement>(null);
  const onExitAtlasRef = useRef(onExitAtlas);
  const latestPinchFocusRef = useRef<AtlasClusterFocusHandler>(() => {});

  useLayoutEffect(() => {
    onExitAtlasRef.current = onExitAtlas;
    latestPinchFocusRef.current = (clusterKey) => {
      if (clusterKey) {
        const matched = clusters.find((c) => c.key === clusterKey);
        if (matched) {
          handleClusterHeaderClick(matched);
          return;
        }
      }
      onExitAtlasRef.current();
    };
  }, [clusters, handleClusterHeaderClick, onExitAtlas]);

  useEffect(() => {
    const el = atlasRootRef.current;
    if (!el) return;

    const focusCallback: AtlasClusterFocusHandler = (clusterKey) => {
      latestPinchFocusRef.current(clusterKey);
    };
    atlasClusterFocusRegistry.set(el, focusCallback);

    const detachPinch = attachPinchZoomListeners(el, {
      isGrid: false,
      isAtlas: true,
      onZoomOut: () => {},
      onZoomIn: (snapshot) => {
        if (!triggerAtlasClusterFocus(el, snapshot)) {
          onExitAtlasRef.current();
        }
      },
    });

    return () => {
      atlasClusterFocusRegistry.delete(el);
      detachPinch();
    };
  }, []);
  const selectedAtlasItemKey = useMemo(
    () => items.find((it) => it.isSelected)?.id ?? null,
    [items]
  );

  useEffect(() => {
    if (!selectedAtlasItemKey) return;
    const scrollTile = () => {
      const root = atlasRootRef.current;
      const selectedEl = root?.querySelector<HTMLElement>('[data-salon-selected="true"]');
      if (!selectedEl) return;
      let cursor: HTMLElement | null = selectedEl.parentElement;
      while (cursor && cursor !== document.body) {
        if (cursor.scrollHeight > cursor.clientHeight + 2) {
          const ovY = window.getComputedStyle(cursor).overflowY;
          if (ovY === 'auto' || ovY === 'scroll') {
            const cRect = cursor.getBoundingClientRect();
            const eRect = selectedEl.getBoundingClientRect();
            if (eRect.top < cRect.top + 6) {
              cursor.scrollTo({
                top: Math.max(0, cursor.scrollTop + (eRect.top - cRect.top) - 16),
                behavior: 'smooth',
              });
            } else if (eRect.bottom > cRect.bottom - 6) {
              cursor.scrollTo({
                top: cursor.scrollTop + (eRect.bottom - cRect.bottom) + 16,
                behavior: 'smooth',
              });
            }
            return;
          }
        }
        cursor = cursor.parentElement;
      }
    };
    const rafId = window.requestAnimationFrame(scrollTile);
    const timerId = window.setTimeout(scrollTile, 220);
    return () => {
      window.cancelAnimationFrame(rafId);
      window.clearTimeout(timerId);
    };
  }, [selectedAtlasItemKey, effectiveGroupBy]);

  return (
    <MotionConfig reducedMotion="user">
      <motion.div
        ref={atlasRootRef}
        data-salon-atlas-root={layoutId}
        key={`${layoutId}-atlas-canvas`}
        initial={{ opacity: 0, scale: 1.03 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0, scale: 1.02 }}
        transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
        className={`@container flex flex-col gap-3 min-w-0 ${className}`.trim()}
      >
        {/* Grouped Semantic Clusters + Golden Gate Concise Micro-Tiles */}
        <div className="space-y-3">
          {clusters.map((cluster) => {
            const isExpanded = Boolean(expandedClusters[cluster.key]);
            const visibleItems =
              isExpanded || cluster.items.length <= CLUSTER_RENDER_CAP
                ? cluster.items
                : cluster.items.slice(0, CLUSTER_RENDER_CAP);
            const hiddenCount = cluster.items.length - visibleItems.length;

            return (
              <section
                key={cluster.key}
                data-salon-atlas-cluster={cluster.key}
                className="rounded-2xl salon-tahoe-atlas-stack p-3 space-y-2.5 min-w-0"
              >
                <div className="px-0.5 flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => handleClusterHeaderClick(cluster)}
                    className="inline-flex items-center gap-2 text-left group cursor-pointer min-w-0"
                  >
                    <span className="text-[13px] font-semibold tracking-[-0.01em] text-slate-900 dark:text-zinc-100 group-hover:text-slate-700 dark:group-hover:text-white transition-colors truncate">
                      {cluster.label}
                    </span>
                    <span className={`${ATLAS_NEUTRAL_BADGE_CLASS} tabular-nums`}>
                      {cluster.items.length.toLocaleString('en-IN')}
                    </span>
                    <ChevronRight className="w-3.5 h-3.5 text-slate-400 group-hover:translate-x-0.5 group-hover:text-slate-700 dark:group-hover:text-zinc-200 transition-all shrink-0" />
                  </button>

                  {hiddenCount > 0 && (
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedClusters((prev) => ({ ...prev, [cluster.key]: true }))
                      }
                      className="tahoe-touch-target relative px-2 py-0.5 rounded-lg bg-slate-900/[0.055] dark:bg-white/[0.08] text-[11px] font-semibold text-slate-700 dark:text-zinc-200 hover:bg-slate-900/[0.09] dark:hover:bg-white/[0.13] transition-colors cursor-pointer shrink-0"
                    >
                      Show all {cluster.items.length.toLocaleString('en-IN')}
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-1 min-[340px]:grid-cols-2 @[500px]:grid-cols-3 @[740px]:grid-cols-4 @[980px]:grid-cols-5 @[1220px]:grid-cols-6 gap-2 p-0.5 min-w-0">
                  {visibleItems.map((item) => {
                    const targetPage = computeAtlasTargetPage(item.index, gridPageSize);
                    const isDomainRedundant =
                      effectiveGroupBy === 'domain' &&
                      item.statusLabel &&
                      item.statusLabel.trim().toLowerCase() === item.domainGroup.trim().toLowerCase();
                    const pillLabel = isDomainRedundant
                      ? item.secondaryBadge
                      : item.statusLabel || item.secondaryBadge;
                    const resolvedBadgeClass = isDomainRedundant
                      ? item.secondaryBadgeClass || ATLAS_NEUTRAL_BADGE_CLASS
                      : item.statusLabel
                      ? item.statusBadgeClass || resolveFallbackAtlasBadgeClass(item.statusTone)
                      : item.secondaryBadgeClass || ATLAS_NEUTRAL_BADGE_CLASS;

                    return (
                      <button
                        key={`${item.id}-${item.index}`}
                        type="button"
                        data-salon-selected={item.isSelected ? 'true' : undefined}
                        onClick={() => onSelectItem(item, targetPage)}
                        style={{
                          contentVisibility: 'auto',
                          containIntrinsicSize: '74px',
                        }}
                        className={`group rounded-xl p-2.5 text-left cursor-pointer flex flex-col justify-between gap-1.5 min-w-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-900/25 dark:focus-visible:ring-white/30 salon-tahoe-atlas-tile ${item.isSelected ? 'salon-card-selected' : ''
                          }`}
                      >
                        <div className="space-y-0.5 min-w-0">
                          {item.titleClassName ? (
                            <span
                              title={item.titleTooltip}
                              className={`text-[12px] font-semibold tracking-[-0.01em] leading-snug max-w-full truncate align-bottom ${item.titleClassName}`}
                            >
                              {item.title}
                            </span>
                          ) : (
                            <div className="text-[12px] font-semibold tracking-[-0.01em] text-slate-900 dark:text-zinc-100 group-hover:text-slate-950 dark:group-hover:text-white transition-colors truncate leading-snug">
                              {item.title}
                            </div>
                          )}
                          {item.subtitle && (
                            <div className="text-[10.5px] text-slate-500 dark:text-zinc-400 truncate leading-tight">
                              {item.subtitle}
                            </div>
                          )}
                        </div>

                        {(item.metric || pillLabel) && (
                          <div className="flex items-center justify-between gap-1.5 pt-1.5 border-t border-slate-200/60 dark:border-white/[0.06] min-w-0">
                            {item.metric && (
                              <span className="text-[11px] font-semibold text-slate-800 dark:text-zinc-200 tabular-nums truncate min-w-0">
                                {item.metric}
                              </span>
                            )}
                            {pillLabel && (
                              <span className={`${resolvedBadgeClass} ml-auto max-w-[120px]`}>
                                <span className="truncate">{pillLabel}</span>
                              </span>
                            )}
                          </div>
                        )}
                      </button>
                    );
                  })}
                </div>
              </section>
            );
          })}
        </div>
      </motion.div>
    </MotionConfig>
  );
};

interface SalonZoomCanvasProps {
  modeKey: string;
  children: React.ReactNode;
  className?: string;
}

/**
 * Spatial zoom transition wrapper for Grid views returning from Atlas mode.
 */
export const SalonZoomCanvas: React.FC<SalonZoomCanvasProps> = ({
  modeKey,
  children,
  className = '',
}) => (
  <MotionConfig reducedMotion="user">
    <AnimatePresence mode="wait" initial={false}>
      <motion.div
        key={modeKey}
        initial={{ opacity: 0.9, scale: 0.97 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0.9, scale: 0.985 }}
        transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
        className={`@container ${className}`.trim()}
      >
        {children}
      </motion.div>
    </AnimatePresence>
  </MotionConfig>
);
