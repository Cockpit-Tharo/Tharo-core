'use client';

import './WeddingPlannerDarkSurfaces.css';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  BedDouble,
  CalendarDays,
  Clock,
  HeartHandshake,
  History,
  MailCheck,
  PanelLeftClose,
  PlaneLanding,
  Play,
  Plus,
  RefreshCw,
  Send,
  ShieldCheck,
  Sparkles,
  Workflow,
  X,
} from 'lucide-react';
import { weddingApiFetch } from '@/weds/lib/apiClient';
import { TahoeDelegatedTooltips } from '@/components/shared/TahoeHoverPill';
import { SalonNoticeToast } from '@/components/salon/shared/SalonConfirmPopover';
import { SalonKpiCard, SalonKpiStrip } from '@/components/salon/shared/SalonKpiStrip';
import { SalonSegmentedControl } from '@/components/salon/shared/SalonSegmentedControl';
import { SalonViewActionButton } from '@/components/salon/shared/SalonInspectorPrimitives';
import {
  SalonAdaptiveFilterDrawer,
  SalonEmptyState,
  SalonFilterDisclosureSection,
  SalonFiltersToggleButton,
  SalonToolbarBar,
  SalonToolbarIconButton,
  SalonToolbarPrimaryButton,
  SalonToolbarSearch,
  useSalonFilterController,
} from '@/components/salon/shared/SalonToolbarPrimitives';
import { useActiveWeddingBundle } from './weddingTopBarShared';
import { WeddingReadOnlyGuard, WeddingTahoeToggle } from './WeddingFormControls';
import {
  WeddingAutomateRuleInspector,
  type WeddingAutomationCategory,
  type WeddingAutomationRuleRecord,
} from './WeddingAutomateRuleInspector';

interface WeddingAutomateViewProps {
  isDarkMode?: boolean;
  isReadOnly?: boolean;
  onNavigateWeddingSubTab: (subTab: string) => void;
}

const CATEGORY_META: Record<
  WeddingAutomationCategory,
  {
    label: string;
    shortLabel: string;
    icon: React.ComponentType<{ className?: string }>;
    badgeClass: string;
  }
> = {
  rsvp: {
    label: 'Guest RSVP',
    shortLabel: 'RSVP',
    icon: MailCheck,
    badgeClass: 'bg-teal-500/12 text-teal-700 dark:text-teal-300',
  },
  ceremonies: {
    label: 'Ceremonies',
    shortLabel: 'Ceremonies',
    icon: CalendarDays,
    badgeClass: 'bg-amber-500/12 text-amber-700 dark:text-amber-300',
  },
  logistics: {
    label: 'Travel & Rooms',
    shortLabel: 'Logistics',
    icon: PlaneLanding,
    badgeClass: 'bg-sky-500/12 text-sky-700 dark:text-sky-300',
  },
  vendors_hosts: {
    label: 'Hosts & Vendors',
    shortLabel: 'Hosts & Vendors',
    icon: HeartHandshake,
    badgeClass: 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300',
  },
  post_wedding: {
    label: 'Post-Wedding',
    shortLabel: 'Post-Wedding',
    icon: Sparkles,
    badgeClass: 'bg-slate-500/12 text-slate-700 dark:text-zinc-300',
  },
};

function formatRuleTimingBadge(rule: WeddingAutomationRuleRecord, tz: string): string {
  if (rule.triggerType === 'host_daily_digest' || rule.triggerType === 'custom_schedule') {
    return `Daily ${rule.scheduleTimeLocal || '20:00'} (${tz})`;
  }
  const hrs = Number(rule.offsetHours ?? -24);
  if (hrs === 0) return 'Event day';
  const abs = Math.abs(hrs);
  const label = abs >= 24 && abs % 24 === 0 ? `${abs / 24}d` : `${abs}h`;
  return hrs < 0 ? `${label} before` : `${label} after`;
}

