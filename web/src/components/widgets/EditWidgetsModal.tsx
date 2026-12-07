'use client';

import React, { useState, useMemo, useEffect } from 'react';
import { motion, AnimatePresence, MotionConfig } from 'framer-motion';
import {
  WIDGET_REGISTRY,
  WIDGET_SECTIONS,
  WidgetDefinition,
  WidgetSize,
  UserWidgetConfig
} from './WidgetRegistry';
import { WidgetCardContent, renderWidgetIcon } from './WidgetCardContent';
import { MAX_SMART_STACK_WIDGETS } from '@/hooks/useDashboardWidgets';
import { IndustryVerticalId } from '@/config/verticals/types';
import {
  X,
  Plus,
  Check,
  RotateCcw,
  Lock,
  ShieldCheck,
  Search,
  Sparkles
} from 'lucide-react';
import styles from './WidgetGlass.module.css';
import { getSalonWidgetSurfaceClass } from './SalonBentoWidgets';

interface EditWidgetsModalProps {
  isOpen: boolean;
  onClose: () => void;
  vertical: IndustryVerticalId;
  activeWidgets: UserWidgetConfig[];
  telemetry?: Record<string, unknown>;
  onAddWidget: (widgetId: string, size?: WidgetSize) => void;
  onRemoveWidget: (widgetId: string) => void;
  onSetWidgetSize?: (widgetId: string, size: WidgetSize) => void;
  onResetDefaults: () => void;
  isSuperAdmin?: boolean;
  isMultiBranch?: boolean;
  onOpenUpgradeModal?: () => void;
  isDarkMode?: boolean;
}

const SIZE_FULL_LABELS: Record<WidgetSize, string> = {
  sm: 'Small',
  md: 'Medium',
  lg: 'Large',
  xl: 'Wide'
};

const SHEET_SPRING = {
  type: 'spring' as const,
  stiffness: 440,
  damping: 36,
  mass: 0.85
};

const CARD_SPRING = {
  type: 'spring' as const,
  stiffness: 480,
  damping: 34
};

