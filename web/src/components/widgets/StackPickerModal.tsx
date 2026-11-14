'use client';

import React from 'react';
import { WIDGET_REGISTRY, UserWidgetConfig } from './WidgetRegistry';
import { X, Layers, Plus } from 'lucide-react';

interface StackPickerModalProps {
  isOpen: boolean;
  onClose: () => void;
  sourceWidgetId: string | null;
  activeWidgets: UserWidgetConfig[];
  onStack: (sourceWidgetId: string, targetWidgetId: string) => void;
}

export const StackPickerModal: React.FC<StackPickerModalProps> = ({
  isOpen,
  onClose,
  sourceWidgetId,
  activeWidgets,
  onStack
}) => {
  if (!isOpen || !sourceWidgetId) return null;

  const sourceDef = WIDGET_REGISTRY[sourceWidgetId];
  if (!sourceDef) return null;

  // Potential targets are other widgets on the dashboard that aren't already the source
  const availableTargets = activeWidgets.filter((w) => w.id !== sourceWidgetId);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 select-none animate-in fade-in duration-150">
      <div
        className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm"
        onClick={onClose}
        aria-hidden="true"
      />

      <div className="relative w-full max-w-md bg-white/95 dark:bg-[#0f172a]/95 border border-slate-200 dark:border-slate-800 rounded-3xl shadow-2xl p-5 z-10 backdrop-blur-2xl">
        <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-white/10">
          <div className="flex items-center gap-2">
            <div className="w-7 h-7 rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
              <Layers className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Create Apple Smart Stack
              </h3>
              <p className="text-[11px] text-slate-400">
                Stack <span className="font-semibold text-slate-700 dark:text-slate-200">{sourceDef.title}</span> with:
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-slate-600 dark:hover:text-white"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="py-3 space-y-2 max-h-64 overflow-y-auto">
          {availableTargets.length === 0 ? (
            <p className="text-xs text-slate-400 text-center py-4">
              No other widgets on your dashboard to stack with. Add more widgets from the library first!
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
                  className="w-full flex items-center justify-between p-3 rounded-xl border border-slate-200/70 dark:border-white/10 hover:border-emerald-400 dark:hover:border-emerald-600 bg-slate-50/50 dark:bg-white/5 transition text-left cursor-pointer group"
                >
                  <div>
                    <div className="text-xs font-bold text-slate-800 dark:text-white group-hover:text-emerald-600 dark:group-hover:text-emerald-400">
                      {targetDef.title}
                    </div>
                    <div className="text-[10px] text-slate-400">{targetDef.sublabel}</div>
                  </div>
                  <span className="p-1.5 rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 group-hover:scale-110 transition">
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
