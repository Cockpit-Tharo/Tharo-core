'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import {
  X,
  PhoneCall,
  Phone,
  MessageSquare,
  SkipForward,
  CheckCircle2,
  Loader2,
  Calendar,
  Play,
  Square
} from 'lucide-react';
import { apiClient } from '@/lib/api';
import { Message } from '@/types';
import { SalonDatePicker } from '@/components/salon/shared/SalonDatePicker';
import { SalonTimePicker } from '@/components/salon/shared/SalonTimePicker';
import { CallQueueItem, CallRecord, RealEstateLead } from '@/types/realEstate';
import { extractErrorMessage, formatCompactMoney } from '../shared/realEstateUtils';
import {
  CLEAN_BTN_PRIMARY,
  CLEAN_BTN_SECONDARY,
  CLEAN_INPUT_CLASS,
  FIELD_LABEL_CLASS,
  formatCallDuration,
  formatShortDateTime
} from './clientHelpers';
import type { QuickDispositionKey } from './FloatingCallBar';

interface CallQueueRunnerProps {
  open: boolean;
  onClose: () => void;
  vertical?: 'developer_os' | 'broker_os';
  scope: 'my' | 'team';
  selectedLeadIds?: string[];
  batchFilter?: string;
  segmentFilter?: string;
  assignedFilter?: string;
  currentUserName?: string;
  onOpenChats: (lead: RealEstateLead) => void;
  onQueueActivity: () => void;
  onNotify: (message: string, type?: 'success' | 'error' | 'info') => void;
}

