'use client';

import React, { useState, useMemo, useEffect } from 'react';
import {
  WIDGET_REGISTRY,
  WIDGET_SECTIONS,
  WidgetDefinition,
  WidgetSize,
  UserWidgetConfig
} from './WidgetRegistry';
import { WidgetCardContent, renderWidgetIcon } from './WidgetCardContent';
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

  if (!isOpen) return null;

  const verticalLabel =
    vertical === 'dental'
      ? 'Clinic OS'
      : vertical === 'salon'
      ? 'Salon OS'
      : vertical === 'developer_os'
      ? 'Developer OS'
      : 'Broker OS';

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
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 select-none">
      {/* Zero-Dimming Click-Outside Backdrop (Tahoe Layer 0) */}
      <div
        className="fixed inset-0 bg-transparent"
        onClick={onClose}
        aria-hidden="true"
      />

      {/* macOS 26 Tahoe Split-View Widget Gallery */}
      <div
        role="dialog"
        aria-modal="false"
        aria-label={`${verticalLabel} Widget Gallery`}
        data-testid="edit-widgets-sheet"
        onClick={(e) => e.stopPropagation()}
        className={`relative z-10 w-[min(1060px,calc(100vw-1.5rem))] h-[min(700px,calc(100dvh-2rem))] rounded-[26px] flex overflow-hidden text-slate-900 dark:text-zinc-100 ${sheetClass}`}
      >
        {/* ── LEFT SIDEBAR (Search + Domain Sections like macOS Image 1) ── */}
        <aside className={`hidden md:flex flex-col w-[228px] shrink-0 p-3 ${sidebarClass}`}>
          <div className="relative mb-3">
            <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 dark:text-zinc-500" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search Widgets"
              className={`w-full pl-8 pr-7 py-1.5 rounded-xl text-[12.5px] focus:outline-none focus:ring-2 focus:ring-[#008069]/50 ${
                isDarkMode
                  ? 'bg-white/8 text-white placeholder:text-zinc-500 border border-white/10'
                  : 'bg-white/90 text-slate-900 placeholder:text-slate-400 border border-slate-200/80'
              }`}
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Clear search"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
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
                  className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl text-left transition-colors cursor-pointer ${
                    isSelected
                      ? isDarkMode
                        ? 'bg-white/14 text-white font-semibold'
                        : 'bg-white text-slate-950 font-semibold shadow-2xs'
                      : 'text-slate-700 dark:text-zinc-300 hover:bg-slate-900/5 dark:hover:bg-white/6'
                  }`}
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <span className={`w-6 h-6 rounded-[7px] flex items-center justify-center shrink-0 ${sec.squircleBg}`}>
                      {renderWidgetIcon(sec.iconName, 'w-3.5 h-3.5')}
                    </span>
                    <span className="text-[12.5px] truncate">{sec.label}</span>
                  </span>
                  <span className="text-[11px] tabular-nums text-slate-400 dark:text-zinc-500 shrink-0">
                    {count}
                  </span>
                </button>
              );
            })}
          </nav>

          <div className="pt-3 mt-2 border-t border-slate-200/70 dark:border-white/8 px-1">
            <div className="text-[11px] font-medium text-slate-500 dark:text-zinc-400">
              {verticalLabel}
            </div>
            <div className="text-[11px] text-slate-400 dark:text-zinc-500 tabular-nums">
              {activeWidgets.length} active on dashboard
            </div>
          </div>
        </aside>

        {/* ── RIGHT SHOWCASE AREA ── */}
        <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
          {/* Compact Mobile Header & Section Pills (< md) */}
          <div className="md:hidden px-4 pt-3 pb-2 border-b border-slate-200/70 dark:border-white/10 space-y-2 shrink-0">
            <div className="flex items-center justify-between gap-2">
              <div className="text-[14px] font-semibold text-slate-900 dark:text-white">
                Widgets · {verticalLabel}
              </div>
              <button
                type="button"
                onClick={onClose}
                className="w-7 h-7 rounded-full flex items-center justify-center text-slate-500 dark:text-zinc-400"
                aria-label="Close Gallery"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex items-center gap-1.5 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden pb-1">
              {WIDGET_SECTIONS.map((sec) => (
                <button
                  key={sec.id}
                  type="button"
                  onClick={() => setSelectedCategory(sec.id)}
                  className={`px-3 py-1 rounded-full text-[11.5px] font-medium whitespace-nowrap ${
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

          {/* Scrollable Showcase + Real-Time Spotlight Preview */}
          <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-5 [scrollbar-width:thin]">
            {/* Top Hero Callout Banner (Like Image 1 "Widgets on Desktop") */}
            <div
              className={`rounded-[20px] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
                isDarkMode ? styles.subTileDark : styles.subTileLight
              }`}
            >
              <div className="min-w-0 max-w-md">
                <h2 className="text-[15px] font-semibold text-slate-900 dark:text-white leading-snug">
                  Widgets on {verticalLabel} Dashboard
                </h2>
                <p className="text-[12px] text-slate-600 dark:text-zinc-400 mt-1 leading-relaxed">
                  Select any widget below to inspect its Small, Medium, Large, and Wide live previews and parameters before placing it on your dashboard.
                </p>
              </div>

              {/* Clean Schematic Size Diagram (Zero gradients, zero decorative pills) */}
              <div className="hidden sm:grid grid-cols-4 gap-1.5 w-36 shrink-0 p-2 rounded-xl bg-slate-200/60 dark:bg-white/6">
                <div className="col-span-1 h-7 rounded-md bg-white dark:bg-zinc-700 shadow-2xs" title="Small (1x1)" />
                <div className="col-span-1 h-7 rounded-md bg-white dark:bg-zinc-700 shadow-2xs" title="Small (1x1)" />
                <div className="col-span-2 row-span-2 h-[62px] rounded-md bg-[#008069]/85" title="Large (2x2)" />
                <div className="col-span-2 h-7 rounded-md bg-white dark:bg-zinc-700 shadow-2xs" title="Medium (2x1)" />
              </div>
            </div>

            {/* Interactive Real-Time Size & Parameter Spotlight for Selected Widget */}
            {inspectedWidget && (
              <div
                className={`rounded-[22px] p-4 space-y-3.5 ${
                  isDarkMode ? styles.subTileDark : styles.subTileLight
                }`}
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <h3 className="text-[14px] font-semibold text-slate-900 dark:text-white truncate">
                        {inspectedWidget.title}
                      </h3>
                      <span className="text-[11px] font-medium text-slate-500 dark:text-zinc-400">
                        {WIDGET_SECTIONS.find((s) => s.id === inspectedWidget.category)?.label}
                      </span>
                    </div>
                    <p className="text-[11.5px] text-slate-600 dark:text-zinc-400 mt-0.5">
                      {inspectedWidget.sizeSummaries[inspectedPreviewSize] || inspectedWidget.description}
                    </p>
                  </div>

                  {/* Interactive Size Switcher (Small | Medium | Large | Wide) */}
                  <div
                    className={`inline-flex items-center p-1 rounded-full shrink-0 self-start sm:self-auto ${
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
                          className={`px-3 py-1 rounded-full text-[11.5px] font-medium transition-colors cursor-pointer ${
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

                {/* Live Rendered Preview Stage at Authentic Selected Proportions */}
                <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 pt-1">
                  <div
                    className={`rounded-[22px] p-4 ${cardSurfaceClass} ${
                      inspectedPreviewSize === 'xl'
                        ? 'w-full h-[340px]'
                        : inspectedPreviewSize === 'lg'
                        ? 'w-full sm:w-[440px] h-[340px]'
                        : inspectedPreviewSize === 'md'
                        ? 'w-full sm:w-[440px] h-[186px]'
                        : 'w-[220px] h-[186px]'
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

                  {/* Action Controls for Spotlight Widget */}
                  <div className="flex flex-col items-start lg:items-end gap-2 shrink-0">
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
                          <span className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-[12px] font-medium bg-slate-200/70 dark:bg-white/10 text-slate-500">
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
                            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-[12px] font-semibold bg-indigo-600 hover:bg-indigo-700 text-white cursor-pointer"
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
                              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-[12px] font-semibold bg-indigo-600 hover:bg-indigo-700 text-white cursor-pointer"
                            >
                              <ShieldCheck className="w-3.5 h-3.5" />
                              <span>Enterprise Plan</span>
                            </button>
                            {customPlanNotice && (
                              <p className="text-[11px] text-slate-500 dark:text-zinc-400 mt-1.5">
                                Contact enterprise support to enable SPV portfolio governance.
                              </p>
                            )}
                          </div>
                        );
                      }

                      if (activeEntryForInspected) {
                        const isSameSize = activeEntryForInspected.size === inspectedPreviewSize;
                        return (
                          <div className="flex items-center gap-2">
                            {!isSameSize && onSetWidgetSize ? (
                              <button
                                type="button"
                                onClick={() => onSetWidgetSize(inspectedWidget.id, inspectedPreviewSize)}
                                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-[12px] font-semibold bg-[#008069] hover:bg-[#006e5a] text-white cursor-pointer"
                              >
                                <Check className="w-3.5 h-3.5" />
                                <span>Resize to {SIZE_FULL_LABELS[inspectedPreviewSize]}</span>
                              </button>
                            ) : (
                              <span className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-[12px] font-medium bg-emerald-500/12 text-emerald-700 dark:text-emerald-300">
                                <Check className="w-3.5 h-3.5" />
                                <span>On Dashboard ({SIZE_FULL_LABELS[activeEntryForInspected.size]})</span>
                              </span>
                            )}
                            <button
                              type="button"
                              onClick={() => onRemoveWidget(inspectedWidget.id)}
                              className="inline-flex items-center gap-1 px-3.5 py-2 rounded-full text-[12px] font-medium text-rose-600 dark:text-rose-400 bg-rose-500/10 hover:bg-rose-500/18 cursor-pointer"
                            >
                              <X className="w-3.5 h-3.5" />
                              <span>Remove</span>
                            </button>
                          </div>
                        );
                      }

                      return (
                        <button
                          type="button"
                          onClick={() => onAddWidget(inspectedWidget.id, inspectedPreviewSize)}
                          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-[12px] font-semibold bg-[#008069] hover:bg-[#006e5a] text-white cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>Add {SIZE_FULL_LABELS[inspectedPreviewSize]} Widget</span>
                        </button>
                      );
                    })()}
                  </div>
                </div>
              </div>
            )}

            {/* ── LIVE WIDGET CATALOG BY SECTION ── */}
            {groupedSections.length === 0 ? (
              <div className="py-12 text-center text-[12.5px] text-slate-500 dark:text-zinc-400">
                No widgets match &ldquo;{searchQuery}&rdquo; in {verticalLabel}.
              </div>
            ) : (
              groupedSections.map(({ section, items }) => (
                <section key={section.id} className="space-y-3">
                  <div className="flex items-center justify-between px-0.5">
                    <div className="flex items-center gap-2">
                      <h3 className="text-[13px] font-semibold text-slate-900 dark:text-white">
                        {section.label}
                      </h3>
                      <span className="text-[11px] tabular-nums text-slate-400 dark:text-zinc-500">
                        {items.length}
                      </span>
                    </div>
                    <span className="text-[11px] text-slate-500 dark:text-zinc-400 hidden sm:inline">
                      {section.description}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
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
                        <div
                          key={def.id}
                          role="button"
                          tabIndex={0}
                          onClick={() => setSelectedWidgetId(def.id)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              setSelectedWidgetId(def.id);
                            }
                          }}
                          className={`rounded-[20px] p-3 transition-all cursor-pointer flex flex-col justify-between gap-2.5 ${cardSurfaceClass} ${
                            isSelected ? 'ring-2 ring-[#008069] dark:ring-emerald-400' : ''
                          }`}
                        >
                          {/* Embedded Live Real-Time Preview Body */}
                          <div className="h-[146px] pointer-events-none overflow-hidden">
                            <WidgetCardContent
                              definition={def}
                              size={previewSize}
                              data={telemetry[def.id]}
                              isDarkMode={isDarkMode}
                              isPreview={true}
                            />
                          </div>

                          {/* Card Gallery Footer: Size Support + Quick Add / Active State */}
                          <div className="pt-2 border-t border-slate-200/60 dark:border-white/8 flex items-center justify-between gap-2">
                            <span className="text-[11px] text-slate-500 dark:text-zinc-400 truncate">
                              {def.supportedSizes.map((s) => (s === 'xl' ? 'XL' : s.toUpperCase())).join(' · ')}
                            </span>

                            {isLocked ? (
                              <span className="inline-flex items-center gap-1 text-[11px] text-slate-400">
                                <Lock className="w-3 h-3" />
                                <span>{def.isCustomPlanOnly ? 'Enterprise' : def.isMultiBranchOnly ? 'Pro' : 'Admin'}</span>
                              </span>
                            ) : activeCfg ? (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onRemoveWidget(def.id);
                                }}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-medium bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 hover:bg-rose-500/12 hover:text-rose-600 dark:hover:text-rose-400 transition-colors cursor-pointer"
                                title="Remove from dashboard"
                              >
                                <Check className="w-3 h-3" />
                                <span>Added</span>
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onAddWidget(def.id, def.defaultSize);
                                }}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-[#008069] hover:bg-[#006e5a] text-white transition-colors cursor-pointer"
                              >
                                <Plus className="w-3 h-3" />
                                <span>Add</span>
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </section>
              ))
            )}
          </div>

          {/* ── GALLERY FOOTER (Two-Step Reset Morph + Done) ── */}
          <div className="px-5 py-3 border-t border-slate-200/70 dark:border-white/10 flex items-center justify-between gap-3 shrink-0">
            <div className="flex items-center gap-2">
              {!isConfirmingReset ? (
                <button
                  type="button"
                  onClick={() => setIsConfirmingReset(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[12px] font-medium text-slate-600 dark:text-zinc-300 hover:bg-slate-900/5 dark:hover:bg-white/8 transition-colors cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Reset Defaults</span>
                </button>
              ) : (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      onResetDefaults();
                      setIsConfirmingReset(false);
                    }}
                    className="px-3 py-1.5 rounded-full text-[12px] font-semibold bg-rose-600 hover:bg-rose-700 text-white transition-colors cursor-pointer"
                  >
                    Confirm Reset
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsConfirmingReset(false)}
                    className="px-3 py-1.5 rounded-full text-[12px] font-medium text-slate-600 dark:text-zinc-300 hover:bg-slate-900/5 dark:hover:bg-white/8 transition-colors cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={onClose}
              className="px-5 py-1.5 rounded-full text-[12.5px] font-semibold bg-[#008069] hover:bg-[#006e5a] text-white transition-colors cursor-pointer"
            >
              Done
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
