'use client';

import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { UserWidgetConfig, WIDGET_REGISTRY, WidgetSize } from './WidgetRegistry';
import { MAX_SMART_STACK_WIDGETS } from '@/hooks/useDashboardWidgets';
import { WidgetWrapper } from './WidgetWrapper';
import { WidgetCardContent, WidgetInteractionHandlers } from './WidgetCardContent';
import { ChevronUp, ChevronDown } from 'lucide-react';
import styles from './WidgetGlass.module.css';

interface WidgetStackDeckProps {
  stackId: string;
  items: UserWidgetConfig[];
  telemetry: Record<string, unknown>;
  liveData?: Record<string, unknown>;
  handlers?: WidgetInteractionHandlers;
  onSetSize: (widgetId: string, size: WidgetSize) => void;
  onRemove: (widgetId: string) => void;
  onAddToStack?: (widgetId: string) => void;
  onRemoveFromStack: (widgetId: string) => void;
  onOpenLibrary?: () => void;
  isDarkMode?: boolean;
}

const DECK_SPRING = {
  type: 'spring' as const,
  stiffness: 420,
  damping: 34,
  mass: 0.8
};

const deckSlideVariants = {
  enter: (direction: number) => ({
    y: direction > 0 ? 34 : -34,
    scale: 0.95,
    opacity: 0
  }),
  center: {
    y: 0,
    scale: 1,
    opacity: 1
  },
  exit: (direction: number) => ({
    y: direction > 0 ? -28 : 28,
    scale: 0.94,
    opacity: 0
  })
};

