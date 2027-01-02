'use client';

import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Loader2,
  PlayCircle,
  Plus,
} from 'lucide-react';
import type { WidgetSize } from '@/components/widgets/WidgetRegistry';
import { weddingApiFetch } from '@/weds/lib/apiClient';
import {
  GUEST_ISSUE_CATEGORIES,
  getIssueCategoryLabel,
  getIssueStatusLabel,
} from './WeddingStatusTheme';

export interface BentoIssueItem {
  _id: string;
  weddingId?: string;
  title: string;
  category?: string;
  priority?: 'normal' | 'urgent';
  status?: 'open' | 'in_progress' | 'resolved';
  familyName?: string;
  assignedToName?: string;
  roomLabel?: string;
  createdAt?: string;
  updatedAt?: string;
}

interface WeddingGuestIssuesBentoWidgetProps {
  size: WidgetSize;
  weddingId?: string | null;
  issues: BentoIssueItem[];
  isReadOnly?: boolean;
  isPreview?: boolean;
  isDarkMode?: boolean;
  innerTileClass: string;
}

type IssueTab = 'all' | 'open' | 'urgent' | 'resolved';

const COOL_PALETTE = {
  emerald: '#10B981',
  blue: '#3B82F6',
  purpleDeep: '#6366F1',
  purpleBase: '#7C3AED',
  purpleLight: '#A78BFA',
};

/* Exact AURA dual-mode Bottom-Left Black -> Top-Right (45deg) parity:
   - Dark Mode: Violet (#6D28D9 -> #A78BFA)
   - Light Mode: Crimson (#991B1B -> #FF746C) */
const ISSUES_DARK_BG =
  'radial-gradient(ellipse 70% 68% at 14% 86%, #06070A 0%, rgba(6,7,10,0.92) 38%, rgba(6,7,10,0.35) 72%, rgba(6,7,10,0) 100%), linear-gradient(45deg, #06070A 0%, #6D28D9 56%, #A78BFA 100%)';

const ISSUES_LIGHT_BG =
  'radial-gradient(ellipse 70% 68% at 14% 86%, #06070A 0%, rgba(6,7,10,0.92) 38%, rgba(6,7,10,0.35) 72%, rgba(6,7,10,0) 100%), linear-gradient(45deg, #06070A 0%, #991B1B 56%, #FF746C 100%)';

function openIssuesDrawer(opts?: {
  weddingId?: string | null;
  issueId?: string | null;
  openCreateForm?: boolean;
}) {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(
    new CustomEvent('tharo:wedding-open-issues', {
      detail: {
        weddingId: opts?.weddingId || null,
        issueId: opts?.issueId || null,
        openCreateForm: Boolean(opts?.openCreateForm),
      },
    })
  );
}

function sortIssuesByPriority(items: BentoIssueItem[]): BentoIssueItem[] {
  const rank = (it: BentoIssueItem) => {
    if (it.status === 'resolved') return 4;
    if (it.priority === 'urgent') return 0;
    if (it.status === 'in_progress') return 1;
    return 2;
  };
  return [...items].sort((a, b) => {
    const rd = rank(a) - rank(b);
    if (rd !== 0) return rd;
    return (
      new Date(b.updatedAt || b.createdAt || 0).getTime() -
      new Date(a.updatedAt || a.createdAt || 0).getTime()
    );
  });
}

function issueBadgeCls(status?: string, priority?: string, isDarkMode?: boolean): string {
  if (isDarkMode) {
    if (status === 'resolved') return 'bg-white/[0.16] text-white';
    if (priority === 'urgent' || status === 'in_progress') return 'bg-[#EDE9FE]/24 text-white';
    return 'bg-[#DDD6FE]/18 text-[#EDE9FE]';
  }
  if (status === 'resolved') return 'bg-white/[0.16] text-white';
  if (priority === 'urgent' || status === 'in_progress') return 'bg-[#FFE4E6]/24 text-white';
  return 'bg-[#FECACA]/18 text-[#FFE4E6]';
}

function shortCatLabel(label: string): string {
  const clean = String(label || 'Other').trim();
  return clean.split(/[\s/&]+/)[0];
}

