'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { apiClient } from '@/lib/api';
import { RealEstateIntelligenceSummary } from '@/types/realEstate';
import {
  AlertTriangle,
  Brain,
  Copy,
  RefreshCw,
  Send,
  ShieldAlert,
  Sparkles,
  TrendingUp
} from 'lucide-react';
import {
  RE_BTN_PRIMARY,
  RE_BTN_SECONDARY,
  RE_CARD,
  RE_INPUT,
  RE_SURFACE,
  ReEmptyState,
  ReToastBanner,
  useReToast
} from '../shared/RealEstatePrimitives';
import { extractErrorMessage, formatCompactMoney } from '../shared/realEstateUtils';

const OBJECTION_COUNTERS = [
  {
    title: 'Price Too High vs Neighborhood',
    script:
      'While per-sqft quote reflects lower-density luxury carpet efficiency (72% vs 62% typical), the effective usable carpet rate works out 8% lower—plus 70% RERA Escrow protection & certified Tier-1 handover timelines.'
  },
  {
    title: 'Want to Wait for Interest Rate Drop',
    script:
      'Floor-rise and next-slab escalations add 4–6% every 90 days. Locking today on a Construction-Linked Plan with an early-bird waiver preserves today’s base price while letting you refinance later at zero penalty.'
  },
  {
    title: 'Possession Delay Concerns',
    script:
      'All tower slabs are tracked live with Form-1 Architect Certifications and ring-fenced inside our MahaRERA/DLD 70% Construction Escrow Account—meaning funds are strictly locked to site execution.'
  }
];

