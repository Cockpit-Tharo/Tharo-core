'use client';

import React, { useEffect, useMemo } from 'react';
import { WIDGET_REGISTRY, UserWidgetConfig } from './WidgetRegistry';
import { MAX_SMART_STACK_WIDGETS } from '@/hooks/useDashboardWidgets';
import { X, Layers, Plus, Lock } from 'lucide-react';
import styles from './WidgetGlass.module.css';

interface StackPickerModalProps {
  isOpen: boolean;
  onClose: () => void;
  sourceWidgetId: string | null;
  activeWidgets: UserWidgetConfig[];
  onStack: (sourceWidgetId: string, targetWidgetId: string) => void;
  isDarkMode?: boolean;
}

export const StackPickerModal: React.FC<StackPickerModalProps> = ({
  isOpen,
  onClose,
  sourceWidgetId,
  activeWidgets,
  onStack,
  isDarkMode = false
}) => {
  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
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

  if (!isOpen || !sourceWidgetId) return null;

  const sourceEntry = activeWidgets.find((w) => w.id === sourceWidgetId);
  const sourceDef = WIDGET_REGISTRY[sourceWidgetId];
  if (!sourceDef) return null;

  // Deduplicate stack targets (only show one target row per stack + standalone widgets)
  const seenStackIds = new Set<string>();
  const availableTargets = activeWidgets.filter((w) => {
    if (w.id === sourceWidgetId) return false;
    if (sourceEntry?.stackId && w.stackId === sourceEntry.stackId) return false;
    if (w.stackId) {
      if (seenStackIds.has(w.stackId)) return false;
      seenStackIds.add(w.stackId);
    }
    return true;
  });

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 select-none">
      {/* Zero-dimming transparent outside dismissal backdrop (Tahoe Layer 0) */}
      <div
        className="fixed inset-0 bg-transparent"
        onClick={onClose}
        aria-hidden="true"
      />

      <div
        role="dialog"
        aria-label="Add to Smart Stack"
        className={`relative w-full max-w-sm rounded-[22px] p-4 z-10 ${
          isDarkMode ? styles.gallerySheetDark : styles.gallerySheetLight
        }`}
      >
        <div className="flex items-center justify-between pb-3 border-b border-slate-200/70 dark:border-white/10">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-[9px] bg-sky-600 text-white flex items-center justify-center shrink-0">
              <Layers className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h3 className="text-[13.5px] font-semibold text-slate-900 dark:text-white leading-tight">
                Smart Stack
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-zinc-400 truncate">
                Stack {sourceDef.title} · Max {MAX_SMART_STACK_WIDGETS} widgets
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-7 h-7 rounded-full flex items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-white transition-colors cursor-pointer shrink-0"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="py-2.5 space-y-1.5 max-h-64 overflow-y-auto [scrollbar-width:thin]">
          {availableTargets.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-zinc-400 text-center py-5">
              Add another standalone widget to your dashboard to stack with this one.
            </p>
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
                  className={`w-full flex items-center justify-between gap-2 p-2.5 rounded-xl transition-colors text-left ${
                    isFull
                      ? 'opacity-50 cursor-not-allowed'
                      : 'cursor-pointer group'
                  } ${
                    isDarkMode
                      ? `${styles.subTileDark} ${!isFull ? 'hover:bg-white/10' : ''}`
                      : `${styles.subTileLight} ${!isFull ? 'hover:bg-slate-100/80' : ''}`
                  }`}
                >
                  <div className="min-w-0">
                    <div className="text-[12.5px] font-semibold text-slate-900 dark:text-white truncate">
                      {target.stackId
                        ? `${targetDef.title} Stack (${currentCount}/${MAX_SMART_STACK_WIDGETS})`
                        : targetDef.title}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-zinc-400 truncate">
                      {isFull ? `Stack full (${MAX_SMART_STACK_WIDGETS}/${MAX_SMART_STACK_WIDGETS})` : targetDef.sublabel}
                    </div>
                  </div>
                  <span
                    className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${
                      isFull
                        ? 'bg-slate-200/80 dark:bg-white/10 text-slate-400'
                        : 'bg-[#008069]/12 text-[#008069] dark:text-emerald-400'
                    }`}
                  >
                    {isFull ? <Lock className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
                  </span>
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