/**
 * AURA Cool-Theme Guest Issues Widget (`md` compact card, `xl` 244px full-width `md:flex-row` split):
 * - Both Light Mode & Dark Mode feature exact AURA Deep Violet & Electric Blue blooms
 * - Flush-left titles & flush-right controls (ZERO pr-7)
 * - Plain flexbox (`md:flex-row`) — NEVER collapses
 * - Smooth translucent vertical solid bars (ZERO diagonal hatching, ZERO tick-strips, ZERO blur lag)
 */
export const WeddingGuestIssuesBentoWidget: React.FC<WeddingGuestIssuesBentoWidgetProps> = ({
  size,
  weddingId,
  issues,
  isReadOnly = false,
  isPreview = false,
  isDarkMode = false,
}) => {
  const [activeTab, setActiveTab] = useState<IssueTab>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [hoveredCat, setHoveredCat] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const tabFilteredIssues = useMemo(() => {
    const sorted = sortIssuesByPriority(issues);
    return sorted.filter((iss) => {
      if (activeTab === 'open') return iss.status !== 'resolved';
      if (activeTab === 'urgent') return iss.status !== 'resolved' && iss.priority === 'urgent';
      if (activeTab === 'resolved') return iss.status === 'resolved';
      return true;
    });
  }, [issues, activeTab]);

  const counts = useMemo(() => {
    let open = 0;
    let inProgress = 0;
    let resolved = 0;
    let urgent = 0;
    for (const iss of issues) {
      const st = iss.status || 'open';
      if (st === 'resolved') resolved += 1;
      else if (st === 'in_progress') inProgress += 1;
      else open += 1;
      if (st !== 'resolved' && iss.priority === 'urgent') urgent += 1;
    }
    return { total: issues.length, open, inProgress, resolved, active: open + inProgress, urgent };
  }, [issues]);

  const categoryBars = useMemo(() => {
    const map: Record<string, number> = {};
    for (const c of GUEST_ISSUE_CATEGORIES) map[c.value] = 0;
    for (const iss of tabFilteredIssues) {
      const cat = GUEST_ISSUE_CATEGORIES.some((c) => c.value === iss.category)
        ? String(iss.category)
        : 'other';
      map[cat] = (map[cat] || 0) + 1;
    }
    const list = GUEST_ISSUE_CATEGORIES.map((c) => ({
      value: c.value,
      label: c.label,
      short: shortCatLabel(c.label),
      count: map[c.value] || 0,
    }));
    const total = list.reduce((s, x) => s + x.count, 0);
    const maxCount = Math.max(0, ...list.map((x) => x.count));
    const avgCount = list.length > 0 ? total / list.length : 0;
    return { list, total, maxCount, avgCount };
  }, [tabFilteredIssues]);

  const visibleIssues = useMemo(() => {
    if (categoryFilter === 'all') return tabFilteredIssues;
    return tabFilteredIssues.filter((iss) => {
      const cat = GUEST_ISSUE_CATEGORIES.some((c) => c.value === iss.category)
        ? String(iss.category)
        : 'other';
      return cat === categoryFilter;
    });
  }, [tabFilteredIssues, categoryFilter]);

  const handleQuickStatus = async (
    e: React.MouseEvent,
    issue: BentoIssueItem,
    nextStatus: 'in_progress' | 'resolved'
  ) => {
    e.stopPropagation();
    if (isPreview || isReadOnly || !weddingId) return;
    setBusyId(`${issue._id}:${nextStatus}`);
    try {
      await weddingApiFetch(
        `/planner/weddings/${encodeURIComponent(weddingId)}/issues/${encodeURIComponent(issue._id)}`,
        { method: 'PATCH', body: JSON.stringify({ status: nextStatus }) }
      );
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('tharo:wedding-issues-updated', { detail: { source: 'widget' } }));
      }
    } catch {
      // Drawer surfaces detailed errors
    } finally {
      setBusyId(null);
    }
  };

  const heroValue =
    activeTab === 'resolved'
      ? counts.resolved
      : activeTab === 'urgent'
        ? counts.urgent
        : activeTab === 'open'
          ? counts.active
          : categoryFilter !== 'all'
            ? visibleIssues.length
            : counts.active;

  const statusPillLabel = counts.urgent > 0 ? `${counts.urgent} urgent` : counts.active === 0 ? 'All clear' : `${counts.resolved} resolved`;
  const isAllClear = counts.urgent === 0;

  const headingCls = 'text-[#FFFFFF]';
  const mutedCls = 'text-white/[0.74]';
  const tileCls = 'bg-white/[0.08] hover:bg-white/[0.13]';
  const tabBarCls = 'bg-white/[0.09]';
  const tabActiveCls = 'bg-[#FFFFFF] text-[#0F0F12]';
  const tabIdleCls = 'text-white/[0.76] hover:text-white';
  const ctaCls = 'bg-[#FFFFFF] text-[#0F0F12] hover:bg-white/[0.92]';
  const statusPillCls = isDarkMode
    ? isAllClear
      ? 'bg-white/[0.16] text-white'
      : 'bg-[#EDE9FE]/24 text-white'
    : isAllClear
      ? 'bg-white/[0.16] text-white'
      : 'bg-[#FFE4E6]/24 text-white';
  const readoutCls = 'bg-white/[0.09] text-white/[0.90]';

  const backdrop = (
    <div
      aria-hidden="true"
      className={`pointer-events-none absolute ${isPreview ? '-inset-3.5' : '-inset-4'} z-0 rounded-[24px] overflow-hidden border-0 shadow-[0_10px_28px_-14px_rgba(0,0,0,0.52)]`}
      style={{
        backgroundColor: '#06070A',
        backgroundImage: isDarkMode ? ISSUES_DARK_BG : ISSUES_LIGHT_BG,
      }}
    />
  );

  const topCatValue = useMemo(() => {
    const sorted = [...categoryBars.list].sort((a, b) => b.count - a.count);
    return sorted[0]?.count > 0 ? sorted[0].value : null;
  }, [categoryBars.list]);
  const highlightedBarVal = categoryFilter !== 'all' ? categoryFilter : topCatValue;

  const renderIssueRow = (issue: BentoIssueItem, allowQuickActions: boolean) => {
    const isResolved = issue.status === 'resolved';
    const isUrgent = !isResolved && issue.priority === 'urgent';
    const isStarting = busyId === `${issue._id}:in_progress`;
    const isResolving = busyId === `${issue._id}:resolved`;

    return (
      <div
        key={issue._id}
        role={!isPreview ? 'button' : undefined}
        tabIndex={!isPreview ? 0 : undefined}
        onClick={(e) => { e.stopPropagation(); if (!isPreview) openIssuesDrawer({ weddingId, issueId: issue._id }); }}
        onKeyDown={(e) => {
          if (!isPreview && (e.key === 'Enter' || e.key === ' ')) {
            e.preventDefault(); e.stopPropagation(); openIssuesDrawer({ weddingId, issueId: issue._id });
          }
        }}
        className={`group/issrow ${tileCls} px-2.5 py-2 rounded-[9px] flex items-center justify-between gap-2 min-w-0 cursor-pointer ${isResolved ? 'opacity-65' : ''}`}
      >
        <div className="min-w-0 flex-1 overflow-hidden">
          <div className="flex items-center gap-1.5 min-w-0">
            {isUrgent && (
              <span className={`w-1.5 h-1.5 rounded-[2px] shrink-0 ${isDarkMode ? 'bg-[#EDE9FE]' : 'bg-[#FFE4E6]'}`} aria-label="Urgent" />
            )}
            <span className={`text-[12px] font-semibold leading-tight whitespace-nowrap overflow-hidden text-ellipsis ${headingCls}`}>
              {issue.title}
            </span>
          </div>
          <div className={`text-[10px] font-medium leading-tight mt-0.5 whitespace-nowrap overflow-hidden text-ellipsis ${mutedCls}`}>
            {getIssueCategoryLabel(issue.category)}{issue.familyName ? ` · ${issue.familyName}` : ''}
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {allowQuickActions && !isReadOnly && !isResolved && !isPreview && (
            <div className="hidden group-hover/issrow:flex group-focus-within/issrow:flex items-center gap-1">
              {issue.status !== 'in_progress' && (
                <button
                  type="button"
                  disabled={Boolean(busyId)}
                  onClick={(e) => void handleQuickStatus(e, issue, 'in_progress')}
                  title="Start Progress"
                  aria-label={`Start progress on ${issue.title}`}
                  className={`h-6 w-6 rounded-[6px] inline-flex items-center justify-center cursor-pointer disabled:opacity-50 ${isDarkMode ? 'bg-white/[0.14] text-[#EDE9FE]' : 'bg-white/[0.14] text-[#FFE4E6]'
                    }`}
                >
                  {isStarting ? <Loader2 className="w-3 h-3 animate-spin" /> : <PlayCircle className="w-3.5 h-3.5" />}
                </button>
              )}
              <button
                type="button"
                disabled={Boolean(busyId)}
                onClick={(e) => void handleQuickStatus(e, issue, 'resolved')}
                title="Mark Resolved"
                aria-label={`Mark ${issue.title} resolved`}
                className="h-6 w-6 rounded-[6px] inline-flex items-center justify-center cursor-pointer disabled:opacity-50 bg-white/[0.22] text-white"
              >
                {isResolving ? <Loader2 className="w-3 h-3 animate-spin" /> : <CheckCircle2 className="w-3.5 h-3.5" />}
              </button>
            </div>
          )}
          <span className={`inline-flex items-center rounded-[7px] px-2 py-[3px] text-[10px] font-semibold leading-none whitespace-nowrap shrink-0 ${issueBadgeCls(issue.status, issue.priority, isDarkMode)}`}>
            {isUrgent ? 'Urgent' : getIssueStatusLabel(issue.status)}
          </span>
        </div>
      </div>
    );
  };

  const renderCategoryChart = (barAreaH: number) => {
    const showAvgLine = categoryBars.maxCount >= 2 && categoryBars.avgCount > 0;
    const avgBottomPct = showAvgLine ? Math.max(12, Math.min(88, (categoryBars.avgCount / categoryBars.maxCount) * 100)) : 0;
    const hoveredObj = hoveredCat ? categoryBars.list.find((c) => c.value === hoveredCat) || null : null;

    return (
      <div className="shrink-0 flex flex-col gap-1.5 min-w-0 w-full">
        <div
          className="relative flex items-end justify-between gap-2 w-full shrink-0"
          style={{ height: `${barAreaH}px` }}
          onMouseLeave={() => setHoveredCat(null)}
        >
          {showAvgLine && (
            <div aria-hidden="true" className="pointer-events-none absolute left-0 right-0 flex items-center gap-1.5 z-10" style={{ bottom: `${avgBottomPct}%` }}>
              <span className={`text-[8.5px] font-semibold tabular-nums shrink-0 ${mutedCls}`}>Avg {categoryBars.avgCount.toFixed(1)}</span>
              <div className={`flex-1 border-t border-dashed ${isDarkMode ? 'border-white/[0.18]' : 'border-white/[0.24]'}`} />
            </div>
          )}

          {categoryBars.list.map((bar) => {
            const isSelected = categoryFilter === bar.value;
            const isActive = bar.value === highlightedBarVal;
            const barPx = bar.count <= 0 || categoryBars.maxCount <= 0 ? 5 : Math.max(12, Math.round((bar.count / categoryBars.maxCount) * barAreaH));
            const dim = hoveredCat !== null && hoveredCat !== bar.value;
            return (
              <button
                key={bar.value}
                type="button"
                aria-pressed={isSelected}
                aria-label={`${bar.label}: ${bar.count} issues`}
                onMouseEnter={() => setHoveredCat(bar.value)}
                onClick={(e) => { e.stopPropagation(); setCategoryFilter((prev) => (prev === bar.value ? 'all' : bar.value)); }}
                className={`relative z-20 flex-1 h-full flex flex-col items-center justify-end min-w-0 cursor-pointer transition-opacity duration-100 focus:outline-none ${dim ? 'opacity-45' : 'opacity-100'}`}
              >
                <div
                  className="w-full max-w-[34px] rounded-[5px]"
                  style={{
                    height: `${barPx}px`,
                    background:
                      bar.count <= 0
                        ? 'rgba(255,255,255,0.12)'
                        : isActive
                          ? '#FFFFFF'
                          : isDarkMode
                            ? 'rgba(237,233,254,0.34)'
                            : 'rgba(255,228,230,0.34)',
                  }}
                />
              </button>
            );
          })}
        </div>

        <div className="flex items-center justify-between gap-1.5 w-full min-w-0 overflow-hidden">
          {categoryBars.list.map((bar) => (
            <span
              key={`${bar.value}-lbl`}
              className={`flex-1 min-w-0 truncate text-center text-[9.5px] font-medium ${bar.value === highlightedBarVal && bar.count > 0
                ? 'text-white font-semibold'
                : mutedCls
                }`}
              title={`${bar.label}: ${bar.count}`}
            >
              {hoveredObj?.value === bar.value ? `${bar.short} (${bar.count})` : bar.short}
            </span>
          ))}
        </div>

        <div className={`h-[22px] px-2.5 rounded-[7px] flex items-center justify-between gap-2 text-[10px] font-semibold tabular-nums min-w-0 overflow-hidden ${readoutCls}`}>
          {hoveredObj ? (
            <>
              <span className="truncate">{hoveredObj.label}</span>
              <span className="shrink-0">{hoveredObj.count} ({categoryBars.total > 0 ? Math.round((hoveredObj.count / categoryBars.total) * 100) : 0}%)</span>
            </>
          ) : (
            <>
              <span className="truncate">Click a bar to filter by category</span>
              <span className="shrink-0">{categoryBars.total} total</span>
            </>
          )}
        </div>
      </div>
    );
  };

  const renderTabBar = () => (
    <div onClick={(e) => e.stopPropagation()} role="tablist" aria-label="Filter guest issues" className={`inline-flex items-center gap-0.5 rounded-[8px] p-0.5 shrink-0 max-w-full overflow-x-auto [scrollbar-width:none] ${tabBarCls}`}>
      {(['all', 'open', 'urgent', 'resolved'] as IssueTab[]).map((tab) => (
        <button
          key={tab}
          type="button"
          role="tab"
          aria-selected={activeTab === tab}
          onClick={() => setActiveTab(tab)}
          className={`rounded-[6px] ${size === 'sm' ? 'px-1.5' : 'px-2'} py-[3px] text-[10px] font-semibold capitalize cursor-pointer whitespace-nowrap shrink-0 ${activeTab === tab ? tabActiveCls : tabIdleCls}`}
        >
          {tab}
        </button>
      ))}
    </div>
  );

  const renderEmptyState = (label = 'No matching guest issues') => (
    <div className={`${tileCls} rounded-[9px] px-3 py-2.5 flex items-center justify-between gap-2`}>
      <span className={`inline-flex items-center gap-1.5 text-[11px] font-semibold ${headingCls}`}>
        <CheckCircle2 className="w-3.5 h-3.5 shrink-0 text-white" />
        <span>{label}</span>
      </span>
      {!isReadOnly && !isPreview && (
        <button
          type="button"
          onClick={(e) => { e.stopPropagation(); openIssuesDrawer({ weddingId, openCreateForm: true }); }}
          className={`h-6 px-2.5 rounded-[7px] text-[10px] font-semibold inline-flex items-center gap-1 shrink-0 cursor-pointer ${ctaCls}`}
        >
          <Plus className="w-3 h-3" />
          <span>Log</span>
        </button>
      )}
    </div>
  );

  /* ── SIZE: SM (4 cols, h-[268px] compact card) ── */
  if (size === 'sm') {
    return (
      <div className="relative h-full w-full flex flex-col min-h-0 min-w-0">
        {backdrop}
        <div className="relative z-10 flex flex-col h-full min-h-0 min-w-0 overflow-hidden justify-between gap-2.5">
          <div className="shrink-0 min-h-[28px] flex items-center justify-between gap-2 min-w-0">
            <div className="flex items-center gap-1.5 min-w-0 overflow-hidden">
              <AlertCircle className={`w-3.5 h-3.5 shrink-0 ${headingCls}`} />
              <h4 className={`text-[14px] font-semibold truncate ${headingCls}`}>Guest Issues</h4>
            </div>
            <span className={`px-2 py-[3px] rounded-[7px] text-[10px] font-semibold tabular-nums whitespace-nowrap shrink-0 ${statusPillCls}`}>{statusPillLabel}</span>
          </div>
          <div className="shrink-0 flex flex-wrap items-center justify-between gap-x-2 gap-y-1 min-w-0">
            <div className="flex items-baseline gap-1 shrink-0">
              <span className={`text-[22px] font-bold tabular-nums leading-none ${headingCls}`}>{heroValue}</span>
              <span className={`text-[10px] font-medium ${mutedCls}`}>open</span>
            </div>
            {renderTabBar()}
          </div>
          {renderCategoryChart(64)}
        </div>
      </div>
    );
  }

  const isLarge = size === 'lg' || size === 'xl';

  /* ── SIZE: MD (8 cols) & LG (12 cols) — uniform h-[268px] `md:flex-row` split ── */
  return (
    <div className="relative h-full w-full flex flex-col min-h-0 min-w-0">
      {backdrop}
      <div className="relative z-10 flex flex-col md:flex-row h-full min-h-0 min-w-0 overflow-hidden gap-4">
        {/* Left column: Header + Tabs + Hero + Fixed-height bar chart + readout */}
        <div className={`w-full ${isLarge ? 'md:w-[38%]' : 'md:w-[46%]'} flex flex-col justify-between gap-2 min-w-0 overflow-hidden md:border-r md:border-white/[0.12] md:pr-4`}>
          <div className="shrink-0 min-h-[28px] flex items-center justify-between gap-2 min-w-0">
            <div className="flex items-center gap-1.5 min-w-0 overflow-hidden">
              <h4 className={`text-[14px] font-semibold truncate ${headingCls}`}>Guest Issues</h4>
              <span className={`px-2 py-[3px] rounded-[7px] text-[10px] font-semibold tabular-nums whitespace-nowrap shrink-0 ${statusPillCls}`}>
                {statusPillLabel}
              </span>
              {categoryFilter !== 'all' && (
                <button type="button" onClick={(e) => { e.stopPropagation(); setCategoryFilter('all'); }} className="text-[10px] font-semibold text-white hover:underline cursor-pointer whitespace-nowrap shrink-0">
                  Clear
                </button>
              )}
            </div>
            <div className="flex items-baseline gap-1 shrink-0">
              <span className={`text-[24px] font-bold tabular-nums leading-none ${headingCls}`}>{heroValue}</span>
              <span className={`text-[10px] font-medium ${mutedCls}`}>open</span>
            </div>
          </div>

          <div className="shrink-0 flex flex-wrap items-center justify-between gap-x-2 gap-y-1 min-w-0 overflow-hidden">
            {renderTabBar()}
            <span className={`text-[10px] font-medium tabular-nums truncate min-w-0 ${mutedCls}`}>
              {counts.inProgress} active · {counts.resolved} done
            </span>
          </div>

          {renderCategoryChart(isLarge ? 80 : 70)}
        </div>

        {/* Right column: Scrollable live clickable issue feed (2-col grid on LG) + flush-right Log Issue CTA */}
        <div className="flex-1 flex flex-col min-w-0 min-h-0 overflow-hidden gap-3">
          <div className="shrink-0 min-h-[28px] flex items-center justify-between gap-2 min-w-0">
            <span className={`text-[11px] font-semibold tabular-nums truncate min-w-0 ${mutedCls}`}>
              {visibleIssues.length} {visibleIssues.length === 1 ? 'issue' : 'issues'} matching
            </span>
            {!isReadOnly && !isPreview && (
              <button
                type="button"
                onClick={(e) => { e.stopPropagation(); openIssuesDrawer({ weddingId, openCreateForm: true }); }}
                className={`h-7 px-3 rounded-[8px] text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer shrink-0 ${ctaCls}`}
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Log Issue</span>
              </button>
            )}
          </div>
          <div className={`flex-1 min-h-0 overflow-y-auto overflow-x-hidden pr-1 [scrollbar-width:thin] ${isLarge ? 'grid grid-cols-1 xl:grid-cols-2 gap-1.5 content-start' : 'space-y-1.5'}`}>
            {visibleIssues.length > 0 ? visibleIssues.map((iss) => renderIssueRow(iss, true)) : renderEmptyState()}
          </div>
        </div>
      </div>
    </div>
  );
};
