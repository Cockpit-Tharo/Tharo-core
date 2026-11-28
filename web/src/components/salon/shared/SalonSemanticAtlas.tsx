'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion, MotionConfig } from 'framer-motion';
import { ChevronRight, Grid3x3, LayoutGrid } from 'lucide-react';
import { SalonSegmentedControl } from './SalonSegmentedControl';

export type AtlasGroupDimension = 'domain' | 'alpha' | 'date' | 'page';

export interface SalonAtlasItem {
  id: string;
  index: number;
  title: string;
  subtitle?: string;
  metric?: string;
  statusLabel?: string;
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

export const SALON_ATLAS_VIEW_OPTION = {
  value: 'atlas' as const,
  label: 'Atlas Zoom View',
  icon: <Grid3x3 className="w-3.5 h-3.5 shrink-0" />,
};

export function appendAtlasViewOption<
  T extends { value: string; label: string; icon: React.ReactNode },
>(options: T[]): Array<T | typeof SALON_ATLAS_VIEW_OPTION> {
  if (options.some((opt) => opt.value === 'atlas')) return options;
  return [...options, SALON_ATLAS_VIEW_OPTION];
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

export interface UseSalonGridZoomGestureOptions {
  containerRef: React.RefObject<HTMLElement | null>;
  isGrid: boolean;
  isAtlas: boolean;
  onZoomOut: () => void;
  onZoomIn: () => void;
}

/**
 * Connects macOS trackpad pinch gestures (`ctrlKey` wheel inside canvas) and
 * accessible keyboard shortcuts (`Alt + -` to zoom out, `Alt + =` / `Esc` to return to Grid).
 */
export function useSalonGridZoomGesture({
  containerRef,
  isGrid,
  isAtlas,
  onZoomOut,
  onZoomIn,
}: UseSalonGridZoomGestureOptions): void {
  const deltaAccumRef = useRef(0);
  const cooldownUntilRef = useRef(0);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || (!isGrid && !isAtlas)) return;

    const handleWheel = (e: WheelEvent) => {
      // Chromium encodes trackpad pinch-to-zoom as WheelEvent with ctrlKey=true & metaKey=false
      if (!e.ctrlKey || e.metaKey) return;
      e.preventDefault();

      const now = Date.now();
      if (now < cooldownUntilRef.current) return;

      deltaAccumRef.current += e.deltaY;
      if (deltaAccumRef.current > 32 && isGrid) {
        deltaAccumRef.current = 0;
        cooldownUntilRef.current = now + 420;
        onZoomOut();
      } else if (deltaAccumRef.current < -32 && isAtlas) {
        deltaAccumRef.current = 0;
        cooldownUntilRef.current = now + 420;
        onZoomIn();
      }
    };

    el.addEventListener('wheel', handleWheel, { passive: false });
    return () => {
      el.removeEventListener('wheel', handleWheel);
      deltaAccumRef.current = 0;
    };
  }, [containerRef, isGrid, isAtlas, onZoomOut, onZoomIn]);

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

