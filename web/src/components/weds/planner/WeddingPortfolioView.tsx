'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  CalendarDays,
  Check,
  CreditCard,
  ExternalLink,
  LayoutGrid,
  List,
  ListChecks,
  MapPin,
  Minus,
  Plus,
  RefreshCw,
  Sparkles,
  X,
} from 'lucide-react';
import { weddingApiFetch } from '@/weds/lib/apiClient';
import { buildWeddingHref } from '@/weds/lib/routing';
import {
  COMMUNITY_TONE_RECOMMENDATIONS,
  VENUE_SETTING_OPTIONS,
  WEDDING_THEME_CATALOG,
  WeddingVenueSetting,
} from '@/weds/lib/themeEngine';
import { SalonKpiCard, SalonKpiStrip } from '@/components/salon/shared/SalonKpiStrip';
import { MicroGradientRing, MicroProportionalTrack } from '@/components/widgets/SalonBentoCharts';
import {
  paginateSalonItems,
  SalonListPagination,
  SalonToolbarBar,
  SalonToolbarOverflowMenu,
  SalonToolbarPrimaryButton,
  SalonToolbarSearch,
  useSalonDynamicPageSize,
} from '@/components/salon/shared/SalonToolbarPrimitives';
import { SalonSegmentedControl } from '@/components/salon/shared/SalonSegmentedControl';
import { SalonSplitInspector } from '@/components/salon/shared/SalonSplitInspector';
import { SalonSelect } from '@/components/salon/shared/SalonSelect';
import { SalonDatePicker } from '@/components/salon/shared/SalonDatePicker';

interface WeddingPortfolioViewProps {
  agency: any;
  isDevMode?: boolean;
  weddings: any[];
  activeWeddingId: string | null;
  demoVisibility: any;
  tonePacks: any[];
  host: string;
  showKpiWidgets: boolean;
  onSelectWedding: (weddingId: string) => void;
  onRefresh: () => Promise<void> | void;
  onNavigateSubTab: (subTab: string) => void;
}

const PLAN_LABELS: Record<string, string> = {
  free_sandbox: 'Free Sandbox',
  single_event: '1-Event Plan',
  season_pack: 'Season Pack',
  pro_agency: 'Agency Pro',
  custom_plan: 'Custom Plan',
};

