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
  Building,
  Layers,
  ArrowUpRight,
  ShieldCheck,
  Search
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
  isSuperAdmin = false,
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
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 select-none animate-in fade-in duration-200">
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-slate-900/60 backdrop-blur-md transition-opacity"
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Modal Dialog */}
      <div className="relative w-full max-w-4xl max-h-[90vh] bg-white/95 dark:bg-[#0f172a]/95 border border-slate-200/80 dark:border-slate-800 rounded-3xl shadow-2xl backdrop-blur-3xl flex flex-col overflow-hidden text-slate-800 dark:text-slate-100 z-10">
        {/* Header */}
        <div className="px-5 sm:px-7 py-4 border-b border-slate-100 dark:border-white/10 flex items-center justify-between shrink-0 bg-slate-50/50 dark:bg-slate-900/40">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-2xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
              <Layers className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base sm:text-lg font-black tracking-tight text-slate-900 dark:text-white">
                  Customize Dashboard Widgets
                </h2>
                <span className="px-2.5 py-0.5 rounded-full text-[10.5px] font-bold bg-[#008069] text-white">
                  {verticalLabel}
                </span>
              </div>
              <p className="text-xs text-slate-400 dark:text-slate-500 mt-0.5">
                Add, remove, or stack modular widgets. macOS Golden Gate fluid responsiveness.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full flex items-center justify-center bg-slate-100 dark:bg-white/10 text-slate-400 hover:text-slate-700 dark:hover:text-white transition cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Filter Toolbar & Search */}
        <div className="px-5 sm:px-7 py-3 border-b border-slate-100 dark:border-white/5 flex flex-wrap items-center justify-between gap-3 bg-white/50 dark:bg-slate-900/20">
          {/* Category Tabs */}
          <div className="flex items-center gap-1.5 overflow-x-auto scrollbar-none">
            {[
              { id: 'all', label: 'All Widgets' },
              { id: 'kpi', label: 'KPI Pulses' },
              { id: 'operations', label: 'Operations' },
              { id: 'analytics', label: 'Executive Analytics' }
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setSelectedCategory(tab.id)}
                className={`px-3 py-1.5 rounded-full text-xs font-bold transition cursor-pointer whitespace-nowrap ${
                  selectedCategory === tab.id
                    ? 'bg-[#008069] text-white shadow-xs'
                    : 'bg-slate-100/80 dark:bg-white/5 text-slate-600 dark:text-slate-300 hover:bg-slate-200/80'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {/* Search Input */}
          <div className="relative min-w-[200px] flex-1 sm:flex-none">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search widgets..."
              className="w-full pl-8 pr-3 py-1.5 rounded-full bg-slate-100 dark:bg-white/5 border border-slate-200/60 dark:border-white/10 text-xs text-slate-800 dark:text-white placeholder-slate-400 focus:outline-none focus:ring-1 focus:ring-emerald-500"
            />
          </div>
        </div>

        {/* Widget Grid Catalog */}
        <div className="flex-1 overflow-y-auto p-5 sm:p-7 grid grid-cols-1 md:grid-cols-2 gap-4 scrollbar-none">
          {availableWidgets.map((def) => {
            const isActive = activeWidgetIdSet.has(def.id);
            const isSuperAdminLocked = def.isSuperAdminOnly && !isSuperAdmin;
            const isMultiBranchLocked = def.isMultiBranchOnly && !isMultiBranch;
            const isCustomPlanLocked = def.isCustomPlanOnly;

            return (
              <div
                key={def.id}
                className={`p-4 rounded-2xl border transition-all duration-200 flex flex-col justify-between ${
                  isActive
                    ? 'border-emerald-300 dark:border-emerald-700/60 bg-emerald-50/40 dark:bg-emerald-950/20 shadow-xs'
                    : 'border-slate-200/80 dark:border-white/10 bg-white/80 dark:bg-white/5 hover:border-slate-300'
                }`}
              >
                <div>
                  {/* Top Bar of Widget Card */}
                  <div className="flex items-center justify-between pb-2">
                    <div className="flex items-center gap-2">
                      <span className="text-[10px] font-black uppercase tracking-wider text-slate-400 dark:text-slate-400">
                        {def.category}
                      </span>
                      {def.isSuperAdminOnly && (
                        <span className="px-2 py-0.5 rounded-full text-[9px] font-bold bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20">
                          Super Admin
                        </span>
                      )}
                      {def.isMultiBranchOnly && (
                        <span className="px-2 py-0.5 rounded-full text-[9px] font-bold bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border border-indigo-500/20 flex items-center gap-1">
                          <Building className="w-2.5 h-2.5" />
                          <span>Multi-Branch Pro</span>
                        </span>
                      )}
                      {def.isCustomPlanOnly && (
                        <span className="px-2 py-0.5 rounded-full text-[9px] font-bold bg-purple-500/10 text-purple-600 dark:text-purple-400 border border-purple-500/20 flex items-center gap-1">
                          <Sparkles className="w-2.5 h-2.5" />
                          <span>Custom Plan</span>
                        </span>
                      )}
                    </div>

                    {/* Supported Sizes Pills */}
                    <div className="flex items-center gap-1 text-[9px] font-bold text-slate-400">
                      {def.supportedSizes.map((s) => (
                        <span key={s} className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-white/10 uppercase">
                          {s}
                        </span>
                      ))}
                    </div>
                  </div>

                  {/* Title & Description */}
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white leading-tight">
                    {def.title}
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
                    {def.description}
                  </p>
                </div>

                {/* Footer Action Button */}
                <div className="mt-4 pt-3 border-t border-slate-100 dark:border-white/5 flex items-center justify-between">
                  <span className="text-[10px] text-slate-400">
                    {def.sublabel}
                  </span>

                  {isSuperAdminLocked ? (
                    <span className="flex items-center gap-1 px-3 py-1 rounded-full text-[10.5px] font-bold bg-slate-100 dark:bg-white/10 text-slate-400">
                      <Lock className="w-3 h-3" />
                      <span>Admin Only</span>
                    </span>
                  ) : isMultiBranchLocked ? (
                    <button
                      type="button"
                      onClick={onOpenUpgradeModal}
                      className="flex items-center gap-1 px-3 py-1 rounded-full text-[10.5px] font-bold bg-indigo-600 text-white hover:bg-indigo-700 transition cursor-pointer shadow-xs active:scale-95"
                    >
                      <Sparkles className="w-3 h-3" />
                      <span>Unlock on Pro</span>
                    </button>
                  ) : isCustomPlanLocked ? (
                    <button
                      type="button"
                      onClick={() => alert('Custom Enterprise Plan: Please contact your enterprise architect for custom quotation.')}
                      className="flex items-center gap-1 px-3 py-1 rounded-full text-[10.5px] font-bold bg-purple-600 text-white hover:bg-purple-700 transition cursor-pointer shadow-xs active:scale-95"
                    >
                      <ShieldCheck className="w-3 h-3" />
                      <span>Custom Quote</span>
                    </button>
                  ) : isActive ? (
                    <button
                      type="button"
                      onClick={() => onRemoveWidget(def.id)}
                      className="flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold bg-white dark:bg-slate-800 text-rose-600 dark:text-rose-400 border border-rose-200 dark:border-rose-900 hover:bg-rose-50 transition cursor-pointer active:scale-95 shadow-2xs"
                    >
                      <X className="w-3 h-3" />
                      <span>Remove</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => onAddWidget(def.id)}
                      className="flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold bg-[#008069] hover:bg-[#006e5a] text-white transition cursor-pointer active:scale-95 shadow-xs"
                    >
                      <Plus className="w-3 h-3" />
                      <span>Add to Dashboard</span>
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {/* Modal Footer */}
        <div className="px-5 sm:px-7 py-3.5 border-t border-slate-100 dark:border-white/10 flex items-center justify-between shrink-0 bg-slate-50/50 dark:bg-slate-900/40">
          <button
            type="button"
            onClick={() => {
              if (confirm('Reset dashboard widgets to default layout?')) {
                onResetDefaults();
              }
            }}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-white transition cursor-pointer hover:bg-slate-200/60 dark:hover:bg-white/10"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset to Default Layout</span>
          </button>

          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2 rounded-full text-xs font-bold bg-slate-900 hover:bg-slate-800 dark:bg-white dark:hover:bg-slate-200 text-white dark:text-slate-900 transition cursor-pointer shadow-md active:scale-95"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
