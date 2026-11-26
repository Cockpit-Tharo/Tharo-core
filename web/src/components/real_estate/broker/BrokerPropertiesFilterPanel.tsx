'use client';

import React, { useState } from 'react';
import { PanelLeftClose, X } from 'lucide-react';
import type { DirectoryCategory } from '@/types/realEstate';
import type { DirectoryBreakdown } from '../shared/ExplorerInspectorPane';
import {
  BrokerFilterDisclosureSection,
  BrokerFilterWorkspaceMode,
} from './BrokerFilterPrimitives';

export type BrokerStatusFilter = 'all' | 'available' | 'held' | 'in_deal' | 'booked' | 'sold';
export type BrokerSourceSegment = 'all' | 'mandate' | 'primary' | 'resale' | 'co_broking' | 'rental';
export type BrokerConfigFilter = 'all' | '1_2bhk' | '3bhk' | '4bhk_plus' | 'commercial' | 'plot';
export type BrokerBudgetFilter =
  | 'all'
  | 'under_1_5cr'
  | '1_5_3_5cr'
  | '3_5_6cr'
  | 'above_6cr'
  | 'rental';

const SQFT_PRESETS = [
  { id: 'all', label: 'Any Size', min: '', max: '' },
  { id: 'under_800', label: 'Under 800 Sq.Ft', min: '', max: '800' },
  { id: '800_1500', label: '800 – 1,500 Sq.Ft', min: '800', max: '1500' },
  { id: '1500_2500', label: '1,500 – 2,500 Sq.Ft', min: '1500', max: '2500' },
  { id: 'above_2500', label: '2,500+ Sq.Ft', min: '2500', max: '' },
] as const;

const ACTIVE_ROW_CLS =
  'bg-white/90 dark:bg-white/[0.11] text-emerald-700 dark:text-emerald-300 font-semibold shadow-[0_1px_3px_rgba(15,23,42,0.06),inset_0_1px_0_rgba(255,255,255,0.95)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.14)]';
const INACTIVE_ROW_CLS =
  'text-slate-700 dark:text-zinc-300 hover:bg-white/55 dark:hover:bg-white/[0.06]';

interface BrokerPropertiesFilterPanelProps {
  mode: BrokerFilterWorkspaceMode;
  onCloseDrawer: () => void;
  statusFilter: BrokerStatusFilter;
  onStatusChange: (val: BrokerStatusFilter) => void;
  sourceSegment: BrokerSourceSegment;
  onSourceSegmentChange: (val: BrokerSourceSegment) => void;
  categoryFilter: 'all' | DirectoryCategory;
  onCategoryChange: (val: 'all' | DirectoryCategory) => void;
  configFilter: BrokerConfigFilter;
  onConfigChange: (val: BrokerConfigFilter) => void;
  budgetFilter: BrokerBudgetFilter;
  onBudgetChange: (val: BrokerBudgetFilter) => void;
  minSqFt: string;
  maxSqFt: string;
  onSqFtRangeChange: (min: string, max: string) => void;
  ocOnly: boolean;
  onToggleOcOnly: () => void;
  activeFilterCount: number;
  onResetAll: () => void;
  statusBreakdown: DirectoryBreakdown;
  segmentCounts: Record<BrokerSourceSegment, number>;
  categoryCounts: Record<'all' | DirectoryCategory, number>;
  ocReadyCount: number;
}

/**
 * Scrollable Tahoe filter drawer content for Channel Partner Properties with
 * consolidated search, status facet counts, Sq.Ft range presets + inputs,
 * stock segment, property type, config, budget tier, and OC readiness toggles.
 */
