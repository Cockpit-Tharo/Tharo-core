'use client';

import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { motion, AnimatePresence, MotionConfig } from 'framer-motion';
import { UserWidgetConfig, WIDGET_REGISTRY, WidgetSize } from './WidgetRegistry';
import { MAX_SMART_STACK_WIDGETS } from '@/hooks/useDashboardWidgets';
import { WidgetWrapper } from './WidgetWrapper';
import { WidgetCardContent, WidgetInteractionHandlers } from './WidgetCardContent';
import type { AnchoredRectSnapshot } from './widgetMenuPosition';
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
  onAddToStack?: (widgetId: string, menuRect?: AnchoredRectSnapshot) => void;
  onCloseSmartStack?: () => void;
  activeStackWidgetId?: string | null;
  menuCloseToken?: number;
  onRemoveFromStack: (widgetId: string) => void;
  onOpenLibrary?: () => void;
  compactPhoneMode?: boolean;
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

const EMPTY_WIDGET_DATA: Record<string, unknown> = {};

const WidgetStackDeckInner: React.FC<WidgetStackDeckProps> = ({
  stackId,
  items,
  telemetry,
  liveData,
  handlers,
  onSetSize,
  onRemove,
  onAddToStack,
  onCloseSmartStack,
  activeStackWidgetId = null,
  menuCloseToken = 0,
  onRemoveFromStack,
  onOpenLibrary,
  compactPhoneMode = false,
  isDarkMode = false
}) => {
  void stackId;
  const visibleItems = useMemo(() => items.slice(0, MAX_SMART_STACK_WIDGETS), [items]);
  const [activeIndex, setActiveIndex] = useState(0);
  const [direction, setDirection] = useState<1 | -1>(1);
  const [isHovered, setIsHovered] = useState(false);
  const lastWheelTsRef = useRef<number>(0);
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => {
    if (isHovered || visibleItems.length <= 1) return;

    const timer = setInterval(() => {
      setDirection(1);
      setActiveIndex((prev) => (prev + 1) % visibleItems.length);
    }, 5200);

    return () => clearInterval(timer);
  }, [visibleItems.length, isHovered]);

  const safeIndex = activeIndex < visibleItems.length ? activeIndex : 0;
  const currentItem = visibleItems[safeIndex] || visibleItems[0];
  const currentItemId = currentItem?.id || '';
  const definition = currentItemId ? WIDGET_REGISTRY[currentItemId] : undefined;

  const baseTelemetry = currentItemId ? telemetry[currentItemId] : undefined;
  const liveWidgetData = currentItemId ? liveData?.[currentItemId] : undefined;
  const mergedData = useMemo(() => {
    if (baseTelemetry && liveWidgetData && typeof baseTelemetry === 'object' && typeof liveWidgetData === 'object') {
      return { ...(baseTelemetry as Record<string, unknown>), ...(liveWidgetData as Record<string, unknown>) };
    }
    return (liveWidgetData as Record<string, unknown>) || (baseTelemetry as Record<string, unknown>) || EMPTY_WIDGET_DATA;
  }, [baseTelemetry, liveWidgetData]);

  const handleSetCurrentSize = useCallback(
    (newSize: WidgetSize) => {
      if (currentItemId) onSetSize(currentItemId, newSize);
    },
    [currentItemId, onSetSize]
  );

  const handleRemoveCurrent = useCallback(() => {
    if (currentItemId) onRemove(currentItemId);
  }, [currentItemId, onRemove]);

  const handleAddCurrentToStack = useCallback(
    (menuRect?: AnchoredRectSnapshot) => {
      if (currentItemId && onAddToStack) onAddToStack(currentItemId, menuRect);
    },
    [currentItemId, onAddToStack]
  );

  const handleRemoveCurrentFromStack = useCallback(() => {
    if (currentItemId) onRemoveFromStack(currentItemId);
  }, [currentItemId, onRemoveFromStack]);

  if (!visibleItems.length || !currentItem || !definition) return null;

  const currentSize = currentItem.size || definition.defaultSize;
  const renderSize: WidgetSize =
    compactPhoneMode && currentSize === 'md' && definition.supportedSizes.includes('sm')
      ? 'sm'
      : currentSize;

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
    const t = e.touches[0];
    touchStartRef.current = t ? { x: t.clientX, y: t.clientY } : null;
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    const start = touchStartRef.current;
    touchStartRef.current = null;
    if (!start || visibleItems.length <= 1) return;
    const t = e.changedTouches[0];
    if (!t) return;
    const dx = start.x - t.clientX;
    const dy = start.y - t.clientY;
    // Horizontal-predominant swipe flips the stack without hijacking vertical scroll
    if (Math.abs(dx) > 36 && Math.abs(dx) > Math.abs(dy) * 1.2) {
      if (dx > 0) {
        setDirection(1);
        setActiveIndex((prev) => (prev + 1) % visibleItems.length);
      } else {
        setDirection(-1);
        setActiveIndex((prev) => (prev - 1 + visibleItems.length) % visibleItems.length);
      }
    }
  };

  return (
    <MotionConfig reducedMotion="user">
      <div
        onMouseEnter={() => setIsHovered(true)}
        onMouseLeave={() => setIsHovered(false)}
        onWheel={handleWheel}
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
        className={`relative group/stackdeck ${styles.stackDeckHost} w-full h-full flex-1 flex flex-col`}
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
          onSetSize={handleSetCurrentSize}
          onRemove={handleRemoveCurrent}
          onAddToStack={onAddToStack ? handleAddCurrentToStack : undefined}
          onCloseSmartStack={onCloseSmartStack}
          isSmartStackOpen={activeStackWidgetId === currentItemId}
          menuCloseToken={menuCloseToken}
          onRemoveFromStack={handleRemoveCurrentFromStack}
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
                  size={renderSize}
                  data={mergedData}
                  handlers={handlers}
                  isDarkMode={isDarkMode}
                />
              </motion.div>
            </AnimatePresence>
          </div>
        </WidgetWrapper>

        {/* Edge-Docked Outer Hover Scroller Capsule (Always visible on touch/mobile, hover-reveal on fine desktop) */}
        {visibleItems.length > 1 && (
          <div
            onClick={(e) => e.stopPropagation()}
            className={`absolute -bottom-3 right-3.5 z-30 flex items-center gap-1.5 px-2 py-0.5 rounded-lg select-none transition-opacity duration-150 ${
              styles.stackPillHoverOnly
            } ${isHovered ? styles.stackPillVisible : ''} ${
              isDarkMode
                ? `${styles.pillGlassDark} text-zinc-200`
                : `${styles.pillGlassLight} text-slate-700`
            }`}
          >
            <button
              type="button"
              onClick={handlePrev}
              className={`tahoe-touch-target ${styles.stackArrowBtn} w-4 h-4 rounded-full flex items-center justify-center text-slate-500 hover:text-slate-900 dark:text-zinc-400 dark:hover:text-white cursor-pointer`}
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
                  className={`tahoe-touch-target ${styles.stackDotBtn} p-0 flex items-center justify-center cursor-pointer`}
                  aria-label={`Show ${WIDGET_REGISTRY[item.id]?.title || 'widget'}`}
                  title={WIDGET_REGISTRY[item.id]?.title || 'Switch widget'}
                >
                  <span
                    className={`block h-1.5 rounded-full transition-all ${
                      idx === safeIndex
                        ? 'w-3.5 bg-[#008069] dark:bg-emerald-400'
                        : 'w-1.5 bg-slate-300 dark:bg-zinc-600 hover:bg-slate-400'
                    }`}
                  />
                </button>
              ))}
            </div>

            <span className="text-[10px] font-semibold tabular-nums px-0.5 text-slate-600 dark:text-zinc-300">
              {safeIndex + 1}/{visibleItems.length}
            </span>

            <button
              type="button"
              onClick={handleNext}
              className={`tahoe-touch-target ${styles.stackArrowBtn} w-4 h-4 rounded-full flex items-center justify-center text-slate-500 hover:text-slate-900 dark:text-zinc-400 dark:hover:text-white cursor-pointer`}
              title="Next widget in stack"
              aria-label="Next stacked widget"
            >
              <ChevronDown className="w-3 h-3" />
            </button>
          </div>
        )}
      </div>
    </MotionConfig>
  );
};

export const WidgetStackDeck = memo(WidgetStackDeckInner);
