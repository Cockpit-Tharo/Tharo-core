'use client';

import React, { memo, useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { IndustryVerticalId } from '@/config/verticals/types';
import { useDashboardWidgets, MAX_SMART_STACK_WIDGETS } from '@/hooks/useDashboardWidgets';
import { WIDGET_REGISTRY, WidgetDefinition, WidgetSize } from './WidgetRegistry';
import { WidgetWrapper, getWidgetSpanClass } from './WidgetWrapper';
import { WidgetCardContent, WidgetInteractionHandlers } from './WidgetCardContent';
import { WidgetStackDeck } from './WidgetStackDeck';
import { StackPickerModal } from './StackPickerModal';
import { AnchoredRectSnapshot, getDashboardSafeBounds } from './widgetMenuPosition';
import styles from './WidgetGlass.module.css';

const EMPTY_WIDGET_DATA: Record<string, unknown> = {};

interface MemoizedWidgetTileProps {
  widgetId: string;
  definition: WidgetDefinition;
  size: WidgetSize;
  renderSize: WidgetSize;
  spanCls: string;
  data: Record<string, unknown>;
  handlers?: WidgetInteractionHandlers;
  isDarkMode: boolean;
  onSetSize: (widgetId: string, size: WidgetSize) => void;
  onRemove: (widgetId: string) => void;
  onAddToStack: (widgetId: string, menuRect?: AnchoredRectSnapshot) => void;
  onCloseSmartStack: () => void;
  isSmartStackOpen: boolean;
  menuCloseToken: number;
  onOpenLibrary: () => void;
}

const MemoizedWidgetTile = memo<MemoizedWidgetTileProps>(({
  widgetId,
  definition,
  size,
  renderSize,
  spanCls,
  data,
  handlers,
  isDarkMode,
  onSetSize,
  onRemove,
  onAddToStack,
  onCloseSmartStack,
  isSmartStackOpen,
  menuCloseToken,
  onOpenLibrary
}) => {
  const handleSetSize = useCallback(
    (newSize: WidgetSize) => onSetSize(widgetId, newSize),
    [widgetId, onSetSize]
  );
  const handleRemove = useCallback(() => onRemove(widgetId), [widgetId, onRemove]);
  const handleAddToStack = useCallback(
    (menuRect?: AnchoredRectSnapshot) => onAddToStack(widgetId, menuRect),
    [widgetId, onAddToStack]
  );

  return (
    <div className={`${spanCls} relative`}>
      <WidgetWrapper
        definition={definition}
        size={size}
        data={data}
        onSetSize={handleSetSize}
        onRemove={handleRemove}
        onAddToStack={handleAddToStack}
        onCloseSmartStack={onCloseSmartStack}
        isSmartStackOpen={isSmartStackOpen}
        menuCloseToken={menuCloseToken}
        onOpenLibrary={onOpenLibrary}
        onNavigateSubTab={handlers?.onNavigateSubTab}
        isDarkMode={isDarkMode}
      >
        <WidgetCardContent
          definition={definition}
          size={renderSize}
          data={data}
          handlers={handlers}
          isDarkMode={isDarkMode}
        />
      </WidgetWrapper>
    </div>
  );
});
MemoizedWidgetTile.displayName = 'MemoizedWidgetTile';

interface DashboardWidgetGridProps {
  vertical: IndustryVerticalId;
  isSuperAdmin?: boolean;
  branchId?: string;
  weddingId?: string;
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
  weddingId,
  isMultiBranch = false,
  timeScope = 'week',
  onOpenEditWidgets,
  liveData,
  handlers,
  isDarkMode
}) => {
  const [observedDark, setObservedDark] = useState(false);
  const gridContainerRef = useRef<HTMLDivElement>(null);
  const [gridWidth, setGridWidth] = useState<number>(1024);
  const [stackPickerAnchor, setStackPickerAnchor] = useState<AnchoredRectSnapshot | null>(null);

  useEffect(() => {
    const el = gridContainerRef.current;
    if (!el) return;
    const syncW = () => {
      if (el.clientWidth > 0) setGridWidth(el.clientWidth);
    };
    syncW();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(syncW);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const isPhoneTwoCol = gridWidth >= 340 && gridWidth < 540;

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
    weddingId,
    isMultiBranch,
    timeScope,
    skipTelemetryFetch: Boolean(liveData && (vertical === 'salon' || vertical === 'wedding_os'))
  });

  const [stackPickerSourceId, setStackPickerSourceId] = useState<string | null>(null);
  const [menuCloseToken, setMenuCloseToken] = useState<number>(0);

  const handleSetWidgetSizeWithScroll = useCallback(
    (widgetId: string, nextSize: WidgetSize) => {
      setWidgetSize(widgetId, nextSize);
      if (typeof window === 'undefined') return;
      window.setTimeout(() => {
        const container = gridContainerRef.current;
        if (!container) return;
        const target =
          (container.querySelector(`[data-widget-id="${CSS.escape(widgetId)}"]`) as HTMLElement | null) ||
          (container.querySelector(`[data-stack-items~="${CSS.escape(widgetId)}"]`) as HTMLElement | null);
        if (target) {
          target.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'nearest' });
        }
      }, 170);
    },
    [setWidgetSize]
  );

  const openStackPicker = useCallback((widgetId: string, menuRect?: AnchoredRectSnapshot) => {
    if (menuRect) {
      setStackPickerAnchor(menuRect);
    } else {
      const cardEl =
        gridContainerRef.current?.querySelector<HTMLElement>(`[data-widget-id="${CSS.escape(widgetId)}"]`) ||
        gridContainerRef.current?.querySelector<HTMLElement>(`[data-stack-items~="${CSS.escape(widgetId)}"]`);
      const rect = cardEl?.getBoundingClientRect();
      if (rect) {
        setStackPickerAnchor({
          left: Math.round(rect.right - 192),
          top: Math.round(rect.top + 28),
          right: Math.round(rect.right),
          bottom: Math.round(rect.bottom),
          width: 192,
          height: 220,
        });
      } else {
        const bounds = getDashboardSafeBounds(12);
        setStackPickerAnchor({
          left: bounds.rightLimit - 192,
          top: bounds.safeTop + 16,
          right: bounds.rightLimit,
          bottom: bounds.safeTop + 236,
          width: 192,
          height: 220,
        });
      }
    }
    setStackPickerSourceId(widgetId);
  }, []);

  useEffect(() => {
    if (!stackPickerSourceId) return;
    const syncAnchor = () => {
      const activeMenu = document.querySelector<HTMLElement>(
        `[data-widget-menu-owner="${CSS.escape(stackPickerSourceId)}"]`
      );
      if (activeMenu) {
        const r = activeMenu.getBoundingClientRect();
        setStackPickerAnchor({
          top: Math.round(r.top),
          left: Math.round(r.left),
          right: Math.round(r.right),
          bottom: Math.round(r.bottom),
          width: Math.round(r.width),
          height: Math.round(r.height),
        });
      }
    };
    window.addEventListener('resize', syncAnchor);
    return () => window.removeEventListener('resize', syncAnchor);
  }, [stackPickerSourceId]);

  const handleOpenGallery = useCallback(() => {
    if (onOpenEditWidgets) {
      onOpenEditWidgets();
    } else if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('tharo:open-edit-widgets'));
    }
  }, [onOpenEditWidgets]);

  const handleCloseStackPicker = useCallback(() => {
    setStackPickerSourceId(null);
  }, []);

  const handleStackConfirm = useCallback(
    (srcId: string, targetId: string) => {
      addToStack(srcId, targetId);
      setStackPickerSourceId(null);
      setMenuCloseToken((t) => t + 1);
    },
    [addToStack]
  );

  const mergedDataById = useMemo(() => {
    const map: Record<string, Record<string, unknown>> = {};
    for (const w of widgets) {
      const base = telemetry[w.id] as Record<string, unknown> | undefined;
      const live = liveData?.[w.id] as Record<string, unknown> | undefined;
      if (base && live) {
        map[w.id] = { ...base, ...live };
      } else {
        map[w.id] = live || base || EMPTY_WIDGET_DATA;
      }
    }
    return map;
  }, [widgets, telemetry, liveData]);

  return (
    <div ref={gridContainerRef} className={`${styles.widgetGridContainer} select-none`}>
      {widgets.length === 0 ? (
        <div
          className={`p-8 rounded-[22px] flex flex-col items-center justify-center text-center border border-slate-900/[0.06] dark:border-white/[0.08] shadow-[0_1px_3px_rgba(15,23,42,0.03)] ${effectiveIsDark ? styles.widgetCardDark : styles.widgetCardLight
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
            className={`tahoe-touch-target relative ${styles.widgetTouchAction} mt-3 px-4 py-1.5 rounded-full text-[12px] font-semibold bg-[#008069] hover:bg-[#006e5a] text-white transition-colors cursor-pointer`}
          >
            Edit Widgets
          </button>
        </div>
      ) : (
        <div className={`${styles.widgetBentoGrid} ${(vertical === 'salon' || vertical === 'wedding_os') ? styles.salonBentoGrid : ''}`}>
          {renderUnits.map((unit) => {
            if (unit.type === 'stack') {
              const stackSize = unit.size || WIDGET_REGISTRY[unit.items[0]?.id]?.defaultSize || 'sm';
              const allSupportSm = unit.items.every((it) => WIDGET_REGISTRY[it.id]?.supportedSizes.includes('sm'));
              const allSupportLg = unit.items.every((it) => WIDGET_REGISTRY[it.id]?.supportedSizes.includes('lg'));
              const phoneMode: 'compact' | 'full' = allSupportSm && (stackSize === 'sm' || (stackSize === 'md' && allSupportLg)) ? 'compact' : 'full';
              const spanCls = getWidgetSpanClass(stackSize, phoneMode);
              return (
                <div key={unit.id} data-stack-items={unit.items.map((i) => i.id).join(' ')} className={`${spanCls} relative`}>
                  <WidgetStackDeck
                    stackId={unit.id}
                    items={unit.items}
                    telemetry={telemetry}
                    liveData={liveData}
                    handlers={handlers}
                    onSetSize={handleSetWidgetSizeWithScroll}
                    onRemove={removeWidget}
                    onAddToStack={
                      unit.items.length < MAX_SMART_STACK_WIDGETS
                        ? openStackPicker
                        : undefined
                    }
                    onCloseSmartStack={handleCloseStackPicker}
                    activeStackWidgetId={stackPickerSourceId}
                    menuCloseToken={menuCloseToken}
                    onRemoveFromStack={removeFromStack}
                    onOpenLibrary={handleOpenGallery}
                    compactPhoneMode={isPhoneTwoCol && phoneMode === 'compact'}
                    isDarkMode={effectiveIsDark}
                  />
                </div>
              );
            }

            const item = unit.items[0];
            const definition = WIDGET_REGISTRY[item.id];
            if (!definition) return null;

            const currentSize = item.size || definition.defaultSize;
            const supportsSm = definition.supportedSizes.includes('sm');
            const supportsLg = definition.supportedSizes.includes('lg');
            // On 2-column phones:
            // - Widgets supporting 'lg' treat default/md as Phone Small (half-width, 2/row) and 'lg'/'xl' as Phone Large (full-width).
            // - Widgets capping at 'md' (['sm','md']) treat 'sm' as Phone Small (half-width) and 'md' as Phone Large (full-width).
            const phoneMode: 'compact' | 'full' =
              supportsSm && (currentSize === 'sm' || (currentSize === 'md' && supportsLg))
                ? 'compact'
                : 'full';
            const spanCls = getWidgetSpanClass(currentSize, phoneMode);
            const renderSize: WidgetSize =
              isPhoneTwoCol && phoneMode === 'compact' && currentSize === 'md' ? 'sm' : currentSize;
            const mergedData = mergedDataById[item.id] || EMPTY_WIDGET_DATA;

            return (
              <MemoizedWidgetTile
                key={item.id}
                widgetId={item.id}
                definition={definition}
                size={currentSize}
                renderSize={renderSize}
                spanCls={spanCls}
                data={mergedData}
                handlers={handlers}
                isDarkMode={effectiveIsDark}
                onSetSize={handleSetWidgetSizeWithScroll}
                onRemove={removeWidget}
                onAddToStack={openStackPicker}
                onCloseSmartStack={handleCloseStackPicker}
                isSmartStackOpen={stackPickerSourceId === item.id}
                menuCloseToken={menuCloseToken}
                onOpenLibrary={handleOpenGallery}
              />
            );
          })}
        </div>
      )}

      {stackPickerSourceId && (
        <StackPickerModal
          isOpen={!!stackPickerSourceId}
          sourceWidgetId={stackPickerSourceId}
          activeWidgets={widgets}
          anchorBounds={stackPickerAnchor}
          onStack={handleStackConfirm}
          onClose={handleCloseStackPicker}
          isDarkMode={effectiveIsDark}
        />
      )}
    </div>
  );
};
