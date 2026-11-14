'use client';

import React, { useState } from 'react';
import { IndustryVerticalId } from '@/config/verticals/types';
import { useDashboardWidgets } from '@/hooks/useDashboardWidgets';
import { WIDGET_REGISTRY } from './WidgetRegistry';
import { WidgetWrapper } from './WidgetWrapper';
import { WidgetCardContent } from './WidgetCardContent';
import { WidgetStackDeck } from './WidgetStackDeck';
import { StackPickerModal } from './StackPickerModal';
import { Sparkles } from 'lucide-react';

interface DashboardWidgetGridProps {
  vertical: IndustryVerticalId;
  isSuperAdmin?: boolean;
  branchId?: string;
  isMultiBranch?: boolean;
  timeScope?: string;
  onOpenUpgradeModal?: () => void;
  isDarkMode?: boolean;
}

export const DashboardWidgetGrid: React.FC<DashboardWidgetGridProps> = ({
  vertical,
  isSuperAdmin = false,
  branchId,
  isMultiBranch = false,
  timeScope = 'week',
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
    isMultiBranch,
    timeScope
  });

  const [stackPickerSourceId, setStackPickerSourceId] = useState<string | null>(null);

  return (
    <div className="w-full space-y-3 select-none">
      {/* ── TOP UTILITY ROW: CLEAN SECTION TITLE ONLY (NO REDUNDANT CUSTOMIZE BUTTON) ── */}
      <div className="flex items-center justify-between px-1">
        <div className="flex items-center gap-2">
          <span className="text-[11px] font-black uppercase tracking-wider text-slate-400 dark:text-slate-500">
            Modular Widgets
          </span>
          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 dark:bg-white/10 text-slate-600 dark:text-slate-300">
            {activeWidgetsCount} Active
          </span>
        </div>
      </div>

      {/* ── RESPONSIVE CSS GRID SLOTS (macOS Grid Footprints) ── */}
      {widgets.length === 0 ? (
        <div className="p-8 rounded-2xl border border-dashed border-slate-200 dark:border-slate-800 bg-white/50 dark:bg-white/5 flex flex-col items-center justify-center text-center">
          <p className="text-xs font-bold text-slate-700 dark:text-slate-300">No Widgets Mounted</p>
          <p className="text-[11px] text-slate-400 mt-0.5 mb-3">
            Click &ldquo;Edit Widgets&rdquo; in the bottom menu to add modular widgets to your cockpit.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 items-start">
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
                  isDarkMode={isDarkMode}
                />
              );
            }

            // Single Independent Widget
            const item = unit.items[0];
            const definition = WIDGET_REGISTRY[item.id];
            if (!definition) return null;

            const currentSize = item.size || definition.defaultSize;

            return (
              <WidgetWrapper
                key={item.id}
                definition={definition}
                size={currentSize}
                onSetSize={(newSize) => setWidgetSize(item.id, newSize)}
                onRemove={() => removeWidget(item.id)}
                onAddToStack={() => setStackPickerSourceId(item.id)}
                isDarkMode={isDarkMode}
              >
                <WidgetCardContent
                  definition={definition}
                  size={currentSize}
                  data={telemetry[item.id]}
                  isDarkMode={isDarkMode}
                />
              </WidgetWrapper>
            );
          })}
        </div>
      )}

      {/* ── STACK PICKER POPUP (For Grouping 2+ Widgets into Apple Smart Stacks) ── */}
      {stackPickerSourceId && (
        <StackPickerModal
          isOpen={!!stackPickerSourceId}
          sourceWidgetId={stackPickerSourceId}
          activeWidgets={widgets}
          onStack={(srcId: string, targetId: string) => {
            addToStack(srcId, targetId);
            setStackPickerSourceId(null);
          }}
          onClose={() => setStackPickerSourceId(null)}
        />
      )}
    </div>
  );
};
