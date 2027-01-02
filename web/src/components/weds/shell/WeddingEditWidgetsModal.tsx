'use client';

import React, { useState, useMemo, useEffect, useRef } from 'react';
import { motion, AnimatePresence, MotionConfig, useDragControls } from 'framer-motion';
import {
  X,
  Plus,
  Check,
  RotateCcw,
  Search,
  Layers,
  Unlink,
  ArrowUp,
  ArrowDown,
  LayoutGrid,
  PanelLeftClose,
  PanelLeftOpen,
} from 'lucide-react';
import type { UserWidgetConfig, WidgetDefinition, WidgetSize } from '@/components/widgets/WidgetRegistry';
import {
  WeddingBentoCardContent,
  getWeddingWidgetSurfaceClass,
} from '@/components/widgets/WeddingBentoWidgets';
import styles from '@/components/widgets/WidgetGlass.module.css';
import {
  MAX_WEDDING_SMART_STACK_WIDGETS,
  WEDDING_LAYOUT_PRESETS,
  WEDDING_SMART_STACK_PRESETS,
  WEDDING_WIDGET_REGISTRY,
  WEDDING_WIDGET_SECTIONS,
  getWeddingCategoryBadgeClass,
  renderWeddingWidgetIcon,
  useWeddingWidgets,
} from './useWeddingWidgets';

interface WeddingEditWidgetsModalProps {
  isOpen: boolean;
  onClose: () => void;
  weddingId?: string;
  isDarkMode?: boolean;
}

const SIZE_FULL_LABELS: Record<WidgetSize, string> = {
  sm: 'Small',
  md: 'Medium',
  lg: 'Large',
  xl: 'Wide',
};

function getPhoneSizeOptions(
  supportedSizes: WidgetSize[],
  currentSize: WidgetSize
): Array<{ key: 'sm' | 'lg'; label: string; targetSize: WidgetSize; active: boolean }> {
  const supportsSm = supportedSizes.includes('sm');
  const supportsLg = supportedSizes.includes('lg');

  if (supportsSm) {
    const smallTarget: WidgetSize = supportsLg ? 'md' : 'sm';
    const largeTarget: WidgetSize = supportsLg
      ? 'lg'
      : supportedSizes.includes('md')
      ? 'md'
      : supportedSizes.includes('xl')
      ? 'xl'
      : 'sm';
    const isSmallActive = supportsLg
      ? currentSize === 'sm' || currentSize === 'md'
      : currentSize === 'sm';

    return [
      { key: 'sm', label: 'Small', targetSize: smallTarget, active: isSmallActive },
      { key: 'lg', label: 'Large', targetSize: largeTarget, active: !isSmallActive },
    ];
  }

  const fallbackLarge: WidgetSize = supportsLg ? 'lg' : supportedSizes[0] || 'md';
  return [{ key: 'lg', label: 'Large', targetSize: fallbackLarge, active: true }];
}

const SHEET_SPRING = {
  type: 'spring' as const,
  stiffness: 440,
  damping: 36,
  mass: 0.85,
};

const CARD_SPRING = {
  type: 'spring' as const,
  stiffness: 480,
  damping: 34,
};

const NATIVE_PREVIEW_DIMS: Record<WidgetSize, { width: number; height: number }> = {
  sm: { width: 380, height: 268 },
  md: { width: 760, height: 268 },
  lg: { width: 1080, height: 268 },
  xl: { width: 1080, height: 268 },
};

