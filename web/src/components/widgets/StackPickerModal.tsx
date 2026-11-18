'use client';

import React from 'react';
import { WIDGET_REGISTRY, UserWidgetConfig } from './WidgetRegistry';
import { X, Layers, Plus } from 'lucide-react';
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
  if (!isOpen || !sourceWidgetId) return null;

  const sourceDef = WIDGET_REGISTRY[sourceWidgetId];
  if (!sourceDef) return null;

  const availableTargets = activeWidgets.filter((w) => w.id !== sourceWidgetId);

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
        aria-label="Create Smart Stack"
        className={`relative w-full max-w-md rounded-[22px] p-5 z-10 ${
          isDarkMode ? styles.gallerySheetDark : styles.gallerySheetLight
        }`}
      >
        <div className="flex items-center justify-between pb-3 border-b border-slate-200/70 dark:border-white/10">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-[9px] bg-sky-600 text-white flex items-center justify-center shrink-0">
              <Layers className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-[14px] font-semibold text-slate-900 dark:text-white">
                Create Smart Stack
              </h3>
              <p className="text-[11.5px] text-slate-500 dark:text-zinc-400">
                Stack <span className="font-medium text-slate-700 dark:text-zinc-200">{sourceDef.title}</span> with
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-7 h-7 rounded-full flex items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-white transition-colors cursor-pointer"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="py-3 space-y-2 max-h-64 overflow-y-auto [scrollbar-width:thin]">
          {availableTargets.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-zinc-400 text-center py-4">
              Add at least one more widget on your dashboard to create a stack.
            </p>
          ) : (
            availableTargets.map((target) => {
              const targetDef = WIDGET_REGISTRY[target.id];
              if (!targetDef) return null;

              return (
                <button
                  key={target.id}
                  type="button"
                  onClick={() => {
                    onStack(sourceWidgetId, target.id);
                    onClose();
                  }}
                  className={`w-full flex items-center justify-between p-3 rounded-xl transition-colors text-left cursor-pointer group ${
                    isDarkMode
                      ? `${styles.subTileDark} hover:bg-white/10`
                      : `${styles.subTileLight} hover:bg-slate-100/80`
                  }`}
                >
                  <div>
                    <div className="text-[12.5px] font-semibold text-slate-900 dark:text-white">
                      {targetDef.title}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-zinc-400">
                      {targetDef.sublabel}
                    </div>
                  </div>
                  <span className="w-7 h-7 rounded-lg bg-[#008069]/12 text-[#008069] dark:text-emerald-400 flex items-center justify-center shrink-0">
                    <Plus className="w-3.5 h-3.5" />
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
