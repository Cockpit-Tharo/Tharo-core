'use client';

import React, { useState } from 'react';
import { IndustryVerticalId } from '@/config/verticals/types';
import { useDashboardWidgets } from '@/hooks/useDashboardWidgets';
import { WIDGET_REGISTRY } from './WidgetRegistry';
import { WidgetWrapper } from './WidgetWrapper';
import { WidgetCardContent } from './WidgetCardContent';
import { WidgetStackDeck } from './WidgetStackDeck';
import { EditWidgetsModal } from './EditWidgetsModal';
import { StackPickerModal } from './StackPickerModal';
import { SlidersHorizontal, Plus, Sparkles } from 'lucide-react';

interface DashboardWidgetGridProps {
  vertical: IndustryVerticalId;
  isSuperAdmin?: boolean;
  branchId?: string;
  isMultiBranch?: boolean;
  onOpenUpgradeModal?: () => void;
  isDarkMode?: boolean;
}

export const DashboardWidgetGrid: React.FC<DashboardWidgetGridProps> = ({
  vertical,
  isSuperAdmin = false,
  branchId,
  isMultiBranch = false,
  onOpenUpgradeModal,
  isDarkMode
}) => {
  const {
    widgets,
    renderUnits,
    telemetry,
    isLoading,
    activeWidgetsCount,
    addWidget,
    removeWidget,
    setWidgetSize,
    addToStack,
    removeFromStack,
    resetToDefaults
  } = useDashboardWidgets({
    vertical,
    isSuperAdmin,
    branchId,
    isMultiBranch
  });

  const [isLibraryOpen, setIsLibraryOpen] = useState(false);
  const [stackPickerSourceId, setStackPickerSourceId] = useState<string | null>(null);

  return (
    <div className="w-full space-y-3 select-none">
      {/* ── TOP UTILITY ROW: SECTION HEADER + CUSTOMIZE BUTTON ── */}
      <div className="flex items-center justify-between px-1">
        <div className="flex items-center gap-2">
          <span className="text-[11px] font-black uppercase tracking-wider text-slate-400 dark:text-slate-500">
            Modular Widgets
          </span>
          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 dark:bg-white/10 text-slate-600 dark:text-slate-300">
            {activeWidgetsCount} Active
          </span>
        </div>

        <button
          type="button"
          onClick={() => setIsLibraryOpen(true)}
          className="flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold text-[#008069] dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 border border-emerald-200/60 dark:border-emerald-800/60 transition cursor-pointer active:scale-95 shadow-2xs"
          title="Open Widget Customization Library"
        >
          <SlidersHorizontal className="w-3.5 h-3.5" />
          <span>Customize Widgets</span>
        </button>
      </div>

      {/* ── RESPONSIVE CSS GRID SLOTS (macOS Grid Footprints) ── */}
      {widgets.length === 0 ? (
        <div className="p-8 rounded-2xl border border-dashed border-slate-200 dark:border-slate-800 bg-white/50 dark:bg-white/5 flex flex-col items-center justify-center text-center">
          <p className="text-xs font-bold text-slate-700 dark:text-slate-300">No Widgets Mounted</p>
          <p className="text-[11px] text-slate-400 mt-0.5 mb-3">Add predefined modular widgets to build your custom cockpit.</p>
          <button
            type="button"
            onClick={() => setIsLibraryOpen(true)}
            className="flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-[#008069] text-white text-xs font-bold hover:bg-[#006e5a] transition"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Open Widget Library</span>
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 items-stretch">
          {renderUnits.map((unit) => {
            if (unit.type === 'stack') {
              return (
                <WidgetStackDeck
                  key={unit.id}
                  stackId={unit.id}
                  items={unit.items}
                  telemetry={telemetry}
                  onSetSize={setWidgetSize}
                  onRemove={removeWidget}
                  onRemoveFromStack={removeFromStack}
                  onOpenLibrary={() => setIsLibraryOpen(true)}
                  isDarkMode={isDarkMode}
                />
              );
            }

            const item = unit.items[0];
            const def = WIDGET_REGISTRY[item.id];
            if (!def) return null;

            return (
              <WidgetWrapper
                key={item.id}
                definition={def}
                size={item.size || def.defaultSize}
                onSetSize={(newSize) => setWidgetSize(item.id, newSize)}
                onRemove={() => removeWidget(item.id)}
                onAddToStack={() => setStackPickerSourceId(item.id)}
                onOpenLibrary={() => setIsLibraryOpen(true)}
                isDarkMode={isDarkMode}
              >
                <WidgetCardContent
                  definition={def}
                  size={item.size || def.defaultSize}
                  data={telemetry[item.id]}
                  isDarkMode={isDarkMode}
                />
              </WidgetWrapper>
            );
          })}
        </div>
      )}

      {/* ── MODALS: LIBRARY CATALOG & STACK PICKER ── */}
      <EditWidgetsModal
        isOpen={isLibraryOpen}
        onClose={() => setIsLibraryOpen(false)}
        vertical={vertical}
        activeWidgets={widgets}
        onAddWidget={addWidget}
        onRemoveWidget={removeWidget}
        onResetDefaults={resetToDefaults}
        isSuperAdmin={isSuperAdmin}
        isMultiBranch={isMultiBranch}
        onOpenUpgradeModal={onOpenUpgradeModal}
        isDarkMode={isDarkMode}
      />

      <StackPickerModal
        isOpen={!!stackPickerSourceId}
        onClose={() => setStackPickerSourceId(null)}
        sourceWidgetId={stackPickerSourceId}
        activeWidgets={widgets}
        onStack={addToStack}
      />
    </div>
  );
};
