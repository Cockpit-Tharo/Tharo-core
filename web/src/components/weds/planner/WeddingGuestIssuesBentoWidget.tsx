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
  getIssueStatusTone,
  getWeddingStatusClass,
} from './WeddingStatusTheme';
import { WeddingOccupancyRing, clampPct } from './WeddingKpiVisuals';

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

export const WeddingGuestIssuesBentoWidget: React.FC<WeddingGuestIssuesBentoWidgetProps> = ({
  size,
  weddingId,
  issues,
  isReadOnly = false,
  isPreview = false,
  innerTileClass,
}) => {
  const [mdFilter, setMdFilter] = useState<'all' | 'open' | 'urgent'>('all');
  const [xlFilter, setXlFilter] = useState<'all' | 'open' | 'urgent' | 'resolved'>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [busyId, setBusyId] = useState<string | null>(null);

  const counts = useMemo(() => {
    let open = 0;
    let inProgress = 0;
    let resolved = 0;
    let urgent = 0;
    const byCategory: Record<string, number> = {};
    for (const c of GUEST_ISSUE_CATEGORIES) byCategory[c.value] = 0;

    for (const iss of issues) {
      const st = iss.status || 'open';
      if (st === 'resolved') resolved += 1;
      else if (st === 'in_progress') inProgress += 1;
      else open += 1;
      if (st !== 'resolved' && iss.priority === 'urgent') urgent += 1;
      const cat = GUEST_ISSUE_CATEGORIES.some((c) => c.value === iss.category)
        ? String(iss.category)
        : 'other';
      byCategory[cat] = (byCategory[cat] || 0) + 1;
    }

    return {
      total: issues.length,
      open,
      inProgress,
      resolved,
      active: open + inProgress,
      urgent,
      byCategory,
    };
  }, [issues]);

  const sortedAll = useMemo(() => sortIssuesByPriority(issues), [issues]);

  const visibleIssues = useMemo(() => {
    const activeFilter = size === 'xl' ? xlFilter : size === 'md' ? mdFilter : 'all';
    return sortedAll.filter((iss) => {
      if (categoryFilter !== 'all') {
        const cat = GUEST_ISSUE_CATEGORIES.some((c) => c.value === iss.category)
          ? String(iss.category)
          : 'other';
        if (cat !== categoryFilter) return false;
      }
      if (activeFilter === 'open') return iss.status !== 'resolved';
      if (activeFilter === 'urgent') return iss.status !== 'resolved' && iss.priority === 'urgent';
      if (activeFilter === 'resolved') return iss.status === 'resolved';
      return true;
    });
  }, [sortedAll, size, mdFilter, xlFilter, categoryFilter]);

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
        {
          method: 'PATCH',
          body: JSON.stringify({ status: nextStatus }),
        }
      );
      if (typeof window !== 'undefined') {
        window.dispatchEvent(
          new CustomEvent('tharo:wedding-issues-updated', { detail: { source: 'widget' } })
        );
      }
    } catch {
      // Non-blocking inline widget quick action; drawer surfaces detailed errors
    } finally {
      setBusyId(null);
    }
  };

  const openPct = clampPct(counts.open, counts.total);
  const inProgPct = clampPct(counts.inProgress, counts.total);
  const resolvedPct = Math.max(0, 100 - openPct - inProgPct);
  const maxCatCount = Math.max(1, ...Object.values(counts.byCategory));

  // ── SIZE: S (Compact) ──
  if (size === 'sm') {
    return (
      <div
        role={!isPreview ? 'button' : undefined}
        tabIndex={!isPreview ? 0 : undefined}
        onClick={(e) => {
          e.stopPropagation();
          if (!isPreview) openIssuesDrawer({ weddingId });
        }}
        onKeyDown={(e) => {
          if (!isPreview && (e.key === 'Enter' || e.key === ' ')) {
            e.preventDefault();
            openIssuesDrawer({ weddingId });
          }
        }}
        className="relative z-10 h-full w-full flex flex-col justify-between min-w-0 gap-2 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-500/60 rounded-xl"
      >
        <div className="flex items-center justify-between gap-2 min-w-0 pr-5">
          <h4 className="text-[12.5px] font-semibold text-slate-800 dark:text-zinc-100 truncate">
            Guest Issues
          </h4>
          {counts.urgent > 0 ? (
            <span className="inline-flex items-center gap-1 px-1.5 py-[2px] rounded-full text-[9.5px] font-semibold bg-rose-500/14 text-rose-700 dark:text-rose-300 tabular-nums shrink-0">
              <span
                className="w-1.5 h-1.5 rounded-full bg-rose-500 animate-pulse motion-reduce:animate-none"
                aria-hidden="true"
              />
              {counts.urgent}
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 px-1.5 py-[2px] rounded-full text-[9.5px] font-semibold bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 shrink-0">
              Clear
            </span>
          )}
        </div>

        <div className="my-auto flex items-baseline gap-2">
          <span className="text-[28px] font-bold tabular-nums tracking-[-0.03em] text-slate-950 dark:text-white leading-none">
            {counts.active}
          </span>
          <span className="text-[11px] font-medium text-slate-500 dark:text-zinc-400">
            open
          </span>
        </div>

        <div className="space-y-1.5">
          <div className="flex h-1.5 w-full rounded-full overflow-hidden bg-slate-200/85 dark:bg-white/[0.08] gap-[1px]">
            {counts.total === 0 ? (
              <div className="h-full w-full bg-slate-200/60 dark:bg-white/[0.06]" />
            ) : (
              <>
                {counts.open > 0 && (
                  <div style={{ width: `${Math.max(4, openPct)}%` }} className="h-full bg-amber-500 dark:bg-amber-400" />
                )}
                {counts.inProgress > 0 && (
                  <div style={{ width: `${Math.max(4, inProgPct)}%` }} className="h-full bg-teal-600 dark:bg-teal-400" />
                )}
                {counts.resolved > 0 && (
                  <div style={{ width: `${Math.max(4, resolvedPct)}%` }} className="h-full bg-emerald-500 dark:bg-emerald-400" />
                )}
              </>
            )}
          </div>
          <div className="flex items-center justify-between text-[9.5px] font-medium text-slate-500 dark:text-zinc-400 tabular-nums">
            <span>{counts.inProgress} active</span>
            <span>{counts.resolved} done</span>
          </div>
        </div>
      </div>
    );
  }

  const renderIssueRow = (issue: BentoIssueItem, compact: boolean, showQuickActions: boolean) => {
    const isResolved = issue.status === 'resolved';
    const isUrgent = !isResolved && issue.priority === 'urgent';
    const isStarting = busyId === `${issue._id}:in_progress`;
    const isResolving = busyId === `${issue._id}:resolved`;

    return (
      <div
        key={issue._id}
        role={!isPreview ? 'button' : undefined}
        tabIndex={!isPreview ? 0 : undefined}
        onClick={(e) => {
          e.stopPropagation();
          if (!isPreview) openIssuesDrawer({ weddingId, issueId: issue._id });
        }}
        onKeyDown={(e) => {
          if (!isPreview && (e.key === 'Enter' || e.key === ' ')) {
            e.preventDefault();
            e.stopPropagation();
            openIssuesDrawer({ weddingId, issueId: issue._id });
          }
        }}
        className={`group/issrow ${innerTileClass} px-2.5 py-2 rounded-[11px] flex items-center justify-between gap-2 min-w-0 transition-colors hover:bg-slate-900/[0.04] dark:hover:bg-white/[0.08] cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-500/50 ${
          isResolved ? 'opacity-70' : ''
        }`}
      >
        <div className="min-w-0 flex-1 space-y-0.5">
          <div className="flex items-center gap-1.5 min-w-0">
            {isUrgent && (
              <span
                className="w-1.5 h-1.5 rounded-full bg-rose-500 shrink-0 animate-pulse motion-reduce:animate-none"
                aria-label="Urgent"
              />
            )}
            <span className="text-[11.5px] font-semibold text-slate-900 dark:text-white truncate">
              {issue.title}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[10px] text-slate-500 dark:text-zinc-400 truncate">
            <span className="truncate">{getIssueCategoryLabel(issue.category)}</span>
            {issue.familyName && <span className="truncate">· {issue.familyName}</span>}
            {!compact && issue.roomLabel && <span className="truncate">· {issue.roomLabel}</span>}
            {!compact && issue.assignedToName && <span className="truncate">· {issue.assignedToName}</span>}
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {showQuickActions && !isReadOnly && !isResolved && !isPreview && (
            <div className="hidden group-hover/issrow:flex group-focus-within/issrow:flex [@media(pointer:coarse)]:flex items-center gap-1">
              {issue.status !== 'in_progress' && (
                <button
                  type="button"
                  disabled={Boolean(busyId)}
                  onClick={(e) => void handleQuickStatus(e, issue, 'in_progress')}
                  title="Start Progress"
                  aria-label={`Start progress on ${issue.title}`}
                  className="h-6 px-1.5 rounded-md bg-teal-600/12 hover:bg-teal-600/20 text-teal-800 dark:text-teal-300 text-[10px] font-semibold inline-flex items-center gap-0.5 cursor-pointer disabled:opacity-50"
                >
                  {isStarting ? <Loader2 className="w-3 h-3 animate-spin" /> : <PlayCircle className="w-3 h-3" />}
                  <span className="hidden @[440px]:inline">Start</span>
                </button>
              )}
              <button
                type="button"
                disabled={Boolean(busyId)}
                onClick={(e) => void handleQuickStatus(e, issue, 'resolved')}
                title="Mark Resolved"
                aria-label={`Mark ${issue.title} resolved`}
                className="h-6 px-1.5 rounded-md bg-emerald-600/12 hover:bg-emerald-600/20 text-emerald-800 dark:text-emerald-300 text-[10px] font-semibold inline-flex items-center gap-0.5 cursor-pointer disabled:opacity-50"
              >
                {isResolving ? <Loader2 className="w-3 h-3 animate-spin" /> : <CheckCircle2 className="w-3 h-3" />}
                <span className="hidden @[440px]:inline">Resolve</span>
              </button>
            </div>
          )}
          <span className={`${getWeddingStatusClass(getIssueStatusTone(issue.status))} shrink-0`}>
            {getIssueStatusLabel(issue.status)}
          </span>
        </div>
      </div>
    );
  };

  const renderEmptyState = (label = 'No open guest issues') => (
    <div className={`${innerTileClass} flex-1 min-h-[72px] rounded-[12px] p-3 flex flex-col items-center justify-center text-center gap-1.5`}>
      <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
      <p className="text-[11px] font-medium text-slate-600 dark:text-zinc-300">{label}</p>
      {!isReadOnly && !isPreview && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            openIssuesDrawer({ weddingId, openCreateForm: true });
          }}
          className="h-6 px-2.5 rounded-full bg-slate-900/[0.06] dark:bg-white/[0.10] hover:bg-slate-900/[0.10] dark:hover:bg-white/[0.14] text-[10.5px] font-semibold text-slate-800 dark:text-zinc-100 inline-flex items-center gap-1 cursor-pointer"
        >
          <Plus className="w-3 h-3" />
          <span>Log Issue</span>
        </button>
      )}
    </div>
  );

  const renderCategoryBars = (interactive: boolean) => (
    <div className="space-y-1.5" role={interactive ? 'group' : undefined} aria-label="Issues by category">
      {GUEST_ISSUE_CATEGORIES.map((cat) => {
        const count = counts.byCategory[cat.value] || 0;
        const widthPct = count > 0 ? Math.max(8, Math.round((count / maxCatCount) * 100)) : 0;
        const isActive = interactive && categoryFilter === cat.value;
        const content = (
          <>
            <div className="flex items-center justify-between gap-2 text-[10px] min-w-0">
              <span className="text-slate-600 dark:text-zinc-300 truncate">{cat.label}</span>
              <span className="font-semibold tabular-nums text-slate-900 dark:text-white shrink-0">{count}</span>
            </div>
            <div className="h-1.5 w-full rounded-full bg-slate-200/80 dark:bg-white/[0.08] overflow-hidden">
              <div
                style={{ width: `${widthPct}%` }}
                className={`h-full rounded-full transition-[width] duration-300 ease-out motion-reduce:transition-none ${
                  isActive
                    ? 'bg-teal-600 dark:bg-teal-400'
                    : count > 0
                    ? 'bg-amber-500/85 dark:bg-amber-400/85'
                    : 'bg-transparent'
                }`}
              />
            </div>
          </>
        );
        if (interactive) {
          return (
            <button
              key={cat.value}
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setCategoryFilter((prev) => (prev === cat.value ? 'all' : cat.value));
              }}
              aria-pressed={isActive}
              className={`w-full text-left space-y-1 px-1.5 py-1 rounded-lg transition-colors cursor-pointer ${
                isActive ? 'bg-teal-600/10 ring-1 ring-teal-500/35' : 'hover:bg-slate-900/[0.04] dark:hover:bg-white/[0.06]'
              }`}
            >
              {content}
            </button>
          );
        }
        return (
          <div key={cat.value} className="space-y-1">
            {content}
          </div>
        );
      })}
    </div>
  );

  // ── SIZE: M (Standard) ──
  if (size === 'md') {
    const top2 = visibleIssues.slice(0, 2);
    return (
      <div className="relative z-10 h-full w-full flex flex-col justify-between min-w-0 gap-2">
        <div className="flex items-center justify-between gap-2 min-w-0 pr-5">
          <div className="flex items-center gap-1.5 min-w-0">
            <AlertCircle className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
            <h4 className="text-[12.5px] sm:text-[13px] font-semibold text-slate-800 dark:text-zinc-100 truncate">
              Guest Issues
            </h4>
            <span className="px-1.5 py-[1px] rounded-full text-[9.5px] font-semibold tabular-nums bg-slate-900/[0.06] dark:bg-white/[0.09] text-slate-700 dark:text-zinc-200 shrink-0">
              {counts.active} open
            </span>
          </div>
          <div className="flex items-center gap-0.5 p-0.5 rounded-full bg-slate-900/[0.05] dark:bg-white/[0.07] shrink-0">
            {(['all', 'open', 'urgent'] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setMdFilter(tab);
                }}
                aria-pressed={mdFilter === tab}
                className={`px-2 py-0.5 rounded-full text-[9.5px] font-semibold capitalize transition-colors cursor-pointer ${
                  mdFilter === tab
                    ? 'bg-white dark:bg-zinc-700 text-slate-900 dark:text-white shadow-2xs'
                    : 'text-slate-500 dark:text-zinc-400 hover:text-slate-800 dark:hover:text-zinc-200'
                }`}
              >
                {tab}
              </button>
            ))}
          </div>
        </div>

        <div className="flex-1 min-h-0 flex flex-col justify-center gap-1.5">
          {top2.length > 0
            ? top2.map((issue) => renderIssueRow(issue, true, false))
            : renderEmptyState(mdFilter === 'urgent' ? 'No urgent guest issues' : 'No open guest issues')}
        </div>
      </div>
    );
  }

  // ── SIZE: L (Detailed) ──
  if (size === 'lg') {
    const top4 = visibleIssues.slice(0, 4);
    return (
      <div className="relative z-10 h-full w-full flex flex-col justify-between min-w-0 gap-2.5">
        <div className="flex items-center justify-between gap-2 min-w-0 pr-5">
          <div className="flex items-center gap-2 min-w-0">
            <AlertCircle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
            <h4 className="text-[13px] font-semibold text-slate-900 dark:text-white truncate">
              Guest Issues
            </h4>
            <span className="text-[10.5px] font-semibold tabular-nums text-slate-500 dark:text-zinc-400 shrink-0">
              {counts.active} open · {counts.urgent} urgent · {counts.resolved} done
            </span>
          </div>
          {!isReadOnly && !isPreview && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                openIssuesDrawer({ weddingId, openCreateForm: true });
              }}
              className="h-7 px-2.5 rounded-lg bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 text-white text-[10.5px] font-semibold inline-flex items-center gap-1 shrink-0 cursor-pointer"
            >
              <Plus className="w-3 h-3" />
              <span>Log Issue</span>
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 shrink-0">
          {GUEST_ISSUE_CATEGORIES.slice(0, 6).map((cat) => {
            const count = counts.byCategory[cat.value] || 0;
            const widthPct = count > 0 ? Math.max(8, Math.round((count / maxCatCount) * 100)) : 0;
            return (
              <div key={cat.value} className="space-y-0.5 min-w-0">
                <div className="flex items-center justify-between gap-1 text-[9.5px]">
                  <span className="text-slate-500 dark:text-zinc-400 truncate">{cat.label}</span>
                  <span className="font-semibold tabular-nums text-slate-900 dark:text-white">{count}</span>
                </div>
                <div className="h-1 rounded-full bg-slate-200/80 dark:bg-white/[0.08] overflow-hidden">
                  <div
                    style={{ width: `${widthPct}%` }}
                    className={`h-full rounded-full ${count > 0 ? 'bg-amber-500 dark:bg-amber-400' : 'bg-transparent'}`}
                  />
                </div>
              </div>
            );
          })}
        </div>

        <div className="flex-1 min-h-0 flex flex-col gap-1.5 overflow-y-auto scrollbar-none">
          {top4.length > 0
            ? top4.map((issue) => renderIssueRow(issue, true, true))
            : renderEmptyState()}
        </div>
      </div>
    );
  }

  // ── SIZE: XL (Command View — 2-Column Split) ──
  return (
    <div className="relative z-10 h-full w-full grid grid-cols-1 @[580px]:grid-cols-12 gap-3.5 min-w-0 min-h-0">
      {/* Left: Status ring & clickable 6-category breakdown */}
      <div className="@[580px]:col-span-5 flex flex-col justify-between gap-2.5 min-w-0 @[580px]:border-r border-slate-200/70 dark:border-white/[0.08] @[580px]:pr-3.5">
        <div className="flex items-center justify-between gap-2 min-w-0">
          <div className="min-w-0">
            <h4 className="text-[13.5px] font-semibold text-slate-900 dark:text-white flex items-center gap-1.5 truncate">
              <AlertCircle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
              <span>Guest Issues</span>
            </h4>
            <p className="text-[10.5px] text-slate-500 dark:text-zinc-400 tabular-nums mt-0.5">
              {counts.open} open · {counts.inProgress} in progress · {counts.resolved} resolved
            </p>
          </div>
          <WeddingOccupancyRing
            pct={clampPct(counts.resolved, counts.total)}
            tone={counts.urgent > 0 ? 'rose' : 'emerald'}
            sizePx={46}
            label={`${clampPct(counts.resolved, counts.total)}% resolved`}
          />
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto scrollbar-none">
          {renderCategoryBars(true)}
        </div>

        {categoryFilter !== 'all' && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setCategoryFilter('all');
            }}
            className="text-[10.5px] font-semibold text-teal-700 dark:text-teal-300 hover:underline self-start cursor-pointer"
          >
            Clear category filter
          </button>
        )}
      </div>

      {/* Right: Filter pills + scrollable prioritized issue feed + Log Issue */}
      <div className="@[580px]:col-span-7 flex flex-col min-w-0 min-h-0 gap-2">
        <div className="flex flex-wrap items-center justify-between gap-2 shrink-0 pr-5">
          <div className="flex items-center gap-0.5 p-0.5 rounded-full bg-slate-900/[0.05] dark:bg-white/[0.07]">
            {(['all', 'open', 'urgent', 'resolved'] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setXlFilter(tab);
                }}
                aria-pressed={xlFilter === tab}
                className={`px-2.5 py-1 rounded-full text-[10.5px] font-semibold capitalize transition-colors cursor-pointer ${
                  xlFilter === tab
                    ? 'bg-white dark:bg-zinc-700 text-slate-900 dark:text-white shadow-2xs'
                    : 'text-slate-500 dark:text-zinc-400 hover:text-slate-800 dark:hover:text-zinc-200'
                }`}
              >
                {tab}
              </button>
            ))}
          </div>
          {!isReadOnly && !isPreview && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                openIssuesDrawer({ weddingId, openCreateForm: true });
              }}
              className="h-7 px-3 rounded-lg bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 text-white text-[11px] font-semibold inline-flex items-center gap-1 shrink-0 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Log Issue</span>
            </button>
          )}
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto space-y-1.5 pr-0.5 [scrollbar-width:thin]">
          {visibleIssues.length > 0
            ? visibleIssues.map((issue) => renderIssueRow(issue, false, true))
            : renderEmptyState(
                xlFilter === 'resolved'
                  ? 'No resolved issues yet'
                  : xlFilter === 'urgent'
                  ? 'No urgent guest issues'
                  : 'No open guest issues'
              )}
        </div>
      </div>
    </div>
  );
};