export const WidgetStackDeck: React.FC<WidgetStackDeckProps> = ({
  stackId,
  items,
  telemetry,
  liveData,
  handlers,
  onSetSize,
  onRemove,
  onAddToStack,
  onRemoveFromStack,
  onOpenLibrary,
  isDarkMode = false
}) => {
  void stackId;
  const visibleItems = items.slice(0, MAX_SMART_STACK_WIDGETS);
  const [activeIndex, setActiveIndex] = useState(0);
  const [direction, setDirection] = useState<1 | -1>(1);
  const [isHovered, setIsHovered] = useState(false);
  const lastWheelTsRef = useRef<number>(0);
  const touchStartYRef = useRef<number | null>(null);

  useEffect(() => {
    if (isHovered || visibleItems.length <= 1) return;

    const timer = setInterval(() => {
      setDirection(1);
      setActiveIndex((prev) => (prev + 1) % visibleItems.length);
    }, 5200);

    return () => clearInterval(timer);
  }, [visibleItems.length, isHovered]);

  if (!visibleItems.length) return null;

  const safeIndex = activeIndex < visibleItems.length ? activeIndex : 0;
  const currentItem = visibleItems[safeIndex] || visibleItems[0];
  const definition = WIDGET_REGISTRY[currentItem.id];
  if (!definition) return null;

  const currentSize = currentItem.size || definition.defaultSize;

  const handleNext = (e?: React.MouseEvent) => {
    e?.stopPropagation();
    if (visibleItems.length <= 1) return;
    setDirection(1);
    setActiveIndex((prev) => (prev + 1) % visibleItems.length);
  };

  const handlePrev = (e?: React.MouseEvent) => {
    e?.stopPropagation();
    if (visibleItems.length <= 1) return;
    setDirection(-1);
    setActiveIndex((prev) => (prev - 1 + visibleItems.length) % visibleItems.length);
  };

  const handleSelectDot = (e: React.MouseEvent, idx: number) => {
    e.stopPropagation();
    if (idx === safeIndex) return;
    setDirection(idx > safeIndex ? 1 : -1);
    setActiveIndex(idx);
  };

  const handleWheel = (e: React.WheelEvent) => {
    if (visibleItems.length <= 1 || !isHovered) return;
    if (Math.abs(e.deltaY) < 18) return;
    const now = Date.now();
    if (now - lastWheelTsRef.current < 320) return;
    lastWheelTsRef.current = now;
    if (e.deltaY > 0) {
      setDirection(1);
      setActiveIndex((prev) => (prev + 1) % visibleItems.length);
    } else {
      setDirection(-1);
      setActiveIndex((prev) => (prev - 1 + visibleItems.length) % visibleItems.length);
    }
  };

  const handleTouchStart = (e: React.TouchEvent) => {
    touchStartYRef.current = e.touches[0]?.clientY ?? null;
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (touchStartYRef.current === null || visibleItems.length <= 1) return;
    const endY = e.changedTouches[0]?.clientY ?? touchStartYRef.current;
    const diff = touchStartYRef.current - endY;
    touchStartYRef.current = null;
    if (Math.abs(diff) > 32) {
      if (diff > 0) {
        setDirection(1);
        setActiveIndex((prev) => (prev + 1) % visibleItems.length);
      } else {
        setDirection(-1);
        setActiveIndex((prev) => (prev - 1 + visibleItems.length) % visibleItems.length);
      }
    }
  };

  const mergedData = {
    ...(telemetry[currentItem.id] || {}),
    ...(liveData?.[currentItem.id] || {})
  };

  return (
    <div
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      onWheel={handleWheel}
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
      className="relative group/stackdeck w-full h-full flex flex-col"
    >
      {/* Physical Layered Smart Stack Deck Lip (Zero-gradient subtle backing rim) */}
      {visibleItems.length > 1 && (
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute inset-x-4 -bottom-1.5 h-3 rounded-b-[18px] -z-10 transition-opacity duration-150 ${
            isDarkMode ? styles.stackDeckLipDark : styles.stackDeckLipLight
          }`}
        />
      )}

      <WidgetWrapper
        definition={definition}
        size={currentSize}
        data={mergedData}
        onSetSize={(newSize) => onSetSize(currentItem.id, newSize)}
        onRemove={() => onRemove(currentItem.id)}
        onAddToStack={onAddToStack ? () => onAddToStack(currentItem.id) : undefined}
        onRemoveFromStack={() => onRemoveFromStack(currentItem.id)}
        onOpenLibrary={onOpenLibrary}
        onNavigateSubTab={handlers?.onNavigateSubTab}
        isDarkMode={isDarkMode}
        isInStack={true}
        stackCount={visibleItems.length}
        maxStackSize={MAX_SMART_STACK_WIDGETS}
      >
        <div className="relative flex-1 min-h-0 w-full overflow-hidden">
          <AnimatePresence initial={false} custom={direction} mode="popLayout">
            <motion.div
              key={currentItem.id}
              custom={direction}
              variants={deckSlideVariants}
              initial="enter"
              animate="center"
              exit="exit"
              transition={DECK_SPRING}
              className="h-full w-full"
            >
              <WidgetCardContent
                definition={definition}
                size={currentSize}
                data={mergedData}
                handlers={handlers}
                isDarkMode={isDarkMode}
              />
            </motion.div>
          </AnimatePresence>
        </div>
      </WidgetWrapper>

      {/* Edge-Docked Outer Hover Scroller Capsule (Sits on outer bottom rim, zero content overlap) */}
      {visibleItems.length > 1 && (
        <div
          onClick={(e) => e.stopPropagation()}
          className={`absolute -bottom-3 right-3.5 z-30 flex items-center gap-1.5 px-2 py-0.5 rounded-full select-none transition-opacity duration-150 ${
            isHovered ? 'opacity-100 pointer-events-auto' : 'opacity-100 sm:opacity-0 sm:pointer-events-none'
          } ${
            isDarkMode
              ? `${styles.pillGlassDark} text-zinc-200`
              : `${styles.pillGlassLight} text-slate-700`
          }`}
        >
          <button
            type="button"
            onClick={handlePrev}
            className="w-4 h-4 rounded-full flex items-center justify-center text-slate-500 hover:text-slate-900 dark:text-zinc-400 dark:hover:text-white cursor-pointer"
            title="Previous widget in stack"
            aria-label="Previous stacked widget"
          >
            <ChevronUp className="w-3 h-3" />
          </button>

          <div className="flex items-center gap-1">
            {visibleItems.map((item, idx) => (
              <button
                key={item.id}
                type="button"
                onClick={(e) => handleSelectDot(e, idx)}
                className={`h-1.5 rounded-full transition-all cursor-pointer ${
                  idx === safeIndex
                    ? 'w-3.5 bg-[#008069] dark:bg-emerald-400'
                    : 'w-1.5 bg-slate-300 dark:bg-zinc-600 hover:bg-slate-400'
                }`}
                aria-label={`Show ${WIDGET_REGISTRY[item.id]?.title || 'widget'}`}
                title={WIDGET_REGISTRY[item.id]?.title || 'Switch widget'}
              />
            ))}
          </div>

          <span className="text-[10px] font-semibold tabular-nums px-0.5 text-slate-600 dark:text-zinc-300">
            {safeIndex + 1}/{visibleItems.length}
          </span>

          <button
            type="button"
            onClick={handleNext}
            className="w-4 h-4 rounded-full flex items-center justify-center text-slate-500 hover:text-slate-900 dark:text-zinc-400 dark:hover:text-white cursor-pointer"
            title="Next widget in stack"
            aria-label="Next stacked widget"
          >
            <ChevronDown className="w-3 h-3" />
          </button>
        </div>
      )}
    </div>
  );
};