function toLocalDateTimeInput(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(
    date.getHours()
  )}:${pad(date.getMinutes())}`;
}

function getTomorrow11Am(): string {
  const d = new Date(Date.now() + 86400000);
  d.setHours(11, 0, 0, 0);
  return toLocalDateTimeInput(d);
}

function getBucketToneClass(bucket: CallQueueItem['queueBucket']): string {
  switch (bucket) {
    case 'overdue_followup':
    case 'tat_breached':
      return 'text-rose-600 dark:text-rose-400';
    case 'due_today':
      return 'text-amber-700 dark:text-amber-400';
    case 'new_uncalled':
      return 'text-sky-700 dark:text-sky-400';
    default:
      return 'text-slate-500 dark:text-zinc-400';
  }
}

export const CallQueueRunner: React.FC<CallQueueRunnerProps> = ({
  open,
  onClose,
  vertical = 'developer_os',
  scope,
  selectedLeadIds,
  batchFilter,
  segmentFilter,
  assignedFilter,
  currentUserName,
  onOpenChats,
  onQueueActivity,
  onNotify
}) => {
  const [loadingQueue, setLoadingQueue] = useState(false);
  const [queue, setQueue] = useState<CallQueueItem[]>([]);
  const [activeIndex, setActiveIndex] = useState(0);
  const [completedIds, setCompletedIds] = useState<string[]>([]);

  // Shift Metrics
  const [shiftStats, setShiftStats] = useState({
    logged: 0,
    connected: 0,
    visitsBooked: 0
  });

  // Active Lead Dossier Preview
  const [recentCalls, setRecentCalls] = useState<CallRecord[]>([]);
  const [recentMessages, setRecentMessages] = useState<Message[]>([]);

  // Dialing & Disposition State
  const [timerRunning, setTimerRunning] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [isDialingTwilio, setIsDialingTwilio] = useState(false);
  const [disposition, setDisposition] = useState<QuickDispositionKey>('interested');
  const [notes, setNotes] = useState('');
  const [sendMissedWa, setSendMissedWa] = useState(true);
  const [followUpAt, setFollowUpAt] = useState(getTomorrow11Am());
  const [notInterestedReason, setNotInterestedReason] = useState('Budget Mismatch');
  const [visitProject, setVisitProject] = useState('');
  const [visitDateTime, setVisitDateTime] = useState(getTomorrow11Am());
  const [isSaving, setIsSaving] = useState(false);

  const selectedKey = selectedLeadIds && selectedLeadIds.length > 0 ? selectedLeadIds.join(',') : '';

  const loadQueue = useCallback(async () => {
    if (!open) return;
    setLoadingQueue(true);
    try {
      const params = new URLSearchParams({ vertical, scope, limit: '60' });
      if (selectedKey) {
        params.set('ids', selectedKey);
      } else {
        if (batchFilter && batchFilter !== 'all') params.set('batchName', batchFilter);
        if (segmentFilter && segmentFilter !== 'all') params.set('segment', segmentFilter);
        if (assignedFilter && assignedFilter !== 'all') params.set('assignedAgent', assignedFilter);
      }
      const res = await apiClient(`/api/real-estate/leads/call-queue?${params.toString()}`, {
        headers: { 'x-active-vertical': vertical }
      });
      const items: CallQueueItem[] = Array.isArray(res?.queue) ? res.queue : [];
      setQueue(items);
      setActiveIndex(0);
      setCompletedIds([]);
      setShiftStats({ logged: 0, connected: 0, visitsBooked: 0 });
    } catch (err: unknown) {
      onNotify(extractErrorMessage(err, 'Could not load prioritized call queue.'), 'error');
    } finally {
      setLoadingQueue(false);
    }
  }, [open, vertical, scope, selectedKey, batchFilter, segmentFilter, assignedFilter, onNotify]);

  useEffect(() => {
    if (!open) return;
    const t = setTimeout(() => {
      void loadQueue();
    }, 0);
    return () => clearTimeout(t);
  }, [open, loadQueue]);

  const activeLead = queue[activeIndex] || null;
  const activeLeadId = activeLead?._id || '';

  useEffect(() => {
    if (!open || !activeLeadId) return;
    let mounted = true;
    const t = setTimeout(() => {
      setTimerRunning(false);
      setElapsedSec(0);
      setDisposition('interested');
      setNotes('');
      setSendMissedWa(true);
      setFollowUpAt(getTomorrow11Am());
      setVisitProject(activeLead?.interestedProject || 'Experience Centre');
      setVisitDateTime(getTomorrow11Am());

      apiClient(`/api/real-estate/leads/${activeLeadId}/dossier`, {
        headers: { 'x-active-vertical': vertical }
      })
        .then((res) => {
          if (!mounted) return;
          setRecentCalls(Array.isArray(res?.calls) ? res.calls.slice(0, 2) : []);
          setRecentMessages(Array.isArray(res?.recentMessages) ? res.recentMessages.slice(-3) : []);
        })
        .catch(() => {
          if (!mounted) return;
          setRecentCalls([]);
          setRecentMessages([]);
        });
    }, 0);
    return () => {
      mounted = false;
      clearTimeout(t);
    };
  }, [open, activeLeadId, activeLead?.interestedProject, vertical]);

  useEffect(() => {
    if (!timerRunning) return;
    const id = setInterval(() => setElapsedSec((prev) => prev + 1), 1000);
    return () => clearInterval(id);
  }, [timerRunning]);

  const advanceToNext = useCallback(
    (markedDoneId?: string) => {
      const nextCompleted = markedDoneId ? [...completedIds, markedDoneId] : completedIds;
      if (markedDoneId) setCompletedIds(nextCompleted);

      const nextPending = queue.findIndex(
        (item, idx) => idx > activeIndex && !nextCompleted.includes(item._id)
      );
      if (nextPending !== -1) {
        setActiveIndex(nextPending);
        return;
      }
      const wrapPending = queue.findIndex((item) => !nextCompleted.includes(item._id));
      if (wrapPending !== -1) {
        setActiveIndex(wrapPending);
        return;
      }
      setActiveIndex(queue.length);
    },
    [queue, activeIndex, completedIds]
  );

  const handleTwilioCall = async () => {
    if (!activeLead) return;
    setIsDialingTwilio(true);
    setTimerRunning(true);
    setElapsedSec(0);
    try {
      await apiClient('/api/telephony/call', {
        method: 'POST',
        body: JSON.stringify({
          leadId: activeLead._id,
          customerId: activeLead.customerId,
          toPhone: activeLead.phone,
          contactName: activeLead.name,
          agentName: activeLead.assignedAgentName || currentUserName
        })
      });
      onNotify(`Cloud Dialer (Plivo India) call initiated for ${activeLead.name}.`, 'info');
    } catch (err: unknown) {
      setTimerRunning(false);
      onNotify(extractErrorMessage(err, 'Could not place Cloud Dialer call. Check Calling Credits.'), 'error');
    } finally {
      setIsDialingTwilio(false);
    }
  };

  const handleSaveAndNext = useCallback(async () => {
    if (!activeLead) return;
    setIsSaving(true);
    try {
      const map: Record<
        QuickDispositionKey,
        { outcome: string; sentiment: string; stage?: string; segments: string[]; connected: boolean }
      > = {
        no_answer: {
          outcome: 'No Answer',
          sentiment: 'NEUTRAL',
          stage: undefined,
          segments: [],
          connected: false
        },
        callback: {
          outcome: 'Callback Requested',
          sentiment: 'POSITIVE',
          stage: 'Contacted',
          segments: ['Callback Requested'],
          connected: true
        },
        interested: {
          outcome: 'Interested',
          sentiment: 'HIGH_BUYING_INTENT',
          stage: 'Contacted',
          segments: ['Hot Prospect'],
          connected: true
        },
        site_visit: {
          outcome: 'Site Visit Booked',
          sentiment: 'HIGH_BUYING_INTENT',
          stage: 'Site Visit Scheduled',
          segments: ['Site Visit Ready'],
          connected: true
        },
        not_interested: {
          outcome: 'Not Interested',
          sentiment: 'NEUTRAL',
          stage: 'Lost',
          segments: [],
          connected: true
        }
      };

      const cfg = map[disposition];
      const summaryText =
        notes.trim() ||
        (disposition === 'no_answer'
          ? 'Attempted queue call, no answer.'
          : disposition === 'site_visit'
          ? `Site visit booked for ${visitProject || activeLead.interestedProject || 'project'}.`
          : disposition === 'not_interested'
          ? `Not interested (${notInterestedReason}).`
          : `${cfg.outcome} logged from call queue.`);

      const computedFollowUp =
        disposition === 'no_answer'
          ? new Date(Date.now() + 3 * 3600000).toISOString()
          : disposition === 'not_interested'
          ? undefined
          : followUpAt
          ? new Date(followUpAt).toISOString()
          : undefined;

      await apiClient('/api/telephony/manual-call', {
        method: 'POST',
        body: JSON.stringify({
          leadId: activeLead._id,
          customerId: activeLead.customerId,
          phone: activeLead.phone,
          contactName: activeLead.name,
          agentName: currentUserName || activeLead.assignedAgentName,
          outcome: cfg.outcome,
          sentiment: cfg.sentiment,
          durationSeconds: Math.max(elapsedSec, disposition === 'no_answer' ? 0 : 45),
          summary: summaryText,
          notes: summaryText,
          segments: cfg.segments,
          stage: cfg.stage,
          nextFollowUpAt: computedFollowUp
        })
      });

      if (disposition === 'no_answer' && sendMissedWa) {
        await apiClient(`/api/real-estate/leads/${activeLead._id}/followup-whatsapp`, {
          method: 'POST',
          headers: { 'x-active-vertical': vertical },
          body: JSON.stringify({})
        }).catch(() => null);
      }

      if (disposition === 'site_visit') {
        await apiClient('/api/real-estate/site-visits', {
          method: 'POST',
          headers: { 'x-active-vertical': vertical },
          body: JSON.stringify({
            leadId: activeLead._id,
            vertical,
            clientName: activeLead.name,
            clientPhone: activeLead.phone,
            projectNameOrProperty: visitProject.trim() || activeLead.interestedProject || 'Experience Centre',
            agentName: activeLead.assignedAgentName || currentUserName || 'Relationship Manager',
            scheduledAt: visitDateTime ? new Date(visitDateTime).toISOString() : getTomorrow11Am(),
            status: 'Booked'
          })
        });
      }

      setTimerRunning(false);
      setShiftStats((prev) => ({
        logged: prev.logged + 1,
        connected: prev.connected + (cfg.connected ? 1 : 0),
        visitsBooked: prev.visitsBooked + (disposition === 'site_visit' ? 1 : 0)
      }));
      window.dispatchEvent(new Event('tharo:metadata_updated'));
      onQueueActivity();
      advanceToNext(activeLead._id);
    } catch (err: unknown) {
      onNotify(extractErrorMessage(err, 'Failed to save call and advance queue.'), 'error');
    } finally {
      setIsSaving(false);
    }
  }, [
    activeLead,
    disposition,
    notes,
    notInterestedReason,
    visitProject,
    visitDateTime,
    followUpAt,
    sendMissedWa,
    currentUserName,
    elapsedSec,
    onQueueActivity,
    advanceToNext,
    onNotify,
    vertical
  ]);

  useEffect(() => {
    if (!open || !activeLead) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      } else if ((e.metaKey || e.ctrlKey) && e.key === 'Enter' && !isSaving) {
        e.preventDefault();
        void handleSaveAndNext();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, activeLead, isSaving, onClose, handleSaveAndNext]);

  if (!open) return null;

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.14 }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-[92] flex items-center justify-center p-4 bg-slate-950/35"
    >
      <motion.div
        data-tahoe-tooltip-scope="true"
        initial={{ opacity: 0, scale: 0.985, y: 10 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
        className="w-full max-w-5xl h-[86vh] max-h-[780px] rounded-2xl bg-white dark:bg-[#14161c]/95 border border-slate-200/85 dark:border-white/[0.10] shadow-2xl flex flex-col overflow-hidden text-xs"
      >
        {/* Top Bar */}
        <div className="px-6 py-4 border-b border-slate-200/75 dark:border-white/[0.08] flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-zinc-100">
              {selectedKey ? `Selected Call Batch (${queue.length})` : 'Guided Call Queue'}
            </h2>
            <p className="text-[11px] text-slate-500 dark:text-zinc-400 mt-0.5 tabular-nums">
              Logged: {shiftStats.logged} · Connected: {shiftStats.connected} · Site Visits Booked:{' '}
              {shiftStats.visitsBooked} · Shortcut: Cmd+Enter to Save &amp; Next
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            data-tahoe-tooltip="Close call queue"
            aria-label="Close call queue"
            className="relative p-1.5 rounded-lg text-slate-400 hover:text-slate-900 hover:bg-slate-100 dark:hover:bg-white/[0.08] cursor-pointer after:content-[''] after:absolute after:-inset-2 sm:after:inset-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        {loadingQueue ? (
          <div className="flex-1 flex items-center justify-center gap-2 text-slate-500 dark:text-zinc-400">
            <Loader2 className="w-4 h-4 animate-spin text-[#0f766e] dark:text-teal-400" />
            <span>Preparing prioritized call queue</span>
          </div>
        ) : queue.length === 0 ? (
          <div className="flex-1 flex flex-col items-center justify-center p-8 text-center space-y-3">
            <div className="text-sm font-semibold text-slate-900 dark:text-zinc-100">
              No pending leads in this queue
            </div>
            <p className="text-slate-500 dark:text-zinc-400 max-w-md">
              Switch between My Desk and All Team, or select specific leads from the Leads table to start a custom batch.
            </p>
            <button type="button" onClick={onClose} className={CLEAN_BTN_SECONDARY}>
              Return to Leads
            </button>
          </div>
        ) : !activeLead ? (
          <div className="flex-1 flex flex-col items-center justify-center p-8 text-center space-y-3">
            <CheckCircle2 className="w-8 h-8 text-emerald-600" />
            <div className="text-base font-semibold text-slate-900 dark:text-zinc-100">
              Call Queue Complete
            </div>
            <p className="text-slate-500 dark:text-zinc-400 tabular-nums">
              You completed {shiftStats.logged} call(s), connected {shiftStats.connected}, and booked{' '}
              {shiftStats.visitsBooked} site visit(s).
            </p>
            <button type="button" onClick={onClose} className={CLEAN_BTN_PRIMARY}>
              Done
            </button>
          </div>
        ) : (
          <div className="flex-1 flex min-h-0">
            {/* Left Rail */}
            <div className="w-68 shrink-0 border-r border-slate-200/80 dark:border-white/[0.08] bg-slate-50/50 dark:bg-white/[0.01] overflow-y-auto divide-y divide-slate-100 dark:divide-white/[0.05]">
              {queue.map((item, idx) => {
                const isDone = completedIds.includes(item._id);
                const isCurrent = idx === activeIndex;
                return (
                  <button
                    key={item._id}
                    type="button"
                    onClick={() => setActiveIndex(idx)}
                    className={`w-full px-4 py-3 text-left transition-colors cursor-pointer ${
                      isCurrent
                        ? 'bg-[#0f766e]/10 dark:bg-teal-500/15 border-l-2 border-l-[#0f766e] dark:border-l-teal-400'
                        : 'hover:bg-slate-100/60 dark:hover:bg-white/[0.03]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`font-semibold truncate ${
                          isDone
                            ? 'line-through text-slate-400'
                            : 'text-slate-900 dark:text-zinc-100'
                        }`}
                      >
                        {item.name}
                      </span>
                      {isDone && <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-zinc-400 truncate tabular-nums mt-0.5">
                      {item.phone}
                    </div>
                    <div className={`text-[11px] font-medium mt-0.5 ${getBucketToneClass(item.queueBucket)}`}>
                      {item.queueReason}
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Right Focus Pane */}
            <div className="flex-1 flex flex-col min-w-0">
              <div className="flex-1 overflow-y-auto p-6 space-y-4">
                {/* Active Lead Header */}
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="text-lg font-semibold text-slate-900 dark:text-zinc-100">
                        {activeLead.name}
                      </h3>
                      <span className="text-xs font-medium text-slate-500 dark:text-zinc-400">
                        · {activeLead.stage}
                      </span>
                    </div>
                    <div className="text-xs text-slate-500 dark:text-zinc-400 mt-1 tabular-nums">
                      {activeLead.phone}
                      {activeLead.interestedProject ? ` · ${activeLead.interestedProject}` : ''}
                      {activeLead.budgetMax > 0
                        ? ` · Budget ${formatCompactMoney(activeLead.budgetMax, activeLead.currency)}`
                        : ''}
                      {activeLead.assignedAgentName ? ` · Rep: ${activeLead.assignedAgentName}` : ''}
                    </div>
                    {activeLead.segments && activeLead.segments.length > 0 && (
                      <div className="text-[11px] text-slate-600 dark:text-zinc-300 mt-1">
                        Segments: {activeLead.segments.join(', ')}
                      </div>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => onOpenChats(activeLead)}
                    className={CLEAN_BTN_SECONDARY}
                  >
                    <MessageSquare className="w-3.5 h-3.5 text-emerald-600" />
                    <span>Open in Chats</span>
                  </button>
                </div>

                {/* Dial Row */}
                <div className="p-3.5 rounded-xl border border-slate-200/80 dark:border-white/[0.08] bg-slate-50/70 dark:bg-white/[0.02] flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={handleTwilioCall}
                      disabled={isDialingTwilio}
                      className={CLEAN_BTN_PRIMARY}
                    >
                      {isDialingTwilio ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <PhoneCall className="w-3.5 h-3.5" />
                      )}
                      <span>{isDialingTwilio ? 'Dialing' : 'Cloud Call'}</span>
                    </button>
                    <a
                      href={`tel:${activeLead.phone}`}
                      onClick={() => setTimerRunning(true)}
                      className={CLEAN_BTN_SECONDARY}
                    >
                      <Phone className="w-3.5 h-3.5 text-sky-600" />
                      <span>Device Dial ({activeLead.phone})</span>
                    </a>
                  </div>

                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-slate-800 dark:text-zinc-200 tabular-nums">
                      {formatCallDuration(elapsedSec)}
                    </span>
                    <button
                      type="button"
                      onClick={() => setTimerRunning((v) => !v)}
                      className={CLEAN_BTN_SECONDARY}
                    >
                      {timerRunning ? <Square className="w-3 h-3 text-rose-600" /> : <Play className="w-3 h-3 text-emerald-600" />}
                      <span>{timerRunning ? 'Pause' : 'Start Timer'}</span>
                    </button>
                  </div>
                </div>

                {/* Recent Context */}
                {(recentCalls.length > 0 || recentMessages.length > 0) && (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {recentCalls.length > 0 && (
                      <div className="p-3 rounded-xl border border-slate-200/80 dark:border-white/[0.08] space-y-1.5">
                        <div className="font-semibold text-slate-700 dark:text-zinc-300">
                          Recent Call History
                        </div>
                        {recentCalls.map((c) => (
                          <div key={c._id} className="text-[11px] text-slate-600 dark:text-zinc-400">
                            <span className="font-medium text-slate-800 dark:text-zinc-200">
                              {c.outcome || c.status} ({formatShortDateTime(c.createdAt)}):
                            </span>{' '}
                            {c.summary || c.summaryBullets?.[0] || 'Logged'}
                          </div>
                        ))}
                      </div>
                    )}
                    {recentMessages.length > 0 && (
                      <div className="p-3 rounded-xl border border-slate-200/80 dark:border-white/[0.08] space-y-1.5">
                        <div className="font-semibold text-slate-700 dark:text-zinc-300">
                          Latest Chats Context
                        </div>
                        {recentMessages.map((m) => (
                          <div key={m._id} className="text-[11px] text-slate-600 dark:text-zinc-400 line-clamp-2">
                            <span className="font-medium text-slate-800 dark:text-zinc-200">
                              {m.direction === 'inbound' ? activeLead.name : m.senderName || 'Team'}:
                            </span>{' '}
                            {m.content}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {/* 1-Click Disposition Controls */}
                <div className="space-y-3">
                  <div>
                    <label className={FIELD_LABEL_CLASS}>Call Outcome Disposition</label>
                    <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                      {[
                        { key: 'no_answer' as const, label: 'No Answer / RNR' },
                        { key: 'callback' as const, label: 'Callback' },
                        { key: 'interested' as const, label: 'Interested' },
                        { key: 'site_visit' as const, label: 'Book Site Visit' },
                        { key: 'not_interested' as const, label: 'Not Interested' }
                      ].map((opt) => (
                        <button
                          key={opt.key}
                          type="button"
                          onClick={() => setDisposition(opt.key)}
                          className={`px-3 py-2 rounded-xl border font-medium text-center transition-colors cursor-pointer ${
                            disposition === opt.key
                              ? 'bg-[#0f766e] border-[#0f766e] dark:bg-teal-600 dark:border-teal-600 text-white'
                              : 'bg-white/85 dark:bg-[#181a21] border-slate-200/80 dark:border-white/[0.10] text-slate-700 dark:text-zinc-200 hover:border-slate-300 dark:hover:border-white/25'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {disposition === 'no_answer' && (
                    <label className="flex items-center gap-2 p-2.5 rounded-lg bg-slate-50 dark:bg-white/[0.03] border border-slate-200/80 dark:border-white/[0.08] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={sendMissedWa}
                        onChange={(e) => setSendMissedWa(e.target.checked)}
                        className="rounded border-slate-300 text-emerald-600"
                      />
                      <span className="text-slate-700 dark:text-zinc-300">
                        Auto-send WhatsApp missed-call follow-up and schedule retry in 3 hours
                      </span>
                    </label>
                  )}

                  {(disposition === 'callback' || disposition === 'interested') && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className={FIELD_LABEL_CLASS}>Next Follow-Up</label>
                        <div className="grid grid-cols-2 gap-2">
                          <SalonDatePicker
                            aria-label="Follow-up date"
                            value={followUpAt ? followUpAt.slice(0, 10) : ''}
                            onValueChange={(dateStr) => {
                              const timePart =
                                followUpAt && followUpAt.includes('T')
                                  ? followUpAt.slice(11, 16)
                                  : '11:00';
                              setFollowUpAt(dateStr ? `${dateStr}T${timePart || '11:00'}` : '');
                            }}
                            className={CLEAN_INPUT_CLASS}
                          />
                          <SalonTimePicker
                            aria-label="Follow-up time"
                            value={
                              followUpAt && followUpAt.includes('T')
                                ? followUpAt.slice(11, 16)
                                : '11:00'
                            }
                            onValueChange={(timeStr) => {
                              const datePart = followUpAt
                                ? followUpAt.slice(0, 10)
                                : new Date().toISOString().slice(0, 10);
                              setFollowUpAt(`${datePart}T${timeStr}`);
                            }}
                            className={CLEAN_INPUT_CLASS}
                          />
                        </div>
                      </div>
                      <div className="flex items-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => setFollowUpAt(toLocalDateTimeInput(new Date(Date.now() + 2 * 3600000)))}
                          className={CLEAN_BTN_SECONDARY}
                        >
                          +2h
                        </button>
                        <button
                          type="button"
                          onClick={() => setFollowUpAt(getTomorrow11Am())}
                          className={CLEAN_BTN_SECONDARY}
                        >
                          Tomorrow 11 AM
                        </button>
                      </div>
                    </div>
                  )}

                  {disposition === 'site_visit' && (
                    <div className="p-3 rounded-xl bg-slate-50 dark:bg-white/[0.03] border border-slate-200/80 dark:border-white/[0.08] grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className={FIELD_LABEL_CLASS}>Experience Centre / Project</label>
                        <input
                          type="text"
                          value={visitProject}
                          onChange={(e) => setVisitProject(e.target.value)}
                          className={CLEAN_INPUT_CLASS}
                        />
                      </div>
                      <div>
                        <label className={FIELD_LABEL_CLASS}>Visit Date &amp; Time</label>
                        <div className="grid grid-cols-2 gap-2">
                          <SalonDatePicker
                            aria-label="Visit date"
                            value={visitDateTime ? visitDateTime.slice(0, 10) : ''}
                            onValueChange={(dateStr) => {
                              const timePart =
                                visitDateTime && visitDateTime.includes('T')
                                  ? visitDateTime.slice(11, 16)
                                  : '11:00';
                              setVisitDateTime(dateStr ? `${dateStr}T${timePart || '11:00'}` : '');
                            }}
                            className={CLEAN_INPUT_CLASS}
                          />
                          <SalonTimePicker
                            aria-label="Visit time"
                            value={
                              visitDateTime && visitDateTime.includes('T')
                                ? visitDateTime.slice(11, 16)
                                : '11:00'
                            }
                            onValueChange={(timeStr) => {
                              const datePart = visitDateTime
                                ? visitDateTime.slice(0, 10)
                                : new Date().toISOString().slice(0, 10);
                              setVisitDateTime(`${datePart}T${timeStr}`);
                            }}
                            className={CLEAN_INPUT_CLASS}
                          />
                        </div>
                      </div>
                    </div>
                  )}

                  {disposition === 'not_interested' && (
                    <div className="flex flex-wrap gap-1.5">
                      {['Budget Mismatch', 'Location', 'Bought Elsewhere', 'Invalid Number'].map((reason) => (
                        <button
                          key={reason}
                          type="button"
                          onClick={() => setNotInterestedReason(reason)}
                          className={`px-2.5 py-1.5 rounded-lg border text-xs cursor-pointer ${
                            notInterestedReason === reason
                              ? 'bg-slate-900 text-white border-slate-900 dark:bg-white dark:text-slate-900'
                              : 'bg-white dark:bg-[#181a21] border-slate-200/80 dark:border-white/[0.10] text-slate-700 dark:text-zinc-300'
                          }`}
                        >
                          {reason}
                        </button>
                      ))}
                    </div>
                  )}

                  <div>
                    <label className={FIELD_LABEL_CLASS}>Call Summary Notes</label>
                    <textarea
                      rows={2}
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      placeholder="Quick notes on budget, unit interest or objections"
                      className={CLEAN_INPUT_CLASS}
                    />
                  </div>
                </div>
              </div>

              {/* Footer */}
              <div className="px-6 py-3.5 border-t border-slate-200/80 dark:border-white/[0.08] bg-slate-50/70 dark:bg-white/[0.02] flex items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={() => advanceToNext()}
                  className={CLEAN_BTN_SECONDARY}
                >
                  <SkipForward className="w-3.5 h-3.5" />
                  <span>Skip Lead</span>
                </button>

                <div className="flex items-center gap-2">
                  <span className="text-[11px] text-slate-400 dark:text-zinc-500 hidden sm:inline tabular-nums">
                    Lead {activeIndex + 1} of {queue.length}
                  </span>
                  <button
                    type="button"
                    onClick={() => void handleSaveAndNext()}
                    disabled={isSaving}
                    className={CLEAN_BTN_PRIMARY}
                  >
                    {isSaving ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : disposition === 'site_visit' ? (
                      <Calendar className="w-3.5 h-3.5" />
                    ) : (
                      <CheckCircle2 className="w-3.5 h-3.5" />
                    )}
                    <span>
                      {disposition === 'site_visit'
                        ? 'Book Visit & Next Lead'
                        : 'Save & Next Lead'}
                    </span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
      </motion.div>
    </motion.div>
  );
};
