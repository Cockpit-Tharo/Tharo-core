'use client';

import React, { useState, useEffect } from 'react';
import { IndustryVerticalId } from '@/config/verticals/types';
import { useDashboardWidgets } from '@/hooks/useDashboardWidgets';
import { WIDGET_REGISTRY } from './WidgetRegistry';
import { WidgetWrapper } from './WidgetWrapper';
import { WidgetCardContent, WidgetInteractionHandlers } from './WidgetCardContent';
import { WidgetStackDeck } from './WidgetStackDeck';
import { StackPickerModal } from './StackPickerModal';
import styles from './WidgetGlass.module.css';

interface DashboardWidgetGridProps {
  vertical: IndustryVerticalId;
  isSuperAdmin?: boolean;
  branchId?: string;
  isMultiBranch?: boolean;
  timeScope?: string;
  onOpenUpgradeModal?: () => void;
  onOpenEditWidgets?: () => void;
  liveData?: Record<string, unknown>;
  handlers?: WidgetInteractionHandlers;
  isDarkMode?: boolean;
}

export const DashboardWidgetGrid: React.FC<DashboardWidgetGridProps> = ({
  vertical,
  isSuperAdmin = false,
  branchId,
  isMultiBranch = false,
  timeScope = 'week',
  onOpenEditWidgets,
  liveData,
  handlers,
  isDarkMode
}) => {
  const [observedDark, setObservedDark] = useState(false);

  useEffect(() => {
    const sync = () => setObservedDark(document.documentElement.classList.contains('dark'));
    sync();
    const observer = new MutationObserver(sync);
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
    return () => observer.disconnect();
  }, []);

  const effectiveIsDark = isDarkMode ?? observedDark;
  const {
    widgets,
    renderUnits,
    telemetry,
    removeWidget,
    setWidgetSize,
    addToStack,
    removeFromStack
  } = useDashboardWidgets({
    vertical,
    isSuperAdmin,
    branchId,
    isMultiBranch,
    timeScope
  });

  const [stackPickerSourceId, setStackPickerSourceId] = useState<string | null>(null);

  return (
    <div className="w-full select-none">
      {widgets.length === 0 ? (
        <div
          className={`p-8 rounded-[22px] flex flex-col items-center justify-center text-center border border-slate-900/[0.06] dark:border-white/[0.08] shadow-[0_1px_3px_rgba(15,23,42,0.03)] ${
            effectiveIsDark ? styles.widgetCardDark : styles.widgetCardLight
          }`}
        >
          <p className="text-[13px] font-semibold text-slate-900 dark:text-white">
            No Widgets Added
          </p>
          <p className="text-[12px] text-slate-500 dark:text-zinc-400 mt-1 max-w-sm">
            Open Edit Widgets in the bottom-left utility rail to add Small, Medium, Large, or Wide widgets to your dashboard.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 grid-flow-dense gap-3.5 sm:gap-4 items-stretch">
          {renderUnits.map((unit) => {
            if (unit.type === 'stack') {
              return (
                <WidgetStackDeck
                  key={unit.id}
                  stackId={unit.id}
                  items={unit.items}
                  telemetry={telemetry}
                  liveData={liveData}
                  handlers={handlers}
                  onSetSize={setWidgetSize}
                  onRemove={removeWidget}
                  onRemoveFromStack={removeFromStack}
                  onOpenLibrary={onOpenEditWidgets}
                  isDarkMode={effectiveIsDark}
                />
              );
            }

            const item = unit.items[0];
            const definition = WIDGET_REGISTRY[item.id];
            if (!definition) return null;

            const currentSize = item.size || definition.defaultSize;
            const mergedData = {
              ...(telemetry[item.id] || {}),
              ...(liveData?.[item.id] || {})
            };

            return (
              <WidgetWrapper
                key={item.id}
                definition={definition}
                size={currentSize}
                onSetSize={(newSize) => setWidgetSize(item.id, newSize)}
                onRemove={() => removeWidget(item.id)}
                onAddToStack={() => setStackPickerSourceId(item.id)}
                onOpenLibrary={onOpenEditWidgets}
                onNavigateSubTab={handlers?.onNavigateSubTab}
                isDarkMode={effectiveIsDark}
              >
                <WidgetCardContent
                  definition={definition}
                  size={currentSize}
                  data={mergedData}
                  handlers={handlers}
                  isDarkMode={effectiveIsDark}
                />
              </WidgetWrapper>
            );
          })}
        </div>
      )}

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
          isDarkMode={effectiveIsDark}
        />
      )}
    </div>
  );
};
