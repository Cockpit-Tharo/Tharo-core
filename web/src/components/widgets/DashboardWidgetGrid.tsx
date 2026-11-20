'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { motion, AnimatePresence, MotionConfig } from 'framer-motion';
import { IndustryVerticalId } from '@/config/verticals/types';
import { useDashboardWidgets, MAX_SMART_STACK_WIDGETS } from '@/hooks/useDashboardWidgets';
import { WIDGET_REGISTRY } from './WidgetRegistry';
import { WidgetWrapper, getWidgetSpanClass } from './WidgetWrapper';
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

const GRID_SPRING = {
  type: 'spring' as const,
  stiffness: 400,
  damping: 32,
  mass: 0.8
};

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

  const handleOpenGallery = useCallback(() => {
    if (onOpenEditWidgets) {
      onOpenEditWidgets();
    } else if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('tharo:open-edit-widgets'));
    }
  }, [onOpenEditWidgets]);

  return (
    <MotionConfig reducedMotion="user">
      <div className={`${styles.widgetGridContainer} select-none`}>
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
            <button
              type="button"
              onClick={handleOpenGallery}
              className="mt-3 px-4 py-1.5 rounded-full text-[12px] font-semibold bg-[#008069] hover:bg-[#006e5a] text-white transition-colors cursor-pointer"
            >
              Edit Widgets
            </button>
          </div>
        ) : (
          <div className={styles.widgetBentoGrid}>
            <AnimatePresence initial={false} mode="popLayout">
              {renderUnits.map((unit) => {
                if (unit.type === 'stack') {
                  const stackSize = unit.size || WIDGET_REGISTRY[unit.items[0]?.id]?.defaultSize || 'sm';
                  const spanCls = getWidgetSpanClass(stackSize);
                  return (
                    <motion.div
                      key={unit.id}
                      layout="position"
                      initial={{ opacity: 0, scale: 0.93, y: 10 }}
                      animate={{ opacity: 1, scale: 1, y: 0 }}
                      exit={{ opacity: 0, scale: 0.9, y: 6 }}
                      transition={GRID_SPRING}
                      className={`${spanCls} relative`}
                    >
                      <WidgetStackDeck
                        stackId={unit.id}
                        items={unit.items}
                        telemetry={telemetry}
                        liveData={liveData}
                        handlers={handlers}
                        onSetSize={setWidgetSize}
                        onRemove={removeWidget}
                        onAddToStack={
                          unit.items.length < MAX_SMART_STACK_WIDGETS
                            ? (widgetId) => setStackPickerSourceId(widgetId)
                            : undefined
                        }
                        onRemoveFromStack={removeFromStack}
                        onOpenLibrary={handleOpenGallery}
                        isDarkMode={effectiveIsDark}
                      />
                    </motion.div>
                  );
                }

                const item = unit.items[0];
                const definition = WIDGET_REGISTRY[item.id];
                if (!definition) return null;

                const currentSize = item.size || definition.defaultSize;
                const spanCls = getWidgetSpanClass(currentSize);
                const mergedData = {
                  ...(telemetry[item.id] || {}),
                  ...(liveData?.[item.id] || {})
                };

                return (
                  <motion.div
                    key={item.id}
                    layout="position"
                    initial={{ opacity: 0, scale: 0.93, y: 10 }}
                    animate={{ opacity: 1, scale: 1, y: 0 }}
                    exit={{ opacity: 0, scale: 0.9, y: 6 }}
                    transition={GRID_SPRING}
                    className={`${spanCls} relative`}
                  >
                    <WidgetWrapper
                      definition={definition}
                      size={currentSize}
                      onSetSize={(newSize) => setWidgetSize(item.id, newSize)}
                      onRemove={() => removeWidget(item.id)}
                      onAddToStack={() => setStackPickerSourceId(item.id)}
                      onOpenLibrary={handleOpenGallery}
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
                  </motion.div>
                );
              })}
            </AnimatePresence>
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
    </MotionConfig>
  );
};
