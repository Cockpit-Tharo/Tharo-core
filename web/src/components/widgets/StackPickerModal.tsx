'use client';

import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence, MotionConfig } from 'framer-motion';
import { WIDGET_REGISTRY, UserWidgetConfig, WidgetSize } from './WidgetRegistry';
import { MAX_SMART_STACK_WIDGETS } from '@/hooks/useDashboardWidgets';
import { AnchoredRectSnapshot, computeLeftCascadePosition } from './widgetMenuPosition';
import { Layers, Plus, Lock } from 'lucide-react';
import styles from './WidgetGlass.module.css';

interface StackPickerModalProps {
  isOpen: boolean;
  onClose: () => void;
  sourceWidgetId: string | null;
  activeWidgets: UserWidgetConfig[];
  anchorBounds?: AnchoredRectSnapshot | null;
  onStack: (sourceWidgetId: string, targetWidgetId: string) => void;
  isDarkMode?: boolean;
}

const SIZE_DISPLAY_LABEL: Record<WidgetSize, string> = {
  sm: 'Small · 1×1',
  md: 'Medium · 2×1',
  lg: 'Large · 2×2',
  xl: 'Wide · 4×2',
};

const SHEET_SPRING = {
  type: 'spring' as const,
  stiffness: 460,
  damping: 36,
  mass: 0.82,
};

