'use client';

import React, { useState, useEffect } from 'react';
import { UserWidgetConfig, WIDGET_REGISTRY, WidgetSize } from './WidgetRegistry';
import { WidgetWrapper } from './WidgetWrapper';
import { WidgetCardContent, WidgetInteractionHandlers } from './WidgetCardContent';
import { ChevronUp, ChevronDown, Layers } from 'lucide-react';
import styles from './WidgetGlass.module.css';

interface WidgetStackDeckProps {
  stackId: string;
  items: UserWidgetConfig[];
  telemetry: Record<string, unknown>;
  liveData?: Record<string, unknown>;
  handlers?: WidgetInteractionHandlers;
  onSetSize: (widgetId: string, size: WidgetSize) => void;
  onRemove: (widgetId: string) => void;
  onRemoveFromStack: (widgetId: string) => void;
  onOpenLibrary?: () => void;
  isDarkMode?: boolean;
}

export const WidgetStackDeck: React.FC<WidgetStackDeckProps> = ({
  stackId,
  items,
  telemetry,
  liveData,
  handlers,
  onSetSize,
  onRemove,
  onOpenLibrary,
  isDarkMode = false
}) => {
  void stackId;
  const [activeIndex, setActiveIndex] = useState(0);
  const [isHovered, setIsHovered] = useState(false);

  useEffect(() => {
    if (isHovered || items.length <= 1) return;

    const timer = setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % items.length);
    }, 4000);

    return () => clearInterval(timer);
  }, [items.length, isHovered]);

  if (!items.length) return null;

  const safeIndex = activeIndex < items.length ? activeIndex : 0;
  const currentItem = items[safeIndex] || items[0];
  const definition = WIDGET_REGISTRY[currentItem.id];
  if (!definition) return null;

  const currentSize = currentItem.size || definition.defaultSize;

  const handleNext = (e?: React.MouseEvent) => {
    e?.stopPropagation();
    setActiveIndex((prev) => (prev + 1) % items.length);
  };

  const handlePrev = (e?: React.MouseEvent) => {
    e?.stopPropagation();
    setActiveIndex((prev) => (prev - 1 + items.length) % items.length);
  };

  const stackSizeClasses =
    currentSize === 'xl'
      ? 'col-span-1 sm:col-span-2 lg:col-span-4 row-span-2 min-h-[388px]'
      : currentSize === 'lg'
      ? 'col-span-1 sm:col-span-2 row-span-2 h-[388px] min-h-[388px]'
      : currentSize === 'md'
      ? 'col-span-1 sm:col-span-2 h-[186px] min-h-[186px]'
      : 'col-span-1 h-[186px] min-h-[186px]';

  const mergedData = {
    ...(telemetry[currentItem.id] || {}),
    ...(liveData?.[currentItem.id] || {})
  };

  return (
    <div
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      className={`relative group/stackdeck ${stackSizeClasses} flex flex-col`}
    >
      <WidgetWrapper
        definition={definition}
        size={currentSize}
        onSetSize={(newSize) => onSetSize(currentItem.id, newSize)}
        onRemove={() => onRemove(currentItem.id)}
        onOpenLibrary={onOpenLibrary}
        onNavigateSubTab={handlers?.onNavigateSubTab}
        isDarkMode={isDarkMode}
        isInStack={true}
      >
        <div key={currentItem.id} className="h-full w-full">
          <WidgetCardContent
            definition={definition}
            size={currentSize}
            data={mergedData}
            handlers={handlers}
            isDarkMode={isDarkMode}
          />
        </div>

        {/* Vertical Stack Pagination Controls (Revealed smoothly on hover) */}
        <div
          className={`absolute right-2.5 top-1/2 -translate-y-1/2 flex flex-col items-center gap-1 z-30 select-none transition-opacity duration-150 ${
            isHovered ? 'opacity-100' : 'opacity-0 pointer-events-none'
          }`}
        >
          <button
            type="button"
            onClick={handlePrev}
            className="w-4 h-4 rounded-full flex items-center justify-center text-slate-400 hover:text-slate-800 dark:hover:text-white transition-colors cursor-pointer"
            title="Previous widget in stack"
            aria-label="Previous stacked widget"
          >
            <ChevronUp className="w-3.5 h-3.5" />
          </button>

          <div className="flex flex-col gap-1 py-1">
            {items.map((item, idx) => (
              <button
                key={item.id}
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setActiveIndex(idx);
                }}
                className={`w-1.5 rounded-full transition-all cursor-pointer ${
                  idx === safeIndex
                    ? 'h-3.5 bg-[#008069] dark:bg-emerald-400'
                    : 'h-1.5 bg-slate-300 dark:bg-zinc-600 hover:bg-slate-400'
                }`}
                aria-label={`Show ${WIDGET_REGISTRY[item.id]?.title || 'widget'}`}
                title={`Switch to ${WIDGET_REGISTRY[item.id]?.title || 'Widget'}`}
              />
            ))}
          </div>

          <button
            type="button"
            onClick={handleNext}
            className="w-4 h-4 rounded-full flex items-center justify-center text-slate-400 hover:text-slate-800 dark:hover:text-white transition-colors cursor-pointer"
            title="Next widget in stack"
            aria-label="Next stacked widget"
          >
            <ChevronDown className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Clean Stack Counter (Shown on hover to keep idle view clutter-free) */}
        <div
          className={`absolute bottom-2.5 right-3 flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-medium select-none transition-opacity duration-150 tabular-nums ${
            isHovered ? 'opacity-100' : 'opacity-0 pointer-events-none'
          } ${isDarkMode ? styles.pillGlassDark : styles.pillGlassLight} text-slate-600 dark:text-zinc-300`}
        >
          <Layers className="w-2.5 h-2.5 text-[#008069] dark:text-emerald-400" />
          <span>{safeIndex + 1}/{items.length}</span>
        </div>
      </WidgetWrapper>
    </div>
  );
};
