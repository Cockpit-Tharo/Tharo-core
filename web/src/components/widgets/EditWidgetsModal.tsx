'use client';

import React, { useState, useMemo } from 'react';
import {
  WIDGET_REGISTRY,
  WidgetDefinition,
  WidgetCategory,
  UserWidgetConfig
} from './WidgetRegistry';
import { IndustryVerticalId } from '@/config/verticals/types';
import {
  X,
  Plus,
  Check,
  RotateCcw,
  Sparkles,
  Lock,
  Layers,
  ShieldCheck,
  Search,
  LayoutGrid
} from 'lucide-react';

interface EditWidgetsModalProps {
  isOpen: boolean;
  onClose: () => void;
  vertical: IndustryVerticalId;
  activeWidgets: UserWidgetConfig[];
  onAddWidget: (widgetId: string) => void;
  onRemoveWidget: (widgetId: string) => void;
  onResetDefaults: () => void;
  isSuperAdmin?: boolean;
  isMultiBranch?: boolean;
  onOpenUpgradeModal?: () => void;
  isDarkMode?: boolean;
}

export const EditWidgetsModal: React.FC<EditWidgetsModalProps> = ({
  isOpen,
  onClose,
  vertical,
  activeWidgets,
  onAddWidget,
  onRemoveWidget,
  onResetDefaults,
  isSuperAdmin = true,
  isMultiBranch = false,
  onOpenUpgradeModal,
  isDarkMode
}) => {
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');

  // Filter widgets by vertical, category, and search query
  const availableWidgets = useMemo(() => {
    return Object.values(WIDGET_REGISTRY).filter((w) => {
      if (w.vertical !== vertical) return false;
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
  }, [vertical, selectedCategory, searchQuery]);

  const activeWidgetIdSet = useMemo(() => {
    return new Set(activeWidgets.map((w) => w.id));
  }, [activeWidgets]);

  if (!isOpen) return null;

  const verticalLabel =
    vertical === 'dental'
      ? 'Clinic OS'
      : vertical === 'salon'
      ? 'Salon OS'
      : vertical === 'developer_os'
      ? 'Developer OS'
      : 'Broker OS';

  return (
    <>
      {/* ── CLICK-OUTSIDE DISMISS LAYER (Transparent, keeps dashboard 100% visible) ── */}
      <div
        className="fixed inset-0 z-40 bg-transparent transition-opacity"
        onClick={onClose}
        aria-hidden="true"
      />

      {/* ── MACOS SEQUOIA BOTTOM-LEFT FLOATING WIDGET GALLERY HUD ── */}
      <div
        className="fixed bottom-3 left-3 sm:bottom-4 sm:left-4 z-50 w-[min(940px,calc(100vw-1.5rem))] h-[380px] max-h-[420px] bg-white/95 dark:bg-[#0f172a]/95 border border-slate-200/90 dark:border-white/10 rounded-3xl shadow-[0_20px_60px_-15px_rgba(0,0,0,0.3)] backdrop-blur-3xl flex flex-col overflow-hidden text-slate-800 dark:text-slate-100 select-none animate-in slide-in-from-bottom-6 duration-200"
        onClick={(e) => e.stopPropagation()}
      >
        {/* HUD Header */}
        <div className="px-5 py-3 border-b border-slate-100 dark:border-white/10 flex items-center justify-between shrink-0 bg-slate-50/50 dark:bg-slate-900/40">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-teal-500/10 text-teal-600 dark:text-teal-400 flex items-center justify-center shrink-0">
              <LayoutGrid className="w-4 h-4" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-sm sm:text-base font-extrabold tracking-tight text-slate-900 dark:text-white">
                  Widget Gallery
                </h2>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#008069] text-white">
                  {verticalLabel}
                </span>
              </div>
              <p className="text-[10.5px] text-slate-400 dark:text-slate-500 leading-tight">
                Add or remove widgets. Updates your dashboard simultaneously in real time.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="w-7 h-7 rounded-full flex items-center justify-center bg-slate-100 dark:bg-white/10 text-slate-400 hover:text-slate-700 dark:hover:text-white transition cursor-pointer"
            title="Close Gallery"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Filter Toolbar & Search */}
        <div className="px-5 py-2.5 border-b border-slate-100 dark:border-white/5 flex flex-wrap items-center justify-between gap-2.5 bg-white/50 dark:bg-slate-900/20 shrink-0">
          {/* Category Tabs */}
          <div className="flex items-center gap-1.5 overflow-x-auto scrollbar-none">
            {[
              { id: 'all', label: 'All Widgets' },
              { id: 'kpi', label: 'KPI Pulses' },
              { id: 'operations', label: 'Operations' },
              { id: 'analytics', label: 'Executive Analytics' }
            ].map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setSelectedCategory(cat.id)}
                className={`px-3 py-1 rounded-full text-xs font-bold transition cursor-pointer whitespace-nowrap ${
                  selectedCategory === cat.id
                    ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900 shadow-2xs'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/5'
                }`}
              >
                {cat.label}
              </button>
            ))}
          </div>

          {/* Quick Search */}
          <div className="relative w-44 sm:w-56">
            <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search widgets..."
              className="w-full pl-8 pr-3 py-1 rounded-full text-xs bg-slate-100 dark:bg-white/5 border border-slate-200 dark:border-white/10 text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-1.5 focus:ring-[#008069] transition"
            />
          </div>
        </div>

        {/* Shelf of Available Widgets (Horizontal Scroll Shelf) */}
        <div className="flex-1 p-3 sm:p-4 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 [scrollbar-width:thin]">
          {availableWidgets.map((def) => {
            const isActive = activeWidgetIdSet.has(def.id);
            const isSuperAdminLocked = def.isSuperAdminOnly && !isSuperAdmin;
            const isMultiBranchLocked = def.isMultiBranchOnly && !isMultiBranch && vertical !== 'developer_os' && vertical !== 'broker_os';
            const isCustomPlanLocked = !!def.isCustomPlanOnly;

            return (
              <div
                key={def.id}
                className={`p-3 rounded-2xl border transition-all duration-200 flex flex-col justify-between ${
                  isActive
                    ? 'bg-emerald-500/5 border-emerald-500/30 dark:bg-emerald-500/10 dark:border-emerald-500/20 shadow-2xs'
                    : 'bg-white dark:bg-slate-800/60 border-slate-200/80 dark:border-white/10 hover:border-slate-300 dark:hover:border-white/20'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                      {def.category}
                    </span>
                    <div className="flex items-center gap-1 text-[8.5px] font-bold text-slate-400">
                      {def.supportedSizes.map((s) => (
                        <span key={s} className="px-1.5 py-0.2 rounded bg-slate-100 dark:bg-white/10 uppercase">
                          {s}
                        </span>
                      ))}
                    </div>
                  </div>

                  <h3 className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white leading-tight">
                    {def.title}
                  </h3>
                  <p className="text-[10.5px] text-slate-500 dark:text-slate-400 mt-0.5 line-clamp-2 leading-snug">
                    {def.description}
                  </p>
                </div>

                <div className="mt-2.5 pt-2 border-t border-slate-100 dark:border-white/5 flex items-center justify-between">
                  <span className="text-[9.5px] text-slate-400 truncate max-w-[120px]">
                    {def.sublabel}
                  </span>

                  {isSuperAdminLocked ? (
                    <span className="flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 dark:bg-white/10 text-slate-400">
                      <Lock className="w-3 h-3" />
                      <span>Admin</span>
                    </span>
                  ) : isMultiBranchLocked ? (
                    <button
                      type="button"
                      onClick={onOpenUpgradeModal}
                      className="flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-bold bg-indigo-600 text-white hover:bg-indigo-700 transition cursor-pointer shadow-xs active:scale-95"
                    >
                      <Sparkles className="w-3 h-3" />
                      <span>Unlock Pro</span>
                    </button>
                  ) : isCustomPlanLocked ? (
                    <button
                      type="button"
                      onClick={() => alert('Custom Enterprise Plan: Contact enterprise support.')}
                      className="flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-bold bg-purple-600 text-white hover:bg-purple-700 transition cursor-pointer shadow-xs active:scale-95"
                    >
                      <ShieldCheck className="w-3 h-3" />
                      <span>Custom</span>
                    </button>
                  ) : isActive ? (
                    <button
                      type="button"
                      onClick={() => onRemoveWidget(def.id)}
                      className="flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-white dark:bg-slate-800 text-rose-600 dark:text-rose-400 border border-rose-200 dark:border-rose-900 hover:bg-rose-50 transition cursor-pointer active:scale-95 shadow-2xs"
                    >
                      <X className="w-3 h-3" />
                      <span>Remove</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => onAddWidget(def.id)}
                      className="flex items-center gap-1 px-3 py-1 rounded-full text-[11px] font-bold bg-[#008069] hover:bg-[#006e5a] text-white transition cursor-pointer active:scale-95 shadow-xs"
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

        {/* HUD Footer */}
        <div className="px-5 py-2.5 border-t border-slate-100 dark:border-white/10 flex items-center justify-between shrink-0 bg-slate-50/50 dark:bg-slate-900/40">
          <button
            type="button"
            onClick={() => {
              if (confirm('Reset dashboard widgets to default layout?')) {
                onResetDefaults();
              }
            }}
            className="flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-white transition cursor-pointer hover:bg-slate-200/60 dark:hover:bg-white/10"
          >
            <RotateCcw className="w-3 h-3" />
            <span>Reset Defaults</span>
          </button>

          <button
            type="button"
            onClick={onClose}
            className="px-5 py-1.5 rounded-full text-xs font-bold bg-[#008069] hover:bg-[#006e5a] text-white transition cursor-pointer shadow-md active:scale-95"
          >
            Done
          </button>
        </div>
      </div>
    </>
  );
};
