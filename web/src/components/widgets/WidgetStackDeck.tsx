'use client';

import React, { useState, useEffect } from 'react';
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
  const [isHovered, setIsHovered] = useState(false);

  // Auto-switch carousel: rotates every 4 seconds, paused on hover
  useEffect(() => {
    if (isHovered || items.length <= 1) return;

    const timer = setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % items.length);
    }, 4000);

    return () => clearInterval(timer);
  }, [items.length, isHovered]);

  if (!items.length) return null;

  // Active widget definition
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

  // Stack span and consistent uniform height matching active item size:
  // Both 'sm' and 'md' share the exact same height (h-[180px]), only width increases!
  const stackSizeClasses =
    currentSize === 'lg'
      ? 'col-span-1 sm:col-span-2 lg:col-span-4 min-h-[340px]'
      : currentSize === 'md'
      ? 'col-span-1 sm:col-span-2 h-[180px] min-h-[180px]'
      : 'col-span-1 h-[180px] min-h-[180px]';

  return (
    <div
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      className={`relative group/stackdeck ${stackSizeClasses} flex flex-col transition-all duration-300`}
    >
      {/* ── CLEAN TOP CARD WRAPPER (NO PHYSICAL UNDER-CARD PEEK LAYERS AS REQUESTED) ── */}
      <WidgetWrapper
        definition={definition}
        size={currentSize}
        onSetSize={(newSize) => onSetSize(currentItem.id, newSize)}
        onRemove={() => onRemove(currentItem.id)}
        onOpenLibrary={onOpenLibrary}
        isDarkMode={isDarkMode}
        isInStack={true}
      >
        <div key={currentItem.id} className="h-full w-full animate-in fade-in duration-300">
          <WidgetCardContent
            definition={definition}
            size={currentSize}
            data={telemetry[currentItem.id]}
            isDarkMode={isDarkMode}
          />
        </div>

        {/* ── VERTICAL PAGINATION CONTROLS & DOTS (Appear ONLY on hover with smooth animation) ── */}
        <div
          className={`absolute right-2 top-1/2 -translate-y-1/2 flex flex-col items-center gap-1 z-30 select-none transition-opacity duration-200 ${
            isHovered ? 'opacity-100' : 'opacity-0 pointer-events-none'
          }`}
        >
          <button
            type="button"
            onClick={handlePrev}
            className="w-4 h-4 rounded-full flex items-center justify-center text-slate-400 hover:text-slate-800 dark:hover:text-white transition cursor-pointer"
            title="Previous widget in stack"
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
            className="w-4 h-4 rounded-full flex items-center justify-center text-slate-400 hover:text-slate-800 dark:hover:text-white transition cursor-pointer"
            title="Next widget in stack"
          >
            <ChevronDown className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Stack Indicator Pill at Bottom Right */}
        <div className="absolute bottom-2 right-2 flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-slate-100/90 dark:bg-white/10 text-[9px] font-bold text-slate-400 select-none border border-slate-200/50 dark:border-white/5">
          <Layers className="w-2.5 h-2.5 text-emerald-500" />
          <span>{safeIndex + 1}/{items.length}</span>
        </div>
      </WidgetWrapper>
    </div>
  );
};
