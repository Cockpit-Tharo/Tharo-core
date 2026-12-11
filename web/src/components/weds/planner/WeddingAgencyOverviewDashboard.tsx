'use client';

import React, { useMemo } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  BedDouble,
  CalendarDays,
  Car,
  CheckCircle2,
  Clock,
  CreditCard,
  ExternalLink,
  MapPin,
  MessageSquareWarning,
  Phone,
  Plus,
  Radio,
  ShieldCheck,
  Sparkles,
  Users,
} from 'lucide-react';
import weddingBentoStyles from '@/components/widgets/WeddingBento.module.css';
import {
  MicroGradientRing,
  ProportionalPillTrack,
} from '@/components/widgets/SalonBentoCharts';
import { buildWeddingHref } from '@/weds/lib/routing';

export interface AgencyOverviewPayload {
  totals: {
    weddingsCount: number;
    liveWeddingsCount: number;
    activeWeddingsCount: number;
    draftWeddingsCount: number;
    totalCeremoniesCount: number;
    todayCeremoniesCount: number;
    weekCeremoniesCount: number;
    liveNowCeremoniesCount: number;
    totalHouseholds: number;
    confirmedHouseholds: number;
    pendingHouseholds: number;
    confirmedPax: number;
    totalRooms: number;
    assignedRooms: number;
    publishedRooms: number;
    checkedInRooms: number;
    unassignedConfirmed: number;
    totalBatches: number;
    activeCrewPasses: number;
    unreviewedReplies: number;
    pendingHostApprovals: number;
    pendingEditRequestsCount: number;
  };
  agencyResources?: {
    planType: string;
    eventCreditsRemaining: number;
    maxAdminSeats: number;
    usedAdminSeats: number;
    wabaMode: string;
    wabaBrand: string;
    wabaPoolCount: number;
  } | null;
  todayCeremonies: Array<any>;
  weekCeremonies: Array<any>;
  upcomingCeremonies: Array<any>;
  weddingsSummary: Array<any>;
}

interface WeddingAgencyOverviewDashboardProps {
  isDarkMode: boolean;
  isSuperAdmin: boolean;
  timeScope: 'today' | 'week' | 'event';
  host: string;
  overview: AgencyOverviewPayload | null;
  fallbackWeddings: any[];
  onSelectWedding: (weddingId: string) => void;
  onNavigateSubTab: (subTab: string) => void;
}

function fmtShortDate(iso?: string): string {
  if (!iso) return 'TBA';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'TBA';
  return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
}

function fmtCeremonyTime(iso?: string, tz = 'Asia/Kolkata'): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  try {
    return d.toLocaleTimeString('en-IN', {
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
      timeZone: tz,
    });
  } catch {
    return d.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', hour12: true });
  }
}

const PLAN_LABELS: Record<string, string> = {
  free_sandbox: 'Sandbox',
  single_event: '1-Event Plan',
  season_pack: 'Season Pack',
  pro_agency: 'Agency Pro',
  custom_plan: 'Custom Plan',
};