const ScaledWeddingWidgetPreviewStage: React.FC<{
  definition: WidgetDefinition;
  size: WidgetSize;
  data: unknown;
  surfaceClass: string;
  stageHeightPx: number;
  tightHeight?: boolean;
  isDarkMode: boolean;
}> = ({ definition, size, data, surfaceClass, stageHeightPx, tightHeight = false, isDarkMode }) => {
  const hostRef = useRef<HTMLDivElement>(null);
  const native = NATIVE_PREVIEW_DIMS[size] || NATIVE_PREVIEW_DIMS.md;
  const [availWidth, setAvailWidth] = useState<number>(native.width);

  useEffect(() => {
    const el = hostRef.current;
    if (!el) return;
    const sync = () => {
      if (el.clientWidth > 0) setAvailWidth(el.clientWidth);
    };
    sync();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(sync);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const scale = Math.min(availWidth / native.width, stageHeightPx / native.height, 1);
  const renderedW = Math.round(native.width * scale);
  const renderedH = Math.round(native.height * scale);
  const containerH = tightHeight ? Math.max(96, renderedH + 4) : stageHeightPx;

  return (
    <div
      ref={hostRef}
      style={{ height: `${containerH}px` }}
      className="w-full relative overflow-hidden flex items-center justify-center pointer-events-none select-none"
    >
      <div
        style={{
          width: `${renderedW}px`,
          height: `${renderedH}px`,
          position: 'relative',
          overflow: 'hidden',
        }}
      >
        <div
          style={{
            width: `${native.width}px`,
            height: `${native.height}px`,
            transform: `scale(${scale})`,
            transformOrigin: 'top left',
            containerType: 'inline-size',
          }}
          className={`rounded-[24px] p-4 ${surfaceClass} overflow-hidden`}
        >
          <WeddingBentoCardContent
            definition={definition}
            size={size}
            data={data}
            isDarkMode={isDarkMode}
            isPreview={true}
          />
        </div>
      </div>
    </div>
  );
};

export const WeddingEditWidgetsModal: React.FC<WeddingEditWidgetsModalProps> = ({
  isOpen,
  onClose,
  weddingId,
  isDarkMode = false,
}) => {
  const widgetEngine = useWeddingWidgets({
    weddingId,
    skipTelemetryFetch: !isOpen,
  });

  const {
    widgets: activeWidgets,
    telemetry,
    addWidget,
    removeWidget,
    setWidgetSize,
    addToStack,
    removeFromStack,
    moveRenderUnit,
    applySmartStackPreset,
    applyLayoutPreset,
    resetToDefaults,
  } = widgetEngine;

  const dragControls = useDragControls();
  const [modalTab, setModalTab] = useState<'gallery' | 'stacks'>('gallery');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedWidgetId, setSelectedWidgetId] = useState<string | null>(null);
  const [previewSizeOverride, setPreviewSizeOverride] = useState<{ id: string; size: WidgetSize } | null>(null);
  const [stackTargetPickerFor, setStackTargetPickerFor] = useState<string | null>(null);
  const [isConfirmingReset, setIsConfirmingReset] = useState(false);
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);
  const [isPhoneViewport, setIsPhoneViewport] = useState(false);
  const [isMobileViewport, setIsMobileViewport] = useState(false);

  useEffect(() => {
    const syncViewport = () => {
      setIsPhoneViewport(window.innerWidth < 540);
      setIsMobileViewport(window.innerWidth < 1024);
    };
    syncViewport();
    window.addEventListener('resize', syncViewport);
    return () => window.removeEventListener('resize', syncViewport);
  }, []);

  useEffect(() => {
    if (!isOpen || !isMobileViewport || typeof document === 'undefined') return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [isOpen, isMobileViewport]);

  const verticalWidgets = useMemo(() => Object.values(WEDDING_WIDGET_REGISTRY), []);

  const availableWidgets = useMemo(() => {
    return verticalWidgets.filter((w) => {
      if (selectedCategory !== 'all' && w.category !== selectedCategory) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        return (
          w.title.toLowerCase().includes(q) ||
          w.description.toLowerCase().includes(q) ||
          w.sublabel.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [verticalWidgets, selectedCategory, searchQuery]);

  const sectionCounts = useMemo(() => {
    const counts: Record<string, number> = { all: verticalWidgets.length };
    verticalWidgets.forEach((w) => {
      counts[w.category] = (counts[w.category] || 0) + 1;
    });
    return counts;
  }, [verticalWidgets]);

  const visibleSections = useMemo(
    () => WEDDING_WIDGET_SECTIONS.filter((sec) => sec.id === 'all' || (sectionCounts[sec.id] || 0) > 0),
    [sectionCounts]
  );

  const activeWidgetMap = useMemo(() => {
    const map = new Map<string, UserWidgetConfig>();
    activeWidgets.forEach((w) => map.set(w.id, w));
    return map;
  }, [activeWidgets]);

  const activeUnits = useMemo(() => {
    const units: Array<{
      type: 'single' | 'stack';
      id: string;
      size: WidgetSize;
      items: UserWidgetConfig[];
    }> = [];
    const seenStacks = new Set<string>();
    activeWidgets.forEach((w) => {
      if (w.stackId) {
        if (!seenStacks.has(w.stackId)) {
          seenStacks.add(w.stackId);
          units.push({
            type: 'stack',
            id: w.stackId,
            size: w.size,
            items: activeWidgets
              .filter((x) => x.stackId === w.stackId)
              .sort((a, b) => (a.stackOrder || 0) - (b.stackOrder || 0)),
          });
        }
      } else {
        units.push({ type: 'single', id: w.id, size: w.size, items: [w] });
      }
    });
    return units;
  }, [activeWidgets]);

  const activeStackCount = useMemo(
    () => activeUnits.filter((u) => u.type === 'stack').length,
    [activeUnits]
  );

  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (isConfirmingReset) setIsConfirmingReset(false);
        else onClose();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, isConfirmingReset, onClose]);

  const inspectedWidget: WidgetDefinition | null =
    (selectedWidgetId && availableWidgets.find((w) => w.id === selectedWidgetId)) ||
    availableWidgets[0] ||
    verticalWidgets[0] ||
    null;

  const activeEntryForInspected = inspectedWidget ? activeWidgetMap.get(inspectedWidget.id) : undefined;
  const inspectedPreviewSize: WidgetSize = inspectedWidget
    ? previewSizeOverride?.id === inspectedWidget.id &&
      inspectedWidget.supportedSizes.includes(previewSizeOverride.size)
      ? previewSizeOverride.size
      : activeEntryForInspected?.size || inspectedWidget.defaultSize
    : 'sm';

  const sheetClass = isDarkMode ? styles.gallerySheetDark : styles.gallerySheetLight;
  const sidebarClass = isDarkMode ? styles.gallerySidebarDark : styles.gallerySidebarLight;
  const cardSurfaceClass = isDarkMode ? styles.widgetCardDark : styles.widgetCardLight;

  const groupedSections =
    selectedCategory === 'all' && !searchQuery.trim()
      ? WEDDING_WIDGET_SECTIONS.filter((s) => s.id !== 'all')
          .map((sec) => ({
            section: sec,
            items: availableWidgets.filter((w) => w.category === sec.id),
          }))
          .filter((grp) => grp.items.length > 0)
      : [
          {
            section: WEDDING_WIDGET_SECTIONS.find((s) => s.id === selectedCategory) || WEDDING_WIDGET_SECTIONS[0],
            items: availableWidgets,
          },
        ];

  return (
    <MotionConfig reducedMotion="user">
      <AnimatePresence>
        {isOpen && (
          <div
            style={isMobileViewport ? { paddingBottom: 'var(--keyboard-inset, 0px)' } : undefined}
            className="fixed inset-0 z-[120] lg:z-50 pointer-events-auto lg:pointer-events-none select-none bg-black/[0.20] dark:bg-black/[0.38] lg:bg-transparent flex items-end sm:items-center justify-center p-0 sm:p-4 lg:block"
            onClick={() => {
              if (isMobileViewport) onClose();
            }}
          >
            <div
              className="hidden lg:block fixed inset-0 bg-transparent pointer-events-auto"
              onClick={onClose}
              aria-hidden="true"
            />

            <motion.div
              role="dialog"
              aria-modal={isMobileViewport ? true : false}
              aria-label="Event Planner OS Widget Gallery"
              data-testid="edit-widgets-sheet"
              data-tharo-workspace="true"
              data-salon-mint-selects="true"
              onClick={(e) => e.stopPropagation()}
              initial={isMobileViewport ? { y: '100%', opacity: 0.96 } : { opacity: 0, x: -18, scale: 0.97 }}
              animate={isMobileViewport ? { y: 0, opacity: 1 } : { opacity: 1, x: 0, scale: 1 }}
              exit={isMobileViewport ? { y: '100%', opacity: 0.96 } : { opacity: 0, x: -14, scale: 0.97 }}
              transition={SHEET_SPRING}
              drag={isMobileViewport ? 'y' : false}
              dragControls={dragControls}
              dragListener={false}
              dragConstraints={{ top: 0, bottom: 0 }}
              dragElastic={{ top: 0, bottom: 0.45 }}
              onDragEnd={(_, info) => {
                if (isMobileViewport && (info.offset.y > 90 || info.velocity.y > 500)) onClose();
              }}
              className={`pointer-events-auto w-full sm:max-w-[780px] sm:mx-auto h-[min(78dvh,calc(100dvh-env(safe-area-inset-top)-var(--keyboard-inset,0px)-5.5rem))] sm:h-[min(82dvh,660px)] max-h-full min-h-0 rounded-t-[24px] rounded-b-none sm:rounded-[24px] pb-[max(1.25rem,calc(env(safe-area-inset-bottom)+0.75rem))] sm:pb-0 lg:fixed lg:inset-auto lg:top-[56px] lg:left-[64px] lg:w-[min(780px,calc(100vw-80px))] lg:h-[min(600px,calc(100dvh-72px))] lg:max-h-none lg:rounded-[24px] lg:pb-0 flex flex-col lg:flex-row overflow-hidden text-slate-900 dark:text-zinc-100 ${sheetClass}`}
            >
              <div
                onPointerDown={(e) => dragControls.start(e)}
                className="sm:hidden pt-3 pb-1.5 min-h-[32px] flex justify-center items-center shrink-0 cursor-grab active:cursor-grabbing touch-none"
                aria-hidden="true"
              >
                <div className="w-10 h-1 rounded-full bg-slate-300 dark:bg-white/25" />
              </div>

              <div className="flex flex-1 min-h-0 overflow-hidden">
                {!isSidebarCollapsed && (
                  <aside className={`hidden md:flex flex-col w-[176px] shrink-0 p-2.5 ${sidebarClass}`}>
                  <div className="salon-tahoe-search-well relative mb-2.5 flex items-center rounded-xl px-2.5 h-8">
                    <Search className="w-3.5 h-3.5 text-slate-400 dark:text-zinc-500 shrink-0" />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Search widgets"
                      className="w-full bg-transparent pl-2 pr-5 py-1 text-[12px] text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-zinc-500 focus:outline-none"
                    />
                    {searchQuery && (
                      <button
                        type="button"
                        onClick={() => setSearchQuery('')}
                        aria-label="Clear search"
                        className="w-4 h-4 rounded-full bg-slate-200/80 dark:bg-white/15 inline-flex items-center justify-center text-slate-500 dark:text-zinc-300 hover:text-slate-800 dark:hover:text-white cursor-pointer shrink-0"
                      >
                        <X className="w-2.5 h-2.5" />
                      </button>
                    )}
                  </div>

                  <nav aria-label="Widget Sections" className="flex-1 overflow-y-auto space-y-1 pr-0.5 [scrollbar-width:thin]">
                    {visibleSections.map((sec) => {
                      const isSelected = selectedCategory === sec.id;
                      const count = sectionCounts[sec.id] || 0;
                      return (
                        <button
                          key={sec.id}
                          type="button"
                          onClick={() => {
                            setSelectedCategory(sec.id);
                            setModalTab('gallery');
                          }}
                          className={`w-full flex items-center justify-between gap-2 px-2 py-1.5 rounded-xl text-left transition-colors cursor-pointer ${
                            isSelected
                              ? isDarkMode
                                ? 'bg-white/14 text-white font-semibold'
                                : 'bg-white text-slate-950 font-semibold shadow-2xs'
                              : 'text-slate-700 dark:text-zinc-300 hover:bg-slate-900/5 dark:hover:bg-white/6'
                          }`}
                        >
                          <span className="flex items-center gap-2 min-w-0">
                            <span className={`w-5.5 h-5.5 rounded-[6px] flex items-center justify-center shrink-0 ${sec.squircleBg}`}>
                              {renderWeddingWidgetIcon(sec.iconName, 'w-3 h-3')}
                            </span>
                            <span className="text-[12px] truncate">{sec.label}</span>
                          </span>
                          <span className="text-[10.5px] tabular-nums text-slate-400 dark:text-zinc-500 shrink-0">
                            {count}
                          </span>
                        </button>
                      );
                    })}
                  </nav>

                  <div className="pt-2.5 mt-2 border-t border-slate-200/70 dark:border-white/8 px-1 space-y-0.5">
                    <div className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">
                      Event Planner OS
                    </div>
                    <div className="text-[10.5px] text-slate-500 dark:text-zinc-400 tabular-nums">
                      {activeWidgets.length} active · Stack max {MAX_WEDDING_SMART_STACK_WIDGETS}
                    </div>
                  </div>
                </aside>
                )}

                <div className="flex-1 flex flex-col min-w-0 overflow-hidden relative">
                  <div className="hidden md:flex items-center justify-between gap-2 px-4 pt-3 pb-2 border-b border-slate-200/60 dark:border-white/8 shrink-0">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setIsSidebarCollapsed((prev) => !prev)}
                        aria-label={isSidebarCollapsed ? 'Expand widget categories' : 'Collapse widget categories'}
                        title={isSidebarCollapsed ? 'Expand widget categories' : 'Collapse widget categories'}
                        className="tahoe-touch-target relative w-7 h-7 rounded-lg flex items-center justify-center text-slate-500 hover:text-slate-800 dark:text-zinc-400 dark:hover:text-white hover:bg-slate-900/5 dark:hover:bg-white/10 transition-colors cursor-pointer"
                      >
                        {isSidebarCollapsed ? (
                          <PanelLeftOpen className="w-4 h-4" />
                        ) : (
                          <PanelLeftClose className="w-4 h-4" />
                        )}
                      </button>
                      <div
                        className={`inline-flex items-center p-0.5 rounded-full ${
                          isDarkMode ? styles.segmentedTrackDark : styles.segmentedTrackLight
                        }`}
                      >
                      <button
                        type="button"
                        onClick={() => setModalTab('gallery')}
                        className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11.5px] font-medium transition-colors cursor-pointer ${
                          modalTab === 'gallery'
                            ? 'bg-white dark:bg-zinc-700 text-slate-950 dark:text-white shadow-2xs font-semibold'
                            : 'text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white'
                        }`}
                      >
                        <LayoutGrid className="w-3.5 h-3.5" />
                        <span>Gallery</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setModalTab('stacks')}
                        className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11.5px] font-medium transition-colors cursor-pointer tabular-nums ${
                          modalTab === 'stacks'
                            ? 'bg-white dark:bg-zinc-700 text-slate-950 dark:text-white shadow-2xs font-semibold'
                            : 'text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white'
                        }`}
                      >
                        <Layers className="w-3.5 h-3.5" />
                        <span>Active &amp; Stacks ({activeWidgets.length})</span>
                      </button>
                    </div>
                    </div>

                    <button
                      type="button"
                      onClick={onClose}
                      className="tahoe-touch-target relative w-7 h-7 rounded-full flex items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-900/5 dark:hover:bg-white/10 transition-colors cursor-pointer"
                      aria-label="Close Gallery"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="md:hidden px-3.5 pt-3 pb-2 border-b border-slate-200/70 dark:border-white/10 space-y-2 shrink-0">
                    <div className="flex items-center justify-between gap-2">
                      <div className="inline-flex items-center p-0.5 rounded-full bg-slate-200/70 dark:bg-white/10">
                        <button
                          type="button"
                          onClick={() => setModalTab('gallery')}
                          className={`px-2.5 py-1 rounded-full text-[11.5px] font-semibold cursor-pointer ${
                            modalTab === 'gallery'
                              ? 'bg-white dark:bg-zinc-700 text-slate-950 dark:text-white shadow-2xs'
                              : 'text-slate-600 dark:text-zinc-300'
                          }`}
                        >
                          Gallery
                        </button>
                        <button
                          type="button"
                          onClick={() => setModalTab('stacks')}
                          className={`px-2.5 py-1 rounded-full text-[11.5px] font-semibold tabular-nums cursor-pointer ${
                            modalTab === 'stacks'
                              ? 'bg-white dark:bg-zinc-700 text-slate-950 dark:text-white shadow-2xs'
                              : 'text-slate-600 dark:text-zinc-300'
                          }`}
                        >
                          Stacks ({activeWidgets.length})
                        </button>
                      </div>
                      <button
                        type="button"
                        onClick={onClose}
                        className="tahoe-touch-target relative w-8 h-8 rounded-full flex items-center justify-center text-slate-500 dark:text-zinc-400 cursor-pointer"
                        aria-label="Close Gallery"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                    {modalTab === 'gallery' && (
                      <>
                        <div className="salon-tahoe-search-well relative flex items-center rounded-xl px-2.5 min-h-[38px]">
                          <Search className="w-3.5 h-3.5 text-slate-400 dark:text-zinc-500 shrink-0 pointer-events-none" />
                          <input
                            type="text"
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                            placeholder="Search widgets"
                            className="w-full bg-transparent pl-2 pr-6 py-1 text-base md:text-[12px] text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-zinc-500 focus:outline-none"
                          />
                          {searchQuery && (
                            <button
                              type="button"
                              onClick={() => setSearchQuery('')}
                              aria-label="Clear search"
                              className="tahoe-touch-target relative w-5 h-5 rounded-full bg-slate-200/80 dark:bg-white/15 inline-flex items-center justify-center text-slate-500 dark:text-zinc-300 cursor-pointer shrink-0"
                            >
                              <X className="w-3 h-3" />
                            </button>
                          )}
                        </div>
                        <div className="flex items-center gap-1.5 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden pb-1">
                          {visibleSections.map((sec) => (
                            <button
                              key={sec.id}
                              type="button"
                              onClick={() => {
                                setSelectedCategory(sec.id);
                                setModalTab('gallery');
                              }}
                              className={`min-h-[34px] md:min-h-0 px-3 py-1 rounded-full text-[11.5px] font-medium whitespace-nowrap cursor-pointer ${
                                selectedCategory === sec.id
                                  ? 'bg-[#008069] text-white'
                                  : 'bg-slate-200/70 dark:bg-white/10 text-slate-700 dark:text-zinc-300'
                              }`}
                            >
                              {sec.shortLabel}
                            </button>
                          ))}
                        </div>
                      </>
                    )}
                  </div>

                  <div className="flex-1 overflow-y-auto p-3.5 sm:p-4 space-y-4 [scrollbar-width:thin]">
                    {modalTab === 'stacks' ? (
                      <div className="space-y-4">
                        <section className="space-y-2">
                          <div className="flex items-center justify-between">
                            <h3 className="text-[12px] font-semibold text-slate-900 dark:text-white">
                              Dashboard Layout Presets
                            </h3>
                            <span className="text-[10.5px] text-slate-400 dark:text-zinc-500">1-click switch</span>
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                            {WEDDING_LAYOUT_PRESETS.map((preset) => (
                              <button
                                key={preset.id}
                                type="button"
                                onClick={() => applyLayoutPreset(preset.widgets)}
                                className={`text-left p-2.5 rounded-[14px] border transition-colors cursor-pointer ${
                                  isDarkMode
                                    ? 'bg-white/[0.04] border-white/10 hover:bg-white/[0.08]'
                                    : 'bg-white border-slate-200/80 hover:border-[#008069]/50 hover:bg-slate-50/70'
                                }`}
                              >
                                <div className="text-[11.5px] font-semibold text-slate-900 dark:text-white">
                                  {preset.label}
                                </div>
                                <div className="text-[10px] text-slate-500 dark:text-zinc-400 mt-0.5 leading-snug">
                                  {preset.description}
                                </div>
                              </button>
                            ))}
                          </div>
                        </section>

                        <section className="space-y-2">
                          <div className="flex items-center justify-between">
                            <h3 className="text-[12px] font-semibold text-slate-900 dark:text-white">
                              Curated Smart Stacks
                            </h3>
                            <span className="text-[10.5px] text-slate-400 dark:text-zinc-500 tabular-nums">
                              {activeStackCount} active · max {MAX_WEDDING_SMART_STACK_WIDGETS}/stack
                            </span>
                          </div>
                          <div className="space-y-1.5">
                            {WEDDING_SMART_STACK_PRESETS.map((preset) => (
                              <div
                                key={preset.id}
                                className={`px-3 py-2 rounded-[14px] border flex items-center justify-between gap-3 ${
                                  isDarkMode ? 'bg-white/[0.04] border-white/10' : 'bg-white border-slate-200/80'
                                }`}
                              >
                                <div className="min-w-0">
                                  <div className="flex items-center gap-1.5 text-[11.5px] font-semibold text-slate-900 dark:text-white">
                                    <Layers className="w-3.5 h-3.5 text-[#008069] dark:text-emerald-400 shrink-0" />
                                    <span>{preset.title}</span>
                                    <span className="text-[9.5px] font-medium px-1.5 py-0.5 rounded-full bg-slate-100 dark:bg-white/10 text-slate-600 dark:text-zinc-300 uppercase">
                                      {preset.size}
                                    </span>
                                  </div>
                                  <div className="text-[10px] text-slate-500 dark:text-zinc-400 mt-0.5 leading-snug">
                                    {preset.subtitle}
                                  </div>
                                </div>
                                <button
                                  type="button"
                                  onClick={() => applySmartStackPreset(preset.widgetIds, preset.size)}
                                  className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10.5px] font-semibold bg-[#008069] hover:bg-[#006e5a] text-white cursor-pointer"
                                >
                                  <Plus className="w-3 h-3" />
                                  <span>Add Stack</span>
                                </button>
                              </div>
                            ))}
                          </div>
                        </section>

                        <section className="space-y-2">
                          <div className="flex items-center justify-between">
                            <h3 className="text-[12px] font-semibold text-slate-900 dark:text-white">
                              Active Layout ({activeUnits.length} {activeUnits.length === 1 ? 'slot' : 'slots'})
                            </h3>
                            <span className="text-[10.5px] text-slate-400 dark:text-zinc-500">
                              Reorder, resize, or stack
                            </span>
                          </div>

                          <div className="space-y-2">
                            {activeUnits.map((unit, idx) => {
                              const isStack = unit.type === 'stack';
                              const primaryDef = WEDDING_WIDGET_REGISTRY[unit.items[0]?.id];
                              if (!primaryDef) return null;

                              const commonSizes = (['sm', 'md', 'lg', 'xl'] as WidgetSize[]).filter((sz) =>
                                unit.items.every((it) => WEDDING_WIDGET_REGISTRY[it.id]?.supportedSizes.includes(sz))
                              );

                              const stackableTargets = !isStack
                                ? activeUnits.filter(
                                    (other) =>
                                      other.id !== unit.id &&
                                      other.items.length < MAX_WEDDING_SMART_STACK_WIDGETS
                                  )
                                : [];

                              return (
                                <div
                                  key={unit.id}
                                  className={`p-2.5 rounded-[14px] border space-y-2 ${
                                    isDarkMode ? 'bg-white/[0.04] border-white/10' : 'bg-white border-slate-200/80'
                                  }`}
                                >
                                  <div className="flex items-center justify-between gap-2">
                                    <div className="flex items-center gap-2 min-w-0">
                                      <span className={`w-6 h-6 rounded-lg flex items-center justify-center shrink-0 ${getWeddingCategoryBadgeClass(primaryDef.category)}`}>
                                        {isStack ? (
                                          <Layers className="w-3.5 h-3.5" />
                                        ) : (
                                          renderWeddingWidgetIcon(primaryDef.iconName, 'w-3.5 h-3.5')
                                        )}
                                      </span>
                                      <div className="min-w-0">
                                        <div className="text-[11.5px] font-semibold text-slate-900 dark:text-white leading-snug">
                                          {isStack
                                            ? `Smart Stack (${unit.items.length}/${MAX_WEDDING_SMART_STACK_WIDGETS})`
                                            : primaryDef.title}
                                        </div>
                                        <div className="text-[10px] text-slate-500 dark:text-zinc-400 leading-snug">
                                          {isStack ? 'Scroll or hover-wheel to cycle cards' : primaryDef.sublabel}
                                        </div>
                                      </div>
                                    </div>

                                    <div className="flex items-center gap-1 shrink-0">
                                      <button
                                        type="button"
                                        disabled={idx === 0}
                                        onClick={() => moveRenderUnit(unit.id, 'up')}
                                        aria-label="Move up"
                                        className="w-6 h-6 rounded-full flex items-center justify-center text-slate-500 hover:bg-slate-100 dark:hover:bg-white/10 disabled:opacity-30 cursor-pointer disabled:cursor-default"
                                      >
                                        <ArrowUp className="w-3 h-3" />
                                      </button>
                                      <button
                                        type="button"
                                        disabled={idx === activeUnits.length - 1}
                                        onClick={() => moveRenderUnit(unit.id, 'down')}
                                        aria-label="Move down"
                                        className="w-6 h-6 rounded-full flex items-center justify-center text-slate-500 hover:bg-slate-100 dark:hover:bg-white/10 disabled:opacity-30 cursor-pointer disabled:cursor-default"
                                      >
                                        <ArrowDown className="w-3 h-3" />
                                      </button>
                                      {!isStack && (
                                        <button
                                          type="button"
                                          onClick={() => removeWidget(unit.items[0].id)}
                                          aria-label="Remove widget"
                                          className="w-6 h-6 rounded-full flex items-center justify-center text-rose-500 hover:bg-rose-500/10 cursor-pointer"
                                        >
                                          <X className="w-3.5 h-3.5" />
                                        </button>
                                      )}
                                    </div>
                                  </div>

                                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-200/60 dark:border-white/8">
                                    {commonSizes.length > 0 && (
                                      <div className="inline-flex items-center gap-1">
                                        {isPhoneViewport
                                          ? getPhoneSizeOptions(commonSizes, unit.size).map((opt) => (
                                              <button
                                                key={opt.key}
                                                type="button"
                                                onClick={() => setWidgetSize(unit.items[0].id, opt.targetSize)}
                                                className={`min-h-[32px] px-2.5 py-0.5 rounded-full text-[10.5px] font-semibold transition-colors cursor-pointer ${
                                                  opt.active
                                                    ? 'bg-[#1E1F1E] text-white dark:bg-[#95F29B] dark:text-[#141514]'
                                                    : 'bg-slate-100 dark:bg-white/8 text-slate-600 dark:text-zinc-300 hover:bg-slate-200 dark:hover:bg-white/14'
                                                }`}
                                              >
                                                {opt.label}
                                              </button>
                                            ))
                                          : commonSizes.map((sz) => {
                                              const isCurr = unit.size === sz;
                                              return (
                                                <button
                                                  key={sz}
                                                  type="button"
                                                  onClick={() => setWidgetSize(unit.items[0].id, sz)}
                                                  className={`px-2 py-0.5 rounded-full text-[10px] font-semibold uppercase transition-colors cursor-pointer ${
                                                    isCurr
                                                      ? 'bg-[#1E1F1E] text-white dark:bg-[#95F29B] dark:text-[#141514]'
                                                      : 'bg-slate-100 dark:bg-white/8 text-slate-600 dark:text-zinc-300 hover:bg-slate-200 dark:hover:bg-white/14'
                                                  }`}
                                                >
                                                  {sz}
                                                </button>
                                              );
                                            })}
                                      </div>
                                    )}

                                    {!isStack && stackableTargets.length > 0 && (
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setStackTargetPickerFor((prev) => (prev === unit.id ? null : unit.id))
                                        }
                                        className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10.5px] font-medium bg-[#008069]/10 text-[#008069] dark:text-emerald-400 hover:bg-[#008069]/18 cursor-pointer"
                                      >
                                        <Layers className="w-3 h-3" />
                                        <span>Add to Stack</span>
                                      </button>
                                    )}
                                  </div>

                                  {!isStack && stackTargetPickerFor === unit.id && (
                                    <div className="pt-1.5 space-y-1">
                                      <div className="text-[10px] font-medium text-slate-500 dark:text-zinc-400">
                                        Combine &ldquo;{primaryDef.title}&rdquo; into:
                                      </div>
                                      <div className="flex flex-wrap gap-1.5">
                                        {stackableTargets.map((target) => {
                                          const tDef = WEDDING_WIDGET_REGISTRY[target.items[0]?.id];
                                          if (!tDef) return null;
                                          return (
                                            <button
                                              key={target.id}
                                              type="button"
                                              onClick={() => {
                                                addToStack(unit.items[0].id, target.items[0].id);
                                                setStackTargetPickerFor(null);
                                              }}
                                              className="px-2.5 py-1 rounded-full text-[10.5px] font-medium bg-slate-100 dark:bg-white/10 hover:bg-[#008069] hover:text-white text-slate-700 dark:text-zinc-200 transition-colors cursor-pointer"
                                            >
                                              {target.type === 'stack'
                                                ? `Stack: ${tDef.title} (+${target.items.length - 1})`
                                                : tDef.title}
                                            </button>
                                          );
                                        })}
                                      </div>
                                    </div>
                                  )}

                                  {isStack && (
                                    <div className="space-y-1 pt-1">
                                      {unit.items.map((member, mIdx) => {
                                        const mDef = WEDDING_WIDGET_REGISTRY[member.id];
                                        if (!mDef) return null;
                                        return (
                                          <div
                                            key={member.id}
                                            className={`px-2.5 py-1.5 rounded-[10px] flex items-center justify-between gap-2 text-[11px] ${
                                              isDarkMode ? 'bg-white/[0.04]' : 'bg-slate-50/90'
                                            }`}
                                          >
                                            <span className="font-medium text-slate-800 dark:text-zinc-200 leading-snug">
                                              {mIdx + 1}. {mDef.title}
                                            </span>
                                            <div className="flex items-center gap-1.5 shrink-0">
                                              <button
                                                type="button"
                                                onClick={() => removeFromStack(member.id)}
                                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-medium text-slate-600 dark:text-zinc-300 hover:bg-slate-200/80 dark:hover:bg-white/10 cursor-pointer"
                                              >
                                                <Unlink className="w-2.5 h-2.5" />
                                                <span>Unstack</span>
                                              </button>
                                              <button
                                                type="button"
                                                onClick={() => removeWidget(member.id)}
                                                aria-label={`Remove ${mDef.title}`}
                                                className="w-5 h-5 rounded-full flex items-center justify-center text-rose-500 hover:bg-rose-500/10 cursor-pointer"
                                              >
                                                <X className="w-3 h-3" />
                                              </button>
                                            </div>
                                          </div>
                                        );
                                      })}
                                    </div>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        </section>
                      </div>
                    ) : (
                      <>
                        {inspectedWidget && (
                          <div className={`rounded-[18px] p-3 space-y-3 ${isDarkMode ? styles.subTileDark : styles.subTileLight}`}>
                            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                              <div className="min-w-0">
                                <h3 className="text-[13.5px] font-semibold text-slate-900 dark:text-white leading-snug break-words">
                                  {inspectedWidget.title}
                                </h3>
                                <p className="text-[11px] text-slate-500 dark:text-zinc-400 leading-snug break-words mt-0.5">
                                  {inspectedWidget.sizeSummaries[inspectedPreviewSize] || inspectedWidget.description}
                                </p>
                              </div>

                              <div
                                className={`inline-flex items-center p-0.5 rounded-full shrink-0 self-start sm:self-auto max-w-full overflow-x-auto [scrollbar-width:none] ${
                                  isDarkMode ? styles.segmentedTrackDark : styles.segmentedTrackLight
                                }`}
                              >
                                {isPhoneViewport
                                  ? getPhoneSizeOptions(inspectedWidget.supportedSizes, inspectedPreviewSize).map((opt) => (
                                      <button
                                        key={opt.key}
                                        type="button"
                                        onClick={() =>
                                          setPreviewSizeOverride({ id: inspectedWidget.id, size: opt.targetSize })
                                        }
                                        className={`min-h-[34px] md:min-h-0 px-3 py-0.5 rounded-full text-[11px] font-medium whitespace-nowrap transition-colors cursor-pointer ${
                                          opt.active
                                            ? 'bg-white dark:bg-zinc-700 text-slate-950 dark:text-white shadow-2xs font-semibold'
                                            : 'text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white'
                                        }`}
                                      >
                                        {opt.label}
                                      </button>
                                    ))
                                  : inspectedWidget.supportedSizes.map((sz) => {
                                      const isCurr = inspectedPreviewSize === sz;
                                      return (
                                        <button
                                          key={sz}
                                          type="button"
                                          onClick={() => setPreviewSizeOverride({ id: inspectedWidget.id, size: sz })}
                                          className={`min-h-[34px] md:min-h-0 px-2.5 py-0.5 rounded-full text-[11px] font-medium whitespace-nowrap transition-colors cursor-pointer ${
                                            isCurr
                                              ? 'bg-white dark:bg-zinc-700 text-slate-950 dark:text-white shadow-2xs font-semibold'
                                              : 'text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white'
                                          }`}
                                        >
                                          {SIZE_FULL_LABELS[sz]}
                                        </button>
                                      );
                                    })}
                              </div>
                            </div>

                            {(() => {
                              const phonePreviewOpts = isPhoneViewport
                                ? getPhoneSizeOptions(inspectedWidget.supportedSizes, inspectedPreviewSize)
                                : null;
                              const activePreviewPhoneOpt = phonePreviewOpts?.find((o) => o.active);
                              const isPhoneSmallPreview = activePreviewPhoneOpt?.key === 'sm';
                              const spotlightStageSize: WidgetSize = isPhoneViewport
                                ? isPhoneSmallPreview
                                  ? 'sm'
                                  : inspectedWidget.supportedSizes.includes('lg')
                                  ? 'lg'
                                  : inspectedPreviewSize
                                : inspectedPreviewSize;
                              const previewLabel = isPhoneViewport
                                ? activePreviewPhoneOpt?.label || SIZE_FULL_LABELS[inspectedPreviewSize]
                                : SIZE_FULL_LABELS[inspectedPreviewSize];

                              return (
                                <div className="flex flex-col gap-3">
                                  <ScaledWeddingWidgetPreviewStage
                                    definition={inspectedWidget}
                                    size={spotlightStageSize}
                                    data={telemetry[inspectedWidget.id]}
                                    surfaceClass={getWeddingWidgetSurfaceClass(
                                      inspectedWidget.id,
                                      spotlightStageSize,
                                      telemetry[inspectedWidget.id],
                                      isDarkMode
                                    )}
                                    stageHeightPx={268}
                                    tightHeight
                                    isDarkMode={isDarkMode}
                                  />

                                  <div className="flex items-center justify-end gap-2">
                                    {activeEntryForInspected ? (
                                      <div className="flex flex-wrap items-center gap-2">
                                        {activeEntryForInspected.size !== inspectedPreviewSize ? (
                                          <motion.button
                                            type="button"
                                            whileTap={{ scale: 0.96 }}
                                            transition={CARD_SPRING}
                                            onClick={() => setWidgetSize(inspectedWidget.id, inspectedPreviewSize)}
                                            className="min-h-[40px] md:min-h-0 inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-[11.5px] font-semibold bg-[#008069] hover:bg-[#006e5a] text-white cursor-pointer"
                                          >
                                            <Check className="w-3.5 h-3.5" />
                                            <span>Apply {previewLabel}</span>
                                          </motion.button>
                                        ) : (
                                          <span className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-[11.5px] font-medium bg-emerald-500/12 text-emerald-700 dark:text-emerald-300">
                                            <Check className="w-3.5 h-3.5" />
                                            <span>Active ({SIZE_FULL_LABELS[activeEntryForInspected.size]})</span>
                                          </span>
                                        )}
                                        <motion.button
                                          type="button"
                                          whileTap={{ scale: 0.96 }}
                                          transition={CARD_SPRING}
                                          onClick={() => removeWidget(inspectedWidget.id)}
                                          className="min-h-[40px] md:min-h-0 inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-[11.5px] font-medium text-rose-600 dark:text-rose-400 bg-rose-500/10 hover:bg-rose-500/18 cursor-pointer"
                                        >
                                          <X className="w-3.5 h-3.5" />
                                          <span>Remove</span>
                                        </motion.button>
                                      </div>
                                    ) : (
                                      <motion.button
                                        type="button"
                                        whileTap={{ scale: 0.96 }}
                                        transition={CARD_SPRING}
                                        onClick={() => addWidget(inspectedWidget.id, inspectedPreviewSize)}
                                        className="min-h-[40px] md:min-h-0 inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-[11.5px] font-semibold bg-[#008069] hover:bg-[#006e5a] text-white cursor-pointer"
                                      >
                                        <Plus className="w-3.5 h-3.5" />
                                        <span>Add {previewLabel}</span>
                                      </motion.button>
                                    )}
                                  </div>
                                </div>
                              );
                            })()}
                          </div>
                        )}

                        {groupedSections.length === 0 ? (
                          <div className="py-10 text-center text-[12px] text-slate-500 dark:text-zinc-400">
                            No widgets match &ldquo;{searchQuery}&rdquo; in Event Planner OS.
                          </div>
                        ) : (
                          groupedSections.map(({ section, items }) => (
                            <section key={section.id} className="space-y-2.5">
                              <div className="flex items-center justify-between px-0.5">
                                <div className="flex items-center gap-2">
                                  <h3 className="text-[12.5px] font-semibold text-slate-900 dark:text-white">
                                    {section.label}
                                  </h3>
                                  <span className="text-[10.5px] tabular-nums text-slate-400 dark:text-zinc-500">
                                    {items.length}
                                  </span>
                                </div>
                              </div>

                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                                {items.map((def) => {
                                  const activeCfg = activeWidgetMap.get(def.id);
                                  const isSelected = inspectedWidget?.id === def.id;
                                  const previewSize: WidgetSize = def.supportedSizes.includes('sm')
                                    ? 'sm'
                                    : def.defaultSize === 'xl'
                                    ? 'md'
                                    : def.defaultSize;

                                  return (
                                    <motion.div
                                      key={def.id}
                                      layout="position"
                                      transition={CARD_SPRING}
                                      className={`rounded-[18px] p-2.5 transition-colors flex flex-col justify-between gap-2 ${cardSurfaceClass} ${
                                        isSelected ? 'ring-2 ring-[#008069] dark:ring-emerald-400' : ''
                                      }`}
                                    >
                                      <div
                                        role="button"
                                        tabIndex={0}
                                        onClick={() => setSelectedWidgetId(def.id)}
                                        onKeyDown={(e) => {
                                          if (e.key === 'Enter' || e.key === ' ') {
                                            e.preventDefault();
                                            setSelectedWidgetId(def.id);
                                          }
                                        }}
                                        aria-label={`Preview ${def.title}`}
                                        className="w-full text-left overflow-hidden cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#008069] rounded-xl"
                                      >
                                        <ScaledWeddingWidgetPreviewStage
                                          definition={def}
                                          size={previewSize}
                                          data={telemetry[def.id]}
                                          surfaceClass={getWeddingWidgetSurfaceClass(
                                            def.id,
                                            previewSize,
                                            telemetry[def.id],
                                            isDarkMode
                                          )}
                                          stageHeightPx={210}
                                          tightHeight
                                          isDarkMode={isDarkMode}
                                        />
                                      </div>

                                      <div className="pt-2 border-t border-slate-200/60 dark:border-white/8 flex items-center justify-between gap-2">
                                        <span className="text-[10.5px] text-slate-500 dark:text-zinc-400 tabular-nums truncate">
                                          {def.supportedSizes.map((s) => (s === 'xl' ? 'XL' : s.toUpperCase())).join(' · ')}
                                        </span>

                                        {activeCfg ? (
                                          <motion.button
                                            key="remove-pill"
                                            type="button"
                                            whileTap={{ scale: 0.94 }}
                                            transition={CARD_SPRING}
                                            onClick={() => removeWidget(def.id)}
                                            className="tahoe-touch-target relative inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10.5px] font-medium bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 hover:bg-rose-500/12 hover:text-rose-600 dark:hover:text-rose-400 transition-colors cursor-pointer"
                                          >
                                            <Check className="w-3 h-3" />
                                            <span>Added · {activeCfg.size === 'xl' ? 'XL' : activeCfg.size.toUpperCase()}</span>
                                          </motion.button>
                                        ) : (
                                          <motion.button
                                            key="add-pill"
                                            type="button"
                                            whileTap={{ scale: 0.94 }}
                                            transition={CARD_SPRING}
                                            onClick={() => addWidget(def.id, def.defaultSize)}
                                            className="tahoe-touch-target relative inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10.5px] font-semibold bg-[#008069] hover:bg-[#006e5a] text-white transition-colors cursor-pointer"
                                          >
                                            <Plus className="w-3 h-3" />
                                            <span>Add</span>
                                          </motion.button>
                                        )}
                                      </div>
                                    </motion.div>
                                  );
                                })}
                              </div>
                            </section>
                          ))
                        )}
                      </>
                    )}
                  </div>

                  <div className="px-4 py-2.5 border-t border-slate-200/70 dark:border-white/10 flex flex-wrap items-center justify-between gap-2 shrink-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {!isConfirmingReset ? (
                        <button
                          type="button"
                          onClick={() => setIsConfirmingReset(true)}
                          className="min-h-[44px] lg:min-h-0 inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11.5px] font-medium text-slate-600 dark:text-zinc-300 hover:bg-slate-900/5 dark:hover:bg-white/8 transition-colors cursor-pointer"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          <span>Reset Defaults</span>
                        </button>
                      ) : (
                        <div className="flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              resetToDefaults();
                              setIsConfirmingReset(false);
                            }}
                            className="min-h-[44px] lg:min-h-0 px-3 py-1 rounded-full text-[11.5px] font-semibold bg-rose-600 hover:bg-rose-700 text-white transition-colors cursor-pointer"
                          >
                            Confirm Reset
                          </button>
                          <button
                            type="button"
                            onClick={() => setIsConfirmingReset(false)}
                            className="min-h-[44px] lg:min-h-0 px-3 py-1 rounded-full text-[11.5px] font-medium text-slate-600 dark:text-zinc-300 hover:bg-slate-900/5 dark:hover:bg-white/8 transition-colors cursor-pointer"
                          >
                            Cancel
                          </button>
                        </div>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={onClose}
                      className="min-h-[44px] lg:min-h-0 px-4 py-1 rounded-full text-[12px] font-semibold bg-[#008069] hover:bg-[#006e5a] text-white transition-colors cursor-pointer ml-auto"
                    >
                      Done
                    </button>
                  </div>
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </MotionConfig>
  );
};