function getToneClasses(tone: SalonAtlasItem['statusTone']): string {
  switch (tone) {
    case 'teal':
      return 'text-[#0f766e] dark:text-teal-300 bg-teal-50/90 dark:bg-teal-950/50 border-teal-200/70 dark:border-teal-700/40';
    case 'amber':
      return 'text-amber-700 dark:text-amber-300 bg-amber-50/90 dark:bg-amber-950/50 border-amber-200/70 dark:border-amber-700/40';
    case 'rose':
      return 'text-rose-700 dark:text-rose-300 bg-rose-50/90 dark:bg-rose-950/50 border-rose-200/70 dark:border-rose-700/40';
    default:
      return 'text-slate-600 dark:text-zinc-300 bg-slate-100/90 dark:bg-white/[0.06] border-slate-200/70 dark:border-white/[0.08]';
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

/**
 * macOS 26 Tahoe Semantic Zoom Atlas view for scanning hundreds of records in grouped
 * clusters and micro-tiles, with 1-click zoom back to any target Grid card.
 */
export const SalonSemanticAtlas: React.FC<SalonSemanticAtlasProps> = ({
  layoutId,
  items,
  gridPageSize,
  domainLabel = 'Group',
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

  const [selectedGroupBy, setSelectedGroupBy] = useState<AtlasGroupDimension>(defaultGroupBy);
  const [expandedClusters, setExpandedClusters] = useState<Record<string, boolean>>({});

  const effectiveGroupBy: AtlasGroupDimension =
    selectedGroupBy === 'date' && !hasDateValues ? 'domain' : selectedGroupBy;

  const clusters = useMemo(
    () => groupAtlasItems(items, effectiveGroupBy, gridPageSize),
    [items, effectiveGroupBy, gridPageSize]
  );

  const groupOptions = useMemo(() => {
    const opts: Array<{ value: AtlasGroupDimension; label: string }> = [
      { value: 'domain', label: domainLabel },
      { value: 'alpha', label: 'A–Z' },
    ];
    if (hasDateValues) {
      opts.push({ value: 'date', label: 'Month' });
    }
    opts.push({ value: 'page', label: 'Pages' });
    return opts;
  }, [domainLabel, hasDateValues]);

  const handleClusterHeaderClick = (cluster: SalonAtlasCluster) => {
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
  };

  return (
    <MotionConfig reducedMotion="user">
      <motion.div
        key={`${layoutId}-atlas-canvas`}
        initial={{ opacity: 0, scale: 1.045 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0, scale: 1.03 }}
        transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
        className={`@container flex flex-col gap-3 min-w-0 ${className}`.trim()}
      >
        {/* Top Atlas Control Strip */}
        <div className="flex flex-wrap items-center justify-between gap-2 pb-1">
          <div className="flex items-center gap-2 min-w-0">
            <span className="text-xs font-semibold text-slate-800 dark:text-zinc-100 tabular-nums">
              {items.length.toLocaleString('en-IN')} items · {clusters.length}{' '}
              {clusters.length === 1 ? 'cluster' : 'clusters'}
            </span>
            <span className="hidden @[640px]:inline text-[11px] text-slate-500 dark:text-zinc-400">
              Click any tile to zoom straight to its card
            </span>
          </div>

          <div className="flex items-center flex-wrap gap-2 shrink-0">
            <SalonSegmentedControl<AtlasGroupDimension>
              layoutId={`${layoutId}-atlas-groupby`}
              ariaLabel="Atlas grouping dimension"
              compact={false}
              equalWidth={false}
              value={effectiveGroupBy}
              onChange={setSelectedGroupBy}
              options={groupOptions}
            />
            <button
              type="button"
              onClick={onExitAtlas}
              data-tahoe-tooltip="Return to Card Grid (Esc)"
              className="h-8 px-2.5 rounded-xl border border-slate-200/85 dark:border-white/12 bg-white dark:bg-[#14151a] hover:bg-slate-50 dark:hover:bg-white/[0.08] text-xs font-semibold text-slate-700 dark:text-zinc-200 inline-flex items-center gap-1.5 shadow-2xs transition-colors cursor-pointer shrink-0"
            >
              <LayoutGrid className="w-3.5 h-3.5 text-[#0f766e] dark:text-teal-300 shrink-0" />
              <span>Card Grid</span>
            </button>
          </div>
        </div>

        {/* Grouped Semantic Clusters + High-Density Micro-Tiles */}
        <div className="space-y-4">
          {clusters.map((cluster) => {
            const isExpanded = Boolean(expandedClusters[cluster.key]);
            const visibleItems =
              isExpanded || cluster.items.length <= CLUSTER_RENDER_CAP
                ? cluster.items
                : cluster.items.slice(0, CLUSTER_RENDER_CAP);
            const hiddenCount = cluster.items.length - visibleItems.length;

            return (
              <section key={cluster.key} className="space-y-2 min-w-0">
                <div className="sticky top-0 z-10 py-1.5 px-1 bg-[#f4f6f9]/95 dark:bg-[#0d0f14]/95 border-b border-slate-200/60 dark:border-white/[0.07] flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => handleClusterHeaderClick(cluster)}
                    className="inline-flex items-center gap-1.5 text-left group cursor-pointer min-w-0"
                  >
                    <span className="text-[13.5px] font-semibold text-slate-900 dark:text-white group-hover:text-[#0f766e] dark:group-hover:text-teal-300 transition-colors truncate">
                      {cluster.label}
                    </span>
                    <span className="text-[11.5px] font-medium text-slate-500 dark:text-zinc-400 tabular-nums shrink-0">
                      ({cluster.items.length.toLocaleString('en-IN')})
                    </span>
                    <ChevronRight className="w-3.5 h-3.5 text-slate-400 group-hover:text-[#0f766e] dark:group-hover:text-teal-300 transition-colors shrink-0" />
                  </button>

                  {hiddenCount > 0 && (
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedClusters((prev) => ({ ...prev, [cluster.key]: true }))
                      }
                      className="text-[11px] font-semibold text-[#0f766e] dark:text-teal-300 hover:underline cursor-pointer shrink-0"
                    >
                      Show all {cluster.items.length.toLocaleString('en-IN')}
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-2 @[520px]:grid-cols-3 @[760px]:grid-cols-4 @[1040px]:grid-cols-5 @[1280px]:grid-cols-6 gap-2 min-w-0">
                  {visibleItems.map((item) => {
                    const targetPage = computeAtlasTargetPage(item.index, gridPageSize);
                    return (
                      <button
                        key={`${item.id}-${item.index}`}
                        type="button"
                        onClick={() => onSelectItem(item, targetPage)}
                        style={{
                          contentVisibility: 'auto',
                          containIntrinsicSize: '76px',
                        }}
                        className={`group rounded-xl p-2.5 text-left bg-white dark:bg-[#14151a] border transition-colors cursor-pointer flex flex-col justify-between gap-1.5 min-w-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 ${
                          item.isSelected
                            ? 'border-teal-600/80 ring-1 ring-teal-600/20'
                            : 'border-slate-200/80 dark:border-white/[0.08] hover:border-teal-600/45 dark:hover:border-teal-400/40 hover:bg-slate-50/70 dark:hover:bg-white/[0.04]'
                        }`}
                      >
                        <div className="space-y-0.5 min-w-0">
                          <div className="text-[12px] font-semibold text-slate-900 dark:text-zinc-100 group-hover:text-[#0f766e] dark:group-hover:text-teal-300 transition-colors truncate leading-snug">
                            {item.title}
                          </div>
                          {item.subtitle && (
                            <div className="text-[10.5px] text-slate-500 dark:text-zinc-400 truncate leading-tight">
                              {item.subtitle}
                            </div>
                          )}
                        </div>

                        <div className="flex items-center justify-between gap-1.5 pt-1 border-t border-slate-100 dark:border-white/[0.05] min-w-0">
                          <span className="text-[11px] font-semibold text-slate-800 dark:text-zinc-200 tabular-nums truncate">
                            {item.metric || `P.${targetPage}`}
                          </span>
                          {item.statusLabel && (
                            <span
                              className={`px-1.5 py-0.5 rounded-md border text-[9.5px] font-semibold truncate max-w-[82px] shrink-0 ${getToneClasses(
                                item.statusTone
                              )}`}
                            >
                              {item.statusLabel}
                            </span>
                          )}
                        </div>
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
        className={className}
      >
        {children}
      </motion.div>
    </AnimatePresence>
  </MotionConfig>
);