export function WeddingAgencyOverviewDashboard({
  isDarkMode,
  isSuperAdmin,
  timeScope,
  host,
  overview,
  fallbackWeddings,
  onSelectWedding,
  onNavigateSubTab,
}: WeddingAgencyOverviewDashboardProps) {
  const cardSurface = isDarkMode ? weddingBentoStyles.matteDark : weddingBentoStyles.matteLight;
  const totals = overview?.totals;
  const weddings = useMemo(
    () => (overview?.weddingsSummary?.length ? overview.weddingsSummary : fallbackWeddings),
    [overview?.weddingsSummary, fallbackWeddings]
  );

  const ceremoniesInScope = useMemo(() => {
    if (!overview) return [];
    if (timeScope === 'today') return overview.todayCeremonies || [];
    if (timeScope === 'week') return overview.weekCeremonies || [];
    return overview.upcomingCeremonies || [];
  }, [overview, timeScope]);

  const weddingsCount = totals?.weddingsCount ?? weddings.length;
  const liveCount = totals?.liveWeddingsCount ?? 0;
  const activeCount = totals?.activeWeddingsCount ?? 0;
  const draftCount = totals?.draftWeddingsCount ?? Math.max(0, weddingsCount - liveCount - activeCount);

  const totalCer = totals?.totalCeremoniesCount ?? 0;
  const scopeCerCount = ceremoniesInScope.length;
  const liveNowCerCount = totals?.liveNowCeremoniesCount ?? 0;
  const cerRingPct = totalCer > 0 ? Math.round((scopeCerCount / totalCer) * 100) : 0;

  const totalRooms = totals?.totalRooms ?? 0;
  const assignedRooms = totals?.assignedRooms ?? 0;
  const roomPct = totalRooms > 0 ? Math.round((assignedRooms / totalRooms) * 100) : 0;

  const totalHh = totals?.totalHouseholds ?? 0;
  const confHh = totals?.confirmedHouseholds ?? 0;
  const rsvpPct = totalHh > 0 ? Math.round((confHh / totalHh) * 100) : 0;

  const totalAttentionItems =
    (totals?.unreviewedReplies ?? 0) +
    (totals?.unassignedConfirmed ?? 0) +
    (isSuperAdmin ? totals?.pendingEditRequestsCount ?? 0 : 0) +
    (totals?.pendingHostApprovals ?? 0);

  const scopeHeading =
    timeScope === 'today'
      ? "Today's Functions"
      : timeScope === 'week'
      ? 'This Week Functions'
      : 'Upcoming Portfolio Functions';

  const res = overview?.agencyResources;

  return (
    <div className="@container flex-1 min-h-0 overflow-y-auto scrollbar-none space-y-3 pb-24 lg:pb-6">
      {/* ── ROW 1: 4 EXECUTIVE BENTO KPI WIDGETS (macOS 26 Tahoe Liquid Glass) ── */}
      <div className="grid grid-cols-1 @[540px]:grid-cols-2 @[920px]:grid-cols-4 gap-3">
        {/* Card 1: Total & Ongoing Weddings Pipeline */}
        <section
          className={`rounded-[22px] p-4 flex flex-col justify-between gap-3 ${weddingBentoStyles.weddingBentoSurface} ${cardSurface} ${weddingBentoStyles.bentoTintTeal}`}
        >
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-slate-500 dark:text-zinc-400">
                Events Pipeline
              </p>
              <div className="text-[26px] font-bold tracking-tight text-slate-900 dark:text-white leading-tight tabular-nums mt-0.5">
                {weddingsCount} {weddingsCount === 1 ? 'Wedding' : 'Weddings'}
              </div>
            </div>
            <span className="w-9 h-9 rounded-xl bg-teal-500/12 text-teal-700 dark:text-teal-300 flex items-center justify-center shrink-0">
              <Sparkles className="w-4 h-4" />
            </span>
          </div>

          <ProportionalPillTrack
            compact
            isDarkMode={isDarkMode}
            legendColumns={2}
            segments={[
              {
                label: 'Live',
                valueLabel: `${liveCount}`,
                pct: weddingsCount > 0 ? Math.round((liveCount / weddingsCount) * 100) : 0,
                tone: 'emerald',
              },
              {
                label: 'Active',
                valueLabel: `${activeCount}`,
                pct: weddingsCount > 0 ? Math.round((activeCount / weddingsCount) * 100) : 0,
                tone: 'blue',
              },
              {
                label: 'Draft',
                valueLabel: `${draftCount}`,
                pct: weddingsCount > 0 ? Math.round((draftCount / weddingsCount) * 100) : 0,
                tone: 'amber',
              },
            ]}
          />
        </section>

        {/* Card 2: Total & Ongoing Ceremonies Across All Weddings */}
        <section
          className={`rounded-[22px] p-4 flex flex-col justify-between gap-3 ${weddingBentoStyles.weddingBentoSurface} ${cardSurface} ${weddingBentoStyles.bentoTintIndigo}`}
        >
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-slate-500 dark:text-zinc-400">
                Functions ({timeScope === 'today' ? 'Today' : timeScope === 'week' ? '7 Days' : 'All Upcoming'})
              </p>
              <div className="text-[26px] font-bold tracking-tight text-slate-900 dark:text-white leading-tight tabular-nums mt-0.5">
                {scopeCerCount}{' '}
                <span className="text-sm font-semibold text-slate-500 dark:text-zinc-400">
                  / {totalCer} total
                </span>
              </div>
            </div>
            <MicroGradientRing pct={cerRingPct} tone="indigo" sizePx={44} />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200/70 dark:border-white/[0.08] text-[11px]">
            <span className="inline-flex items-center gap-1.5 font-semibold text-indigo-700 dark:text-indigo-300 tabular-nums">
              <Radio className="w-3.5 h-3.5" />
              <span>{liveNowCerCount} ongoing right now</span>
            </span>
            <span className="text-slate-500 dark:text-zinc-400 tabular-nums">
              {totals?.totalBatches ?? 0} shuttles · {totals?.activeCrewPasses ?? 0} crew
            </span>
          </div>
        </section>

        {/* Card 3: Global Guests & Room Readiness Across Weddings */}
        <section
          className={`rounded-[22px] p-4 flex flex-col justify-between gap-3 ${weddingBentoStyles.weddingBentoSurface} ${cardSurface} ${weddingBentoStyles.bentoTintBlue}`}
        >
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-slate-500 dark:text-zinc-400">
                Global Guests &amp; Stays
              </p>
              <div className="text-[26px] font-bold tracking-tight text-slate-900 dark:text-white leading-tight tabular-nums mt-0.5">
                {totals?.confirmedPax ?? 0} Pax
              </div>
              <p className="text-[11px] text-slate-500 dark:text-zinc-400 tabular-nums">
                {confHh}/{totalHh} families ({rsvpPct}%) · {assignedRooms}/{totalRooms} rooms
              </p>
            </div>
            <MicroGradientRing pct={roomPct} tone="blue" sizePx={44} />
          </div>

          <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-200/70 dark:border-white/[0.08] text-[11px] text-slate-600 dark:text-zinc-300 tabular-nums">
            <span>{totals?.publishedRooms ?? 0} rooms revealed</span>
            {(totals?.unassignedConfirmed ?? 0) > 0 ? (
              <span className="font-semibold text-amber-700 dark:text-amber-300">
                {totals?.unassignedConfirmed} families need rooms
              </span>
            ) : (
              <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                All confirmed housed
              </span>
            )}
          </div>
        </section>

        {/* Card 4: Spotlight Agency Action Radar */}
        <section
          className={`rounded-[22px] p-4 flex flex-col justify-between gap-3 text-white ${weddingBentoStyles.weddingBentoSurface} ${weddingBentoStyles.spotlightTeal}`}
        >
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-teal-100/85">
                {isSuperAdmin ? 'Agency Attention Radar' : 'Your Action Queue'}
              </p>
              <div className="text-[26px] font-bold tracking-tight leading-tight tabular-nums mt-0.5">
                {totalAttentionItems} {totalAttentionItems === 1 ? 'Item' : 'Items'}
              </div>
            </div>
            <span className="w-9 h-9 rounded-xl bg-white/15 border border-white/25 flex items-center justify-center shrink-0">
              {totalAttentionItems > 0 ? (
                <AlertTriangle className="w-4 h-4 text-amber-200" />
              ) : (
                <CheckCircle2 className="w-4 h-4 text-emerald-200" />
              )}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-1.5 text-[11px] tabular-nums">
            <div className="rounded-lg bg-white/12 px-2 py-1">
              <span className="opacity-80 block text-[10px]">Unread Chats</span>
              <span className="font-bold">{totals?.unreviewedReplies ?? 0}</span>
            </div>
            <div className="rounded-lg bg-white/12 px-2 py-1">
              <span className="opacity-80 block text-[10px]">
                {isSuperAdmin ? 'Edit Requests' : 'Need Rooms'}
              </span>
              <span className="font-bold">
                {isSuperAdmin
                  ? totals?.pendingEditRequestsCount ?? 0
                  : totals?.unassignedConfirmed ?? 0}
              </span>
            </div>
          </div>
        </section>
      </div>

      {/* ── ROW 2: PORTFOLIO WORKSPACES BOARD (8 COLS) + FUNCTIONS & AGENCY CAPACITY (4 COLS) ── */}
      <div className="grid grid-cols-1 @[920px]:grid-cols-12 gap-3 items-start">
        {/* Left 8 Cols: Active & Upcoming Weddings Command Cards */}
        <section
          className={`@[920px]:col-span-8 rounded-[22px] p-4 space-y-3 ${weddingBentoStyles.weddingBentoSurface} ${cardSurface} ${weddingBentoStyles.bentoTintNeutral}`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                {isSuperAdmin ? 'All Agency Weddings & Live Status' : 'Your Assigned Weddings'}
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                Click any wedding to open its full single-wedding Bento Dashboard &amp; operations
              </p>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => onNavigateSubTab('weddings')}
                className="h-8 px-3 rounded-xl salon-tahoe-control-pill text-xs font-semibold text-slate-700 dark:text-zinc-200 inline-flex items-center gap-1.5 cursor-pointer"
              >
                {isSuperAdmin && <Plus className="w-3.5 h-3.5" />}
                <span>{isSuperAdmin ? 'Portfolio & New Wedding' : 'All Weddings'}</span>
              </button>
            </div>
          </div>

          {weddings.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-200 dark:border-white/10 p-8 text-center space-y-2">
              <p className="text-xs font-semibold text-slate-700 dark:text-zinc-200">
                No weddings in this workspace yet
              </p>
              <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                {isSuperAdmin
                  ? 'Create your first wedding or launch the 40-household Udaipur Demo from All Weddings.'
                  : 'Ask your Super Admin to assign you to a wedding in Team & Wedding Access.'}
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 @[560px]:grid-cols-2 gap-3">
              {weddings.map((w: any) => {
                const wedId = String(w._id);
                const rsvpRatio =
                  w.householdsCount > 0
                    ? Math.round((w.confirmedHouseholds / w.householdsCount) * 100)
                    : 0;
                const roomRatio =
                  w.roomsTotal > 0 ? Math.round((w.roomsAssigned / w.roomsTotal) * 100) : 0;
                return (
                  <article
                    key={wedId}
                    className="rounded-2xl border border-slate-200/80 dark:border-white/[0.09] bg-white/80 dark:bg-white/[0.04] p-3.5 flex flex-col justify-between gap-3 transition-shadow hover:shadow-sm"
                  >
                    <div className="space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <h3 className="text-[13.5px] font-semibold text-slate-900 dark:text-white leading-snug whitespace-normal break-words">
                            {w.title}
                          </h3>
                          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[11px] text-slate-500 dark:text-zinc-400 mt-0.5">
                            <span className="inline-flex items-center gap-1">
                              <MapPin className="w-3 h-3 opacity-75" />
                              {w.venueCity}
                            </span>
                            <span className="inline-flex items-center gap-1 tabular-nums">
                              <CalendarDays className="w-3 h-3 opacity-75" />
                              {fmtShortDate(w.startDate)} – {fmtShortDate(w.endDate)}
                            </span>
                          </div>
                        </div>
                        <div className="flex flex-col items-end gap-1 shrink-0">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-semibold uppercase tracking-wide ${
                              w.status === 'live'
                                ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                                : w.isDemo
                                ? 'bg-amber-500/15 text-amber-800 dark:text-amber-300'
                                : 'bg-teal-500/12 text-teal-800 dark:text-teal-300'
                            }`}
                          >
                            {w.isDemo ? 'Demo' : w.status}
                          </span>
                          <span className="text-[10px] font-medium text-slate-500 dark:text-zinc-400">
                            {w.myAccess === 'view' ? 'View Only' : 'Full Edit'}
                          </span>
                        </div>
                      </div>

                      {/* Mini operational metrics inside each wedding card */}
                      <div className="grid grid-cols-3 gap-1.5 text-[11px] tabular-nums">
                        <div className="rounded-xl bg-slate-100/80 dark:bg-white/[0.04] px-2.5 py-1.5">
                          <div className="flex items-center gap-1 text-[10px] text-slate-500 dark:text-zinc-400">
                            <Users className="w-3 h-3" />
                            <span>RSVP</span>
                          </div>
                          <div className="font-semibold text-slate-900 dark:text-white mt-0.5">
                            {w.confirmedHouseholds ?? 0}/{w.householdsCount ?? 0}{' '}
                            <span className="text-[10px] text-slate-500 font-normal">({rsvpRatio}%)</span>
                          </div>
                        </div>
                        <div className="rounded-xl bg-slate-100/80 dark:bg-white/[0.04] px-2.5 py-1.5">
                          <div className="flex items-center gap-1 text-[10px] text-slate-500 dark:text-zinc-400">
                            <BedDouble className="w-3 h-3" />
                            <span>Rooms</span>
                          </div>
                          <div className="font-semibold text-slate-900 dark:text-white mt-0.5">
                            {w.roomsAssigned ?? 0}/{w.roomsTotal ?? 0}{' '}
                            <span className="text-[10px] text-slate-500 font-normal">({roomRatio}%)</span>
                          </div>
                        </div>
                        <div className="rounded-xl bg-slate-100/80 dark:bg-white/[0.04] px-2.5 py-1.5">
                          <div className="flex items-center gap-1 text-[10px] text-slate-500 dark:text-zinc-400">
                            <CalendarDays className="w-3 h-3" />
                            <span>Events</span>
                          </div>
                          <div className="font-semibold text-slate-900 dark:text-white mt-0.5">
                            {w.ceremoniesTotal ?? 0} functions
                          </div>
                        </div>
                      </div>

                      {/* Sender + Per-Wedding Urgency Flags */}
                      <div className="flex flex-wrap items-center justify-between gap-2 text-[10.5px]">
                        <span className="inline-flex items-center gap-1 text-slate-500 dark:text-zinc-400">
                          <Phone className="w-3 h-3 text-teal-600 dark:text-teal-400" />
                          <span>
                            {w.wabaLabel || 'Wedding Invite'}
                            {w.wabaPhone ? ` · ${w.wabaPhone}` : ''}
                          </span>
                        </span>
                        <div className="flex items-center gap-1.5">
                          {(w.unreviewedReplies ?? 0) > 0 && (
                            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-rose-500/12 text-rose-700 dark:text-rose-300 font-semibold tabular-nums">
                              <MessageSquareWarning className="w-3 h-3" />
                              {w.unreviewedReplies} replies
                            </span>
                          )}
                          {(w.unassignedConfirmed ?? 0) > 0 && (
                            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-amber-500/15 text-amber-800 dark:text-amber-300 font-semibold tabular-nums">
                              {w.unassignedConfirmed} unallocated
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="pt-2 border-t border-slate-200/70 dark:border-white/[0.07] flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        <a
                          href={buildWeddingHref(host, w.subdomainSlug)}
                          target="_blank"
                          rel="noreferrer"
                          className="h-7.5 px-2.5 rounded-xl border border-slate-200/80 dark:border-white/10 bg-white dark:bg-white/[0.05] text-[11px] font-semibold text-slate-700 dark:text-zinc-200 inline-flex items-center gap-1"
                        >
                          <span>Guest</span>
                          <ExternalLink className="w-3 h-3 opacity-70" />
                        </a>
                        <a
                          href={buildWeddingHref(host, w.subdomainSlug, 'host')}
                          target="_blank"
                          rel="noreferrer"
                          className="h-7.5 px-2.5 rounded-xl border border-slate-200/80 dark:border-white/10 bg-white dark:bg-white/[0.05] text-[11px] font-semibold text-slate-700 dark:text-zinc-200 inline-flex items-center gap-1"
                        >
                          <span>Host</span>
                          <ExternalLink className="w-3 h-3 opacity-70" />
                        </a>
                      </div>
                      <button
                        type="button"
                        onClick={() => onSelectWedding(wedId)}
                        className="h-8 px-3.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <span>Open Dashboard</span>
                        <ArrowUpRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>

        {/* Right 4 Cols: Ongoing / Upcoming Functions Across Portfolio + Studio Capacity */}
        <div className="@[920px]:col-span-4 space-y-3">
          {/* Functions Timeline Across Weddings */}
          <section
            className={`rounded-[22px] p-4 space-y-3 ${weddingBentoStyles.weddingBentoSurface} ${cardSurface} ${weddingBentoStyles.bentoTintAmber}`}
          >
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                  {scopeHeading}
                </h2>
                <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                  Across all {weddingsCount} accessible wedding{weddingsCount === 1 ? '' : 's'}
                </p>
              </div>
              <Clock className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
            </div>

            {ceremoniesInScope.length > 0 ? (
              <div className="space-y-2 max-h-[340px] overflow-y-auto scrollbar-none pr-0.5">
                {ceremoniesInScope.map((cer: any) => (
                  <button
                    key={cer._id}
                    type="button"
                    onClick={() => onSelectWedding(cer.weddingId)}
                    className="w-full text-left rounded-xl border border-slate-200/80 dark:border-white/[0.08] bg-white/85 dark:bg-white/[0.04] px-3 py-2.5 hover:bg-white dark:hover:bg-white/[0.08] transition cursor-pointer space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-slate-900 dark:text-white">
                        {cer.title}
                      </span>
                      {cer.isLiveNow ? (
                        <span className="px-1.5 py-0.5 rounded-md bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-[10px] font-bold uppercase">
                          Live
                        </span>
                      ) : cer.delayMinutes > 0 ? (
                        <span className="px-1.5 py-0.5 rounded-md bg-amber-500/15 text-amber-800 dark:text-amber-300 text-[10px] font-semibold tabular-nums">
                          +{cer.delayMinutes}m delay
                        </span>
                      ) : (
                        <span className="text-[10.5px] font-medium text-slate-500 dark:text-zinc-400 tabular-nums shrink-0">
                          {fmtShortDate(cer.startTime)} ·{' '}
                          {fmtCeremonyTime(cer.startTime, cer.venueTimezone)}
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-zinc-400 flex items-center justify-between gap-2">
                      <span className="truncate font-medium text-teal-700 dark:text-teal-300">
                        {cer.weddingTitle}
                      </span>
                      <span className="truncate">{cer.venueName}</span>
                    </div>
                  </button>
                ))}
              </div>
            ) : (
              <div className="rounded-xl border border-dashed border-slate-200 dark:border-white/10 p-4 text-center space-y-1">
                <p className="text-xs font-medium text-slate-700 dark:text-zinc-300">
                  No ceremonies scheduled in this window
                </p>
                <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                  Switch top horizon to &ldquo;Full Event&rdquo; to inspect upcoming wedding schedules
                </p>
              </div>
            )}
          </section>

          {/* Studio Capacity & Admin Entitlements (Super Admin) or Access Summary (Admin) */}
          {isSuperAdmin && res ? (
            <section
              className={`rounded-[22px] p-4 space-y-3 ${weddingBentoStyles.weddingBentoSurface} ${cardSurface} ${weddingBentoStyles.bentoTintSky}`}
            >
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                    Agency Capacity &amp; Senders
                  </h2>
                  <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                    {PLAN_LABELS[res.planType] || 'Pro Agency'} · Active Team &amp; WABA
                  </p>
                </div>
                <CreditCard className="w-4 h-4 text-sky-600 dark:text-sky-400 shrink-0" />
              </div>

              <div className="grid grid-cols-3 gap-2 text-center tabular-nums">
                <div className="rounded-xl bg-white/80 dark:bg-white/[0.04] border border-slate-200/75 dark:border-white/[0.08] p-2.5">
                  <div className="text-base font-bold text-slate-900 dark:text-white">
                    {res.eventCreditsRemaining}
                  </div>
                  <div className="text-[10px] text-slate-500 dark:text-zinc-400">
                    Event Credits
                  </div>
                </div>
                <div className="rounded-xl bg-white/80 dark:bg-white/[0.04] border border-slate-200/75 dark:border-white/[0.08] p-2.5">
                  <div className="text-base font-bold text-slate-900 dark:text-white">
                    {res.usedAdminSeats}/{res.maxAdminSeats}
                  </div>
                  <div className="text-[10px] text-slate-500 dark:text-zinc-400">
                    Lead Seats
                  </div>
                </div>
                <div className="rounded-xl bg-white/80 dark:bg-white/[0.04] border border-slate-200/75 dark:border-white/[0.08] p-2.5">
                  <div className="text-base font-bold text-slate-900 dark:text-white">
                    {1 + (res.wabaPoolCount || 0)}
                  </div>
                  <div className="text-[10px] text-slate-500 dark:text-zinc-400">
                    WABA Lines
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => onNavigateSubTab('weddings')}
                  className="flex-1 h-8 rounded-xl salon-tahoe-control-pill text-xs font-semibold text-slate-800 dark:text-zinc-100 cursor-pointer"
                >
                  Manage Credits
                </button>
              </div>
            </section>
          ) : (
            <section
              className={`rounded-[22px] p-4 space-y-2 ${weddingBentoStyles.weddingBentoSurface} ${cardSurface} ${weddingBentoStyles.bentoTintSky}`}
            >
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-teal-600 dark:text-teal-400" />
                <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Event Lead Role Summary
                </h2>
              </div>
              <p className="text-xs text-slate-600 dark:text-zinc-300 leading-relaxed tabular-nums">
                You have access to {weddings.length} wedding{weddings.length === 1 ? '' : 's'} (
                {weddings.filter((w: any) => w.myAccess !== 'view').length} Edit ·{' '}
                {weddings.filter((w: any) => w.myAccess === 'view').length} View Only). Open a
                View-Only wedding anytime to request Edit permission.
              </p>
              <div className="pt-1 flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-zinc-400">
                <Car className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                <span>{totals?.totalBatches ?? 0} total shuttle batches across your events</span>
              </div>
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
