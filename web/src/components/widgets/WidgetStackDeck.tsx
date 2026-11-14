'use client';

import React, { useState } from 'react';
import { UserWidgetConfig, WIDGET_REGISTRY, WidgetSize } from './WidgetRegistry';
import { WidgetWrapper } from './WidgetWrapper';
import { WidgetCardContent } from './WidgetCardContent';
import { ChevronUp, ChevronDown, Layers } from 'lucide-react';

interface WidgetStackDeckProps {
  stackId: string;
  items: UserWidgetConfig[];
  telemetry: Record<string, any>;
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
  onSetSize,
  onRemove,
  onRemoveFromStack,
  onOpenLibrary,
  isDarkMode
}) => {
  const [activeIndex, setActiveIndex] = useState(0);

  if (!items.length) return null;

  const currentItem = items[activeIndex] || items[0];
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

  // Stack span and consistent uniform height matching active item size:
  // Both 'sm' and 'md' share the exact same height (h-[180px]), only width increases!
  const stackSizeClasses =
    currentSize === 'lg'
      ? 'col-span-1 sm:col-span-2 lg:col-span-4 min-h-[340px]'
      : currentSize === 'md'
      ? 'col-span-1 sm:col-span-2 h-[180px] min-h-[180px]'
      : 'col-span-1 h-[180px] min-h-[180px]';

  return (
    <div className={`relative group/stackdeck ${stackSizeClasses} flex flex-col`}>
      {/* ── UNDER-LAYER PEEK EDGES (Apple Stack Depth) ── */}
      {items.length >= 3 && (
        <div
          className="absolute -bottom-2 inset-x-3 h-5 rounded-2xl backdrop-blur-2xl -z-20 transition-all duration-200 border bg-white/75 dark:bg-[#151e28]/70 border-slate-200/50 dark:border-white/5 shadow-[0_8px_24px_-2px_rgba(15,23,42,0.08)] dark:shadow-[0_8px_24px_-2px_rgba(0,0,0,0.5)]"
        />
      )}

      {items.length >= 2 && (
        <div
          className="absolute -bottom-1 inset-x-1.5 h-4.5 rounded-2xl backdrop-blur-2xl -z-10 transition-all duration-200 border bg-white/85 dark:bg-[#151e28]/85 border-slate-200/60 dark:border-white/5 shadow-xs"
        />
      )}

      {/* ── TOP ACTIVE CARD WRAPPER ── */}
      <WidgetWrapper
        definition={definition}
        size={currentSize}
        onSetSize={(newSize) => onSetSize(currentItem.id, newSize)}
        onRemove={() => onRemove(currentItem.id)}
        onOpenLibrary={onOpenLibrary}
        isDarkMode={isDarkMode}
        isInStack={true}
      >
        <WidgetCardContent
          definition={definition}
          size={currentSize}
          data={telemetry[currentItem.id]}
          isDarkMode={isDarkMode}
        />

        {/* ── VERTICAL PAGINATION CONTROLS & DOTS (Right Edge of Stack) ── */}
        <div className="absolute right-2 top-1/2 -translate-y-1/2 flex flex-col items-center gap-1 z-30 select-none">
          <button
            type="button"
            onClick={handlePrev}
            className="w-4 h-4 rounded-full flex items-center justify-center text-slate-300 hover:text-slate-600 dark:hover:text-white transition opacity-0 group-hover/stackdeck:opacity-100"
            title="Previous widget in stack"
          >
            <ChevronUp className="w-3 h-3" />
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
                  idx === activeIndex
                    ? 'h-3.5 bg-emerald-500'
                    : 'h-1.5 bg-slate-300 dark:bg-slate-700 hover:bg-slate-400'
                }`}
                title={`Switch to ${WIDGET_REGISTRY[item.id]?.title || 'Widget'}`}
              />
            ))}
          </div>

          <button
            type="button"
            onClick={handleNext}
            className="w-4 h-4 rounded-full flex items-center justify-center text-slate-300 hover:text-slate-600 dark:hover:text-white transition opacity-0 group-hover/stackdeck:opacity-100"
            title="Next widget in stack"
          >
            <ChevronDown className="w-3 h-3" />
          </button>
        </div>

        {/* Stack Indicator Pill at Bottom Right */}
        <div className="absolute bottom-2 right-2 flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-slate-100/80 dark:bg-white/10 text-[9px] font-bold text-slate-400 select-none">
          <Layers className="w-2.5 h-2.5 text-emerald-500" />
          <span>{activeIndex + 1}/{items.length}</span>
        </div>
      </WidgetWrapper>
    </div>
  );
};
