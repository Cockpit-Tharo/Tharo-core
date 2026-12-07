'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { motion, AnimatePresence, MotionConfig } from 'framer-motion';
import { WIDGET_REGISTRY, UserWidgetConfig, WidgetSize } from './WidgetRegistry';
import { MAX_SMART_STACK_WIDGETS } from '@/hooks/useDashboardWidgets';
import { X, Layers, Plus, Lock } from 'lucide-react';
import styles from './WidgetGlass.module.css';

interface StackPickerModalProps {
  isOpen: boolean;
  onClose: () => void;
  sourceWidgetId: string | null;
  activeWidgets: UserWidgetConfig[];
  anchorBounds?: { left: number; top: number } | null;
  onStack: (sourceWidgetId: string, targetWidgetId: string) => void;
  isDarkMode?: boolean;
}

const SIZE_DISPLAY_LABEL: Record<WidgetSize, string> = {
  sm: 'Small · 1×1',
  md: 'Medium · 2×1',
  lg: 'Large · 2×2',
  xl: 'Wide · 4×2'
};

const SHEET_SPRING = {
  type: 'spring' as const,
  stiffness: 440,
  damping: 36,
  mass: 0.85
};

export const StackPickerModal: React.FC<StackPickerModalProps> = ({
  isOpen,
  onClose,
  sourceWidgetId,
  activeWidgets,
  anchorBounds,
  onStack,
  isDarkMode = false
}) => {
  const sheetRef = useRef<HTMLDivElement>(null);
  const [viewportTick, setViewportTick] = useState(0);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    const onResize = () => setViewportTick((t) => t + 1);
    const onScroll = (e: Event) => {
      if (sheetRef.current?.contains(e.target as Node)) return;
      onClose();
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('resize', onResize);
    window.visualViewport?.addEventListener('resize', onResize);
    window.addEventListener('scroll', onScroll, true);
    return () => {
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

  // Compute strict viewport-clamped anchor strictly inside the visible Dashboard canvas margin (NEVER behind expanded 224px sidebar!)
  const sheetPositionStyle: React.CSSProperties = useMemo(() => {
    void viewportTick;
    const vw =
      typeof window !== 'undefined' ? window.visualViewport?.width || window.innerWidth : 1280;
    const vh =
      typeof window !== 'undefined' ? window.visualViewport?.height || window.innerHeight : 800;
    const width = Math.min(352, vw - 24);
    const rawLeft = anchorBounds ? anchorBounds.left + 6 : 16;
    const left = Math.max(12, Math.min(rawLeft, vw - width - 12));
    const rawTop = anchorBounds ? Math.max(52, Math.min(anchorBounds.top, vh - 180)) : 64;
    const maxHeight = Math.min(480, Math.max(160, vh - rawTop - 16));
    return {
      position: 'fixed',
      left: `${left}px`,
      top: `${rawTop}px`,
      width: `${width}px`,
      maxHeight: `${maxHeight}px`
    };
  }, [anchorBounds, viewportTick]);

  return (
    <MotionConfig reducedMotion="user">
      <AnimatePresence>
        {isOpen && sourceWidgetId && sourceDef && (
          <div className="fixed inset-0 z-[130] pointer-events-none select-none">
            {/* Zero-dimming transparent outside dismissal backdrop */}
            <div
              className="fixed inset-0 bg-transparent pointer-events-auto"
              onClick={onClose}
              aria-hidden="true"
            />

            {/* Canvas-Margin-Anchored Tahoe Smart Stack Sheet (Zero Sidebar Overlap & Zero Overflow) */}
            <motion.div
              ref={sheetRef}
              data-tahoe-popover-child="true"
              role="dialog"
              aria-modal="false"
              aria-label={`Smart Stack for ${sourceDef.title}`}
              onClick={(e) => e.stopPropagation()}
              style={sheetPositionStyle}
              initial={{ opacity: 0, x: -12, scale: 0.98 }}
              animate={{ opacity: 1, x: 0, scale: 1 }}
              exit={{ opacity: 0, x: -10, scale: 0.98 }}
              transition={SHEET_SPRING}
              className={`pointer-events-auto rounded-[22px] p-4 flex flex-col overflow-hidden text-slate-900 dark:text-zinc-100 ${
                isDarkMode ? styles.gallerySheetDark : styles.gallerySheetLight
              }`}
            >
              <div className="flex items-start justify-between gap-2 pb-3 border-b border-slate-200/75 dark:border-white/10 shrink-0">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-8 h-8 rounded-[10px] bg-slate-900 dark:bg-white text-white dark:text-slate-950 flex items-center justify-center shrink-0">
                    <Layers className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <h3 className="text-[13.5px] font-semibold text-slate-900 dark:text-white leading-tight truncate">
                        Smart Stack
                      </h3>
                      <span className="px-1.5 py-[1px] rounded-full text-[9.5px] font-semibold bg-slate-900/[0.07] dark:bg-white/[0.12] text-slate-700 dark:text-zinc-200 whitespace-nowrap shrink-0">
                        {SIZE_DISPLAY_LABEL[sourceSize]}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-zinc-400 truncate mt-0.5">
                      Stack {sourceDef.title} · Same-size only (max {MAX_SMART_STACK_WIDGETS})
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={onClose}
                  className="tahoe-touch-target relative w-7 h-7 rounded-full flex items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-white transition-colors cursor-pointer shrink-0"
                  aria-label="Close Smart Stack"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="py-3 space-y-2 overflow-y-auto flex-1 min-h-0 [scrollbar-width:thin]">
                {availableTargets.length === 0 ? (
                  <div className="px-3 py-6 text-center space-y-1.5">
                    <p className="text-[12px] font-semibold text-slate-700 dark:text-zinc-200">
                      No matching {SIZE_DISPLAY_LABEL[sourceSize]} widgets
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-zinc-400 leading-relaxed">
                      Smart Stacks only combine widgets with the exact same footprint so your grid never distorts. Resize another widget to{' '}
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
                        className={`w-full min-h-[44px] sm:min-h-0 flex items-center justify-between gap-2.5 p-2.5 rounded-[14px] transition-colors text-left ${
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
                          <div className="text-[12.5px] font-semibold text-slate-900 dark:text-white truncate">
                            {target.stackId
                              ? `${targetDef.title} Stack (${currentCount}/${MAX_SMART_STACK_WIDGETS})`
                              : targetDef.title}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-zinc-400 truncate mt-0.5">
                            {isFull
                              ? `Stack full (${MAX_SMART_STACK_WIDGETS}/${MAX_SMART_STACK_WIDGETS})`
                              : targetDef.sublabel}
                          </div>
                        </div>
                        <span
                          className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 transition-colors ${
                            isFull
                              ? 'bg-slate-200/80 dark:bg-white/10 text-slate-400'
                              : 'bg-slate-900/[0.07] dark:bg-white/[0.1] text-slate-700 dark:text-zinc-200 group-hover:bg-slate-900 group-hover:text-white dark:group-hover:bg-white dark:group-hover:text-slate-950'
                          }`}
                        >
                          {isFull ? <Lock className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
                        </span>
                      </button>
                    );
                  })
                )}
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </MotionConfig>
  );
};