export const BrokerPropertiesFilterPanel: React.FC<BrokerPropertiesFilterPanelProps> = ({
  mode,
  onCloseDrawer,
  statusFilter,
  onStatusChange,
  sourceSegment,
  onSourceSegmentChange,
  categoryFilter,
  onCategoryChange,
  configFilter,
  onConfigChange,
  budgetFilter,
  onBudgetChange,
  minSqFt,
  maxSqFt,
  onSqFtRangeChange,
  ocOnly,
  onToggleOcOnly,
  activeFilterCount,
  onResetAll,
  statusBreakdown,
  segmentCounts,
  categoryCounts,
  ocReadyCount,
}) => {
  const [openSections, setOpenSections] = useState({
    sqft: true,
    status: true,
    segment: true,
    category: true,
    config: false,
    budget: false,
    readiness: true,
  });

  const hasSqFtRange = Boolean(minSqFt.trim() || maxSqFt.trim());
  const sqFtSummary = !openSections.sqft && hasSqFtRange
    ? minSqFt && maxSqFt
      ? `${Number(minSqFt).toLocaleString()}–${Number(maxSqFt).toLocaleString()} Sq.Ft`
      : minSqFt
        ? `${Number(minSqFt).toLocaleString()}+ Sq.Ft`
        : `≤ ${Number(maxSqFt).toLocaleString()} Sq.Ft`
    : undefined;

  const statusLabelMap: Record<BrokerStatusFilter, string> = {
    all: 'All Statuses',
    available: 'Available',
    held: 'Held / Reserved',
    in_deal: 'In Deal',
    booked: 'Booked',
    sold: 'Sold / Rented',
  };

  const segmentLabelMap: Record<BrokerSourceSegment, string> = {
    all: 'All Segments',
    mandate: 'Mandate Stacking',
    primary: 'Primary Developer',
    resale: 'Resale Direct',
    co_broking: 'Co-Broking Network',
    rental: 'Rental (11-Mo)',
  };

  const configLabelMap: Record<BrokerConfigFilter, string> = {
    all: 'All Configs',
    '1_2bhk': '1–2 BHK',
    '3bhk': '3 BHK',
    '4bhk_plus': '4 BHK / Villa',
    commercial: 'Commercial',
    plot: 'Plot / Land',
  };

  const budgetLabelMap: Record<BrokerBudgetFilter, string> = {
    all: 'All Budgets',
    under_1_5cr: 'Under ₹1.5 Cr',
    '1_5_3_5cr': '₹1.5 – 3.5 Cr',
    '3_5_6cr': '₹3.5 – 6 Cr',
    above_6cr: '₹6 Cr+',
    rental: 'Rent / Lease',
  };

  return (
    <div className="flex flex-col h-full min-h-0 overflow-hidden">
      {/* Pinned Filters Header */}
      <div className="p-3 pb-2 shrink-0">
        <div className="flex items-center justify-between gap-2 px-0.5">
          <h3 className="text-[13.5px] font-semibold text-slate-900 dark:text-white whitespace-normal break-words leading-snug">
            Filters
          </h3>
          <div className="flex items-center gap-1 shrink-0">
            {activeFilterCount > 0 && (
              <button
                type="button"
                onClick={onResetAll}
                className="text-[11.5px] font-medium text-emerald-700 dark:text-emerald-400 hover:underline px-1.5 py-0.5 rounded-lg cursor-pointer"
              >
                Reset
              </button>
            )}
            {mode !== 'overlay' && (
              <button
                type="button"
                onClick={onCloseDrawer}
                data-tahoe-tooltip={mode === 'docked' ? 'Collapse Filters' : 'Close Filters'}
                aria-label={mode === 'docked' ? 'Collapse Filters' : 'Close Filters'}
                className="w-7 h-7 rounded-xl inline-flex items-center justify-center text-slate-500 hover:text-slate-800 dark:text-zinc-400 dark:hover:text-white hover:bg-white/70 dark:hover:bg-white/[0.08] transition cursor-pointer"
              >
                {mode === 'docked' ? (
                  <PanelLeftClose className="w-3.5 h-3.5" />
                ) : (
                  <X className="w-3.5 h-3.5" />
                )}
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Scrollable Disclosure Filter Groups */}
      <div className="px-3 pt-1 pb-3 space-y-2.5 flex-1 min-h-0 overflow-y-auto overscroll-contain scrollbar-none">
        {/* Sq.Ft Range Filter */}
        <BrokerFilterDisclosureSection
          title="Area (Sq.Ft Range)"
          summary={sqFtSummary}
          headerAction={
            hasSqFtRange ? (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onSqFtRangeChange('', '');
                }}
                className="text-[11.5px] font-medium text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer"
              >
                Clear
              </button>
            ) : undefined
          }
          isOpen={openSections.sqft}
          onToggle={() => setOpenSections((prev) => ({ ...prev, sqft: !prev.sqft }))}
        >
          <div className="space-y-1.5 pb-1">
            <div className="grid grid-cols-2 gap-1.5 px-0.5">
              <label className="block">
                <span className="sr-only">Minimum Sq.Ft</span>
                <input
                  type="number"
                  min={0}
                  inputMode="numeric"
                  value={minSqFt}
                  onChange={(e) => onSqFtRangeChange(e.target.value.replace(/[^0-9]/g, ''), maxSqFt)}
                  placeholder="Min Sq.Ft"
                  className="w-full h-8 px-2.5 rounded-xl border border-slate-200/90 dark:border-white/12 bg-white/85 dark:bg-[#101217] text-xs text-slate-900 dark:text-zinc-100 placeholder:text-slate-400 tabular-nums focus:outline-none focus:border-emerald-500/60"
                />
              </label>
              <label className="block">
                <span className="sr-only">Maximum Sq.Ft</span>
                <input
                  type="number"
                  min={0}
                  inputMode="numeric"
                  value={maxSqFt}
                  onChange={(e) => onSqFtRangeChange(minSqFt, e.target.value.replace(/[^0-9]/g, ''))}
                  placeholder="Max Sq.Ft"
                  className="w-full h-8 px-2.5 rounded-xl border border-slate-200/90 dark:border-white/12 bg-white/85 dark:bg-[#101217] text-xs text-slate-900 dark:text-zinc-100 placeholder:text-slate-400 tabular-nums focus:outline-none focus:border-emerald-500/60"
                />
              </label>
            </div>

            <div className="space-y-0.5">
              {SQFT_PRESETS.map((preset) => {
                const isActive = minSqFt === preset.min && maxSqFt === preset.max;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => {
                      if (isActive && preset.id !== 'all') {
                        onSqFtRangeChange('', '');
                      } else {
                        onSqFtRangeChange(preset.min, preset.max);
                      }
                    }}
                    className={`w-full min-h-[30px] px-2.5 py-1.5 rounded-xl flex items-center justify-between text-left text-[12.5px] transition cursor-pointer ${
                      isActive ? ACTIVE_ROW_CLS : INACTIVE_ROW_CLS
                    }`}
                  >
                    <span className="whitespace-normal break-words leading-snug tabular-nums">{preset.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </BrokerFilterDisclosureSection>

        {/* Status Facet Filter */}
        <BrokerFilterDisclosureSection
          title="Inventory Status"
          summary={!openSections.status && statusFilter !== 'all' ? statusLabelMap[statusFilter] : undefined}
          isOpen={openSections.status}
          onToggle={() => setOpenSections((prev) => ({ ...prev, status: !prev.status }))}
        >
          <div className="space-y-0.5">
            {(
              [
                { value: 'all', label: 'All Statuses', count: statusBreakdown.total },
                { value: 'available', label: 'Available', count: statusBreakdown.available },
                { value: 'held', label: 'Held / Reserved', count: statusBreakdown.held },
                { value: 'in_deal', label: 'In Deal', count: statusBreakdown.inDeal },
                { value: 'booked', label: 'Booked', count: statusBreakdown.booked },
                { value: 'sold', label: 'Sold / Rented', count: statusBreakdown.sold },
              ] as const
            ).map((item) => {
              const active = statusFilter === item.value;
              return (
                <button
                  key={item.value}
                  type="button"
                  onClick={() => onStatusChange(active && item.value !== 'all' ? 'all' : item.value)}
                  className={`w-full min-h-[30px] px-2.5 py-1.5 rounded-xl flex items-center justify-between text-left text-[12.5px] transition cursor-pointer ${
                    active ? ACTIVE_ROW_CLS : INACTIVE_ROW_CLS
                  }`}
                >
                  <span className="whitespace-normal break-words leading-snug">{item.label}</span>
                  <span className="text-[11.5px] tabular-nums opacity-75">{item.count}</span>
                </button>
              );
            })}
          </div>
        </BrokerFilterDisclosureSection>

        {/* Stock Segment Filter */}
        <BrokerFilterDisclosureSection
          title="Stock Segment"
          summary={
            !openSections.segment && sourceSegment !== 'all'
              ? segmentLabelMap[sourceSegment]
              : undefined
          }
          isOpen={openSections.segment}
          onToggle={() => setOpenSections((prev) => ({ ...prev, segment: !prev.segment }))}
        >
          <div className="space-y-0.5">
            {(Object.keys(segmentLabelMap) as BrokerSourceSegment[]).map((segKey) => {
              const active = sourceSegment === segKey;
              return (
                <button
                  key={segKey}
                  type="button"
                  onClick={() => onSourceSegmentChange(active && segKey !== 'all' ? 'all' : segKey)}
                  className={`w-full min-h-[30px] px-2.5 py-1.5 rounded-xl flex items-center justify-between text-left text-[12.5px] transition cursor-pointer ${
                    active ? ACTIVE_ROW_CLS : INACTIVE_ROW_CLS
                  }`}
                >
                  <span className="whitespace-normal break-words leading-snug">{segmentLabelMap[segKey]}</span>
                  <span className="text-[11.5px] tabular-nums opacity-75">
                    {segmentCounts[segKey] ?? 0}
                  </span>
                </button>
              );
            })}
          </div>
        </BrokerFilterDisclosureSection>

        {/* Property Category Filter */}
        <BrokerFilterDisclosureSection
          title="Property Type"
          summary={
            !openSections.category && categoryFilter !== 'all' ? categoryFilter : undefined
          }
          isOpen={openSections.category}
          onToggle={() => setOpenSections((prev) => ({ ...prev, category: !prev.category }))}
        >
          <div className="space-y-0.5">
            {(['all', 'Residential', 'Corporate', 'Agricultural'] as const).map((cat) => {
              const active = categoryFilter === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => onCategoryChange(active && cat !== 'all' ? 'all' : cat)}
                  className={`w-full min-h-[30px] px-2.5 py-1.5 rounded-xl flex items-center justify-between text-left text-[12.5px] transition cursor-pointer ${
                    active ? ACTIVE_ROW_CLS : INACTIVE_ROW_CLS
                  }`}
                >
                  <span className="whitespace-normal break-words leading-snug">{cat === 'all' ? 'All Types' : cat}</span>
                  <span className="text-[11.5px] tabular-nums opacity-75">
                    {categoryCounts[cat] ?? 0}
                  </span>
                </button>
              );
            })}
          </div>
        </BrokerFilterDisclosureSection>

        {/* Configuration Filter */}
        <BrokerFilterDisclosureSection
          title="Configuration"
          summary={
            !openSections.config && configFilter !== 'all'
              ? configLabelMap[configFilter]
              : undefined
          }
          isOpen={openSections.config}
          onToggle={() => setOpenSections((prev) => ({ ...prev, config: !prev.config }))}
        >
          <div className="space-y-0.5">
            {(Object.keys(configLabelMap) as BrokerConfigFilter[]).map((cfg) => {
              const active = configFilter === cfg;
              return (
                <button
                  key={cfg}
                  type="button"
                  onClick={() => onConfigChange(active && cfg !== 'all' ? 'all' : cfg)}
                  className={`w-full min-h-[30px] px-2.5 py-1.5 rounded-xl flex items-center justify-between text-left text-[12.5px] transition cursor-pointer ${
                    active ? ACTIVE_ROW_CLS : INACTIVE_ROW_CLS
                  }`}
                >
                  <span className="whitespace-normal break-words leading-snug">{configLabelMap[cfg]}</span>
                </button>
              );
            })}
          </div>
        </BrokerFilterDisclosureSection>

        {/* Budget Filter */}
        <BrokerFilterDisclosureSection
          title="Budget Range"
          summary={
            !openSections.budget && budgetFilter !== 'all'
              ? budgetLabelMap[budgetFilter]
              : undefined
          }
          isOpen={openSections.budget}
          onToggle={() => setOpenSections((prev) => ({ ...prev, budget: !prev.budget }))}
        >
          <div className="space-y-0.5">
            {(Object.keys(budgetLabelMap) as BrokerBudgetFilter[]).map((budget) => {
              const active = budgetFilter === budget;
              return (
                <button
                  key={budget}
                  type="button"
                  onClick={() => onBudgetChange(active && budget !== 'all' ? 'all' : budget)}
                  className={`w-full min-h-[30px] px-2.5 py-1.5 rounded-xl flex items-center justify-between text-left text-[12.5px] transition cursor-pointer ${
                    active ? ACTIVE_ROW_CLS : INACTIVE_ROW_CLS
                  }`}
                >
                  <span className="whitespace-normal break-words leading-snug">{budgetLabelMap[budget]}</span>
                </button>
              );
            })}
          </div>
        </BrokerFilterDisclosureSection>

        {/* Readiness Toggle */}
        <BrokerFilterDisclosureSection
          title="Readiness"
          summary={!openSections.readiness && ocOnly ? 'OC Ready' : undefined}
          isOpen={openSections.readiness}
          onToggle={() => setOpenSections((prev) => ({ ...prev, readiness: !prev.readiness }))}
        >
          <button
            type="button"
            onClick={onToggleOcOnly}
            aria-pressed={ocOnly}
            className={`w-full min-h-[30px] px-2.5 py-1.5 rounded-xl flex items-center justify-between text-left text-[12.5px] transition cursor-pointer ${
              ocOnly ? ACTIVE_ROW_CLS : INACTIVE_ROW_CLS
            }`}
          >
            <span className="whitespace-normal break-words leading-snug">OC Ready Only</span>
            <span className="text-[11.5px] tabular-nums opacity-75">{ocReadyCount}</span>
          </button>
        </BrokerFilterDisclosureSection>
      </div>

      {/* Mobile Sheet Footer CTA */}
      {mode === 'mobile' && (
        <div className="p-3 border-t border-slate-200/80 dark:border-white/10 flex items-center justify-between gap-2 shrink-0 bg-white/60 dark:bg-transparent">
          {activeFilterCount > 0 ? (
            <button
              type="button"
              onClick={onResetAll}
              className="min-h-[40px] px-3.5 rounded-xl border border-slate-200/90 dark:border-white/12 text-xs font-medium text-slate-700 dark:text-zinc-200 cursor-pointer"
            >
              Reset ({activeFilterCount})
            </button>
          ) : (
            <span className="text-xs text-slate-500 dark:text-zinc-400">Live inventory filters</span>
          )}
          <button
            type="button"
            onClick={onCloseDrawer}
            className="min-h-[40px] px-5 rounded-xl bg-emerald-600 text-white text-xs font-semibold cursor-pointer shadow-2xs"
          >
            Done
          </button>
        </div>
      )}
    </div>
  );
};