export function WeddingPortfolioView({
  agency,
  isDevMode = false,
  weddings,
  activeWeddingId,
  demoVisibility,
  tonePacks,
  host,
  showKpiWidgets,
  onSelectWedding,
  onRefresh,
  onNavigateSubTab,
}: WeddingPortfolioViewProps) {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'live' | 'demo'>('all');
  const [viewMode, setViewMode] = useState<'table' | 'grid'>('grid');
  const [currentPage, setCurrentPage] = useState(1);
  const [rightDrawer, setRightDrawer] = useState<'create' | 'plan' | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  // Create Wedding drawer fields
  const [partner1, setPartner1] = useState('');
  const [partner2, setPartner2] = useState('');
  const [subdomainSlug, setSubdomainSlug] = useState('');
  const [venueCity, setVenueCity] = useState('Udaipur');
  const [venueSetting, setVenueSetting] = useState<WeddingVenueSetting>('palace_fort');
  const [tonePackKey, setTonePackKey] = useState('pack_marwari_roman');
  const [themePresetKey, setThemePresetKey] = useState('royal_rajasthani');
  const [sacredCrest, setSacredCrest] = useState('|| Shree Ganeshay Namah ||');
  const [createAsDevDemo, setCreateAsDevDemo] = useState(false);

  // Plan & Customized Events Builder state
  const [customEventsCount, setCustomEventsCount] = useState<number>(3);
  const [customGuestCap, setCustomGuestCap] = useState<number>(500);
  const [startDate, setStartDate] = useState(() =>
    new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10)
  );
  const [endDate, setEndDate] = useState(() =>
    new Date(Date.now() + 16 * 86400000).toISOString().slice(0, 10)
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return weddings.filter((w) => {
      if (statusFilter === 'demo' && !w.isDemo) return false;
      if (statusFilter === 'live' && w.isDemo) return false;
      if (!q) return true;
      return (
        String(w.title || '').toLowerCase().includes(q) ||
        String(w.subdomainSlug || '').toLowerCase().includes(q) ||
        String(w.venueCity || '').toLowerCase().includes(q)
      );
    });
  }, [weddings, search, statusFilter]);

  const ent = agency?.entitlements || {};
  const credits = ent.eventCreditsRemaining ?? 0;
  const planType = ent.planType || 'free_sandbox';
  const planLabel = PLAN_LABELS[planType] || 'Custom Plan';
  const maxGuests = ent.maxGuestsPerWedding || 250;
  const realCount = weddings.filter((w) => !w.isDemo).length;
  const demoWedding = weddings.find((w) => w.isDemo);

  useEffect(() => {
    setCurrentPage(1);
  }, [search, statusFilter]);

  const pageSize = useSalonDynamicPageSize({
    viewMode,
    isFilterRailDocked: false,
    isRightInspectorOpen: rightDrawer !== null,
    hasKpiRow: showKpiWidgets,
    tableRowHeight: 60,
    gridCardHeight: 225,
    maxGridCols: 3,
  });

  const { pagedItems: pagedWeddings, safePage } = useMemo(
    () => paginateSalonItems(filtered, currentPage, pageSize),
    [filtered, currentPage, pageSize]
  );

  const handlePlanUpdate = async (payload: {
    action: 'select_plan' | 'add_custom_events' | 'dev_topup';
    planType?: string;
    customEventsCount?: number;
    maxGuestsPerWedding?: number;
  }, successLabel: string) => {
    setBusy(true);
    setNotice(null);
    try {
      await weddingApiFetch('/planner/agency/plan', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      setNotice(successLabel);
      await onRefresh();
    } catch (err: any) {
      setNotice(err?.message || 'Unable to update wedding plan');
    } finally {
      setBusy(false);
    }
  };

  const handleResetDemo = async () => {
    setBusy(true);
    setNotice(null);
    try {
      const res = await weddingApiFetch('/planner/demo/reset', { method: 'POST' });
      setNotice('Demo wedding reset with 40 households, 5 ceremonies, and 15 rooms');
      await onRefresh();
      if (res?.wedding?._id) onSelectWedding(String(res.wedding._id));
    } catch (err: any) {
      setNotice(err?.message || 'Unable to reset demo wedding');
    } finally {
      setBusy(false);
    }
  };

  const handleCreateWedding = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setNotice(null);
    try {
      const res = await weddingApiFetch('/planner/weddings', {
        method: 'POST',
        body: JSON.stringify({
          partner1: partner1.trim(),
          partner2: partner2.trim(),
          title: `${partner1.trim()} & ${partner2.trim()} Wedding`,
          subdomainSlug: subdomainSlug.trim().toLowerCase(),
          startDate,
          endDate,
          venueCity: venueCity.trim(),
          venueSetting,
          tonePackKey,
          themePresetKey,
          sacredCrest,
          isDemo: isDevMode && createAsDevDemo,
        }),
      });
      setRightDrawer(null);
      setPartner1('');
      setPartner2('');
      setSubdomainSlug('');
      setCreateAsDevDemo(false);
      setNotice(`Created "${res.wedding?.title}" — switched active workspace`);
      await onRefresh();
      if (res?.wedding?._id) onSelectWedding(String(res.wedding._id));
    } catch (err: any) {
      setNotice(err?.message || 'Unable to create wedding');
    } finally {
      setBusy(false);
    }
  };

  const hasCreationCapacity =
    (isDevMode && createAsDevDemo) ||
    planType === 'pro_agency' ||
    credits > 0;

  return (
    <div className="flex-1 min-h-0 flex flex-col">
      <SalonKpiStrip visible={showKpiWidgets} columns={4}>
        <SalonKpiCard
          label="Wedding Credits"
          value={credits}
          subtext={`${planLabel} · Up to ${maxGuests.toLocaleString('en-IN')} guests (Manage)`}
          tone={credits > 0 ? 'teal' : 'amber'}
          onClick={() => setRightDrawer('plan')}
          microVisual={
            <MicroGradientRing
              pct={credits > 0 ? Math.min(100, credits * 10) : 8}
              tone={credits > 0 ? 'teal' : 'amber'}
              sizePx={36}
            />
          }
        />
        <SalonKpiCard
          label="Client Weddings"
          value={realCount}
          subtext={`${weddings.length} total workspaces`}
          tone="blue"
          bottomVisual={
            <MicroProportionalTrack
              segments={[
                { label: 'Client', pct: realCount || 0, tone: 'blue' },
                { label: 'Demo', pct: Math.max(1, weddings.length - realCount), tone: 'amber' },
              ]}
            />
          }
        />
        <SalonKpiCard
          label="Demo Sandbox"
          value={demoVisibility?.demoVisible ? 'Ready' : 'Auto-Hidden'}
          subtext={
            demoVisibility?.demoVisible
              ? '40 households · Udaipur sandbox'
              : 'Hidden while live wedding runs'
          }
          tone="amber"
        />
        <SalonKpiCard
          label="Stationery Library"
          value="9 Themes"
          subtext={demoWedding ? 'Dynamic plugins + custom overrides' : 'Ready to configure'}
          tone="purple"
          onClick={() => onNavigateSubTab('theme_design')}
        />
      </SalonKpiStrip>

      <div className="flex-1 min-h-0 flex items-stretch overflow-hidden">
        <div className="flex-1 min-w-0 min-h-0 flex flex-col gap-3 overflow-hidden">
          <SalonToolbarBar workspaceId="wedding-os-workspace">
            <div className="flex items-center gap-2 min-w-0">
              <SalonSegmentedControl
                layoutId="wedding-portfolio-filter"
                ariaLabel="Filter weddings"
                equalWidth={false}
                value={statusFilter}
                onChange={(v) => setStatusFilter(v as 'all' | 'live' | 'demo')}
                options={[
                  { value: 'all', label: 'All Weddings' },
                  { value: 'live', label: 'Client' },
                  { value: 'demo', label: 'Demo' },
                ]}
              />
            </div>
            <div className="flex items-center gap-1.5 min-w-0 shrink-0">
              <SalonToolbarSearch
                value={search}
                onChange={setSearch}
                placeholder="Search couple, city, slug"
              />
              <SalonListPagination
                totalItems={filtered.length}
                currentPage={safePage}
                pageSize={pageSize}
                onPageChange={setCurrentPage}
              />
              <SalonToolbarOverflowMenu
                viewToggle={{
                  layoutId: 'wedding-portfolio-view',
                  ariaLabel: 'Weddings layout',
                  value: viewMode,
                  onChange: (next) => setViewMode(next as 'table' | 'grid'),
                  options: [
                    { value: 'table', label: 'Table View', icon: <List className="w-3.5 h-3.5 shrink-0" /> },
                    { value: 'grid', label: 'Card Grid', icon: <LayoutGrid className="w-3.5 h-3.5 shrink-0" /> },
                  ],
                }}
                items={[
                  {
                    id: 'manage-plan-credits',
                    label: 'Plan & Custom Credits',
                    title: 'Select plan or add custom wedding credits',
                    icon: <CreditCard className="w-3.5 h-3.5 shrink-0" />,
                    isActive: rightDrawer === 'plan',
                    onClick: () => setRightDrawer(rightDrawer === 'plan' ? null : 'plan'),
                  },
                  ...(demoVisibility?.demoVisible
                    ? [
                        {
                          id: 'reset-demo-wedding',
                          label: 'Reset Demo Wedding',
                          title: 'Restore 40-household Udaipur Demo Sandbox',
                          icon: <RefreshCw className={`w-3.5 h-3.5 ${busy ? 'animate-spin' : ''}`} />,
                          disabled: busy,
                          onClick: handleResetDemo,
                        },
                      ]
                    : []),
                ]}
              />
              <button
                type="button"
                onClick={() => setRightDrawer(rightDrawer === 'plan' ? null : 'plan')}
                className="h-8 px-2.5 rounded-xl salon-tahoe-control-pill text-xs font-semibold text-slate-700 dark:text-zinc-200 inline-flex items-center gap-1.5 cursor-pointer shrink-0 tabular-nums"
              >
                <CreditCard className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                <span className="hidden @[720px]:inline">
                  {credits} {credits === 1 ? 'Credit' : 'Credits'}
                </span>
              </button>
              {rightDrawer !== 'create' && (
                <SalonToolbarPrimaryButton
                  label="New Wedding"
                  icon={<Plus className="w-3.5 h-3.5" />}
                  onClick={() => setRightDrawer('create')}
                />
              )}
            </div>
          </SalonToolbarBar>

          {notice && (
            <div className="rounded-xl bg-amber-50/90 dark:bg-amber-950/35 border border-amber-200/80 dark:border-amber-500/25 px-3.5 py-2 text-xs font-medium text-amber-950 dark:text-amber-200 flex items-center justify-between gap-2 shrink-0">
              <span>{notice}</span>
              <button type="button" onClick={() => setNotice(null)} className="cursor-pointer">
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {viewMode === 'table' ? (
            <div className="flex-1 min-h-0 salon-tahoe-table-shell overflow-auto scrollbar-none">
              <table data-tahoe-grid-table="true" className="w-full text-xs border-collapse">
                <thead className="sticky top-0 z-10">
                  <tr>
                    <th className="py-2.5 px-3 text-center align-middle whitespace-nowrap text-[11px] font-semibold">
                      Couple &amp; Slug
                    </th>
                    <th className="hidden @[700px]:table-cell py-2.5 px-3 text-center align-middle whitespace-nowrap text-[11px] font-semibold">
                      City &amp; Dates
                    </th>
                    <th className="py-2.5 px-3 text-center align-middle whitespace-nowrap text-[11px] font-semibold">
                      Status
                    </th>
                    <th className="py-2.5 px-3 text-center align-middle whitespace-nowrap text-[11px] font-semibold">
                      Action
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {pagedWeddings.map((w) => {
                    const isSelected = String(w._id) === activeWeddingId;
                    return (
                      <tr
                        key={String(w._id)}
                        onClick={() => {
                          onSelectWedding(String(w._id));
                          onNavigateSubTab('dashboard');
                        }}
                        className={`cursor-pointer transition ${
                          isSelected
                            ? 'bg-teal-50/60 dark:bg-teal-500/10'
                            : 'hover:bg-slate-50/80 dark:hover:bg-white/[0.03]'
                        }`}
                      >
                        <td className="py-2.5 px-3 align-middle text-left">
                          <p className="font-semibold text-slate-900 dark:text-white whitespace-normal break-words">
                            {w.coupleNames?.partner1} &amp; {w.coupleNames?.partner2}
                          </p>
                          <p className="text-[11px] font-mono text-slate-500 dark:text-zinc-400">
                            weds.tharo.tech/{w.subdomainSlug}
                          </p>
                          <div className="@[700px]:hidden text-[11px] text-slate-500 dark:text-zinc-400 mt-0.5 tabular-nums">
                            {w.venueCity} ·{' '}
                            {new Date(w.startDate).toLocaleDateString('en-IN', {
                              day: 'numeric',
                              month: 'short',
                              year: 'numeric',
                            })}
                          </div>
                        </td>
                        <td className="hidden @[700px]:table-cell py-2.5 px-3 align-middle text-center tabular-nums text-slate-700 dark:text-zinc-300">
                          {w.venueCity} ·{' '}
                          {new Date(w.startDate).toLocaleDateString('en-IN', {
                            day: 'numeric',
                            month: 'short',
                            year: 'numeric',
                          })}
                        </td>
                        <td className="py-2.5 px-3 align-middle text-center">
                          <span className="text-xs font-semibold capitalize text-teal-700 dark:text-teal-300">
                            {w.isDemo ? 'Demo Sandbox' : w.status}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 align-middle text-center">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onSelectWedding(String(w._id));
                              onNavigateSubTab('dashboard');
                            }}
                            aria-label={`Open ${w.title}`}
                            data-tahoe-tooltip="Open Wedding Cockpit"
                            className="relative w-7 h-7 rounded-lg border border-slate-200/80 dark:border-white/10 bg-white dark:bg-white/[0.05] hover:bg-slate-50 dark:hover:bg-white/10 inline-flex items-center justify-center text-slate-600 dark:text-zinc-300 cursor-pointer"
                          >
                            <ListChecks className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="flex-1 min-h-0 overflow-y-auto scrollbar-none pb-2">
              <div className="grid grid-cols-1 @[580px]:grid-cols-2 @[980px]:grid-cols-3 gap-3">
                {pagedWeddings.map((w) => {
                  const isSelected = String(w._id) === activeWeddingId;
                  return (
                    <article
                      key={String(w._id)}
                      className={`h-full rounded-2xl salon-tahoe-grid-card p-4 flex flex-col justify-between gap-3.5 ${
                        isSelected
                          ? 'ring-1 ring-[#0f766e]/45 dark:ring-teal-400/45'
                          : ''
                      }`}
                    >
                      <div className="space-y-2">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <h3 className="text-sm font-semibold text-slate-950 dark:text-white leading-snug whitespace-normal break-words">
                              {w.coupleNames?.partner1} &amp; {w.coupleNames?.partner2}
                            </h3>
                            <p className="text-[11px] font-mono text-slate-500 dark:text-zinc-400 mt-0.5 break-all">
                              weds.tharo.tech/{w.subdomainSlug}
                            </p>
                          </div>
                          <span className="shrink-0 text-[11px] font-semibold text-teal-700 dark:text-teal-300 capitalize">
                            {w.isDemo ? 'Demo' : w.status}
                          </span>
                        </div>

                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600 dark:text-zinc-400">
                          <span className="inline-flex items-center gap-1">
                            <MapPin className="w-3.5 h-3.5 opacity-70" />
                            {w.venueCity}
                          </span>
                          <span className="inline-flex items-center gap-1 tabular-nums">
                            <CalendarDays className="w-3.5 h-3.5 opacity-70" />
                            {new Date(w.startDate).toLocaleDateString('en-IN', {
                              day: 'numeric',
                              month: 'short',
                              year: 'numeric',
                            })}
                          </span>
                        </div>
                      </div>

                      <div className="mt-auto pt-2.5 border-t border-slate-200/70 dark:border-white/[0.07] space-y-2">
                        <button
                          type="button"
                          onClick={() => {
                            onSelectWedding(String(w._id));
                            onNavigateSubTab('dashboard');
                          }}
                          className={`w-full h-8 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition cursor-pointer ${
                            isSelected
                              ? 'bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 text-white'
                              : 'salon-tahoe-control-pill text-slate-800 dark:text-zinc-100'
                          }`}
                        >
                          {isSelected && <Check className="w-3.5 h-3.5" />}
                          <span>{isSelected ? 'Active Workspace' : 'Open Workspace'}</span>
                        </button>

                        <div className="grid grid-cols-2 gap-1.5">
                          <a
                            href={buildWeddingHref(host, w.subdomainSlug)}
                            target="_blank"
                            rel="noreferrer"
                            className="h-8 rounded-xl border border-slate-200/80 dark:border-white/10 bg-slate-50/80 dark:bg-white/[0.04] hover:bg-slate-100 dark:hover:bg-white/[0.08] text-[11px] font-semibold text-slate-700 dark:text-zinc-200 inline-flex items-center justify-center gap-1"
                          >
                            <span>Guest Invite</span>
                            <ExternalLink className="w-3 h-3 opacity-70" />
                          </a>
                          <a
                            href={buildWeddingHref(host, w.subdomainSlug, 'host')}
                            target="_blank"
                            rel="noreferrer"
                            className="h-8 rounded-xl border border-slate-200/80 dark:border-white/10 bg-slate-50/80 dark:bg-white/[0.04] hover:bg-slate-100 dark:hover:bg-white/[0.08] text-[11px] font-semibold text-slate-700 dark:text-zinc-200 inline-flex items-center justify-center gap-1"
                          >
                            <span>Host View</span>
                            <ExternalLink className="w-3 h-3 opacity-70" />
                          </a>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Non-Blocking Tahoe Right Split Inspector: Create New Wedding OR Plan & Custom Credits */}
        <SalonSplitInspector
          isOpen={rightDrawer !== null}
          panelKey={rightDrawer === 'plan' ? 'wedding-plan-credits' : 'wedding-create'}
          onClose={() => setRightDrawer(null)}
          surface="slate"
          size="standard"
          workspaceId="wedding-os-workspace"
          ariaLabel={rightDrawer === 'plan' ? 'Plan and event credits' : 'Create New Wedding'}
        >
          {rightDrawer === 'plan' ? (
            <div className="flex flex-col flex-1 min-h-0 p-4 gap-3.5 overflow-y-auto scrollbar-none">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="text-sm font-semibold text-slate-950 dark:text-white">
                    Plan &amp; Wedding Credits
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-zinc-400 tabular-nums">
                    Active: {planLabel} · {credits} {credits === 1 ? 'credit' : 'credits'} remaining · Max {maxGuests.toLocaleString('en-IN')} guests
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setRightDrawer(null)}
                  aria-label="Close"
                  className="w-7 h-7 rounded-lg hover:bg-slate-900/5 dark:hover:bg-white/10 flex items-center justify-center text-slate-500 dark:text-zinc-400 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {isDevMode && (
                <div className="rounded-xl bg-white/85 dark:bg-white/[0.06] border border-teal-500/25 p-3 space-y-2">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-teal-800 dark:text-teal-300">
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>Development Mode Credit Controls</span>
                  </div>
                  <p className="text-[11px] text-slate-600 dark:text-zinc-300">
                    Grant unlimited dev credits for testing, or switch to exact 1-Event Plan to verify production billing behavior.
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        handlePlanUpdate(
                          { action: 'dev_topup' },
                          'Granted Dev Studio +10 event credits (Pro Agency capacity)'
                        )
                      }
                      className="h-7 px-2.5 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-[11px] font-semibold cursor-pointer"
                    >
                      Grant +10 Dev Credits
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        handlePlanUpdate(
                          { action: 'select_plan', planType: 'single_event', customEventsCount: 1 },
                          'Set to 1-Event Plan with 1 Wedding Credit (test mode)'
                        )
                      }
                      className="h-7 px-2.5 rounded-lg salon-tahoe-control-pill text-[11px] font-semibold text-slate-700 dark:text-zinc-200 cursor-pointer"
                    >
                      Test 1-Event (1 Credit)
                    </button>
                  </div>
                </div>
              )}

              {/* Standard SaaS Event Plans */}
              <div className="space-y-2">
                <p className="text-[11.5px] font-semibold text-slate-700 dark:text-zinc-300">
                  Choose or Upgrade Plan
                </p>
                <div className="space-y-2">
                  {[
                    {
                      key: 'single_event',
                      name: '1-Event Plan',
                      credits: '+1 Wedding Credit',
                      meta: 'Up to 350 guests · Single celebration',
                    },
                    {
                      key: 'season_pack',
                      name: 'Season Pack (5 Events)',
                      credits: '+5 Wedding Credits',
                      meta: 'Up to 600 guests · Multi-wedding bundle',
                    },
                    {
                      key: 'pro_agency',
                      name: 'Agency Pro Studio',
                      credits: '+15 Wedding Credits',
                      meta: 'Up to 2,500 guests · Full concurrency',
                    },
                  ].map((p) => (
                    <div
                      key={p.key}
                      className={`rounded-xl bg-white/82 dark:bg-white/[0.05] border p-3 flex items-center justify-between gap-2 ${
                        planType === p.key
                          ? 'border-teal-600/60 dark:border-teal-400/50'
                          : 'border-slate-200/85 dark:border-white/10'
                      }`}
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-slate-900 dark:text-white">{p.name}</p>
                        <p className="text-[11px] text-slate-500 dark:text-zinc-400">{p.credits} · {p.meta}</p>
                      </div>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() =>
                          handlePlanUpdate(
                            { action: 'select_plan', planType: p.key },
                            `Activated ${p.name} (${p.credits})`
                          )
                        }
                        className="h-7 px-2.5 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-[11px] font-semibold shrink-0 cursor-pointer"
                      >
                        Add Plan
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              {/* Customized Extra Events Top-Up */}
              <div className="rounded-xl bg-white/82 dark:bg-white/[0.05] border border-slate-200/85 dark:border-white/10 p-3 space-y-2.5">
                <div>
                  <p className="text-xs font-semibold text-slate-900 dark:text-white">
                    Customized Event Top-Up
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                    Need to increase wedding capacity? Add any exact number of events to your balance
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setCustomEventsCount((v) => Math.max(1, v - 1))}
                    aria-label="Decrease custom events"
                    className="w-8 h-8 rounded-lg salon-tahoe-control-pill flex items-center justify-center cursor-pointer"
                  >
                    <Minus className="w-3.5 h-3.5" />
                  </button>
                  <input
                    type="number"
                    min={1}
                    max={100}
                    value={customEventsCount}
                    onChange={(e) =>
                      setCustomEventsCount(Math.min(100, Math.max(1, Number(e.target.value) || 1)))
                    }
                    className="w-20 h-8 text-center rounded-lg bg-white dark:bg-white/[0.08] border border-slate-200/85 dark:border-white/15 text-xs font-semibold tabular-nums text-slate-900 dark:text-white"
                  />
                  <button
                    type="button"
                    onClick={() => setCustomEventsCount((v) => Math.min(100, v + 1))}
                    aria-label="Increase custom events"
                    className="w-8 h-8 rounded-lg salon-tahoe-control-pill flex items-center justify-center cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                  <div className="flex items-center gap-1 ml-auto">
                    {[1, 3, 5, 10].map((presetQty) => (
                      <button
                        key={presetQty}
                        type="button"
                        onClick={() => setCustomEventsCount(presetQty)}
                        className={`px-2 py-1 rounded-md text-[11px] font-semibold tabular-nums cursor-pointer ${
                          customEventsCount === presetQty
                            ? 'bg-teal-700 text-white'
                            : 'bg-slate-100 dark:bg-white/[0.08] text-slate-700 dark:text-zinc-200'
                        }`}
                      >
                        +{presetQty}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">
                    Guest Capacity Tier
                  </span>
                  <SalonSelect
                    value={String(customGuestCap)}
                    onChange={(e) => setCustomGuestCap(Number(e.target.value))}
                    className="h-8 w-36 rounded-lg bg-white dark:bg-white/[0.08] border border-slate-200/85 dark:border-white/15 px-2 text-xs tabular-nums"
                  >
                    <option value="250">250 Guests</option>
                    <option value="500">500 Guests</option>
                    <option value="1000">1,000 Guests</option>
                    <option value="2500">2,500 Guests</option>
                  </SalonSelect>
                </div>

                <button
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    handlePlanUpdate(
                      {
                        action: 'add_custom_events',
                        customEventsCount,
                        maxGuestsPerWedding: customGuestCap,
                      },
                      `Added +${customEventsCount} custom wedding ${customEventsCount === 1 ? 'credit' : 'credits'} (${customGuestCap} guest cap)`
                    )
                  }
                  className="w-full h-9 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold cursor-pointer tabular-nums"
                >
                  Add +{customEventsCount} Custom {customEventsCount === 1 ? 'Event' : 'Events'}
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleCreateWedding} className="flex flex-col flex-1 min-h-0">
              <div className="px-4 pt-4 pb-3 flex items-center justify-between shrink-0">
                <div>
                  <h3 className="text-sm font-semibold text-slate-950 dark:text-white">Create New Wedding</h3>
                  <p className="text-[11px] text-slate-500 dark:text-zinc-400 tabular-nums">
                    {createAsDevDemo && isDevMode
                      ? 'Dev Demo Sandbox (0 credits used)'
                      : `${credits} ${credits === 1 ? 'wedding credit' : 'wedding credits'} remaining (${planLabel})`}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setRightDrawer(null)}
                  aria-label="Close"
                  className="w-7 h-7 rounded-lg hover:bg-slate-900/5 dark:hover:bg-white/10 flex items-center justify-center text-slate-500 dark:text-zinc-400 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto px-4 pb-4 space-y-3 scrollbar-none">
                {!hasCreationCapacity && (
                  <div className="rounded-xl bg-amber-50/90 dark:bg-amber-950/35 border border-amber-200/80 dark:border-amber-500/25 p-3 space-y-2 text-xs text-amber-950 dark:text-amber-200">
                    <p className="font-semibold">No wedding credits remaining on {planLabel}</p>
                    <p className="text-[11px] opacity-90">
                      Choose a plan, add custom event credits, or use a free dev demo sandbox to continue.
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      <button
                        type="button"
                        onClick={() => setRightDrawer('plan')}
                        className="h-7 px-2.5 rounded-lg bg-teal-700 text-white text-[11px] font-semibold cursor-pointer"
                      >
                        Add Plan / Custom Events
                      </button>
                      {isDevMode && (
                        <button
                          type="button"
                          onClick={() =>
                            handlePlanUpdate(
                              { action: 'dev_topup' },
                              'Granted +10 Dev Credits'
                            )
                          }
                          className="h-7 px-2.5 rounded-lg bg-white dark:bg-white/10 border border-amber-300/70 text-[11px] font-semibold cursor-pointer"
                        >
                          Grant +10 Dev Credits
                        </button>
                      )}
                    </div>
                  </div>
                )}

                {isDevMode && (
                  <label className="rounded-xl bg-white/82 dark:bg-white/[0.06] border border-slate-200/85 dark:border-white/10 px-3 py-2 flex items-center gap-2 text-xs text-slate-700 dark:text-zinc-200 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={createAsDevDemo}
                      onChange={(e) => setCreateAsDevDemo(e.target.checked)}
                    />
                    <span>Create as Unlimited Dev Demo Wedding (0 credits)</span>
                  </label>
                )}
              <div className="grid grid-cols-2 gap-2.5">
                <label className="flex flex-col gap-1">
                  <span className="text-[11.5px] font-semibold text-slate-700 dark:text-zinc-300">Partner 1</span>
                  <input
                    type="text"
                    required
                    value={partner1}
                    onChange={(e) => setPartner1(e.target.value)}
                    placeholder="Priya"
                    className="h-9 rounded-xl bg-white/85 dark:bg-white/[0.06] border border-slate-200/90 dark:border-white/10 px-3 text-xs text-slate-900 dark:text-white focus:outline-none"
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="text-[11.5px] font-semibold text-slate-700 dark:text-zinc-300">Partner 2</span>
                  <input
                    type="text"
                    required
                    value={partner2}
                    onChange={(e) => setPartner2(e.target.value)}
                    placeholder="Pravin"
                    className="h-9 rounded-xl bg-white/85 dark:bg-white/[0.06] border border-slate-200/90 dark:border-white/10 px-3 text-xs text-slate-900 dark:text-white focus:outline-none"
                  />
                </label>
              </div>

              <label className="flex flex-col gap-1">
                <span className="text-[11.5px] font-semibold text-slate-700 dark:text-zinc-300">Wedding Link Slug</span>
                <input
                  type="text"
                  required
                  value={subdomainSlug}
                  onChange={(e) => setSubdomainSlug(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ''))}
                  placeholder="priyawedspravin"
                  className="h-9 rounded-xl bg-white/85 dark:bg-white/[0.06] border border-slate-200/90 dark:border-white/10 px-3 text-xs font-mono text-slate-900 dark:text-white focus:outline-none"
                />
              </label>

              <div className="grid grid-cols-2 gap-2.5">
                <label className="flex flex-col gap-1">
                  <span className="text-[11.5px] font-semibold text-slate-700 dark:text-zinc-300">Start Date</span>
                  <SalonDatePicker
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                    className="h-9 w-full rounded-xl bg-white/85 dark:bg-white/[0.06] border border-slate-200/90 dark:border-white/10 px-3 text-xs text-slate-900 dark:text-white"
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="text-[11.5px] font-semibold text-slate-700 dark:text-zinc-300">End Date</span>
                  <SalonDatePicker
                    value={endDate}
                    onChange={(e) => setEndDate(e.target.value)}
                    className="h-9 w-full rounded-xl bg-white/85 dark:bg-white/[0.06] border border-slate-200/90 dark:border-white/10 px-3 text-xs text-slate-900 dark:text-white"
                  />
                </label>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <label className="flex flex-col gap-1">
                  <span className="text-[11.5px] font-semibold text-slate-700 dark:text-zinc-300">Destination City</span>
                  <input
                    type="text"
                    required
                    value={venueCity}
                    onChange={(e) => setVenueCity(e.target.value)}
                    className="h-9 rounded-xl bg-white/85 dark:bg-white/[0.06] border border-slate-200/90 dark:border-white/10 px-3 text-xs text-slate-900 dark:text-white focus:outline-none"
                  />
                </label>
                <div className="flex flex-col gap-1">
                  <span className="text-[11.5px] font-semibold text-slate-700 dark:text-zinc-300">Venue Setting</span>
                  <SalonSelect
                    value={venueSetting}
                    onChange={(e) => setVenueSetting(e.target.value as WeddingVenueSetting)}
                    className="h-9 w-full rounded-xl bg-white/85 dark:bg-white/[0.06] border border-slate-200/90 dark:border-white/10 px-2.5 text-xs"
                  >
                    {VENUE_SETTING_OPTIONS.map((o) => (
                      <option key={o.key} value={o.key}>
                        {o.label}
                      </option>
                    ))}
                  </SalonSelect>
                </div>
              </div>

              <div className="flex flex-col gap-1">
                <span className="text-[11.5px] font-semibold text-slate-700 dark:text-zinc-300">
                  Community / Tradition Preset
                </span>
                <SalonSelect
                  value={tonePackKey}
                  onChange={(e) => {
                    const val = e.target.value;
                    setTonePackKey(val);
                    const rec = COMMUNITY_TONE_RECOMMENDATIONS[val];
                    if (rec) {
                      setThemePresetKey(rec.themeKey);
                      setSacredCrest(rec.sacredCrest);
                    }
                  }}
                  className="h-9 w-full rounded-xl bg-white/85 dark:bg-white/[0.06] border border-slate-200/90 dark:border-white/10 px-2.5 text-xs"
                >
                  {(tonePacks.length > 0
                    ? tonePacks
                    : Object.keys(COMMUNITY_TONE_RECOMMENDATIONS).map((k) => ({ packKey: k, name: k }))
                  ).map((p: any) => (
                    <option key={p.packKey} value={p.packKey}>
                      {p.name}
                    </option>
                  ))}
                </SalonSelect>
              </div>

              <div className="flex flex-col gap-1">
                <span className="text-[11.5px] font-semibold text-slate-700 dark:text-zinc-300">
                  Initial Shaadi Theme
                </span>
                <SalonSelect
                  value={themePresetKey}
                  onChange={(e) => setThemePresetKey(e.target.value)}
                  className="h-9 w-full rounded-xl bg-white/85 dark:bg-white/[0.06] border border-slate-200/90 dark:border-white/10 px-2.5 text-xs"
                >
                  {WEDDING_THEME_CATALOG.map((t) => (
                    <option key={t.key} value={t.key}>
                      {t.name} ({t.tradition})
                    </option>
                  ))}
                </SalonSelect>
              </div>

              <label className="flex flex-col gap-1">
                <span className="text-[11.5px] font-semibold text-slate-700 dark:text-zinc-300">Sacred Crest Header</span>
                <input
                  type="text"
                  value={sacredCrest}
                  onChange={(e) => setSacredCrest(e.target.value)}
                  className="h-9 rounded-xl bg-white/85 dark:bg-white/[0.06] border border-slate-200/90 dark:border-white/10 px-3 text-xs text-slate-900 dark:text-white focus:outline-none"
                />
              </label>
            </div>

            <div className="px-4 py-3 flex items-center justify-end gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setRightDrawer(null)}
                className="h-9 px-3.5 rounded-xl bg-white/80 dark:bg-white/10 text-xs font-semibold text-slate-700 dark:text-zinc-200 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busy || !hasCreationCapacity}
                className="h-9 px-4 rounded-xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-700 text-white text-xs font-semibold disabled:opacity-60 cursor-pointer transition"
              >
                {busy ? 'Creating' : 'Create Wedding'}
              </button>
            </div>
          </form>
          )}
        </SalonSplitInspector>
      </div>
    </div>
  );
}