export const StackPickerModal: React.FC<StackPickerModalProps> = ({
  isOpen,
  onClose,
  sourceWidgetId,
  activeWidgets,
  anchorBounds,
  onStack,
  isDarkMode = false,
}) => {
  const sheetRef = useRef<HTMLDivElement>(null);
  const openMenuTopRef = useRef<number | null>(null);
  const [measuredHeight, setMeasuredHeight] = useState<number>(300);
  const [viewportTick, setViewportTick] = useState(0);

  useEffect(() => {
    if (!isOpen) {
      openMenuTopRef.current = null;
      return;
    }
    const ownerEl = document.querySelector('[data-widget-menu-owner]') as HTMLElement | null;
    openMenuTopRef.current = ownerEl
      ? Math.round(ownerEl.getBoundingClientRect().top)
      : anchorBounds?.top ?? null;
    const onDown = (e: MouseEvent) => {
      const el = e.target as HTMLElement | null;
      if (!el) return;
      if (sheetRef.current?.contains(el)) return;
      if (el.closest('[data-widget-menu-owner]')) return;
      onClose();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    const onResize = () => setViewportTick((t) => t + 1);
    const onScroll = (e: Event) => {
      const target = e.target as HTMLElement | null;
      if (target && (sheetRef.current?.contains(target) || target.closest?.('[data-widget-menu-owner]'))) {
        return;
      }
      const curOwner = document.querySelector('[data-widget-menu-owner]') as HTMLElement | null;
      const curTop = curOwner ? curOwner.getBoundingClientRect().top : null;
      if (
        openMenuTopRef.current !== null &&
        curTop !== null &&
        Math.abs(curTop - openMenuTopRef.current) <= 24
      ) {
        onResize();
        return;
      }
      onClose();
    };
    document.addEventListener('mousedown', onDown);
    window.addEventListener('keydown', onKey);
    window.addEventListener('resize', onResize);
    window.visualViewport?.addEventListener('resize', onResize);
    window.addEventListener('scroll', onScroll, true);
    return () => {
      document.removeEventListener('mousedown', onDown);
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('resize', onResize);
      window.visualViewport?.removeEventListener('resize', onResize);
      window.removeEventListener('scroll', onScroll, true);
    };
  }, [isOpen, onClose]);

  const stackCounts = useMemo(() => {
    const counts = new Map<string, number>();
    activeWidgets.forEach((w) => {
      if (w.stackId) {
        counts.set(w.stackId, (counts.get(w.stackId) || 0) + 1);
      }
    });
    return counts;
  }, [activeWidgets]);

  const sourceEntry = sourceWidgetId ? activeWidgets.find((w) => w.id === sourceWidgetId) : undefined;
  const sourceDef = sourceWidgetId ? WIDGET_REGISTRY[sourceWidgetId] : undefined;
  const sourceSize: WidgetSize = sourceEntry?.size || sourceDef?.defaultSize || 'sm';

  // Strict same-current-size matching (S->S, M->M, L->L, XL->XL) & deduplicated stack targets
  const availableTargets = useMemo(() => {
    if (!sourceWidgetId || !sourceDef) return [];
    const seenStackIds = new Set<string>();
    return activeWidgets.filter((w) => {
      if (w.id === sourceWidgetId) return false;
      if (sourceEntry?.stackId && w.stackId === sourceEntry.stackId) return false;
      const tDef = WIDGET_REGISTRY[w.id];
      if (!tDef) return false;
      const targetSize: WidgetSize = w.size || tDef.defaultSize;
      if (targetSize !== sourceSize) return false;
      if (w.stackId) {
        if (seenStackIds.has(w.stackId)) return false;
        seenStackIds.add(w.stackId);
      }
      return true;
    });
  }, [activeWidgets, sourceWidgetId, sourceDef, sourceEntry, sourceSize]);

  useLayoutEffect(() => {
    if (!isOpen || !sheetRef.current) return;
    const nextH = sheetRef.current.scrollHeight;
    if (nextH > 0) {
      setMeasuredHeight((prev) => (Math.abs(prev - nextH) > 2 ? nextH : prev));
    }
  }, [isOpen, availableTargets.length, viewportTick]);

  // Anchor cleanly to the LEFT of the active widget menu drawer (mirroring macOS nested panels)
  const placement = useMemo(() => {
    void viewportTick;
    const fallbackMenuRect: AnchoredRectSnapshot = anchorBounds || {
      top: 72,
      left: 400,
      right: 592,
      bottom: 300,
      width: 192,
      height: 228,
    };
    return computeLeftCascadePosition(fallbackMenuRect, 304, measuredHeight);
  }, [anchorBounds, measuredHeight, viewportTick]);

  const portalContent = (
    <MotionConfig reducedMotion="user">
      <AnimatePresence>
        {isOpen && sourceWidgetId && sourceDef && (
          <motion.div
            ref={sheetRef}
            data-tahoe-smart-stack="true"
            data-tahoe-popover-child="true"
            role="dialog"
            aria-modal="false"
            aria-label={`Smart Stack for ${sourceDef.title}`}
            onClick={(e) => e.stopPropagation()}
            style={{
              position: 'fixed',
              left: `${placement.left}px`,
              top: `${placement.top}px`,
              width: `${placement.width}px`,
              maxHeight: `${placement.maxHeight}px`,
              zIndex: 215,
            }}
            initial={{ opacity: 0, x: placement.side === 'left' ? 10 : -10, scale: 0.98 }}
            animate={{ opacity: 1, x: 0, scale: 1 }}
            exit={{ opacity: 0, x: placement.side === 'left' ? 8 : -8, scale: 0.98 }}
            transition={SHEET_SPRING}
            className={`pointer-events-auto rounded-[18px] p-3.5 flex flex-col overflow-hidden select-none text-slate-900 dark:text-zinc-100 ${
              isDarkMode ? styles.gallerySheetDark : styles.gallerySheetLight
            }`}
          >
            <div className="flex items-center gap-2.5 pb-2.5 border-b border-slate-200/75 dark:border-white/10 shrink-0">
              <div className="w-7 h-7 rounded-[9px] bg-slate-900 dark:bg-white text-white dark:text-slate-950 flex items-center justify-center shrink-0">
                <Layers className="w-3.5 h-3.5" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-[13px] font-semibold text-slate-900 dark:text-white leading-tight truncate">
                    Smart Stack
                  </h3>
                  <span className="px-2 py-0.5 rounded-md text-[10px] font-semibold bg-slate-900/[0.06] dark:bg-white/[0.1] text-slate-700 dark:text-zinc-200 whitespace-nowrap shrink-0">
                    {SIZE_DISPLAY_LABEL[sourceSize]}
                  </span>
                </div>
                <p className="text-[11px] text-slate-500 dark:text-zinc-400 truncate mt-0.5">
                  Combine with {sourceDef.title} (max {MAX_SMART_STACK_WIDGETS})
                </p>
              </div>
            </div>

            <div className="pt-2.5 space-y-1.5 overflow-y-auto flex-1 min-h-0 overscroll-contain [scrollbar-width:thin]">
              {availableTargets.length === 0 ? (
                <div className="px-2 py-4 text-center space-y-1">
                  <p className="text-[12px] font-semibold text-slate-700 dark:text-zinc-200">
                    No matching {SIZE_DISPLAY_LABEL[sourceSize]} widgets
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-zinc-400 leading-relaxed">
                    Smart Stacks combine widgets of the same footprint. Resize another widget to{' '}
                    <span className="font-semibold">{sourceSize.toUpperCase()}</span> to stack with {sourceDef.title}.
                  </p>
                </div>
              ) : (
                availableTargets.map((target) => {
                  const targetDef = WIDGET_REGISTRY[target.id];
                  if (!targetDef) return null;
                  const currentCount = target.stackId ? stackCounts.get(target.stackId) || 1 : 1;
                  const isFull = currentCount >= MAX_SMART_STACK_WIDGETS;

                  return (
                    <button
                      key={target.id}
                      type="button"
                      disabled={isFull}
                      onClick={() => {
                        onStack(sourceWidgetId, target.id);
                        onClose();
                      }}
                      className={`w-full min-h-[40px] flex items-center justify-between gap-2.5 p-2 rounded-[12px] transition-colors text-left ${
                        isFull
                          ? 'opacity-50 cursor-not-allowed'
                          : 'cursor-pointer group'
                      } ${
                        isDarkMode
                          ? `${styles.subTileDark} ${!isFull ? 'hover:bg-white/10' : ''}`
                          : `${styles.subTileLight} ${!isFull ? 'hover:bg-slate-100/90' : ''}`
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="text-[12px] font-semibold text-slate-900 dark:text-white truncate">
                          {target.stackId
                            ? `${targetDef.title} Stack (${currentCount}/${MAX_SMART_STACK_WIDGETS})`
                            : targetDef.title}
                        </div>
                        <div className="text-[10.5px] text-slate-500 dark:text-zinc-400 truncate mt-0.5">
                          {isFull
                            ? `Stack full (${MAX_SMART_STACK_WIDGETS}/${MAX_SMART_STACK_WIDGETS})`
                            : targetDef.sublabel}
                        </div>
                      </div>
                      <span
                        className={`w-6 h-6 rounded-lg flex items-center justify-center shrink-0 transition-colors ${
                          isFull
                            ? 'bg-slate-200/80 dark:bg-white/10 text-slate-400'
                            : 'bg-slate-900/[0.07] dark:bg-white/[0.1] text-slate-700 dark:text-zinc-200 group-hover:bg-slate-900 group-hover:text-white dark:group-hover:bg-white dark:group-hover:text-slate-950'
                        }`}
                      >
                        {isFull ? <Lock className="w-3 h-3" /> : <Plus className="w-3 h-3" />}
                      </span>
                    </button>
                  );
                })
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </MotionConfig>
  );

  if (typeof document === 'undefined') return null;
  return createPortal(portalContent, document.body);
};
