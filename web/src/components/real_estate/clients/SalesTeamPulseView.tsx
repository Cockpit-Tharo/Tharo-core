'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { PhoneCall, RefreshCw, Loader2, ArrowUpRight, Clock } from 'lucide-react';
import { apiClient } from '@/lib/api';
import { RealEstateLead, SalesAnalyticsResponse, SalesRadarLead } from '@/types/realEstate';
import { extractErrorMessage, formatCompactMoney } from '../shared/realEstateUtils';
import {
  CLEAN_BTN_PRIMARY,
  CLEAN_BTN_SECONDARY,
  CLEAN_SURFACE_CLASS,
  formatCallDuration,
  formatShortDateTime
} from './clientHelpers';

interface SalesTeamPulseViewProps {
  vertical?: 'developer_os' | 'broker_os';
  onDrillToRep: (repName: string) => void;
  onDrillToBatch: (batchName: string) => void;
  onStartCall: (lead: RealEstateLead) => void;
  onStartCallQueue: () => void;
  onNotify: (message: string, type?: 'success' | 'error' | 'info') => void;
}

export const SalesTeamPulseView: React.FC<SalesTeamPulseViewProps> = ({
  vertical = 'developer_os',
  onDrillToRep,
  onDrillToBatch,
  onStartCall,
  onStartCallQueue,
  onNotify
}) => {
  const [range, setRange] = useState<'today' | '7d' | '30d' | 'all'>('30d');
  const [analytics, setAnalytics] = useState<SalesAnalyticsResponse | null>(null);
  const [loading, setLoading] = useState(true);

  const loadAnalytics = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiClient(`/api/real-estate/sales-analytics?vertical=${vertical}&range=${range}`, {
        headers: { 'x-active-vertical': vertical }
      });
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
  }, [loadAnalytics]);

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
      assignedAgentName: item.assignedAgentName === 'Unassigned' ? undefined : item.assignedAgentName,
      slaStatus: 'healthy',
      callCount: item.callCount,
      createdAt: item.createdAt || new Date().toISOString(),
      updatedAt: new Date().toISOString()
    }) as RealEstateLead;

  const f = analytics?.funnel;

  return (
    <div className="space-y-5 text-xs">
      {/* Top Range & Actions Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex items-center p-1 rounded-xl bg-slate-100 dark:bg-white/[0.04] border border-slate-200/80 dark:border-white/[0.08]">
          {[
            { id: 'today' as const, label: 'Today' },
            { id: '7d' as const, label: 'Last 7 Days' },
            { id: '30d' as const, label: 'Last 30 Days' },
            { id: 'all' as const, label: 'All Time' }
          ].map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setRange(opt.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                range === opt.id
                  ? 'bg-white text-slate-900 shadow-xs dark:bg-[#222229] dark:text-white'
                  : 'text-slate-600 hover:text-slate-900 dark:text-zinc-400'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <button type="button" onClick={() => void loadAnalytics()} className={CLEAN_BTN_SECONDARY}>
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
          <button type="button" onClick={onStartCallQueue} className={CLEAN_BTN_PRIMARY}>
            <PhoneCall className="w-3.5 h-3.5" />
            <span>Start Call Queue</span>
          </button>
        </div>
      </div>

      {loading && !analytics ? (
        <div className={`${CLEAN_SURFACE_CLASS} p-12 flex items-center justify-center gap-2 text-slate-500`}>
          <Loader2 className="w-4 h-4 animate-spin text-emerald-600" />
          <span>Aggregating sales team call and conversion metrics...</span>
        </div>
      ) : f ? (
        <>
          {/* Conversion Funnel Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
            <div className={`${CLEAN_SURFACE_CLASS} p-3.5`}>
              <div className="text-[11px] text-slate-500 dark:text-zinc-400">Universal Database</div>
              <div className="text-lg font-semibold text-slate-900 dark:text-zinc-100 tabular-nums mt-0.5">
                {f.universalDatabase}
              </div>
              <div className="text-[11px] text-slate-400 mt-0.5">Total prospects</div>
            </div>

            <div className={`${CLEAN_SURFACE_CLASS} p-3.5`}>
              <div className="text-[11px] text-slate-500 dark:text-zinc-400">Active Leads</div>
              <div className="text-lg font-semibold text-slate-900 dark:text-zinc-100 tabular-nums mt-0.5">
                {f.activeLeads}
              </div>
              <div className="text-[11px] text-slate-400 mt-0.5">{f.calledLeads} called</div>
            </div>

            <div className={`${CLEAN_SURFACE_CLASS} p-3.5`}>
              <div className="text-[11px] text-slate-500 dark:text-zinc-400">Total Calls Logged</div>
              <div className="text-lg font-semibold text-slate-900 dark:text-zinc-100 tabular-nums mt-0.5">
                {f.totalCalls}
              </div>
              <div className="text-[11px] text-slate-500 dark:text-zinc-400 tabular-nums mt-0.5">
                Twilio {f.twilioCalls} · Manual {f.manualCalls}
              </div>
            </div>

            <div className={`${CLEAN_SURFACE_CLASS} p-3.5`}>
              <div className="text-[11px] text-slate-500 dark:text-zinc-400">Connect Rate</div>
              <div className="text-lg font-semibold text-emerald-700 dark:text-emerald-400 tabular-nums mt-0.5">
                {f.connectRatePct}%
              </div>
              <div className="text-[11px] text-slate-400 tabular-nums mt-0.5">
                Avg talk {formatCallDuration(f.avgTalkSeconds)}
              </div>
            </div>

            <div className={`${CLEAN_SURFACE_CLASS} p-3.5`}>
              <div className="text-[11px] text-slate-500 dark:text-zinc-400">Site Visits</div>
              <div className="text-lg font-semibold text-sky-700 dark:text-sky-400 tabular-nums mt-0.5">
                {f.siteVisitsBooked}
              </div>
              <div className="text-[11px] text-slate-400 tabular-nums mt-0.5">
                {f.siteVisitsCompleted} completed
              </div>
            </div>

            <div className={`${CLEAN_SURFACE_CLASS} p-3.5`}>
              <div className="text-[11px] text-slate-500 dark:text-zinc-400">Bookings &amp; EOI</div>
              <div className="text-lg font-semibold text-emerald-700 dark:text-emerald-400 tabular-nums mt-0.5">
                {f.dealsBooked}
              </div>
              <div className="text-[11px] text-slate-500 dark:text-zinc-400 tabular-nums mt-0.5">
                {f.totalValue > 0 ? formatCompactMoney(f.totalValue, 'INR') : 'No value logged'}
              </div>
            </div>
          </div>

          {/* 15-Minute First-Call TAT SLA Strip */}
          {analytics?.tatStats && (
            <div className={`${CLEAN_SURFACE_CLASS} p-4 flex flex-wrap items-center justify-between gap-4`}>
              <div>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-zinc-100">
                  15-Minute Calling TAT SLA
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                  Speed-to-lead compliance across incoming portal, WhatsApp and ad enquiries
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-6 tabular-nums">
                <div>
                  <div className="text-[11px] text-slate-500 dark:text-zinc-400">Within 15m</div>
                  <div className="text-base font-semibold text-emerald-700 dark:text-emerald-400">
                    {analytics.tatStats.tatCompliancePct}%
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-slate-500 dark:text-zinc-400">Avg First Call</div>
                  <div className="text-base font-semibold text-slate-900 dark:text-zinc-100">
                    {analytics.tatStats.avgFirstCallTatMinutes}m
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-slate-500 dark:text-zinc-400">Currently Breached</div>
                  <div className="text-base font-semibold text-rose-600 dark:text-rose-400">
                    {analytics.tatStats.currentlyBreachedCount}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Developer Registration Acceptance & Expiry Watch (Channel Partner OS) */}
          {(vertical === 'broker_os' || (analytics?.developerRegistrations?.total || 0) > 0) &&
            analytics?.developerRegistrations && (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <div className={`${CLEAN_SURFACE_CLASS} overflow-hidden`}>
                  <div className="px-4 py-3 border-b border-slate-200/80 dark:border-white/[0.08] flex items-center justify-between">
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-zinc-100">
                      Developer Registration Acceptance ({analytics.developerRegistrations.acceptanceRatePct}%)
                    </h3>
                    <span className="text-[11px] text-slate-500 dark:text-zinc-400 tabular-nums">
                      {analytics.developerRegistrations.accepted}/{analytics.developerRegistrations.total} accepted
                    </span>
                  </div>
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50/90 dark:bg-white/[0.03] border-b border-slate-200/80 dark:border-white/[0.08] text-slate-600 dark:text-zinc-400">
                      <tr>
                        <th className="px-4 py-2 font-semibold">Developer</th>
                        <th className="px-3 py-2 font-semibold text-right">Submitted</th>
                        <th className="px-3 py-2 font-semibold text-right">Accepted</th>
                        <th className="px-3 py-2 font-semibold text-right">Rejected</th>
                        <th className="px-4 py-2 font-semibold text-right">Accept %</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-white/[0.06]">
                      {analytics.developerRegistrations.byDeveloper.length === 0 ? (
                        <tr>
                          <td colSpan={5} className="px-4 py-5 text-center text-slate-400">
                            No developer registrations logged yet
                          </td>
                        </tr>
                      ) : (
                        analytics.developerRegistrations.byDeveloper.map((d) => (
                          <tr key={d.developerName}>
                            <td className="px-4 py-2.5 font-medium text-slate-900 dark:text-zinc-100">
                              {d.developerName}
                            </td>
                            <td className="px-3 py-2.5 text-right tabular-nums">{d.total}</td>
                            <td className="px-3 py-2.5 text-right tabular-nums text-emerald-700 dark:text-emerald-400">
                              {d.accepted}
                            </td>
                            <td className="px-3 py-2.5 text-right tabular-nums text-rose-600 dark:text-rose-400">
                              {d.rejected}
                            </td>
                            <td className="px-4 py-2.5 text-right tabular-nums font-semibold">
                              {d.acceptanceRatePct}%
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>

                <div className={`${CLEAN_SURFACE_CLASS} p-4 space-y-3`}>
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-zinc-100">
                      Tag Validity Expiring Soon ({analytics.developerRegistrations.expiringSoonCount})
                    </h3>
                    <span className="text-[11px] text-amber-700 dark:text-amber-400 font-medium">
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
                          className="p-2.5 rounded-lg border border-slate-200/80 dark:border-white/[0.08] flex items-center justify-between gap-3"
                        >
                          <div className="min-w-0">
                            <div className="font-semibold text-slate-900 dark:text-zinc-100 truncate">
                              {item.leadName} · {item.developerName}
                            </div>
                            <div className="text-[11px] text-slate-500 dark:text-zinc-400 truncate">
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
                                  callCount: 1
                                })
                              )
                            }
                            className={CLEAN_BTN_SECONDARY}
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
          <div className={`${CLEAN_SURFACE_CLASS} overflow-hidden`}>
            <div className="px-4 py-3 border-b border-slate-200/80 dark:border-white/[0.08] flex items-center justify-between">
              <div>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-zinc-100">
                  Sales Advisor Leaderboard
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                  Click any advisor row to open their filtered Leads desk
                </p>
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50/90 dark:bg-white/[0.03] border-b border-slate-200/80 dark:border-white/[0.08] text-slate-600 dark:text-zinc-400">
                  <tr>
                    <th className="px-4 py-2.5 font-semibold">Sales Advisor</th>
                    <th className="px-3 py-2.5 font-semibold text-right">Assigned</th>
                    <th className="px-3 py-2.5 font-semibold text-right">Uncalled</th>
                    <th className="px-3 py-2.5 font-semibold text-right">Overdue</th>
                    <th className="px-3 py-2.5 font-semibold text-right">Calls (Twilio / Manual)</th>
                    <th className="px-3 py-2.5 font-semibold text-right">Connect %</th>
                    <th className="px-3 py-2.5 font-semibold text-right">Avg Talk</th>
                    <th className="px-3 py-2.5 font-semibold text-right">Visits</th>
                    <th className="px-4 py-2.5 font-semibold text-right">Booked Value</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-white/[0.06]">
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
                        onClick={() => onDrillToRep(rep.name === 'Unassigned' ? 'unassigned' : rep.name)}
                        className="hover:bg-slate-50/80 dark:hover:bg-white/[0.03] cursor-pointer transition-colors"
                      >
                        <td className="px-4 py-3 font-semibold text-slate-900 dark:text-zinc-100 flex items-center gap-1.5">
                          <span>{rep.name}</span>
                          <ArrowUpRight className="w-3 h-3 text-slate-400" />
                        </td>
                        <td className="px-3 py-3 text-right tabular-nums text-slate-700 dark:text-zinc-300">
                          {rep.assignedLeads}
                        </td>
                        <td className="px-3 py-3 text-right tabular-nums text-amber-700 dark:text-amber-400">
                          {rep.uncalledLeads}
                        </td>
                        <td className="px-3 py-3 text-right tabular-nums text-rose-600 dark:text-rose-400">
                          {rep.overdueFollowUps}
                        </td>
                        <td className="px-3 py-3 text-right tabular-nums text-slate-700 dark:text-zinc-300">
                          {rep.totalCalls} ({rep.twilioCalls} / {rep.manualCalls})
                        </td>
                        <td className="px-3 py-3 text-right tabular-nums font-semibold text-emerald-700 dark:text-emerald-400">
                          {rep.connectRatePct}%
                        </td>
                        <td className="px-3 py-3 text-right tabular-nums text-slate-600 dark:text-zinc-400">
                          {formatCallDuration(rep.avgTalkSeconds)}
                        </td>
                        <td className="px-3 py-3 text-right tabular-nums text-sky-700 dark:text-sky-400">
                          {rep.siteVisitsCount}
                        </td>
                        <td className="px-4 py-3 text-right tabular-nums font-semibold text-slate-900 dark:text-zinc-100">
                          {rep.bookedValue > 0 ? formatCompactMoney(rep.bookedValue, 'INR') : '0'}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Live Follow-Up & SLA Radar */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className={`${CLEAN_SURFACE_CLASS} p-4 space-y-3`}>
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-zinc-100">
                  Overdue Follow-Ups ({analytics.slaRadar.overdueFollowUps.length})
                </h3>
                <span className="text-[11px] text-rose-600 dark:text-rose-400 font-medium">
                  Highest call priority
                </span>
              </div>
              {analytics.slaRadar.overdueFollowUps.length === 0 ? (
                <div className="py-6 text-center text-slate-400">
                  No overdue follow-ups right now
                </div>
              ) : (
                <div className="space-y-2 max-h-72 overflow-y-auto">
                  {analytics.slaRadar.overdueFollowUps.map((item) => (
                    <div
                      key={item._id}
                      className="p-2.5 rounded-lg border border-slate-200/80 dark:border-white/[0.08] flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <div className="font-semibold text-slate-900 dark:text-zinc-100 truncate">
                          {item.name}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-zinc-400 truncate">
                          {item.assignedAgentName || 'Unassigned'} · {item.interestedProject || item.stage}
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
                        className={CLEAN_BTN_SECONDARY}
                      >
                        <PhoneCall className="w-3.5 h-3.5 text-emerald-600" />
                        <span>Call Now</span>
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className={`${CLEAN_SURFACE_CLASS} p-4 space-y-3`}>
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-zinc-100">
                  Uncalled New Leads ({analytics.slaRadar.uncalledNewLeads.length})
                </h3>
                <span className="text-[11px] text-sky-700 dark:text-sky-400 font-medium">
                  Speed-to-lead queue
                </span>
              </div>
              {analytics.slaRadar.uncalledNewLeads.length === 0 ? (
                <div className="py-6 text-center text-slate-400">
                  All active leads have been dialed at least once
                </div>
              ) : (
                <div className="space-y-2 max-h-72 overflow-y-auto">
                  {analytics.slaRadar.uncalledNewLeads.map((item) => (
                    <div
                      key={item._id}
                      className="p-2.5 rounded-lg border border-slate-200/80 dark:border-white/[0.08] flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <div className="font-semibold text-slate-900 dark:text-zinc-100 truncate">
                          {item.name}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-zinc-400 truncate">
                          {item.assignedAgentName || 'Unassigned'} · {item.source || 'Direct'}{' '}
                          {item.interestedProject ? `· ${item.interestedProject}` : ''}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => onStartCall(toCallableLead(item))}
                        className={CLEAN_BTN_SECONDARY}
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
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className={`${CLEAN_SURFACE_CLASS} overflow-hidden`}>
              <div className="px-4 py-3 border-b border-slate-200/80 dark:border-white/[0.08]">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-zinc-100">
                  Batch Performance ROI
                </h3>
              </div>
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50/90 dark:bg-white/[0.03] border-b border-slate-200/80 dark:border-white/[0.08] text-slate-600 dark:text-zinc-400">
                  <tr>
                    <th className="px-4 py-2 font-semibold">Batch</th>
                    <th className="px-3 py-2 font-semibold text-right">Leads</th>
                    <th className="px-3 py-2 font-semibold text-right">Called %</th>
                    <th className="px-3 py-2 font-semibold text-right">Visits</th>
                    <th className="px-4 py-2 font-semibold text-right">Booked</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-white/[0.06]">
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
                        className="hover:bg-slate-50/80 dark:hover:bg-white/[0.03] cursor-pointer"
                      >
                        <td className="px-4 py-2.5 font-medium text-slate-900 dark:text-zinc-100">
                          {b.name}
                        </td>
                        <td className="px-3 py-2.5 text-right tabular-nums">{b.leadsCount}</td>
                        <td className="px-3 py-2.5 text-right tabular-nums">{b.calledPct}%</td>
                        <td className="px-3 py-2.5 text-right tabular-nums">{b.siteVisitsCount}</td>
                        <td className="px-4 py-2.5 text-right tabular-nums font-semibold text-emerald-700 dark:text-emerald-400">
                          {b.bookedCount} ({b.conversionRatePct}%)
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            <div className={`${CLEAN_SURFACE_CLASS} overflow-hidden`}>
              <div className="px-4 py-3 border-b border-slate-200/80 dark:border-white/[0.08]">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-zinc-100">
                  Lead Source ROI
                </h3>
              </div>
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50/90 dark:bg-white/[0.03] border-b border-slate-200/80 dark:border-white/[0.08] text-slate-600 dark:text-zinc-400">
                  <tr>
                    <th className="px-4 py-2 font-semibold">Source</th>
                    <th className="px-3 py-2 font-semibold text-right">Leads</th>
                    <th className="px-3 py-2 font-semibold text-right">Called %</th>
                    <th className="px-3 py-2 font-semibold text-right">Visits</th>
                    <th className="px-4 py-2 font-semibold text-right">Booked</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-white/[0.06]">
                  {analytics.sourceRoi.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-4 py-5 text-center text-slate-400">
                        No source data yet
                      </td>
                    </tr>
                  ) : (
                    analytics.sourceRoi.map((s) => (
                      <tr key={s.name}>
                        <td className="px-4 py-2.5 font-medium text-slate-900 dark:text-zinc-100">
                          {s.name}
                        </td>
                        <td className="px-3 py-2.5 text-right tabular-nums">{s.leadsCount}</td>
                        <td className="px-3 py-2.5 text-right tabular-nums">{s.calledPct}%</td>
                        <td className="px-3 py-2.5 text-right tabular-nums">{s.siteVisitsCount}</td>
                        <td className="px-4 py-2.5 text-right tabular-nums font-semibold text-emerald-700 dark:text-emerald-400">
                          {s.bookedCount} ({s.conversionRatePct}%)
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      ) : null}
    </div>
  );
};
