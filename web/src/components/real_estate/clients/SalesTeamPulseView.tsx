'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { ArrowUpRight, Calendar, CheckCircle2, Clock, Database, Loader2, PhoneCall, Users } from 'lucide-react';
import { apiClient } from '@/lib/api';
import { RealEstateLead, SalesAnalyticsResponse, SalesRadarLead } from '@/types/realEstate';
import {
  BrokerKpiCard,
  BrokerKpiStrip,
  CP_CONTENT_SURFACE,
  CP_SECONDARY_BTN,
} from '../broker/BrokerTahoePrimitives';
import { extractErrorMessage, formatCompactMoney } from '../shared/realEstateUtils';
import { formatCallDuration, formatShortDateTime } from './clientHelpers';

export type SalesPulseRange = 'today' | '7d' | '30d' | 'all';

interface SalesTeamPulseViewProps {
  vertical?: 'developer_os' | 'broker_os';
  range: SalesPulseRange;
  refreshTick?: number;
  showKpiWidgets?: boolean;
  onDrillToRep: (repName: string) => void;
  onDrillToBatch: (batchName: string) => void;
  onStartCall: (lead: RealEstateLead) => void;
  onNotify: (message: string, type?: 'success' | 'error' | 'info') => void;
}

export const SalesTeamPulseView: React.FC<SalesTeamPulseViewProps> = ({
  vertical = 'developer_os',
  range,
  refreshTick = 0,
  showKpiWidgets = true,
  onDrillToRep,
  onDrillToBatch,
  onStartCall,
  onNotify,
}) => {
  const [analytics, setAnalytics] = useState<SalesAnalyticsResponse | null>(null);
  const [loading, setLoading] = useState(true);

  const loadAnalytics = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiClient(
        `/api/real-estate/sales-analytics?vertical=${vertical}&range=${range}`,
        {
          headers: { 'x-active-vertical': vertical },
        }
      );
      if (res?.success) {
        setAnalytics(res as SalesAnalyticsResponse);
      }
    } catch (err: unknown) {
      onNotify(extractErrorMessage(err, 'Could not load Sales Pulse metrics.'), 'error');
    } finally {
      setLoading(false);
    }
  }, [vertical, range, onNotify]);

  useEffect(() => {
    const t = setTimeout(() => {
      void loadAnalytics();
    }, 0);
    return () => clearTimeout(t);
  }, [loadAnalytics, refreshTick]);

  useEffect(() => {
    const onUpdated = () => {
      void loadAnalytics();
    };
    window.addEventListener('tharo:metadata_updated', onUpdated);
    return () => window.removeEventListener('tharo:metadata_updated', onUpdated);
  }, [loadAnalytics]);

  const toCallableLead = (item: SalesRadarLead): RealEstateLead =>
    ({
      _id: item._id,
      tenantId: '',
      name: item.name,
      phone: item.phone,
      country: item.phone.startsWith('+971') ? 'AE' : 'IN',
      source: (item.source || 'Database Import') as RealEstateLead['source'],
      stage: item.stage,
      score: 65,
      budgetMin: 0,
      budgetMax: 0,
      currency: item.phone.startsWith('+971') ? 'AED' : 'INR',
      preferredType: 'Apartment',
      preferredLocations: [],
      interestedProject: item.interestedProject,
      assignedAgentName:
        item.assignedAgentName === 'Unassigned' ? undefined : item.assignedAgentName,
      slaStatus: 'healthy',
      callCount: item.callCount,
      createdAt: item.createdAt || new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    }) as RealEstateLead;

  const f = analytics?.funnel;

  return (
    <div className="@container space-y-3 lg:space-y-0 flex-1 min-h-0 flex flex-col">
      <BrokerKpiStrip visible={showKpiWidgets} columns={5}>
        <BrokerKpiCard
          label="Universal Database"
          value={f?.universalDatabase ?? 0}
          subtext="Total prospects"
          icon={<Database className="w-4 h-4 text-teal-600 dark:text-teal-400" />}
        />
        <BrokerKpiCard
          label="Active Leads"
          value={f?.activeLeads ?? 0}
          subtext={`${f?.calledLeads ?? 0} called`}
          icon={<Users className="w-4 h-4 text-amber-500 dark:text-amber-400" />}
        />
        <BrokerKpiCard
          label="Calls Logged"
          value={f?.totalCalls ?? 0}
          subtext={`Twilio ${f?.twilioCalls ?? 0} · Manual ${f?.manualCalls ?? 0}`}
          icon={<PhoneCall className="w-4 h-4 text-sky-500 dark:text-sky-400" />}
        />
        <BrokerKpiCard
          label="Connect Rate"
          value={`${f?.connectRatePct ?? 0}%`}
          subtext={`Avg talk ${formatCallDuration(f?.avgTalkSeconds ?? 0)}`}
          icon={<CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />}
        />
        <BrokerKpiCard
          label="Visits & Bookings"
          value={`${f?.siteVisitsBooked ?? 0} / ${f?.dealsBooked ?? 0}`}
          subtext={
            f && f.totalValue > 0
              ? formatCompactMoney(f.totalValue, 'INR')
              : `${f?.siteVisitsCompleted ?? 0} visits completed`
          }
          icon={<Calendar className="w-4 h-4 text-violet-600 dark:text-violet-400" />}
        />
      </BrokerKpiStrip>

      {loading && !analytics ? (
        <div
          className={`${CP_CONTENT_SURFACE} p-12 flex items-center justify-center gap-2 text-xs text-slate-500`}
        >
          <Loader2 className="w-4 h-4 animate-spin text-emerald-600" />
          <span>Aggregating sales team call and conversion metrics</span>
        </div>
      ) : analytics ? (
        <div className="space-y-3 text-xs">
          {/* 15-Minute First-Call TAT SLA Strip */}
          {analytics.tatStats && (
            <div
              className={`${CP_CONTENT_SURFACE} p-4 flex flex-wrap items-center justify-between gap-4`}
            >
              <div className="min-w-0">
                <h3 className="text-[13px] font-bold text-slate-900 dark:text-white whitespace-normal break-words leading-snug">
                  15-Minute Calling TAT SLA
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-zinc-400 whitespace-normal break-words leading-snug">
                  Speed-to-lead compliance across incoming portal, WhatsApp and ad enquiries
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-6 tabular-nums">
                <div>
                  <div className="text-[11px] text-slate-500 dark:text-zinc-400">Within 15m</div>
                  <div className="text-base font-bold text-emerald-700 dark:text-emerald-400">
                    {analytics.tatStats.tatCompliancePct}%
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-slate-500 dark:text-zinc-400">
                    Avg First Call
                  </div>
                  <div className="text-base font-bold text-slate-900 dark:text-zinc-100">
                    {analytics.tatStats.avgFirstCallTatMinutes}m
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-slate-500 dark:text-zinc-400">
                    Currently Breached
                  </div>
                  <div className="text-base font-bold text-rose-600 dark:text-rose-400">
                    {analytics.tatStats.currentlyBreachedCount}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Developer Registration Acceptance & Expiry Watch */}
          {(vertical === 'broker_os' || (analytics.developerRegistrations?.total || 0) > 0) &&
            analytics.developerRegistrations && (
              <div className="grid grid-cols-1 @[820px]:grid-cols-2 gap-3">
                <div className={`${CP_CONTENT_SURFACE} overflow-hidden`}>
                  <div className="px-4 py-3 border-b border-slate-200/70 dark:border-white/[0.08] flex items-center justify-between gap-2">
                    <h3 className="text-[13px] font-bold text-slate-900 dark:text-white">
                      Developer Registration Acceptance ({analytics.developerRegistrations.acceptanceRatePct}%)
                    </h3>
                    <span className="text-[11px] text-slate-500 dark:text-zinc-400 tabular-nums whitespace-nowrap">
                      {analytics.developerRegistrations.accepted}/
                      {analytics.developerRegistrations.total} accepted
                    </span>
                  </div>
                  <table data-tahoe-grid-table="true" className="w-full text-xs">
                    <thead className="bg-slate-50/85 dark:bg-white/[0.03] text-[11px] font-semibold text-slate-600 dark:text-zinc-400">
                      <tr>
                        <th className="px-3.5 py-2.5 text-center align-middle whitespace-nowrap">
                          Developer
                        </th>
                        <th className="px-3 py-2.5 text-center align-middle whitespace-nowrap">
                          Submitted
                        </th>
                        <th className="px-3 py-2.5 text-center align-middle whitespace-nowrap">
                          Accepted
                        </th>
                        <th className="hidden @[500px]:table-cell px-3 py-2.5 text-center align-middle whitespace-nowrap">
                          Rejected
                        </th>
                        <th className="px-3.5 py-2.5 text-center align-middle whitespace-nowrap">
                          Accept %
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {analytics.developerRegistrations.byDeveloper.length === 0 ? (
                        <tr>
                          <td colSpan={5} className="px-4 py-6 text-center text-slate-400">
                            No developer registrations logged yet
                          </td>
                        </tr>
                      ) : (
                        analytics.developerRegistrations.byDeveloper.map((d) => (
                          <tr key={d.developerName}>
                            <td className="px-3.5 py-2.5 text-left align-middle font-semibold text-slate-900 dark:text-zinc-100 whitespace-normal break-words">
                              <div>{d.developerName}</div>
                              <div className="@[500px]:hidden text-[10.5px] font-normal text-slate-500 dark:text-zinc-400 tabular-nums">
                                Rejected: {d.rejected}
                              </div>
                            </td>
                            <td className="px-3 py-2.5 text-center align-middle tabular-nums">
                              {d.total}
                            </td>
                            <td className="px-3 py-2.5 text-center align-middle tabular-nums text-emerald-700 dark:text-emerald-400 font-semibold">
                              {d.accepted}
                            </td>
                            <td className="hidden @[500px]:table-cell px-3 py-2.5 text-center align-middle tabular-nums text-rose-600 dark:text-rose-400">
                              {d.rejected}
                            </td>
                            <td className="px-3.5 py-2.5 text-center align-middle tabular-nums font-bold">
                              {d.acceptanceRatePct}%
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>

                <div className={`${CP_CONTENT_SURFACE} p-4 space-y-3`}>
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-[13px] font-bold text-slate-900 dark:text-white">
                      Tag Validity Expiring Soon ({analytics.developerRegistrations.expiringSoonCount})
                    </h3>
                    <span className="text-[11px] text-amber-700 dark:text-amber-400 font-semibold whitespace-nowrap">
                      Renew or book visit
                    </span>
                  </div>
                  {analytics.developerRegistrations.expiringList.length === 0 ? (
                    <div className="py-5 text-center text-slate-400">
                      No developer tags expiring within 7 days
                    </div>
                  ) : (
                    <div className="space-y-2 max-h-60 overflow-y-auto">
                      {analytics.developerRegistrations.expiringList.map((item) => (
                        <div
                          key={`${item.leadId}-${item.registrationCode}`}
                          className="p-2.5 rounded-xl border border-slate-200/80 dark:border-white/[0.08] flex items-center justify-between gap-3"
                        >
                          <div className="min-w-0">
                            <div className="font-semibold text-slate-900 dark:text-zinc-100 whitespace-normal break-words leading-snug">
                              {item.leadName} · {item.developerName}
                            </div>
                            <div className="text-[11px] text-slate-500 dark:text-zinc-400 whitespace-normal break-words leading-snug">
                              {item.projectName} · {item.registrationCode}
                            </div>
                            <div className="text-[11px] text-amber-700 dark:text-amber-400 font-medium tabular-nums">
                              {item.daysLeft < 0
                                ? `Expired ${Math.abs(item.daysLeft)}d ago`
                                : `${item.daysLeft}d remaining`}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              onStartCall(
                                toCallableLead({
                                  _id: item.leadId,
                                  name: item.leadName,
                                  phone: item.phone,
                                  interestedProject: item.projectName,
                                  stage: 'Contacted',
                                  callCount: 1,
                                })
                              )
                            }
                            className={CP_SECONDARY_BTN}
                          >
                            <PhoneCall className="w-3.5 h-3.5 text-emerald-600" />
                            <span>Follow Up</span>
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}

          {/* Sales Advisor Leaderboard */}
          <div className={`${CP_CONTENT_SURFACE} overflow-hidden`}>
            <div className="px-4 py-3 border-b border-slate-200/70 dark:border-white/[0.08] flex items-center justify-between gap-2">
              <div className="min-w-0">
                <h3 className="text-[13px] font-bold text-slate-900 dark:text-white">
                  Sales Advisor Leaderboard
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                  Click any advisor row to open their filtered Leads desk
                </p>
              </div>
            </div>
            <table data-tahoe-grid-table="true" className="w-full text-xs">
              <thead className="bg-slate-50/85 dark:bg-white/[0.03] text-[11px] font-semibold text-slate-600 dark:text-zinc-400">
                <tr>
                  <th className="px-3.5 py-2.5 text-center align-middle whitespace-nowrap">
                    Sales Advisor
                  </th>
                  <th className="px-3 py-2.5 text-center align-middle whitespace-nowrap">
                    Assigned
                  </th>
                  <th className="hidden @[520px]:table-cell px-3 py-2.5 text-center align-middle whitespace-nowrap">
                    Uncalled
                  </th>
                  <th className="hidden @[620px]:table-cell px-3 py-2.5 text-center align-middle whitespace-nowrap">
                    Overdue
                  </th>
                  <th className="hidden @[740px]:table-cell px-3 py-2.5 text-center align-middle whitespace-nowrap">
                    Calls (Twilio / Manual)
                  </th>
                  <th className="px-3 py-2.5 text-center align-middle whitespace-nowrap">
                    Connect %
                  </th>
                  <th className="hidden @[860px]:table-cell px-3 py-2.5 text-center align-middle whitespace-nowrap">
                    Avg Talk
                  </th>
                  <th className="hidden @[940px]:table-cell px-3 py-2.5 text-center align-middle whitespace-nowrap">
                    Visits
                  </th>
                  <th className="px-3.5 py-2.5 text-center align-middle whitespace-nowrap">
                    Booked Value
                  </th>
                </tr>
              </thead>
              <tbody>
                {analytics.repLeaderboard.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="px-4 py-6 text-center text-slate-400">
                      No advisor activity in this period yet
                    </td>
                  </tr>
                ) : (
                  analytics.repLeaderboard.map((rep) => (
                    <tr
                      key={rep.name}
                      onClick={() =>
                        onDrillToRep(rep.name === 'Unassigned' ? 'unassigned' : rep.name)
                      }
                      className="hover:bg-slate-50/85 dark:hover:bg-white/[0.03] cursor-pointer transition-colors"
                    >
                      <td className="px-3.5 py-3 text-left align-middle">
                        <div className="inline-flex items-center gap-1.5 font-semibold text-slate-900 dark:text-zinc-100 whitespace-normal break-words">
                          <span>{rep.name}</span>
                          <ArrowUpRight className="w-3 h-3 text-slate-400 shrink-0" />
                        </div>
                        <div className="@[940px]:hidden mt-0.5 flex flex-wrap gap-x-2.5 gap-y-0.5 text-[10.5px] text-slate-500 dark:text-zinc-400 tabular-nums">
                          <span className="@[520px]:hidden">Uncalled: {rep.uncalledLeads}</span>
                          <span className="@[620px]:hidden">Overdue: {rep.overdueFollowUps}</span>
                          <span className="@[740px]:hidden">Calls: {rep.totalCalls}</span>
                          <span className="@[860px]:hidden">
                            Avg: {formatCallDuration(rep.avgTalkSeconds)}
                          </span>
                          <span>Visits: {rep.siteVisitsCount}</span>
                        </div>
                      </td>
                      <td className="px-3 py-3 text-center align-middle tabular-nums text-slate-700 dark:text-zinc-300">
                        {rep.assignedLeads}
                      </td>
                      <td className="hidden @[520px]:table-cell px-3 py-3 text-center align-middle tabular-nums text-amber-700 dark:text-amber-400">
                        {rep.uncalledLeads}
                      </td>
                      <td className="hidden @[620px]:table-cell px-3 py-3 text-center align-middle tabular-nums text-rose-600 dark:text-rose-400">
                        {rep.overdueFollowUps}
                      </td>
                      <td className="hidden @[740px]:table-cell px-3 py-3 text-center align-middle tabular-nums text-slate-700 dark:text-zinc-300">
                        {rep.totalCalls} ({rep.twilioCalls} / {rep.manualCalls})
                      </td>
                      <td className="px-3 py-3 text-center align-middle tabular-nums font-semibold text-emerald-700 dark:text-emerald-400">
                        {rep.connectRatePct}%
                      </td>
                      <td className="hidden @[860px]:table-cell px-3 py-3 text-center align-middle tabular-nums text-slate-600 dark:text-zinc-400">
                        {formatCallDuration(rep.avgTalkSeconds)}
                      </td>
                      <td className="hidden @[940px]:table-cell px-3 py-3 text-center align-middle tabular-nums text-sky-700 dark:text-sky-400">
                        {rep.siteVisitsCount}
                      </td>
                      <td className="px-3.5 py-3 text-center align-middle tabular-nums font-bold text-slate-900 dark:text-zinc-100">
                        {rep.bookedValue > 0 ? formatCompactMoney(rep.bookedValue, 'INR') : '0'}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {/* Live Follow-Up & SLA Radar */}
          <div className="grid grid-cols-1 @[820px]:grid-cols-2 gap-3">
            <div className={`${CP_CONTENT_SURFACE} p-4 space-y-3`}>
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-[13px] font-bold text-slate-900 dark:text-white">
                  Overdue Follow-Ups ({analytics.slaRadar.overdueFollowUps.length})
                </h3>
                <span className="text-[11px] text-rose-600 dark:text-rose-400 font-semibold">
                  Highest call priority
                </span>
              </div>
              {analytics.slaRadar.overdueFollowUps.length === 0 ? (
                <div className="py-5 text-center text-slate-400">
                  No overdue follow-ups right now
                </div>
              ) : (
                <div className="space-y-2 max-h-72 overflow-y-auto">
                  {analytics.slaRadar.overdueFollowUps.map((item) => (
                    <div
                      key={item._id}
                      className="p-2.5 rounded-xl border border-slate-200/80 dark:border-white/[0.08] flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <div className="font-semibold text-slate-900 dark:text-zinc-100 whitespace-normal break-words leading-snug">
                          {item.name}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-zinc-400 whitespace-normal break-words leading-snug">
                          {item.assignedAgentName || 'Unassigned'} ·{' '}
                          {item.interestedProject || item.stage}
                        </div>
                        {item.nextFollowUpAt && (
                          <div className="text-[11px] text-rose-600 dark:text-rose-400 flex items-center gap-1 mt-0.5 tabular-nums">
                            <Clock className="w-3 h-3" />
                            <span>Due {formatShortDateTime(item.nextFollowUpAt)}</span>
                          </div>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => onStartCall(toCallableLead(item))}
                        className={CP_SECONDARY_BTN}
                      >
                        <PhoneCall className="w-3.5 h-3.5 text-emerald-600" />
                        <span>Call Now</span>
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className={`${CP_CONTENT_SURFACE} p-4 space-y-3`}>
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-[13px] font-bold text-slate-900 dark:text-white">
                  Uncalled New Leads ({analytics.slaRadar.uncalledNewLeads.length})
                </h3>
                <span className="text-[11px] text-sky-700 dark:text-sky-400 font-semibold">
                  Speed-to-lead queue
                </span>
              </div>
              {analytics.slaRadar.uncalledNewLeads.length === 0 ? (
                <div className="py-5 text-center text-slate-400">
                  All active leads have been dialed at least once
                </div>
              ) : (
                <div className="space-y-2 max-h-72 overflow-y-auto">
                  {analytics.slaRadar.uncalledNewLeads.map((item) => (
                    <div
                      key={item._id}
                      className="p-2.5 rounded-xl border border-slate-200/80 dark:border-white/[0.08] flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <div className="font-semibold text-slate-900 dark:text-zinc-100 whitespace-normal break-words leading-snug">
                          {item.name}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-zinc-400 whitespace-normal break-words leading-snug">
                          {item.assignedAgentName || 'Unassigned'} · {item.source || 'Direct'}
                          {item.interestedProject ? ` · ${item.interestedProject}` : ''}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => onStartCall(toCallableLead(item))}
                        className={CP_SECONDARY_BTN}
                      >
                        <PhoneCall className="w-3.5 h-3.5 text-emerald-600" />
                        <span>Call Now</span>
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Batch & Source ROI Comparison */}
          <div className="grid grid-cols-1 @[820px]:grid-cols-2 gap-3">
            <div className={`${CP_CONTENT_SURFACE} overflow-hidden`}>
              <div className="px-4 py-3 border-b border-slate-200/70 dark:border-white/[0.08]">
                <h3 className="text-[13px] font-bold text-slate-900 dark:text-white">
                  Batch Performance ROI
                </h3>
              </div>
              <table data-tahoe-grid-table="true" className="w-full text-xs">
                <thead className="bg-slate-50/85 dark:bg-white/[0.03] text-[11px] font-semibold text-slate-600 dark:text-zinc-400">
                  <tr>
                    <th className="px-3.5 py-2.5 text-center align-middle whitespace-nowrap">
                      Batch
                    </th>
                    <th className="px-3 py-2.5 text-center align-middle whitespace-nowrap">
                      Leads
                    </th>
                    <th className="hidden @[480px]:table-cell px-3 py-2.5 text-center align-middle whitespace-nowrap">
                      Called %
                    </th>
                    <th className="hidden @[560px]:table-cell px-3 py-2.5 text-center align-middle whitespace-nowrap">
                      Visits
                    </th>
                    <th className="px-3.5 py-2.5 text-center align-middle whitespace-nowrap">
                      Booked
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {analytics.batchRoi.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-4 py-5 text-center text-slate-400">
                        No batch data yet
                      </td>
                    </tr>
                  ) : (
                    analytics.batchRoi.map((b) => (
                      <tr
                        key={b.name}
                        onClick={() => onDrillToBatch(b.name)}
                        className="hover:bg-slate-50/85 dark:hover:bg-white/[0.03] cursor-pointer"
                      >
                        <td className="px-3.5 py-2.5 text-left align-middle font-semibold text-slate-900 dark:text-zinc-100 whitespace-normal break-words">
                          {b.name}
                        </td>
                        <td className="px-3 py-2.5 text-center align-middle tabular-nums">
                          {b.leadsCount}
                        </td>
                        <td className="hidden @[480px]:table-cell px-3 py-2.5 text-center align-middle tabular-nums">
                          {b.calledPct}%
                        </td>
                        <td className="hidden @[560px]:table-cell px-3 py-2.5 text-center align-middle tabular-nums">
                          {b.siteVisitsCount}
                        </td>
                        <td className="px-3.5 py-2.5 text-center align-middle tabular-nums font-bold text-emerald-700 dark:text-emerald-400">
                          {b.bookedCount} ({b.conversionRatePct}%)
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            <div className={`${CP_CONTENT_SURFACE} overflow-hidden`}>
              <div className="px-4 py-3 border-b border-slate-200/70 dark:border-white/[0.08]">
                <h3 className="text-[13px] font-bold text-slate-900 dark:text-white">
                  Lead Source ROI
                </h3>
              </div>
              <table data-tahoe-grid-table="true" className="w-full text-xs">
                <thead className="bg-slate-50/85 dark:bg-white/[0.03] text-[11px] font-semibold text-slate-600 dark:text-zinc-400">
                  <tr>
                    <th className="px-3.5 py-2.5 text-center align-middle whitespace-nowrap">
                      Source
                    </th>
                    <th className="px-3 py-2.5 text-center align-middle whitespace-nowrap">
                      Leads
                    </th>
                    <th className="hidden @[480px]:table-cell px-3 py-2.5 text-center align-middle whitespace-nowrap">
                      Called %
                    </th>
                    <th className="hidden @[560px]:table-cell px-3 py-2.5 text-center align-middle whitespace-nowrap">
                      Visits
                    </th>
                    <th className="px-3.5 py-2.5 text-center align-middle whitespace-nowrap">
                      Booked
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {analytics.sourceRoi.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-4 py-5 text-center text-slate-400">
                        No source data yet
                      </td>
                    </tr>
                  ) : (
                    analytics.sourceRoi.map((s) => (
                      <tr key={s.name}>
                        <td className="px-3.5 py-2.5 text-left align-middle font-semibold text-slate-900 dark:text-zinc-100 whitespace-normal break-words">
                          {s.name}
                        </td>
                        <td className="px-3 py-2.5 text-center align-middle tabular-nums">
                          {s.leadsCount}
                        </td>
                        <td className="hidden @[480px]:table-cell px-3 py-2.5 text-center align-middle tabular-nums">
                          {s.calledPct}%
                        </td>
                        <td className="hidden @[560px]:table-cell px-3 py-2.5 text-center align-middle tabular-nums">
                          {s.siteVisitsCount}
                        </td>
                        <td className="px-3.5 py-2.5 text-center align-middle tabular-nums font-bold text-emerald-700 dark:text-emerald-400">
                          {s.bookedCount} ({s.conversionRatePct}%)
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
};
