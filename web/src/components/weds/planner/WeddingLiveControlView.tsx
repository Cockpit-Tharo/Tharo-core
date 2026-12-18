'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  Bell,
  Clock,
  MapPin,
  Pin,
  Radio,
  RefreshCw,
  RotateCcw,
  Send,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { weddingApiFetch } from '@/weds/lib/apiClient';
import { SalonKpiCard, SalonKpiStrip } from '@/components/salon/shared/SalonKpiStrip';
import { SalonToolbarBar } from '@/components/salon/shared/SalonToolbarPrimitives';
import { SalonSegmentedControl } from '@/components/salon/shared/SalonSegmentedControl';
import { SalonSelect } from '@/components/salon/shared/SalonSelect';
import { SalonSplitInspector } from '@/components/salon/shared/SalonSplitInspector';
import { WeddingTahoeToggle } from './WeddingFormControls';

interface WeddingLiveControlViewProps {
  wedding: any;
  ceremonies: any[];
  showKpiWidgets: boolean;
  onRefresh: () => Promise<void> | void;
}

export function WeddingLiveControlView({
  wedding,
  ceremonies,
  showKpiWidgets,
  onRefresh,
}: WeddingLiveControlViewProps) {
  const [selectedCeremonyId, setSelectedCeremonyId] = useState<string>(
    ceremonies[0]?._id ? String(ceremonies[0]._id) : ''
  );
  const [delayScope, setDelayScope] = useState<'cascade' | 'isolate'>('cascade');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  // Configurable live adjustment / contingency drawer + WhatsApp automation summary
  const [adjustOpen, setAdjustOpen] = useState(false);
  const [notifyWhatsApp, setNotifyWhatsApp] = useState(true);
  const [includePendingVenue, setIncludePendingVenue] = useState(false);
  const [selectedPlanId, setSelectedPlanId] = useState('');
  const [customReason, setCustomReason] = useState('');
  const [customVenueName, setCustomVenueName] = useState('');
  const [customVenueMapUrl, setCustomVenueMapUrl] = useState('');
  const [customDelayMins, setCustomDelayMins] = useState(0);
  const [customWaMessage, setCustomWaMessage] = useState('');

  const [reminderStats, setReminderStats] = useState<{
    queuedPrep: number;
    queuedNudge: number;
    queuedLive: number;
    completedCount: number;
    gateDiagnostics?: {
      gate1Skipped: number;
      gate2Skipped: number;
      gate3Suppressed: number;
      cancelledNudges: number;
      prepDisabledCancelled?: number;
    };
    recentJobs: any[];
  } | null>(null);

  const loadReminderStats = useCallback(async () => {
    if (!wedding?._id) return;
    try {
      const res = await weddingApiFetch(`/planner/weddings/${encodeURIComponent(wedding._id)}/reminders/log`);
      setReminderStats(res);
    } catch {
      // ignore background stats fetch failure
    }
  }, [wedding?._id]);

  useEffect(() => {
    loadReminderStats();
  }, [loadReminderStats]);

  useEffect(() => {
    const exists = ceremonies.some((c) => String(c._id) === selectedCeremonyId);
    if ((!selectedCeremonyId || !exists) && ceremonies[0]?._id) {
      setSelectedCeremonyId(String(ceremonies[0]._id));
    }
  }, [wedding?._id, ceremonies, selectedCeremonyId]);

  const activeCeremony = ceremonies.find((c) => String(c._id) === selectedCeremonyId) || ceremonies[0];

  const openAdjustDrawer = (ceremony?: any) => {
    const target = ceremony || activeCeremony;
    if (!target) return;
    setSelectedCeremonyId(String(target._id));
    setSelectedPlanId(target.activeContingencyId || '');
    setCustomReason(target.activeNoticeReason || '');
    setCustomVenueName(target.backupVenueName || '');
    setCustomVenueMapUrl(target.backupVenueMapUrl || '');
    setCustomDelayMins(0);
    setCustomWaMessage('');
    setAdjustOpen(true);
  };

  const runOverride = async (
    action:
      | 'auto'
      | 'pin'
      | 'delay'
      | 'live_now'
      | 'mark_ended'
      | 'contingency'
      | 'restore_primary',
    delayMinutes?: number,
    explicitCeremonyId?: string,
    extraPayload?: Record<string, any>
  ) => {
    setBusy(true);
    setNotice(null);
    try {
      const res = await weddingApiFetch(
        `/planner/weddings/${encodeURIComponent(wedding._id)}/ceremonies/override`,
        {
          method: 'POST',
          body: JSON.stringify({
            ceremonyId: action === 'auto' ? undefined : explicitCeremonyId || selectedCeremonyId || undefined,
            action,
            delayMinutes,
            cascade: action === 'delay' ? delayScope === 'cascade' : false,
            notifyAttendingGuests: notifyWhatsApp,
            includePendingForVenueAlert:
              action === 'contingency' || action === 'restore_primary' ? includePendingVenue : false,
            ...extraPayload,
          }),
        }
      );
      const alertInfo =
        res?.queuedAlerts > 0
          ? ` · Queued WhatsApp alert for ${res.queuedAlerts} attending household(s)`
          : '';
      setNotice(
        action === 'delay'
          ? `Applied +${delayMinutes}m delay (${delayScope === 'cascade' ? 'Cascaded' : 'Isolated'}) — synced live${alertInfo}`
          : action === 'contingency'
          ? `Live contingency updated — synced to guest calendars & portals${alertInfo}`
          : action === 'restore_primary'
          ? `Restored primary venue${alertInfo}`
          : `Live control updated (${action.replace('_', ' ')})${alertInfo}`
      );
      await Promise.all([onRefresh(), loadReminderStats()]);
    } catch (err: any) {
      setNotice(err?.message || 'Unable to apply ceremony override');
    } finally {
      setBusy(false);
    }
  };

  const handleApplyLiveAdjustment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeCeremony) return;
    await runOverride(
      customVenueName.trim() || selectedPlanId ? 'contingency' : 'delay',
      customDelayMins > 0 ? customDelayMins : undefined,
      String(activeCeremony._id),
      {
        contingencyPlanId: selectedPlanId || undefined,
        customVenueName: customVenueName.trim() || undefined,
        customVenueMapUrl: customVenueMapUrl.trim() || undefined,
        customReason: customReason.trim() || undefined,
        customWhatsappMessage: customWaMessage.trim() || undefined,
      }
    );
    setAdjustOpen(false);
  };

  const handleReminderSyncOrDispatch = async (dispatchNow: boolean) => {
    setBusy(true);
    setNotice(null);
    try {
      const path = dispatchNow ? 'reminders/dispatch-now' : 'reminders/sync';
      const out = await weddingApiFetch(
        `/planner/weddings/${encodeURIComponent(wedding._id)}/${path}`,
        { method: 'POST', body: JSON.stringify({}) }
      );
      setReminderStats(out);
      setNotice(
        dispatchNow
          ? `Synced reminders & processed due queue (${out.sentCount || 0} sent, ${
              out.simulatedCount || 0
            } simulated in dev/demo, ${out.cancelledCount || 0} skipped via RSVP/gates).`
          : `Synced automated reminders: ${out.prepScheduled || 0} upcoming T-2h · ${
              out.nudgesScheduled || 0
            } pending RSVP nudges.`
      );
    } catch (err: any) {
      setNotice(err?.message || 'Could not sync WhatsApp reminders.');
    } finally {
      setBusy(false);
    }
  };

  const liveOverride = wedding.liveOverride || {};
  const liveCount = ceremonies.filter((c) => c.state === 'live').length;
  const contingencyActiveCount = ceremonies.filter((c) => c.usingBackupVenue || c.activeContingencyId).length;

  return (
    <div className="flex-1 min-h-0 flex flex-col gap-3 overflow-hidden">
      <SalonKpiStrip visible={showKpiWidgets} columns={4}>
        <SalonKpiCard
          label="Control Mode"
          value={String(liveOverride.mode || 'auto').toUpperCase()}
          subtext={liveOverride.cascadeApplied ? 'Cascade active' : 'Time-driven schedule'}
          tone="teal"
          badge="SSE Live"
        />
        <SalonKpiCard
          label="Active Delay"
          value={`+${liveOverride.delayMinutes || 0}m`}
          subtext="Broadcasts live to guest timetables"
          tone={liveOverride.delayMinutes > 0 ? 'amber' : 'neutral'}
        />
        <SalonKpiCard
          label="Live Now"
          value={liveCount}
          subtext={`Out of ${ceremonies.length} ceremonies`}
          tone="blue"
        />
        <SalonKpiCard
          label="Contingency Active"
          value={contingencyActiveCount}
          subtext="Custom venue / schedule shifts"
          tone={contingencyActiveCount > 0 ? 'coral' : 'neutral'}
        />
      </SalonKpiStrip>

      {/* Calm Tahoe Live Control Toolbar */}
      <SalonToolbarBar workspaceId="wedding-os-workspace" compactThreshold={880}>
        <div className="flex items-center gap-2 min-w-0 shrink-0">
          <SalonSelect
            value={selectedCeremonyId}
            onChange={(e) => setSelectedCeremonyId(e.target.value)}
            className="h-8 min-w-[160px] max-w-[240px] rounded-xl bg-white/90 dark:bg-white/[0.06] border border-slate-200/85 dark:border-white/10 px-2.5 text-xs font-semibold"
          >
            {ceremonies.map((c) => (
              <option key={String(c._id)} value={String(c._id)}>
                {c.title} ({c.state}
                {c.delayMinutes ? ` +${c.delayMinutes}m` : ''})
              </option>
            ))}
          </SalonSelect>
          <SalonSegmentedControl
            layoutId="wedding-live-delay-scope"
            ariaLabel="Delay propagation mode"
            equalWidth={false}
            value={delayScope}
            onChange={(v) => setDelayScope(v as 'cascade' | 'isolate')}
            options={[
              { value: 'cascade', label: 'Cascade Later' },
              { value: 'isolate', label: 'Isolate Delay' },
            ]}
          />
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <div className="hidden @[1040px]:flex items-center gap-1.5">
            <button
              type="button"
              disabled={busy}
              onClick={() => runOverride('auto')}
              className="h-8 px-2.5 rounded-xl salon-tahoe-control-pill text-xs font-semibold text-slate-700 dark:text-zinc-200 inline-flex items-center gap-1 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Auto</span>
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => runOverride('pin')}
              className="h-8 px-2.5 rounded-xl salon-tahoe-control-pill text-xs font-semibold text-slate-700 dark:text-zinc-200 inline-flex items-center gap-1 cursor-pointer"
            >
              <Pin className="w-3.5 h-3.5" />
              <span>Pin</span>
            </button>
            {[15, 30, 45].map((mins) => (
              <button
                key={mins}
                type="button"
                disabled={busy}
                onClick={() => runOverride('delay', mins)}
                className="h-8 px-2.5 rounded-xl salon-tahoe-control-pill text-xs font-semibold text-amber-800 dark:text-amber-300 tabular-nums inline-flex items-center gap-1 cursor-pointer"
              >
                <Clock className="w-3 h-3" />+{mins}m
              </button>
            ))}
            <button
              type="button"
              disabled={busy}
              onClick={() => runOverride('mark_ended')}
              className="h-8 px-2.5 rounded-xl salon-tahoe-control-pill text-xs font-semibold text-slate-700 dark:text-zinc-200 cursor-pointer"
            >
              Mark Ended
            </button>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={() => openAdjustDrawer()}
            className="h-8 px-2.5 rounded-xl salon-tahoe-control-pill text-xs font-semibold text-slate-800 dark:text-zinc-100 inline-flex items-center gap-1 cursor-pointer"
          >
            <SlidersHorizontal className="w-3.5 h-3.5 text-teal-700 dark:text-teal-300" />
            <span>Adjust / Delay</span>
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => runOverride('live_now')}
            className="h-8 px-3 rounded-xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-700 text-white text-xs font-semibold inline-flex items-center gap-1 cursor-pointer transition"
          >
            <Radio className="w-3.5 h-3.5" />
            <span>Live Now</span>
          </button>
        </div>
      </SalonToolbarBar>

      {/* Dual WhatsApp Reminder & Calendar Sync Control Bar */}
      <div className="rounded-2xl bg-white/85 dark:bg-[#14171f] border border-slate-200/80 dark:border-white/12 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2.5 shrink-0">
        <div className="flex flex-wrap items-center gap-3 text-xs">
          <span className="inline-flex items-center gap-1.5 font-semibold text-slate-800 dark:text-zinc-100">
            <Bell className="w-3.5 h-3.5 text-teal-700 dark:text-teal-300" />
            WhatsApp Automation
          </span>
          <button
            type="button"
            role="switch"
            aria-checked={notifyWhatsApp}
            onClick={() => setNotifyWhatsApp((v) => !v)}
            className={`h-7 px-2.5 rounded-xl border text-[11px] font-semibold inline-flex items-center gap-1.5 cursor-pointer transition ${
              notifyWhatsApp
                ? 'bg-teal-50 dark:bg-teal-950/40 border-teal-500/40 text-teal-800 dark:text-teal-200'
                : 'bg-white/80 dark:bg-white/[0.05] border-slate-200/80 dark:border-white/10 text-slate-600 dark:text-zinc-300'
            }`}
          >
            <span
              className={`w-2 h-2 rounded-full ${notifyWhatsApp ? 'bg-teal-600' : 'bg-slate-400'}`}
            />
            <span>Instant Alert to Confirmed Guests: {notifyWhatsApp ? 'On' : 'Off'}</span>
          </button>
          {notifyWhatsApp && (
            <button
              type="button"
              role="switch"
              aria-checked={includePendingVenue}
              onClick={() => setIncludePendingVenue((v) => !v)}
              className={`h-7 px-2.5 rounded-xl border text-[11px] font-semibold inline-flex items-center gap-1.5 cursor-pointer transition ${
                includePendingVenue
                  ? 'bg-amber-50 dark:bg-amber-950/40 border-amber-500/40 text-amber-800 dark:text-amber-200'
                  : 'bg-white/80 dark:bg-white/[0.05] border-slate-200/80 dark:border-white/10 text-slate-600 dark:text-zinc-300'
              }`}
            >
              <span>Include Pending on Venue Shift: {includePendingVenue ? 'On' : 'Off'}</span>
            </button>
          )}
          {reminderStats && (
            <span className="text-[11px] text-slate-500 dark:text-zinc-400 tabular-nums">
              {reminderStats.queuedPrep} prep queued · {reminderStats.queuedNudge} RSVP nudges · {reminderStats.completedCount} sent/simulated
              {reminderStats.gateDiagnostics
                ? ` · Gate Skips (G1:${reminderStats.gateDiagnostics.gate1Skipped} G2:${reminderStats.gateDiagnostics.gate2Skipped} G3:${reminderStats.gateDiagnostics.gate3Suppressed})`
                : ''}
            </span>
          )}
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            disabled={busy}
            onClick={() => handleReminderSyncOrDispatch(false)}
            className="h-7 px-2.5 rounded-lg border border-slate-200/80 dark:border-white/10 bg-white dark:bg-white/[0.06] text-[11px] font-semibold text-slate-700 dark:text-zinc-200 inline-flex items-center gap-1 cursor-pointer"
          >
            <RefreshCw className="w-3 h-3" />
            <span>Sync Queue</span>
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => handleReminderSyncOrDispatch(true)}
            className="h-7 px-2.5 rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
          >
            <Send className="w-3 h-3" />
            <span>{wedding?.isDemo ? 'Test Dispatch (Demo)' : 'Dispatch Due Now'}</span>
          </button>
        </div>
      </div>

      {notice && (
        <div className="rounded-xl bg-amber-50/90 dark:bg-amber-950/35 border border-amber-200/80 dark:border-amber-500/25 px-3.5 py-2 text-xs font-medium text-amber-950 dark:text-amber-200 flex items-center justify-between gap-2 shrink-0">
          <span>{notice}</span>
          <button type="button" onClick={() => setNotice(null)} className="cursor-pointer">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Real-Time Ceremony Status Matrix + Adjustable Contingency Inspector */}
      <div className="flex-1 min-h-0 flex items-stretch overflow-hidden">
        <div className="flex-1 min-w-0 overflow-y-auto scrollbar-none pb-2">
          <div className="grid grid-cols-1 @[560px]:grid-cols-2 @[920px]:grid-cols-3 gap-3">
            {ceremonies.map((c) => {
              const isSelected = String(c._id) === selectedCeremonyId;
              const shiftedStart = new Date(
                new Date(c.startTime).getTime() + (c.delayMinutes || 0) * 60000
              );
              return (
                <article
                  key={String(c._id)}
                  onClick={() => setSelectedCeremonyId(String(c._id))}
                  className={`h-full flex flex-col justify-between rounded-2xl salon-tahoe-grid-card p-4 space-y-3 cursor-pointer ${
                    isSelected
                      ? 'ring-1 ring-[#0f766e]/45 dark:ring-teal-400/45'
                      : ''
                  }`}
                >
                  <div className="space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <h3 className="text-sm font-semibold text-slate-950 dark:text-white leading-snug whitespace-normal break-words">
                          {c.title}
                        </h3>
                        <p className="text-xs text-slate-500 dark:text-zinc-400 tabular-nums mt-0.5">
                          {shiftedStart.toLocaleString('en-IN', {
                            weekday: 'short',
                            day: 'numeric',
                            month: 'short',
                            hour: 'numeric',
                            minute: '2-digit',
                            hour12: true,
                          })}
                          {c.delayMinutes > 0 ? ` (+${c.delayMinutes}m delayed)` : ''}
                        </p>
                      </div>
                      <span
                        className={`text-[11px] font-semibold capitalize shrink-0 ${
                          c.state === 'live'
                            ? 'text-teal-700 dark:text-teal-300'
                            : 'text-slate-500 dark:text-zinc-400'
                        }`}
                      >
                        {c.state}
                      </span>
                    </div>

                    <div className="text-xs text-slate-600 dark:text-zinc-300 space-y-1">
                      <p>
                        <span className="text-slate-400 dark:text-zinc-500">Active Venue:</span>{' '}
                        <span className="font-medium">
                          {c.usingBackupVenue && c.backupVenueName ? c.backupVenueName : c.venueName}
                        </span>
                        {c.usingBackupVenue && ` (${c.activeNoticeReason || 'Alternate Venue'})`}
                      </p>
                      {c.backupVenueName && !c.usingBackupVenue && (
                        <p>
                          <span className="text-slate-400 dark:text-zinc-500">Saved Backup:</span>{' '}
                          {c.backupVenueName}
                        </p>
                      )}
                      {Array.isArray(c.contingencies) && c.contingencies.length > 0 && (
                        <p className="text-[11px] text-teal-700 dark:text-teal-300 font-medium">
                          {c.contingencies.length} configured contingency option(s)
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="mt-auto pt-2.5 border-t border-slate-200/70 dark:border-white/[0.07] flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={(e) => {
                        e.stopPropagation();
                        runOverride('live_now', undefined, String(c._id));
                      }}
                      className="h-7 px-2.5 rounded-lg bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-700 text-white text-[11px] font-semibold cursor-pointer transition"
                    >
                      Start Live
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={(e) => {
                        e.stopPropagation();
                        runOverride('delay', 15, String(c._id));
                      }}
                      className="h-7 px-2.5 rounded-lg border border-slate-200/80 dark:border-white/10 bg-white dark:bg-white/[0.05] hover:bg-slate-50 dark:hover:bg-white/10 text-[11px] font-semibold text-slate-700 dark:text-zinc-200 tabular-nums cursor-pointer"
                    >
                      +15m
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={(e) => {
                        e.stopPropagation();
                        openAdjustDrawer(c);
                      }}
                      className="h-7 px-2.5 rounded-lg border border-slate-200/80 dark:border-white/10 bg-white dark:bg-white/[0.05] hover:bg-slate-50 dark:hover:bg-white/10 text-[11px] font-semibold text-slate-700 dark:text-zinc-200 inline-flex items-center gap-1 cursor-pointer"
                    >
                      <MapPin className="w-3 h-3 text-teal-700 dark:text-teal-300" />
                      <span>Switch / Edit</span>
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        </div>

        <SalonSplitInspector
          isOpen={adjustOpen && Boolean(activeCeremony)}
          panelKey={activeCeremony ? String(activeCeremony._id) : 'live-adjust'}
          onClose={() => setAdjustOpen(false)}
          size="standard"
          surface="slate"
          workspaceId="wedding-os-workspace"
          ariaLabel={`Live Adjustment · ${activeCeremony?.title || ''}`}
        >
          {activeCeremony && (
            <form onSubmit={handleApplyLiveAdjustment} className="p-4 flex flex-col gap-3 h-full overflow-y-auto scrollbar-none">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                    Live Adjustment · {activeCeremony.title}
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                    Syncs Guest Portals, `.ics` Phone Calendars, and Attending WhatsApp Alerts
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setAdjustOpen(false)}
                  className="w-7 h-7 rounded-lg hover:bg-slate-200/70 dark:hover:bg-white/10 flex items-center justify-center cursor-pointer"
                >
                  <X className="w-4 h-4 text-slate-600 dark:text-zinc-300" />
                </button>
              </div>

              {(activeCeremony.contingencies || []).length > 0 && (
                <label className="block space-y-1">
                  <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">
                    Saved Contingency Plan
                  </span>
                  <SalonSelect
                    value={selectedPlanId}
                    onChange={(e) => {
                      const pid = e.target.value;
                      setSelectedPlanId(pid);
                      const plan = (activeCeremony.contingencies || []).find(
                        (p: any) => p.planId === pid
                      );
                      if (plan) {
                        setCustomReason(plan.label || '');
                        if (plan.venueName) setCustomVenueName(plan.venueName);
                        if (plan.venueMapUrl) setCustomVenueMapUrl(plan.venueMapUrl);
                        setCustomDelayMins(Number(plan.delayMinutes || 0));
                        setCustomWaMessage(plan.guestNoticeTemplate || '');
                      }
                    }}
                    className="w-full h-9 rounded-xl bg-white/85 dark:bg-white/[0.06] border border-slate-200/90 dark:border-white/10 px-2.5 text-xs"
                  >
                    <option value="">Custom Ad-Hoc Change</option>
                    {(activeCeremony.contingencies || []).map((p: any) => (
                      <option key={p.planId} value={p.planId}>
                        {p.label} {p.venueName ? `(${p.venueName})` : ''}
                      </option>
                    ))}
                  </SalonSelect>
                </label>
              )}

              <label className="block space-y-1">
                <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">
                  Reason / Badge Shown to Guests
                </span>
                <input
                  type="text"
                  value={customReason}
                  onChange={(e) => setCustomReason(e.target.value)}
                  placeholder="e.g. Afternoon Heat Shift, Sound Curfew, Baraat +30m"
                  className="w-full h-9 rounded-xl bg-white/85 dark:bg-white/[0.06] border border-slate-200/90 dark:border-white/10 px-3 text-xs"
                />
              </label>

              <div className="grid grid-cols-3 gap-2">
                <label className="col-span-2 block space-y-1">
                  <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">
                    Updated Venue (Optional)
                  </span>
                  <input
                    type="text"
                    value={customVenueName}
                    onChange={(e) => setCustomVenueName(e.target.value)}
                    placeholder={activeCeremony.venueName}
                    className="w-full h-9 rounded-xl bg-white/85 dark:bg-white/[0.06] border border-slate-200/90 dark:border-white/10 px-3 text-xs"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">
                    +Delay (Min)
                  </span>
                  <input
                    type="number"
                    min={0}
                    max={360}
                    value={customDelayMins}
                    onChange={(e) => setCustomDelayMins(Number(e.target.value || 0))}
                    className="w-full h-9 rounded-xl bg-white/85 dark:bg-white/[0.06] border border-slate-200/90 dark:border-white/10 px-3 text-xs tabular-nums"
                  />
                </label>
              </div>

              <label className="block space-y-1">
                <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">
                  Custom WhatsApp Note (Attending Guests Only)
                </span>
                <textarea
                  rows={2}
                  value={customWaMessage}
                  onChange={(e) => setCustomWaMessage(e.target.value)}
                  placeholder="Leave blank to auto-format with updated time, venue & portal link..."
                  className="w-full rounded-xl bg-white/85 dark:bg-white/[0.06] border border-slate-200/90 dark:border-white/10 p-2.5 text-xs"
                />
              </label>

              <WeddingTahoeToggle
                compact
                checked={notifyWhatsApp}
                onChange={setNotifyWhatsApp}
                label={`Send Instant Alert to Attending Guests (${wedding?.isDemo ? 'Demo Simulated' : 'Live WABA'})`}
                description="Immediately dispatches scoped WhatsApp & Guest Portal alert banner for this ceremony"
              />

              <div className="mt-auto pt-3 flex items-center justify-between gap-2">
                {activeCeremony.usingBackupVenue ? (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={async () => {
                      await runOverride('restore_primary', undefined, String(activeCeremony._id));
                      setAdjustOpen(false);
                    }}
                    className="h-9 px-3 rounded-xl salon-tahoe-control-pill text-xs font-semibold cursor-pointer"
                  >
                    Restore Primary
                  </button>
                ) : (
                  <span />
                )}
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setAdjustOpen(false)}
                    className="h-9 px-3 rounded-xl salon-tahoe-control-pill text-xs font-semibold cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={busy}
                    className="h-9 px-4 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold cursor-pointer disabled:opacity-60"
                  >
                    {busy ? 'Applying...' : 'Apply Live Update'}
                  </button>
                </div>
              </div>
            </form>
          )}
        </SalonSplitInspector>
      </div>
    </div>
  );
}