export const EditWidgetsModal: React.FC<EditWidgetsModalProps> = ({
  isOpen,
  onClose,
  vertical,
  activeWidgets,
  telemetry = {},
  onAddWidget,
  onRemoveWidget,
  onSetWidgetSize,
  onResetDefaults,
  isSuperAdmin = true,
  isMultiBranch = false,
  onOpenUpgradeModal,
  isDarkMode = false
}) => {
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedWidgetId, setSelectedWidgetId] = useState<string | null>(null);
  const [previewSizeOverride, setPreviewSizeOverride] = useState<{ id: string; size: WidgetSize } | null>(null);
  const [isConfirmingReset, setIsConfirmingReset] = useState(false);
  const [customPlanNotice, setCustomPlanNotice] = useState(false);

  const verticalWidgets = useMemo(
    () => Object.values(WIDGET_REGISTRY).filter((w) => w.vertical === vertical),
    [vertical]
  );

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

  const activeWidgetMap = useMemo(() => {
    const map = new Map<string, UserWidgetConfig>();
    activeWidgets.forEach((w) => map.set(w.id, w));
    return map;
  }, [activeWidgets]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (isConfirmingReset) {
          setIsConfirmingReset(false);
        } else {
          onClose();
        }
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, isConfirmingReset, onClose]);

  const verticalLabel =
    vertical === 'dental'
      ? 'Clinic OS'
      : vertical === 'salon'
      ? 'Salon OS'
      : vertical === 'developer_os'
      ? 'Developer OS'
      : 'Channel Partner OS';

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
      ? WIDGET_SECTIONS.filter((s) => s.id !== 'all')
          .map((sec) => ({
            section: sec,
            items: availableWidgets.filter((w) => w.category === sec.id)
          }))
          .filter((grp) => grp.items.length > 0)
      : [
          {
            section: WIDGET_SECTIONS.find((s) => s.id === selectedCategory) || WIDGET_SECTIONS[0],
            items: availableWidgets
          }
        ];

  return (
    <MotionConfig reducedMotion="user">
      <AnimatePresence>
        {isOpen && (
          <div className="fixed inset-0 z-50 pointer-events-none select-none">
            {/* Zero-Dimming Click-Outside Backdrop (keeps live dashboard clear on the right) */}
            <div
              className="fixed inset-0 bg-transparent pointer-events-auto"
              onClick={onClose}
              aria-hidden="true"
            />

            {/* Flush-Left Compact macOS Tahoe / Golden Gate Split-View Widget Gallery */}
            <motion.div
              role="dialog"
              aria-modal="false"
              aria-label={`${verticalLabel} Widget Gallery`}
              data-testid="edit-widgets-sheet"
              onClick={(e) => e.stopPropagation()}
              initial={{ opacity: 0, x: -18, scale: 0.97 }}
              animate={{ opacity: 1, x: 0, scale: 1 }}
              exit={{ opacity: 0, x: -14, scale: 0.97 }}
              transition={SHEET_SPRING}
              className={`pointer-events-auto fixed left-[max(0.75rem,env(safe-area-inset-left))] right-[max(0.75rem,env(safe-area-inset-right))] top-[max(0.75rem,env(safe-area-inset-top))] bottom-[calc(max(1rem,env(safe-area-inset-bottom))+var(--keyboard-inset,0px))] md:inset-x-4 md:top-10 md:bottom-10 lg:inset-auto lg:top-[56px] lg:left-[64px] lg:w-[min(640px,calc(100vw-80px))] lg:h-[min(548px,calc(100dvh-72px))] rounded-[24px] flex overflow-hidden text-slate-900 dark:text-zinc-100 ${sheetClass}`}
            >
              {/* Left Category Rail */}
              <aside className={`hidden md:flex flex-col w-[176px] shrink-0 p-2.5 ${sidebarClass}`}>
                <div className="relative mb-2.5">
                  <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 dark:text-zinc-500" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search Widgets"
                    className={`w-full pl-8 pr-6 py-1.5 rounded-xl text-[12px] focus:outline-none focus:ring-1 focus:ring-slate-400/50 ${
                      isDarkMode
                        ? 'bg-white/8 text-white placeholder:text-zinc-500 border border-white/10'
                        : 'bg-white/95 text-slate-900 placeholder:text-slate-400 border border-slate-200/80'
                    }`}
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => setSearchQuery('')}
                      aria-label="Clear search"
                      className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  )}
                </div>

                <nav aria-label="Widget Sections" className="flex-1 overflow-y-auto space-y-1 pr-0.5 [scrollbar-width:thin]">
                  {WIDGET_SECTIONS.map((sec) => {
                    const isSelected = selectedCategory === sec.id;
                    const count = sectionCounts[sec.id] || 0;
                    return (
                      <button
                        key={sec.id}
                        type="button"
                        onClick={() => setSelectedCategory(sec.id)}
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
                            {renderWidgetIcon(sec.iconName, 'w-3 h-3')}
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
                    {verticalLabel}
                  </div>
                  <div className="text-[10.5px] text-slate-500 dark:text-zinc-400 tabular-nums">
                    {activeWidgets.length} active · Stack max {MAX_SMART_STACK_WIDGETS}
                  </div>
                </div>
              </aside>

              {/* Right Compact Showcase Pane */}
              <div className="flex-1 flex flex-col min-w-0 overflow-hidden relative">
                {/* Tablet / Desktop Close Button (keeps phone header uncrowded) */}
                <div className="hidden md:flex items-center justify-between px-4 pt-3 pb-1 shrink-0">
                  <span className="text-[12px] font-semibold text-slate-500 dark:text-zinc-400">
                    {verticalLabel} Widgets
                  </span>
                  <button
                    type="button"
                    onClick={onClose}
                    className="tahoe-touch-target relative w-7 h-7 rounded-full flex items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-900/5 dark:hover:bg-white/10 transition-colors cursor-pointer"
                    aria-label="Close Gallery"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                {/* Mobile Header, Search & Category Pills (< md) */}
                <div className="md:hidden px-3.5 pt-3 pb-2 border-b border-slate-200/70 dark:border-white/10 space-y-2 shrink-0">
                  <div className="flex items-center justify-between gap-2">
                    <div className="text-[13.5px] font-semibold text-slate-900 dark:text-white">
                      {verticalLabel} Widgets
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
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 dark:text-zinc-500 pointer-events-none" />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Search Widgets"
                      className={`w-full pl-8 pr-8 py-1.5 rounded-xl text-base md:text-[12px] focus:outline-none focus:ring-1 focus:ring-slate-400/50 ${
                        isDarkMode
                          ? 'bg-white/8 text-white placeholder:text-zinc-500 border border-white/10'
                          : 'bg-white/95 text-slate-900 placeholder:text-slate-400 border border-slate-200/80'
                      }`}
                    />
                    {searchQuery && (
                      <button
                        type="button"
                        onClick={() => setSearchQuery('')}
                        aria-label="Clear search"
                        className="tahoe-touch-target relative right-2 top-1/2 -translate-y-1/2 !absolute text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                  <div className="flex items-center gap-1.5 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden pb-1">
                    {WIDGET_SECTIONS.map((sec) => (
                      <button
                        key={sec.id}
                        type="button"
                        onClick={() => setSelectedCategory(sec.id)}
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
                </div>

                {/* Scrollable Showcase & Spotlight Preview */}
                <div className="flex-1 overflow-y-auto p-3.5 sm:p-4 space-y-4 [scrollbar-width:thin]">
                  {/* Selected Widget Live Size Spotlight */}
                  {inspectedWidget && (
                    <div
                      className={`rounded-[18px] p-3 space-y-3 ${
                        isDarkMode ? styles.subTileDark : styles.subTileLight
                      }`}
                    >
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <div className="min-w-0">
                          <h3 className="text-[13.5px] font-semibold text-slate-900 dark:text-white truncate">
                            {inspectedWidget.title}
                          </h3>
                          <p className="text-[11px] text-slate-500 dark:text-zinc-400 truncate mt-0.5">
                            {inspectedWidget.sizeSummaries[inspectedPreviewSize] || inspectedWidget.description}
                          </p>
                        </div>

                        <div
                          className={`inline-flex items-center p-0.5 rounded-full shrink-0 self-start sm:self-auto max-w-full overflow-x-auto [scrollbar-width:none] ${
                            isDarkMode ? styles.segmentedTrackDark : styles.segmentedTrackLight
                          }`}
                        >
                          {inspectedWidget.supportedSizes.map((sz) => {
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

                      <div className="flex flex-col gap-3">
                        <div
                          className={`rounded-[18px] p-3 ${
                            inspectedWidget.vertical === 'salon'
                              ? getSalonWidgetSurfaceClass(
                                  inspectedWidget.id,
                                  inspectedPreviewSize,
                                  telemetry[inspectedWidget.id],
                                  isDarkMode
                                )
                              : cardSurfaceClass
                          } ${
                            inspectedPreviewSize === 'xl' || inspectedPreviewSize === 'lg'
                              ? 'w-full h-[272px]'
                              : inspectedPreviewSize === 'md'
                              ? 'w-full h-[178px]'
                              : 'w-[min(216px,100%)] h-[178px]'
                          } max-w-full overflow-hidden`}
                        >
                          <WidgetCardContent
                            definition={inspectedWidget}
                            size={inspectedPreviewSize}
                            data={telemetry[inspectedWidget.id]}
                            isDarkMode={isDarkMode}
                            isPreview={true}
                          />
                        </div>

                        <div className="flex items-center justify-end gap-2">
                          {(() => {
                            const isSuperAdminLocked = inspectedWidget.isSuperAdminOnly && !isSuperAdmin;
                            const isMultiBranchLocked =
                              inspectedWidget.isMultiBranchOnly &&
                              !isMultiBranch &&
                              vertical !== 'developer_os' &&
                              vertical !== 'broker_os';
                            const isCustomPlanLocked = !!inspectedWidget.isCustomPlanOnly;

                            if (isSuperAdminLocked) {
                              return (
                                <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[11.5px] font-medium bg-slate-200/70 dark:bg-white/10 text-slate-500">
                                  <Lock className="w-3.5 h-3.5" />
                                  <span>Admin Access Required</span>
                                </span>
                              );
                            }

                            if (isMultiBranchLocked) {
                              return (
                                <button
                                  type="button"
                                  onClick={onOpenUpgradeModal}
                                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-[11.5px] font-semibold bg-indigo-600 hover:bg-indigo-700 text-white cursor-pointer"
                                >
                                  <Sparkles className="w-3.5 h-3.5" />
                                  <span>Unlock Multi-Branch</span>
                                </button>
                              );
                            }

                            if (isCustomPlanLocked) {
                              return (
                                <div className="text-right">
                                  <button
                                    type="button"
                                    onClick={() => setCustomPlanNotice((prev) => !prev)}
                                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-[11.5px] font-semibold bg-indigo-600 hover:bg-indigo-700 text-white cursor-pointer"
                                  >
                                    <ShieldCheck className="w-3.5 h-3.5" />
                                    <span>Enterprise Plan</span>
                                  </button>
                                  {customPlanNotice && (
                                    <p className="text-[10.5px] text-slate-500 dark:text-zinc-400 mt-1">
                                      Contact support to enable multi-entity portfolio governance.
                                    </p>
                                  )}
                                </div>
                              );
                            }

                            if (activeEntryForInspected) {
                              const isSameSize = activeEntryForInspected.size === inspectedPreviewSize;
                              return (
                                <div className="flex flex-wrap items-center gap-2">
                                  {!isSameSize && onSetWidgetSize ? (
                                    <motion.button
                                      type="button"
                                      whileTap={{ scale: 0.96 }}
                                      transition={CARD_SPRING}
                                      onClick={() => onSetWidgetSize(inspectedWidget.id, inspectedPreviewSize)}
                                      className="min-h-[40px] md:min-h-0 inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-[11.5px] font-semibold bg-[#008069] hover:bg-[#006e5a] text-white cursor-pointer"
                                    >
                                      <Check className="w-3.5 h-3.5" />
                                      <span>Apply {SIZE_FULL_LABELS[inspectedPreviewSize]}</span>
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
                                    onClick={() => onRemoveWidget(inspectedWidget.id)}
                                    className="min-h-[40px] md:min-h-0 inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-[11.5px] font-medium text-rose-600 dark:text-rose-400 bg-rose-500/10 hover:bg-rose-500/18 cursor-pointer"
                                  >
                                    <X className="w-3.5 h-3.5" />
                                    <span>Remove</span>
                                  </motion.button>
                                </div>
                              );
                            }

                            return (
                              <motion.button
                                type="button"
                                whileTap={{ scale: 0.96 }}
                                transition={CARD_SPRING}
                                onClick={() => onAddWidget(inspectedWidget.id, inspectedPreviewSize)}
                                className="min-h-[40px] md:min-h-0 inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-[11.5px] font-semibold bg-[#008069] hover:bg-[#006e5a] text-white cursor-pointer"
                              >
                                <Plus className="w-3.5 h-3.5" />
                                <span>Add {SIZE_FULL_LABELS[inspectedPreviewSize]}</span>
                              </motion.button>
                            );
                          })()}
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Grouped Compact Widget Catalog (2-Col Grid, Non-Clipping Previews) */}
                  {groupedSections.length === 0 ? (
                    <div className="py-10 text-center text-[12px] text-slate-500 dark:text-zinc-400">
                      No widgets match &ldquo;{searchQuery}&rdquo; in {verticalLabel}.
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
                            const isLocked =
                              (def.isSuperAdminOnly && !isSuperAdmin) ||
                              (def.isMultiBranchOnly && !isMultiBranch && vertical !== 'developer_os' && vertical !== 'broker_os') ||
                              !!def.isCustomPlanOnly;

                            return (
                              <motion.div
                                key={def.id}
                                layout="position"
                                transition={CARD_SPRING}
                                style={{
                                  contentVisibility: 'auto',
                                  containIntrinsicSize: '216px',
                                }}
                                className={`rounded-[18px] p-2.5 transition-colors flex flex-col justify-between gap-2 ${
                                  def.vertical === 'salon'
                                    ? getSalonWidgetSurfaceClass(def.id, previewSize, telemetry[def.id], isDarkMode)
                                    : cardSurfaceClass
                                } ${
                                  isSelected ? 'ring-2 ring-[#008069] dark:ring-emerald-400' : ''
                                }`}
                              >
                                <button
                                  type="button"
                                  onClick={() => setSelectedWidgetId(def.id)}
                                  aria-label={`Preview ${def.title}`}
                                  className="h-[164px] w-full text-left overflow-hidden cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#008069] rounded-xl"
                                >
                                  <div className="h-full pointer-events-none">
                                    <WidgetCardContent
                                      definition={def}
                                      size={previewSize}
                                      data={telemetry[def.id]}
                                      isDarkMode={isDarkMode}
                                      isPreview={true}
                                    />
                                  </div>
                                </button>

                                <div className="pt-2 border-t border-slate-200/60 dark:border-white/8 flex items-center justify-between gap-2">
                                  <span className="text-[10.5px] text-slate-500 dark:text-zinc-400 truncate">
                                    {def.supportedSizes.map((s) => (s === 'xl' ? 'XL' : s.toUpperCase())).join(' · ')}
                                  </span>

                                  {isLocked ? (
                                    <span className="inline-flex items-center gap-1 text-[10.5px] text-slate-400">
                                      <Lock className="w-3 h-3" />
                                      <span>{def.isCustomPlanOnly ? 'Enterprise' : def.isMultiBranchOnly ? 'Pro' : 'Admin'}</span>
                                    </span>
                                  ) : activeCfg ? (
                                    <motion.button
                                      key="remove-pill"
                                      type="button"
                                      whileTap={{ scale: 0.94 }}
                                      transition={CARD_SPRING}
                                      onClick={() => onRemoveWidget(def.id)}
                                      className="tahoe-touch-target relative inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10.5px] font-medium bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 hover:bg-rose-500/12 hover:text-rose-600 dark:hover:text-rose-400 transition-colors cursor-pointer"
                                      title="Remove from dashboard"
                                    >
                                      <Check className="w-3 h-3" />
                                      <span>Added</span>
                                    </motion.button>
                                  ) : (
                                    <motion.button
                                      key="add-pill"
                                      type="button"
                                      whileTap={{ scale: 0.94 }}
                                      transition={CARD_SPRING}
                                      onClick={() => onAddWidget(def.id, def.defaultSize)}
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
                </div>

                {/* Compact Gallery Footer */}
                <div className="px-4 py-2.5 border-t border-slate-200/70 dark:border-white/10 flex flex-wrap items-center justify-between gap-2 shrink-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {!isConfirmingReset ? (
                      <button
                        type="button"
                        onClick={() => setIsConfirmingReset(true)}
                        className="min-h-[38px] md:min-h-0 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11.5px] font-medium text-slate-600 dark:text-zinc-300 hover:bg-slate-900/5 dark:hover:bg-white/8 transition-colors cursor-pointer"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>Reset Defaults</span>
                      </button>
                    ) : (
                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            onResetDefaults();
                            setIsConfirmingReset(false);
                          }}
                          className="min-h-[38px] md:min-h-0 px-2.5 py-1 rounded-full text-[11.5px] font-semibold bg-rose-600 hover:bg-rose-700 text-white transition-colors cursor-pointer"
                        >
                          Confirm Reset
                        </button>
                        <button
                          type="button"
                          onClick={() => setIsConfirmingReset(false)}
                          className="min-h-[38px] md:min-h-0 px-2.5 py-1 rounded-full text-[11.5px] font-medium text-slate-600 dark:text-zinc-300 hover:bg-slate-900/5 dark:hover:bg-white/8 transition-colors cursor-pointer"
                        >
                          Cancel
                        </button>
                      </div>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={onClose}
                    className="min-h-[38px] md:min-h-0 px-4 py-1 rounded-full text-[12px] font-semibold bg-[#008069] hover:bg-[#006e5a] text-white transition-colors cursor-pointer ml-auto"
                  >
                    Done
                  </button>
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </MotionConfig>
  );
};