export function WeddingAutomateView({
  isReadOnly = false,
  onNavigateWeddingSubTab,
}: WeddingAutomateViewProps) {
  const { wedding, ceremonies, templates, canEditActiveWedding } = useActiveWeddingBundle();
  const effectiveReadOnly = Boolean(
    isReadOnly || canEditActiveWedding === false || wedding?.myAccess === 'view'
  );
  const weddingId = wedding?._id ? String(wedding._id) : null;

  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [togglingRuleId, setTogglingRuleId] = useState<string | null>(null);
  const [rules, setRules] = useState<WeddingAutomationRuleRecord[]>([]);
  const [kpis, setKpis] = useState({
    activeRules: 0,
    scheduledRuns: 0,
    messagesSent: 0,
    skippedProtected: 0,
  });
  const [venueTimezone, setVenueTimezone] = useState('Asia/Kolkata');
  const [senderStatus, setSenderStatus] = useState<any>(null);

  // Filters & Search
  const [catFilter, setCatFilter] = useState<'all' | WeddingAutomationCategory>('all');
  const [stateFilter, setStateFilter] = useState<'all' | 'enabled' | 'paused'>('all');
  const [search, setSearch] = useState('');
  const [catOpen, setCatOpen] = useState(true);
  const [stateOpen, setStateOpen] = useState(true);

  // Inspector State
  const [inspectorMode, setInspectorMode] = useState<'create' | 'edit' | null>(null);
  const [selectedRuleId, setSelectedRuleId] = useState<string | null>(null);
  const [inspectorInitialTab, setInspectorInitialTab] = useState<'config' | 'logs'>('config');

  const [notice, setNotice] = useState<{
    id?: string;
    message: string;
    tone?: 'info' | 'success' | 'error';
  } | null>(null);

  const pushNotice = useCallback(
    (message: string, tone: 'info' | 'success' | 'error' = 'success') => {
      setNotice({ id: String(Date.now()), message, tone });
    },
    []
  );

  const loadAutomations = useCallback(async () => {
    if (!weddingId) {
      setLoading(false);
      return;
    }
    try {
      const res = await weddingApiFetch<{
        rules: WeddingAutomationRuleRecord[];
        kpis: {
          activeRules: number;
          scheduledRuns: number;
          messagesSent: number;
          skippedProtected: number;
        };
        venueTimezone: string;
        senderStatus?: any;
      }>(`/planner/weddings/${encodeURIComponent(weddingId)}/automations`);
      setRules(Array.isArray(res?.rules) ? res.rules : []);
      if (res?.kpis) setKpis(res.kpis);
      if (res?.venueTimezone) setVenueTimezone(res.venueTimezone);
      setSenderStatus(res?.senderStatus || null);
    } catch (err: any) {
      pushNotice(err?.message || 'Unable to load Wedding Automate rules.', 'error');
    } finally {
      setLoading(false);
    }
  }, [pushNotice, weddingId]);

  useEffect(() => {
    setLoading(true);
    void loadAutomations();
  }, [loadAutomations]);

  const selectedRule = useMemo(
    () => rules.find((r) => r._id === selectedRuleId) || null,
    [rules, selectedRuleId]
  );

  const isInspectorOpen = inspectorMode !== null;
  const filterController = useSalonFilterController(
    'tharo_wedding_automate_filters_v2',
    false,
    isInspectorOpen,
    'wedding-os-workspace'
  );

  const activeRulesCount = useMemo(
    () => (rules.length > 0 ? rules.filter((r) => r.enabled).length : kpis.activeRules),
    [rules, kpis.activeRules]
  );

  const handleToggleRule = async (rule: WeddingAutomationRuleRecord, nextEnabled: boolean) => {
    if (effectiveReadOnly || !weddingId) return;
    setTogglingRuleId(rule._id);
    try {
      const res = await weddingApiFetch<{ rule: WeddingAutomationRuleRecord }>(
        `/planner/weddings/${encodeURIComponent(weddingId)}/automations/${encodeURIComponent(rule._id)}`,
        {
          method: 'PATCH',
          body: JSON.stringify({ enabled: nextEnabled }),
        }
      );
      if (res?.rule) {
        setRules((prev) =>
          prev.map((item) => (item._id === rule._id ? res.rule : item))
        );
      }
      pushNotice(
        nextEnabled ? `Enabled "${rule.name}"` : `Paused "${rule.name}"`,
        'success'
      );
    } catch (err: any) {
      pushNotice(err?.message || 'Unable to toggle rule status.', 'error');
    } finally {
      setTogglingRuleId(null);
    }
  };

  const handleSyncOrDispatch = async (dispatchNow: boolean) => {
    if (!weddingId) return;
    setSyncing(true);
    try {
      const res = await weddingApiFetch<{
        legacySync?: { queuedCount?: number };
        autoSweep?: { scannedRules?: number; sentCount?: number; skippedCount?: number };
      }>(`/planner/weddings/${encodeURIComponent(weddingId)}/automations/sync`, {
        method: 'POST',
        body: JSON.stringify({ force: dispatchNow, dispatchNow }),
      });
      await loadAutomations();
      const totalSent = Number(res?.autoSweep?.sentCount || 0) + Number(res?.legacySync?.queuedCount || 0);
      const totalSkipped = Number(res?.autoSweep?.skippedCount || 0);
      pushNotice(
        dispatchNow
          ? wedding?.isDemo
            ? `Demo dispatch complete (${totalSent} queued/simulated, ${totalSkipped} skipped cleanly).`
            : `Dispatched due automations (${totalSent} queued, ${totalSkipped} skipped/protected).`
          : `Schedule synced (${res?.autoSweep?.scannedRules || 0} rules checked).`,
        'success'
      );
    } catch (err: any) {
      pushNotice(err?.message || 'Unable to sync wedding automations.', 'error');
    } finally {
      setSyncing(false);
    }
  };

  const filteredRules = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rules.filter((r) => {
      if (catFilter !== 'all' && r.category !== catFilter) return false;
      if (stateFilter === 'enabled' && !r.enabled) return false;
      if (stateFilter === 'paused' && r.enabled) return false;
      if (!q) return true;
      return (
        r.name.toLowerCase().includes(q) ||
        r.description.toLowerCase().includes(q) ||
        r.templateName.toLowerCase().includes(q) ||
        r.triggerType.toLowerCase().includes(q)
      );
    });
  }, [rules, catFilter, stateFilter, search]);

  const activeFilterCount = (catFilter !== 'all' ? 1 : 0) + (stateFilter !== 'all' ? 1 : 0);

  return (
    <div
      data-tahoe-tooltip-scope="true"
      data-wedding-surface="true"
      className="@container relative flex-1 min-h-0 min-w-0 flex flex-col overflow-hidden salon-tahoe-canvas text-slate-900 dark:text-zinc-100 font-sans"
    >
      <TahoeDelegatedTooltips />

      {/* Header — 1:1 Salon OS Geometry */}
      <header className="px-3 sm:px-6 pt-3 pb-2 bg-transparent flex flex-col xl:flex-row xl:items-center justify-between gap-2 shrink-0">
        <div className="min-w-0">
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-white leading-tight">
            Wedding Automate
          </h1>
          <p className="text-xs sm:text-[13px] font-medium text-slate-500 dark:text-zinc-400 mt-0.5 whitespace-normal break-words">
            Guest RSVP nudges, ceremony briefings &amp; vendor snapshots · Clock:{' '}
            <span className="font-semibold text-slate-700 dark:text-zinc-200">{venueTimezone}</span>
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 self-start xl:self-auto">
          <button
            type="button"
            disabled={effectiveReadOnly || syncing || !weddingId}
            onClick={() => void handleSyncOrDispatch(false)}
            className="min-h-[44px] sm:min-h-[34px] px-3 rounded-xl salon-tahoe-control-pill text-xs font-semibold text-slate-700 dark:text-zinc-200 inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <Play className="w-3.5 h-3.5" />
            <span>{syncing ? 'Syncing…' : 'Sync Queue'}</span>
          </button>
          <button
            type="button"
            disabled={effectiveReadOnly || syncing || !weddingId}
            onClick={() => void handleSyncOrDispatch(true)}
            className="min-h-[44px] sm:min-h-[34px] px-3 rounded-xl salon-tahoe-control-pill text-xs font-semibold text-teal-700 dark:text-teal-300 inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <Send className="w-3.5 h-3.5" />
            <span>{wedding?.isDemo ? 'Test Dispatch (Demo)' : 'Dispatch Due Now'}</span>
          </button>
          {!effectiveReadOnly && (
            <SalonToolbarPrimaryButton
              icon={<Plus className="w-3.5 h-3.5" />}
              label="New Rule"
              mobileLabel="New"
              disabled={!weddingId}
              onClick={() => {
                setSelectedRuleId(null);
                setInspectorInitialTab('config');
                setInspectorMode('create');
              }}
            />
          )}
        </div>
      </header>

      <div
        id="wedding-automate-workspace"
        data-wedding-surface="true"
        data-tharo-workspace="true"
        data-salon-mint-selects="true"
        className="@container flex-1 min-h-0 flex flex-col gap-3 overflow-y-auto overflow-x-hidden lg:overflow-hidden px-3 sm:px-5 pt-2.5 sm:pt-3 pb-[calc(6rem+env(safe-area-inset-bottom))] lg:pb-4"
      >
        <WeddingReadOnlyGuard isReadOnly={effectiveReadOnly}>
        {/* 4-Card Bento KPI Strip */}
        <SalonKpiStrip visible columns={4}>
          <SalonKpiCard
            label="Active Rules"
            value={activeRulesCount}
            subtext={`${rules.length} total playbooks`}
            tone="teal"
            isActive={stateFilter === 'enabled'}
            onClick={() => setStateFilter((p) => (p === 'enabled' ? 'all' : 'enabled'))}
          />
          <SalonKpiCard
            label="Scheduled Runs"
            value={kpis.scheduledRuns}
            subtext={`Synced to ${venueTimezone}`}
            tone="blue"
            isActive={stateFilter === 'all' && catFilter === 'all'}
            onClick={() => {
              setCatFilter('all');
              setStateFilter('all');
            }}
          />
          <SalonKpiCard
            label="Messages Sent"
            value={kpis.messagesSent}
            subtext={senderStatus?.label ? `Via ${senderStatus.label}` : 'Delivered & simulated'}
            tone="mint"
          />
          <SalonKpiCard
            label="Skipped · Protected"
            value={kpis.skippedProtected}
            subtext="Quiet hours, opt-outs & hidden rooms"
            tone="amber"
            isActive={catFilter === 'logistics'}
            onClick={() => setCatFilter((p) => (p === 'logistics' ? 'all' : 'logistics'))}
          />
        </SalonKpiStrip>

        {senderStatus?.connectionStatus === 'offboarded_reconnecting' && (
          <div className="shrink-0 rounded-2xl bg-amber-500/[0.1] border border-amber-500/30 px-4 py-2.5 text-xs font-medium text-amber-950 dark:text-amber-200 flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>
                WhatsApp sender is temporarily disconnected — active automations are holding safely without failures until re-linked.
              </span>
            </span>
            <button
              type="button"
              onClick={() => onNavigateWeddingSubTab('wedding_setup')}
              className="underline font-semibold cursor-pointer"
            >
              Open Sender Setup
            </button>
          </div>
        )}

        <div className="relative flex items-start lg:items-stretch lg:flex-1 lg:min-h-0 lg:overflow-y-clip lg:overflow-x-visible min-w-0">
          {/* Left Filter Drawer (1:1 Salon OS) */}
          <SalonAdaptiveFilterDrawer
            mode={filterController.mode}
            isDockedOpen={filterController.isDockedOpen}
            isOverlayOpen={filterController.isOverlayOpen}
            onCloseOverlay={filterController.closeOverlay}
            width={252}
          >
            <div className="flex flex-col h-full min-h-0 overflow-hidden">
              <div className="p-3 pb-2 flex items-center justify-between gap-2 shrink-0">
                <span className="text-[13.5px] font-semibold tracking-tight text-slate-900 dark:text-white truncate">
                  Wedding Playbooks
                </span>
                <div className="flex items-center gap-1 shrink-0">
                  {(activeFilterCount > 0 || search.trim() !== '') && (
                    <button
                      type="button"
                      onClick={() => {
                        setCatFilter('all');
                        setStateFilter('all');
                        setSearch('');
                      }}
                      className="tahoe-touch-target relative text-[11px] font-semibold text-teal-700 dark:text-teal-300 hover:underline px-1.5 py-0.5 rounded-lg cursor-pointer"
                    >
                      Reset
                    </button>
                  )}
                  {filterController.mode !== 'overlay' && (
                    <button
                      type="button"
                      onClick={
                        filterController.mode === 'docked'
                          ? filterController.toggleFilters
                          : filterController.closeOverlay
                      }
                      aria-label="Hide filters panel"
                      className="tahoe-touch-target relative w-8 h-8 lg:w-7 lg:h-7 rounded-xl text-slate-500 hover:text-slate-800 dark:text-zinc-400 dark:hover:text-white hover:bg-black/[0.05] dark:hover:bg-white/[0.08] flex items-center justify-center cursor-pointer"
                    >
                      {filterController.mode === 'docked' ? (
                        <PanelLeftClose className="w-3.5 h-3.5" />
                      ) : (
                        <X className="w-3.5 h-3.5" />
                      )}
                    </button>
                  )}
                </div>
              </div>

              <div className="px-3 pt-2 pb-3 space-y-2.5 min-h-0 overflow-y-auto overscroll-contain scrollbar-none">
                <SalonFilterDisclosureSection
                  title="Category"
                  isOpen={catOpen}
                  onToggle={() => setCatOpen((v) => !v)}
                  summary={catFilter === 'all' ? 'All' : CATEGORY_META[catFilter].shortLabel}
                >
                  {[
                    { value: 'all', label: 'All Categories', count: rules.length },
                    ...(Object.keys(CATEGORY_META) as WeddingAutomationCategory[]).map((key) => ({
                      value: key,
                      label: CATEGORY_META[key].label,
                      count: rules.filter((r) => r.category === key).length,
                    })),
                  ].map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => setCatFilter(opt.value as any)}
                      className={`tahoe-touch-target relative w-full min-h-[40px] lg:min-h-[30px] px-2.5 py-1.5 rounded-xl flex items-center justify-between text-left text-[12.5px] transition cursor-pointer ${
                        catFilter === opt.value
                          ? 'bg-white/88 dark:bg-white/[0.11] text-[#0f766e] dark:text-teal-300 font-semibold shadow-[0_1px_3px_rgba(15,23,42,0.06),inset_0_1px_0_rgba(255,255,255,0.95)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.14)]'
                          : 'text-slate-700 dark:text-slate-300 hover:bg-white/55 dark:hover:bg-white/[0.06]'
                      }`}
                    >
                      <span>{opt.label}</span>
                      <span className="text-[11px] tabular-nums opacity-75">{opt.count}</span>
                    </button>
                  ))}
                </SalonFilterDisclosureSection>

                <SalonFilterDisclosureSection
                  title="Rule Status"
                  isOpen={stateOpen}
                  onToggle={() => setStateOpen((v) => !v)}
                  summary={stateFilter === 'all' ? 'All' : stateFilter === 'enabled' ? 'Active' : 'Paused'}
                >
                  {[
                    { value: 'all', label: 'All Rules', count: rules.length },
                    { value: 'enabled', label: 'Active Only', count: rules.filter((r) => r.enabled).length },
                    { value: 'paused', label: 'Paused Only', count: rules.filter((r) => !r.enabled).length },
                  ].map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => setStateFilter(opt.value as any)}
                      className={`tahoe-touch-target relative w-full min-h-[40px] lg:min-h-[30px] px-2.5 py-1.5 rounded-xl flex items-center justify-between text-left text-[12.5px] transition cursor-pointer ${
                        stateFilter === opt.value
                          ? 'bg-white/88 dark:bg-white/[0.11] text-[#0f766e] dark:text-teal-300 font-semibold shadow-[0_1px_3px_rgba(15,23,42,0.06),inset_0_1px_0_rgba(255,255,255,0.95)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.14)]'
                          : 'text-slate-700 dark:text-slate-300 hover:bg-white/55 dark:hover:bg-white/[0.06]'
                      }`}
                    >
                      <span>{opt.label}</span>
                      <span className="text-[11px] tabular-nums opacity-75">{opt.count}</span>
                    </button>
                  ))}
                </SalonFilterDisclosureSection>
              </div>
            </div>
          </SalonAdaptiveFilterDrawer>

          {/* Main Workspace Column */}
          <div className="flex-1 min-w-0 space-y-3 lg:space-y-0 lg:flex lg:flex-col lg:min-h-0 lg:overflow-y-clip lg:overflow-x-visible lg:gap-3">
            {/* Toolbar Bar with Category Filter Chips + Status + Search */}
            <SalonToolbarBar workspaceId="wedding-os-workspace" compactThreshold={780}>
              <div className="flex items-center gap-2 min-w-0 flex-1">
                {!filterController.isInlineDocked && (
                  <SalonFiltersToggleButton
                    isOpen={filterController.mode !== 'docked' && filterController.isOverlayOpen}
                    compact={filterController.isToolbarCompact}
                    onClick={filterController.toggleFilters}
                    activeCount={activeFilterCount}
                  />
                )}
                <SalonToolbarSearch
                  value={search}
                  onChange={setSearch}
                  placeholder="Search rules or triggers"
                  compact={filterController.isSearchCompact}
                  className="flex-1 min-w-0 max-w-[260px]"
                />

                <div className="flex items-center gap-1 overflow-x-auto scrollbar-none min-w-0 py-0.5">
                  {(
                    [
                      { value: 'all', label: 'All' },
                      { value: 'rsvp', label: 'RSVP' },
                      { value: 'ceremonies', label: 'Ceremonies' },
                      { value: 'logistics', label: 'Logistics' },
                      { value: 'vendors_hosts', label: 'Hosts & Vendors' },
                      { value: 'post_wedding', label: 'Post-Wedding' },
                    ] as const
                  ).map((chip) => {
                    const active = catFilter === chip.value;
                    return (
                      <button
                        key={chip.value}
                        type="button"
                        onClick={() => setCatFilter(chip.value)}
                        className={`min-h-[36px] lg:min-h-[30px] px-2.5 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition ${
                          active
                            ? 'bg-teal-700 text-white dark:bg-teal-600'
                            : 'bg-white/80 dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 text-slate-700 dark:text-zinc-200 hover:border-teal-500/40'
                        }`}
                      >
                        {chip.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0 ml-auto">
                <div className="hidden sm:block shrink-0">
                  <SalonSegmentedControl
                    layoutId="wedding-automate-state"
                    ariaLabel="Filter rules by active state"
                    equalWidth={false}
                    value={stateFilter}
                    onChange={(v) => setStateFilter(v as any)}
                    options={[
                      { value: 'all', label: 'All' },
                      { value: 'enabled', label: 'Active' },
                      { value: 'paused', label: 'Paused' },
                    ]}
                  />
                </div>
                <SalonToolbarIconButton
                  icon={<RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />}
                  label="Refresh rules"
                  title="Refresh rules"
                  disabled={syncing || !weddingId}
                  onClick={() => void loadAutomations()}
                />
              </div>
            </SalonToolbarBar>

            {/* Opaque Rule Cards Workspace */}
            <div className="flex-1 min-h-0 lg:overflow-y-auto overscroll-contain scrollbar-none salon-grid-shadow-canvas rounded-2xl border border-slate-200/80 dark:border-white/[0.08] bg-white/85 dark:bg-[#14151a] p-3 sm:p-4">
              {!weddingId ? (
                  <SalonEmptyState
                    icon={<Workflow className="w-5 h-5" />}
                    title="Select or create a wedding first"
                    hint="Automations run per wedding in that wedding’s venue timezone."
                    actionLabel="Open All Weddings"
                    onAction={() => onNavigateWeddingSubTab('weddings')}
                  />
              ) : loading && rules.length === 0 ? (
                <div className="grid grid-cols-1 xl:grid-cols-2 gap-3">
                  {[1, 2, 3, 4].map((n) => (
                    <div
                      key={n}
                      className="h-44 rounded-2xl bg-slate-100/85 dark:bg-[#17181b] animate-pulse border border-slate-200/60 dark:border-white/10"
                    />
                  ))}
                </div>
              ) : filteredRules.length === 0 ? (
                <SalonEmptyState
                  icon={<Workflow className="w-5 h-5" />}
                  title="No automation rules match your filter"
                  hint="Clear search or category filters, or create a custom wedding rule."
                  actionLabel="Create Custom Rule"
                  onAction={() => {
                    setSelectedRuleId(null);
                    setInspectorInitialTab('config');
                    setInspectorMode('create');
                  }}
                  secondaryLabel="Reset Filters"
                  onSecondaryAction={() => {
                    setCatFilter('all');
                    setStateFilter('all');
                    setSearch('');
                  }}
                />
              ) : (
                <div
                  className={`grid gap-3 ${
                    isInspectorOpen ? 'grid-cols-1' : 'grid-cols-1 xl:grid-cols-2'
                  }`}
                >
                  {filteredRules.map((rule) => {
                    const meta = CATEGORY_META[rule.category] || CATEGORY_META.ceremonies;
                    const Icon = rule.triggerType === 'room_reveal_alert' ? BedDouble : meta.icon;
                    const isSelected = inspectorMode === 'edit' && selectedRuleId === rule._id;

                    return (
                      <article
                        key={rule._id}
                        data-salon-selected={isSelected ? 'true' : undefined}
                        onClick={() => {
                          setSelectedRuleId(rule._id);
                          setInspectorInitialTab('config');
                          setInspectorMode('edit');
                        }}
                        className={`rounded-2xl overflow-hidden bg-white dark:bg-[#17181b] border p-4 flex flex-col justify-between gap-3 cursor-pointer transition ${
                          isSelected
                            ? 'salon-card-selected border-teal-600/50 dark:border-teal-400/50'
                            : 'border-slate-200/85 dark:border-white/10 hover:border-slate-300 dark:hover:border-white/20'
                        }`}
                      >
                        <div className="space-y-2.5">
                          {/* Top Row: Icon + Title + Tahoe Switch */}
                          <div className="flex items-start justify-between gap-3">
                            <div className="flex items-start gap-3 min-w-0">
                              <div
                                className={`w-10 h-10 rounded-xl inline-flex items-center justify-center shrink-0 ${meta.badgeClass}`}
                              >
                                <Icon className="w-5 h-5" />
                              </div>
                              <div className="min-w-0">
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  <h3 className="text-sm font-semibold text-slate-900 dark:text-white leading-snug whitespace-normal break-words">
                                    {rule.name}
                                  </h3>
                                  <span className="px-1.5 py-0.5 rounded-md bg-slate-100 dark:bg-[#14151a] border border-slate-200/70 dark:border-white/10 text-[10px] font-semibold text-slate-600 dark:text-zinc-300">
                                    {rule.isSystemBlueprint ? 'Blueprint' : 'Custom'}
                                  </span>
                                </div>
                                <p className="text-[11.5px] text-slate-500 dark:text-zinc-400 mt-0.5 leading-snug whitespace-normal break-words">
                                  {rule.description}
                                </p>
                              </div>
                            </div>

                            <div
                              onClick={(e) => e.stopPropagation()}
                              className="shrink-0 min-h-[44px] min-w-[44px] flex items-center justify-end"
                            >
                              <div className="w-[104px]">
                                <WeddingTahoeToggle
                                  compact
                                  checked={rule.enabled}
                                  disabled={effectiveReadOnly || togglingRuleId === rule._id}
                                  onChange={(next) => void handleToggleRule(rule, next)}
                                  label={rule.enabled ? 'On' : 'Paused'}
                                />
                              </div>
                            </div>
                          </div>

                          {/* Trigger & Protection Badges */}
                          <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                            <span className="px-2 py-0.5 rounded-lg bg-slate-100 dark:bg-[#14151a] border border-slate-200/75 dark:border-white/10 font-semibold text-slate-700 dark:text-zinc-200 inline-flex items-center gap-1 tabular-nums">
                              <Clock className="w-3 h-3 text-teal-600 dark:text-teal-400" />
                              {formatRuleTimingBadge(rule, venueTimezone)}
                            </span>
                            {rule.quietHours?.enabled && (
                              <span className="px-2 py-0.5 rounded-lg bg-slate-100 dark:bg-[#14151a] border border-slate-200/75 dark:border-white/10 font-medium text-slate-600 dark:text-zinc-300 tabular-nums">
                                Quiet {rule.quietHours.startLocal}–{rule.quietHours.endLocal}
                              </span>
                            )}
                            <span className="px-2 py-0.5 rounded-lg bg-teal-500/10 text-teal-800 dark:text-teal-300 font-medium inline-flex items-center gap-1">
                              <ShieldCheck className="w-3 h-3" />
                              Opt-Out Safe
                            </span>
                          </div>
                        </div>

                        {/* Bottom Stats & Actions */}
                        <div className="pt-2.5 border-t border-slate-200/70 dark:border-white/[0.07] flex flex-wrap items-center justify-between gap-2 text-xs">
                          <div className="flex flex-wrap items-center gap-3 tabular-nums text-[11.5px]">
                            <span className="font-semibold text-teal-700 dark:text-teal-300">
                              {rule.sentCount || 0} sent
                            </span>
                            <span className="font-medium text-amber-700 dark:text-amber-300">
                              {rule.skippedCount || 0} skipped
                            </span>
                            {rule.nextRunAt && rule.enabled && (
                              <span className="text-slate-500 dark:text-zinc-400">
                                Next:{' '}
                                {new Date(rule.nextRunAt).toLocaleDateString('en-IN', {
                                  timeZone: venueTimezone,
                                  day: 'numeric',
                                  month: 'short',
                                })}
                              </span>
                            )}
                          </div>

                          <div
                            className="flex items-center gap-1.5"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedRuleId(rule._id);
                                setInspectorInitialTab('logs');
                                setInspectorMode('edit');
                              }}
                              className="min-h-[36px] lg:min-h-[28px] px-2.5 rounded-lg border border-slate-200/80 dark:border-white/10 bg-slate-50 dark:bg-[#14151a] text-[11px] font-semibold text-slate-700 dark:text-zinc-200 inline-flex items-center gap-1 cursor-pointer"
                            >
                              <History className="w-3 h-3" />
                              <span>Logs</span>
                            </button>
                            <SalonViewActionButton
                              onClick={() => {
                                setSelectedRuleId(rule._id);
                                setInspectorInitialTab('config');
                                setInspectorMode('edit');
                              }}
                              isSelected={isSelected}
                              tooltip="Configure Rule & Audience"
                              label={`Configure ${rule.name}`}
                            />
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* Right Split Inspector / Mobile Full Sheet */}
          <WeddingAutomateRuleInspector
            isOpen={isInspectorOpen}
            mode={inspectorMode}
            rule={selectedRule}
            weddingId={weddingId}
            venueTimezone={venueTimezone}
            ceremonies={ceremonies}
            templates={templates}
            initialTab={inspectorInitialTab}
            onClose={() => {
              setInspectorMode(null);
              setSelectedRuleId(null);
            }}
            onSaved={async (savedRule, msg) => {
              await loadAutomations();
              setSelectedRuleId(savedRule._id);
              setInspectorMode('edit');
              setInspectorInitialTab('config');
              pushNotice(msg, 'success');
            }}
            onDeleted={async () => {
              setInspectorMode(null);
              setSelectedRuleId(null);
              await loadAutomations();
              pushNotice('Custom automation rule deleted.', 'info');
            }}
            onNavigateWeddingSubTab={onNavigateWeddingSubTab}
            onError={(msg) => pushNotice(msg, 'error')}
          />
        </div>
        </WeddingReadOnlyGuard>
      </div>

      <SalonNoticeToast notice={notice} onDismiss={() => setNotice(null)} />
    </div>
  );
}