export function RealEstateIntelligenceView() {
  const { toast, showToast, clearToast } = useReToast();
  const [summary, setSummary] = useState<RealEstateIntelligenceSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [nudgingLeadId, setNudgingLeadId] = useState<string | null>(null);
  const [customNote, setCustomNote] = useState('');

  const fetchSummary = useCallback(async (showSpinner = true) => {
    try {
      if (showSpinner) setLoading(true);
      const res = await apiClient<{ success: boolean; summary: RealEstateIntelligenceSummary }>(
        '/api/real-estate/intelligence/summary'
      );
      if (res?.summary) setSummary(res.summary);
    } catch (err) {
      showToast(extractErrorMessage(err, 'Failed to load Pipo Intelligence summary.'), 'error');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    void Promise.resolve().then(() => fetchSummary(false));
  }, [fetchSummary]);

  const handleSendNudge = async (
    leadId: string,
    leadName: string,
    defaultMsg: string
  ) => {
    try {
      setNudgingLeadId(leadId);
      const message = customNote.trim() || defaultMsg;
      const res = await apiClient<{ success: boolean; whatsappUrl: string | null }>(
        '/api/real-estate/intelligence/nudge',
        {
          method: 'POST',
          body: JSON.stringify({ leadId, message })
        }
      );
      showToast(`Logged Pipo Recovery Nudge & cleared SLA warning for ${leadName}.`);
      if (res?.whatsappUrl) {
        window.open(res.whatsappUrl, '_blank', 'noopener,noreferrer');
      }
      await fetchSummary();
    } catch (err) {
      showToast(extractErrorMessage(err, 'Failed to dispatch recovery nudge.'), 'error');
    } finally {
      setNudgingLeadId(null);
    }
  };

  const handleCopyCounter = async (script: string, title: string) => {
    try {
      await navigator.clipboard.writeText(script);
      showToast(`Copied "${title}" script to clipboard.`);
    } catch {
      showToast('Clipboard access blocked by browser.', 'info');
    }
  };

  return (
    <div className="p-4 sm:p-6 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white tracking-tight flex items-center gap-2.5">
            <Brain className="w-6 h-6 text-emerald-500 shrink-0" />
            Pipo AI Developer Intelligence &amp; Revenue Recovery
          </h1>
          <p className="text-xs text-slate-500 dark:text-zinc-400 mt-1">
            Live Inventory-to-Lead Matchmaking · Dynamic Escalation Benchmarks · Automated SLA Nudge Dispatch
          </p>
        </div>

        <button type="button" onClick={() => fetchSummary(true)} disabled={loading} className={RE_BTN_SECONDARY}>
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          Recompute Live Signals
        </button>
      </div>

      {/* Live Risk Signals */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className={`${RE_CARD} p-4`}>
          <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-zinc-400">
            SLA Attention Alerts
          </p>
          <p className="text-2xl font-extrabold text-amber-600 dark:text-amber-400 mt-1.5">
            {summary?.slaBreachesCount ?? 0} Leads
          </p>
          <p className="text-[11px] text-slate-500 dark:text-zinc-400 mt-1">Warning or breached response SLA</p>
        </div>

        <div className={`${RE_CARD} p-4`}>
          <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-zinc-400">
            Active Sales Deals
          </p>
          <p className="text-2xl font-extrabold text-emerald-600 dark:text-emerald-400 mt-1.5">
            {summary?.activeDealsCount ?? 0}
          </p>
          <p className="text-[11px] text-slate-500 dark:text-zinc-400 mt-1">Tokened &amp; negotiation bookings</p>
        </div>

        <div className={`${RE_CARD} p-4`}>
          <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-zinc-400">
            Uncollected Demands
          </p>
          <p className="text-2xl font-extrabold text-slate-900 dark:text-white mt-1.5">
            {summary?.overdueDemandsCount ?? 0}
          </p>
          <p className="text-[11px] text-slate-500 dark:text-zinc-400 mt-1">Pending tranche follow-ups</p>
        </div>

        <div className={`${RE_CARD} p-4`}>
          <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-zinc-400">
            Avg Site Progress
          </p>
          <p className="text-2xl font-extrabold text-slate-900 dark:text-white mt-1.5">
            {summary?.avgConstructionProgressPct ?? 0}%
          </p>
          <p className="text-[11px] text-slate-500 dark:text-zinc-400 mt-1">
            {summary?.openSnagsCount ?? 0} handover snag(s) open
          </p>
        </div>
      </div>

      {loading ? (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className={`${RE_CARD} h-72 animate-pulse`} />
          <div className={`${RE_CARD} h-72 animate-pulse`} />
        </div>
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
          {/* Revenue Recovery Matchmaking */}
          <div className="xl:col-span-2 space-y-4">
            <div className={`${RE_SURFACE} p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3`}>
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-emerald-500 shrink-0" />
                <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                  High-Intent Buyers Matched to Available Units
                </h2>
              </div>
              <input
                type="text"
                value={customNote}
                onChange={(e) => setCustomNote(e.target.value)}
                placeholder="Optional custom WhatsApp nudge override..."
                className={`${RE_INPUT} sm:w-72`}
              />
            </div>

            {!summary || summary.recoveryOpportunities.length === 0 ? (
              <ReEmptyState
                icon={<Brain className="w-5 h-5" />}
                title="All leads healthy or converted"
                description="Add active CRM inquiries or available units to trigger automated Pipo budget-to-unit matching."
              />
            ) : (
              <div className="space-y-3">
                {summary.recoveryOpportunities.map((opp) => (
                  <div key={opp.leadId} className={`${RE_CARD} p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4`}>
                    <div className="space-y-1.5 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-bold text-slate-900 dark:text-white">{opp.name}</span>
                        <span className="px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 text-[10px] font-bold">
                          AI Score {opp.score}/100
                        </span>
                        {opp.slaStatus !== 'healthy' && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-rose-500/15 text-rose-600 dark:text-rose-400 text-[10px] font-bold">
                            <ShieldAlert className="w-3 h-3" /> SLA {opp.slaStatus}
                          </span>
                        )}
                        <span className="text-[11px] text-slate-500 dark:text-zinc-400">{opp.stage}</span>
                      </div>

                      <p className="text-xs font-medium text-emerald-700 dark:text-emerald-400">{opp.opportunity}</p>

                      <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                        {opp.lastInterest}
                        {opp.matchedUnit && (
                          <span>
                            {' · '}Value: <strong>{formatCompactMoney(opp.matchedUnit.totalAgreementValue, opp.matchedUnit.currency)}</strong>
                          </span>
                        )}
                      </p>
                    </div>

                    <button
                      type="button"
                      disabled={nudgingLeadId === opp.leadId}
                      onClick={() => handleSendNudge(opp.leadId, opp.name, opp.suggestedAction)}
                      className={`${RE_BTN_PRIMARY} shrink-0`}
                    >
                      <Send className="w-3.5 h-3.5" />
                      {nudgingLeadId === opp.leadId ? 'Sending...' : 'Send Recovery Nudge'}
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Right Column: Dynamic Pricing Benchmarks & Objection Library */}
          <div className="space-y-5">
            <div className={`${RE_CARD} p-5 space-y-4`}>
              <div className="flex items-center gap-2">
                <TrendingUp className="w-4 h-4 text-emerald-500" />
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  Live Absorption &amp; Price Guidance
                </h3>
              </div>

              {(summary?.priceBenchmarks || []).length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-zinc-400">No project inventory loaded yet.</p>
              ) : (
                <div className="space-y-3">
                  {summary?.priceBenchmarks.map((pb) => (
                    <div
                      key={pb.projectName}
                      className="p-3 rounded-xl bg-slate-50 dark:bg-[#111216] border border-slate-200/70 dark:border-white/[0.06] space-y-1.5"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-slate-900 dark:text-white">{pb.projectName}</span>
                        <span className="text-[11px] font-extrabold text-emerald-600 dark:text-emerald-400">
                          {pb.absorptionPct}% Absorbed
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-600 dark:text-zinc-300 leading-relaxed">
                        {pb.recommendation}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className={`${RE_CARD} p-5 space-y-3`}>
              <div className="flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-500" />
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  Executive Objection Counters
                </h3>
              </div>

              <div className="space-y-2.5">
                {OBJECTION_COUNTERS.map((obj) => (
                  <div
                    key={obj.title}
                    className="p-3 rounded-xl bg-slate-50 dark:bg-[#111216] border border-slate-200/70 dark:border-white/[0.06] space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-slate-800 dark:text-zinc-100">{obj.title}</span>
                      <button
                        type="button"
                        onClick={() => handleCopyCounter(obj.script, obj.title)}
                        className="text-[10px] font-bold text-emerald-600 dark:text-emerald-400 inline-flex items-center gap-1 hover:underline cursor-pointer shrink-0"
                      >
                        <Copy className="w-3 h-3" /> Copy
                      </button>
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-zinc-400 leading-relaxed">{obj.script}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      <ReToastBanner toast={toast} onClose={clearToast} />
    </div>
  );
}
