'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import {
  Phone,
  PhoneCall,
  Play,
  Square,
  Maximize2,
  Minimize2,
  X,
  CheckCircle2,
  Sparkles,
  Loader2,
  Calendar
} from 'lucide-react';
import { apiClient } from '@/lib/api';
import { CallRecord, RealEstateLead } from '@/types/realEstate';
import { SalonDatePicker } from '@/components/salon/shared/SalonDatePicker';
import { SalonTimePicker } from '@/components/salon/shared/SalonTimePicker';
import { extractErrorMessage, formatCompactMoney } from '../shared/realEstateUtils';
import {
  CLEAN_BTN_PRIMARY,
  CLEAN_BTN_SECONDARY,
  CLEAN_INPUT_CLASS,
  FIELD_LABEL_CLASS,
  formatCallDuration
} from './clientHelpers';

export type QuickDispositionKey =
  | 'no_answer'
  | 'callback'
  | 'interested'
  | 'site_visit'
  | 'not_interested';

interface FloatingCallBarProps {
  lead: RealEstateLead | null;
  vertical?: 'developer_os' | 'broker_os';
  initialMode?: 'twilio' | 'manual';
  currentUserName?: string;
  onClose: () => void;
  onExpandFullModal: (lead: RealEstateLead, mode: 'twilio' | 'manual') => void;
  onCallLogged: (leadId: string) => void;
  onNotify: (message: string, type?: 'success' | 'error' | 'info') => void;
}

function toLocalDateTimeInput(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(
    date.getHours()
  )}:${pad(date.getMinutes())}`;
}

function getNextSaturday11Am(): string {
  const d = new Date();
  const day = d.getDay();
  const diff = (6 - day + 7) % 7 || 7;
  d.setDate(d.getDate() + diff);
  d.setHours(11, 0, 0, 0);
  return toLocalDateTimeInput(d);
}

function getTomorrow11Am(): string {
  const d = new Date(Date.now() + 86400000);
  d.setHours(11, 0, 0, 0);
  return toLocalDateTimeInput(d);
}

function getPlusHoursLocal(hours: number): string {
  return toLocalDateTimeInput(new Date(Date.now() + hours * 3600000));
}

export const FloatingCallBar: React.FC<FloatingCallBarProps> = ({
  lead,
  vertical = 'developer_os',
  initialMode = 'twilio',
  currentUserName,
  onClose,
  onExpandFullModal,
  onCallLogged,
  onNotify
}) => {
  const leadId = lead?._id || '';

  const [minimized, setMinimized] = useState(false);
  const [timerRunning, setTimerRunning] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);

  // Twilio Call State
  const [isDialingTwilio, setIsDialingTwilio] = useState(false);
  const [activeCallSid, setActiveCallSid] = useState<string | null>(null);
  const [activeCallRecordId, setActiveCallRecordId] = useState<string | null>(null);
  const [liveTwilioResult, setLiveTwilioResult] = useState<CallRecord | null>(null);

  // Quick Disposition State
  const [selectedDisposition, setSelectedDisposition] = useState<QuickDispositionKey | null>(null);
  const [notes, setNotes] = useState('');
  const [sendMissedWa, setSendMissedWa] = useState(true);
  const [followUpAt, setFollowUpAt] = useState('');
  const [notInterestedReason, setNotInterestedReason] = useState('Budget Mismatch');
  const [visitProject, setVisitProject] = useState('');
  const [visitDateTime, setVisitDateTime] = useState('');
  const [visitPickup, setVisitPickup] = useState('');

  const [isAssisting, setIsAssisting] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  // Reset form cleanly whenever switching leads
  useEffect(() => {
    if (!leadId) return;
    const t = setTimeout(() => {
      setMinimized(false);
      setTimerRunning(false);
      setElapsedSec(0);
      setActiveCallSid(null);
      setActiveCallRecordId(null);
      setLiveTwilioResult(null);
      setSelectedDisposition(null);
      setNotes('');
      setSendMissedWa(true);
      setFollowUpAt('');
      setVisitProject(lead?.interestedProject || 'Experience Centre');
      setVisitDateTime(getTomorrow11Am());
      setVisitPickup('');
    }, 0);
    return () => clearTimeout(t);
  }, [leadId, lead?.interestedProject]);

  // Call timer tick
  useEffect(() => {
    if (!timerRunning) return;
    const id = setInterval(() => {
      setElapsedSec((prev) => prev + 1);
    }, 1000);
    return () => clearInterval(id);
  }, [timerRunning]);

  // Listen to SSE `call:completed` while a Twilio call is active
  useEffect(() => {
    if (!leadId || !activeCallSid) return;
    let active = true;

    const checkLatest = async () => {
      try {
        const res = await apiClient(`/api/telephony/calls?leadId=${encodeURIComponent(leadId)}&mode=twilio&limit=3`);
        if (!active) return;
        const matched = (res?.calls || []).find(
          (c: CallRecord) => c.callSid === activeCallSid || c._id === activeCallRecordId
        ) as CallRecord | undefined;
        if (
          matched &&
          (matched.transcriptionStatus === 'completed' ||
            ['no-answer', 'busy', 'failed', 'canceled'].includes(matched.status))
        ) {
          setLiveTwilioResult(matched);
          setTimerRunning(false);
          onCallLogged(leadId);
        }
      } catch {
        // Ignore transient poll errors
      }
    };

    const onRealtime = (ev: Event) => {
      const detail = (ev as CustomEvent<{ eventName?: string }>).detail;
      if (detail?.eventName === 'call:completed') {
        void checkLatest();
      }
    };
    window.addEventListener('tharo:realtime', onRealtime);
    const pollId = setInterval(() => {
      if (liveTwilioResult?.transcriptionStatus === 'completed') return;
      void checkLatest();
    }, 4500);

    return () => {
      active = false;
      window.removeEventListener('tharo:realtime', onRealtime);
      clearInterval(pollId);
    };
  }, [leadId, activeCallSid, activeCallRecordId, liveTwilioResult?.transcriptionStatus, onCallLogged]);

  const selectDisposition = (key: QuickDispositionKey) => {
    setSelectedDisposition(key);
    if (key === 'no_answer') {
      setFollowUpAt(getPlusHoursLocal(3));
      if (!notes.trim()) setNotes('Tried calling, no answer. Scheduled retry.');
    } else if (key === 'callback') {
      setFollowUpAt(getTomorrow11Am());
      if (!notes.trim()) setNotes('Client requested a callback.');
    } else if (key === 'interested') {
      setFollowUpAt(getTomorrow11Am());
      if (!notes.trim()) setNotes('Client expressed interest and requested project details.');
    } else if (key === 'site_visit') {
      setVisitProject(lead?.interestedProject || 'Experience Centre');
      setVisitDateTime(getTomorrow11Am());
      if (!notes.trim()) setNotes('Client confirmed site visit schedule.');
    } else if (key === 'not_interested') {
      setFollowUpAt('');
      if (!notes.trim()) setNotes(`Not interested (${notInterestedReason}).`);
    }
  };

  const handleTwilioDial = async () => {
    if (!lead) return;
    setIsDialingTwilio(true);
    setLiveTwilioResult(null);
    setTimerRunning(true);
    setElapsedSec(0);
    try {
      const res = await apiClient('/api/telephony/call', {
        method: 'POST',
        body: JSON.stringify({
          leadId: lead._id,
          customerId: lead.customerId,
          toPhone: lead.phone,
          contactName: lead.name,
          agentName: lead.assignedAgentName || currentUserName
        })
      });
      setActiveCallSid(res?.callSid || null);
      setActiveCallRecordId(res?.callRecord?._id || null);
      onNotify(`Dialing ${lead.name} via Cloud Dialer (Plivo India). Browse freely while speaking.`, 'info');
      window.dispatchEvent(new Event('tharo:metadata_updated'));
    } catch (err: unknown) {
      setTimerRunning(false);
      onNotify(
        extractErrorMessage(
          err,
          'Could not place Cloud Dialer call. Check Calling Credits balance, use Device Dial, or log manually.'
        ),
        'error'
      );
    } finally {
      setIsDialingTwilio(false);
    }
  };

  const handleAssistNotes = async () => {
    if (!notes.trim() || !lead) return;
    setIsAssisting(true);
    try {
      const res = await apiClient('/api/telephony/manual-call/assist', {
        method: 'POST',
        body: JSON.stringify({
          notes: notes.trim(),
          contactName: lead.name,
          project: lead.interestedProject
        })
      });
      if (res?.analysis?.summaryParagraph) {
        setNotes(res.analysis.summaryParagraph);
      }
    } catch (err: unknown) {
      onNotify(extractErrorMessage(err, 'Could not structure notes.'), 'error');
    } finally {
      setIsAssisting(false);
    }
  };

  const dispositionMeta = useMemo(() => {
    switch (selectedDisposition) {
      case 'no_answer':
        return {
          outcome: 'No Answer',
          sentiment: 'NEUTRAL',
          stage: undefined,
          segments: [] as string[]
        };
      case 'callback':
        return {
          outcome: 'Callback Requested',
          sentiment: 'POSITIVE',
          stage: 'Contacted',
          segments: ['Callback Requested']
        };
      case 'interested':
        return {
          outcome: 'Interested',
          sentiment: 'HIGH_BUYING_INTENT',
          stage: 'Contacted',
          segments: ['Hot Prospect']
        };
      case 'site_visit':
        return {
          outcome: 'Site Visit Booked',
          sentiment: 'HIGH_BUYING_INTENT',
          stage: 'Site Visit Scheduled',
          segments: ['Site Visit Ready']
        };
      case 'not_interested':
        return {
          outcome: 'Not Interested',
          sentiment: 'NEUTRAL',
          stage: 'Lost',
          segments: [] as string[]
        };
      default:
        return {
          outcome: 'Connected',
          sentiment: 'POSITIVE',
          stage: 'Contacted',
          segments: [] as string[]
        };
    }
  }, [selectedDisposition]);

  const handleSaveDisposition = useCallback(async () => {
    if (!lead) return;
    if (!selectedDisposition && !notes.trim()) {
      onNotify('Choose a quick disposition or enter call notes first.', 'error');
      return;
    }

    setIsSaving(true);
    try {
      const summaryText =
        notes.trim() ||
        (selectedDisposition === 'no_answer'
          ? 'Attempted call, no answer. Scheduled retry.'
          : selectedDisposition === 'site_visit'
          ? `Site visit booked for ${visitProject || lead.interestedProject || 'project'}.`
          : selectedDisposition === 'not_interested'
          ? `Not interested (${notInterestedReason}).`
          : `${dispositionMeta.outcome} logged by ${currentUserName || 'Sales Desk'}.`);

      await apiClient('/api/telephony/manual-call', {
        method: 'POST',
        body: JSON.stringify({
          leadId: lead._id,
          customerId: lead.customerId,
          phone: lead.phone,
          contactName: lead.name,
          agentName: currentUserName || lead.assignedAgentName,
          outcome: dispositionMeta.outcome,
          sentiment: dispositionMeta.sentiment,
          durationSeconds: Math.max(elapsedSec, selectedDisposition === 'no_answer' ? 0 : 30),
          summary: summaryText,
          notes: summaryText,
          segments: dispositionMeta.segments,
          stage: dispositionMeta.stage,
          nextFollowUpAt: followUpAt ? new Date(followUpAt).toISOString() : undefined
        })
      });

      if (selectedDisposition === 'no_answer' && sendMissedWa) {
        await apiClient(`/api/real-estate/leads/${lead._id}/followup-whatsapp`, {
          method: 'POST',
          headers: { 'x-active-vertical': vertical },
          body: JSON.stringify({})
        }).catch(() => null);
      }

      if (selectedDisposition === 'site_visit') {
        await apiClient('/api/real-estate/site-visits', {
          method: 'POST',
          headers: { 'x-active-vertical': vertical },
          body: JSON.stringify({
            leadId: lead._id,
            vertical,
            clientName: lead.name,
            clientPhone: lead.phone,
            projectNameOrProperty: visitProject.trim() || lead.interestedProject || 'Experience Centre',
            agentName: lead.assignedAgentName || currentUserName || 'Relationship Manager',
            scheduledAt: visitDateTime ? new Date(visitDateTime).toISOString() : getTomorrow11Am(),
            cabPickupLocation: visitPickup.trim() || undefined,
            status: 'Booked'
          })
        });
      }

      setTimerRunning(false);
      window.dispatchEvent(new Event('tharo:metadata_updated'));
      onCallLogged(lead._id);
      onNotify(
        selectedDisposition === 'site_visit'
          ? `Call logged and Site Visit booked for ${lead.name}.`
          : `Saved "${dispositionMeta.outcome}" for ${lead.name}.`
      );
      onClose();
    } catch (err: unknown) {
      onNotify(extractErrorMessage(err, 'Could not save call disposition.'), 'error');
    } finally {
      setIsSaving(false);
    }
  }, [
    lead,
    selectedDisposition,
    notes,
    notInterestedReason,
    visitProject,
    visitDateTime,
    visitPickup,
    dispositionMeta,
    currentUserName,
    elapsedSec,
    followUpAt,
    sendMissedWa,
    onCallLogged,
    onNotify,
    onClose,
    vertical
  ]);

  // Cmd/Ctrl + Enter shortcut to save disposition fast
  useEffect(() => {
    if (!lead || minimized) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'Enter' && !isSaving) {
        e.preventDefault();
        void handleSaveDisposition();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [lead, minimized, isSaving, handleSaveDisposition]);

  if (!lead) return null;

  return (
    <motion.div
      data-tahoe-tooltip-scope="true"
      initial={{ opacity: 0, y: 18 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
      className="fixed bottom-4 right-4 z-[85] w-[400px] max-w-[calc(100vw-2rem)] rounded-2xl bg-white/95 dark:bg-[#14161c]/95 border border-slate-200/85 dark:border-white/[0.10] shadow-2xl text-xs"
    >
      {/* Docked Bar Header */}
      <div className="px-4 py-3 border-b border-slate-200/75 dark:border-white/[0.08] flex items-center justify-between gap-2 bg-slate-50/75 dark:bg-white/[0.03] rounded-t-2xl">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="font-semibold text-slate-900 dark:text-zinc-100 truncate">
              {lead.name}
            </span>
            <span className="text-[11px] font-semibold text-[#0f766e] dark:text-teal-400 tabular-nums">
              {formatCallDuration(elapsedSec)}
            </span>
          </div>
          <div className="text-[11px] text-slate-500 dark:text-zinc-400 truncate tabular-nums">
            {lead.phone}
            {lead.interestedProject ? ` · ${lead.interestedProject}` : ''}
            {lead.budgetMax > 0 ? ` · ${formatCompactMoney(lead.budgetMax, lead.currency)}` : ''}
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => onExpandFullModal(lead, initialMode)}
            data-tahoe-tooltip="Open Full Call Modal"
            aria-label="Open Full Call Modal"
            className="relative p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-200/60 dark:text-zinc-400 dark:hover:text-white dark:hover:bg-white/[0.08] cursor-pointer after:content-[''] after:absolute after:-inset-2 sm:after:inset-0"
          >
            <Maximize2 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setMinimized((v) => !v)}
            data-tahoe-tooltip={minimized ? 'Expand bar' : 'Minimize bar'}
            aria-label={minimized ? 'Expand bar' : 'Minimize bar'}
            className="relative p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-200/60 dark:text-zinc-400 dark:hover:text-white dark:hover:bg-white/[0.08] cursor-pointer after:content-[''] after:absolute after:-inset-2 sm:after:inset-0"
          >
            <Minimize2 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={onClose}
            data-tahoe-tooltip="Close call bar"
            aria-label="Close call bar"
            className="relative p-1.5 rounded-lg text-slate-500 hover:text-rose-600 hover:bg-slate-200/60 dark:text-zinc-400 dark:hover:text-rose-400 dark:hover:bg-white/[0.08] cursor-pointer after:content-[''] after:absolute after:-inset-2 sm:after:inset-0"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {!minimized && (
        <div className="p-4 space-y-3 max-h-[75vh] overflow-y-auto">
          {/* Dial & Timer Actions */}
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={handleTwilioDial}
              disabled={isDialingTwilio}
              className={CLEAN_BTN_PRIMARY}
            >
              {isDialingTwilio ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <PhoneCall className="w-3.5 h-3.5" />
              )}
              <span>{activeCallSid ? 'Dial Again' : 'Cloud Call'}</span>
            </button>

            <a
              href={`tel:${lead.phone}`}
              onClick={() => setTimerRunning(true)}
              className={CLEAN_BTN_SECONDARY}
            >
              <Phone className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
              <span>Device Dial</span>
            </a>

            <button
              type="button"
              onClick={() => setTimerRunning((v) => !v)}
              className={CLEAN_BTN_SECONDARY}
            >
              {timerRunning ? (
                <>
                  <Square className="w-3 h-3 text-rose-600" />
                  <span>Pause</span>
                </>
              ) : (
                <>
                  <Play className="w-3 h-3 text-[#0f766e] dark:text-teal-400" />
                  <span>Timer</span>
                </>
              )}
            </button>
          </div>

          {/* Live Cloud Auto-Summary Banner */}
          {liveTwilioResult && (
            <div className="p-2.5 rounded-xl border border-emerald-300/60 dark:border-teal-500/35 bg-white/85 dark:bg-white/[0.05] space-y-1">
              <div className="flex items-center justify-between font-semibold text-slate-900 dark:text-zinc-100">
                <span className="flex items-center gap-1">
                  <CheckCircle2 className="w-3.5 h-3.5 text-[#0f766e] dark:text-teal-400" />
                  Cloud Call Summary Synced
                </span>
                <span className="text-[11px]">{liveTwilioResult.status}</span>
              </div>
              {liveTwilioResult.summary && (
                <p className="text-[11px] text-slate-700 dark:text-zinc-300 leading-relaxed">
                  {liveTwilioResult.summary}
                </p>
              )}
            </div>
          )}

          {/* 5 One-Click Quick Dispositions */}
          <div>
            <div className={FIELD_LABEL_CLASS}>Quick Disposition</div>
            <div className="grid grid-cols-2 gap-1.5">
              {[
                { key: 'no_answer' as const, label: 'No Answer / RNR' },
                { key: 'callback' as const, label: 'Callback' },
                { key: 'interested' as const, label: 'Interested' },
                { key: 'site_visit' as const, label: 'Book Site Visit' },
                { key: 'not_interested' as const, label: 'Not Interested' }
              ].map((item) => {
                const active = selectedDisposition === item.key;
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => selectDisposition(item.key)}
                    className={`px-2.5 py-2 rounded-xl border text-left font-medium transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#0f766e] border-[#0f766e] dark:bg-teal-600 dark:border-teal-600 text-white'
                        : 'bg-white/80 dark:bg-[#181a21] border-slate-200/80 dark:border-white/[0.10] text-slate-700 dark:text-zinc-200 hover:border-slate-300 dark:hover:border-white/25'
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Contextual Controls per Quick Disposition */}
          {selectedDisposition === 'no_answer' && (
            <label className="flex items-center gap-2 p-2.5 rounded-lg bg-slate-50 dark:bg-white/[0.03] border border-slate-200/80 dark:border-white/[0.08] cursor-pointer">
              <input
                type="checkbox"
                checked={sendMissedWa}
                onChange={(e) => setSendMissedWa(e.target.checked)}
                className="rounded border-slate-300 text-emerald-600"
              />
              <span className="text-slate-700 dark:text-zinc-300">
                Send WhatsApp missed-call follow-up and retry in 3h
              </span>
            </label>
          )}

          {(selectedDisposition === 'callback' || selectedDisposition === 'interested') && (
            <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-white/[0.03] border border-slate-200/80 dark:border-white/[0.08] space-y-2">
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => setFollowUpAt(toLocalDateTimeInput(new Date(Date.now() + 2 * 3600000)))}
                  className="px-2 py-1 rounded-lg border border-slate-200/80 dark:border-white/[0.12] bg-white dark:bg-[#181a21] text-[11px] cursor-pointer"
                >
                  +2 Hours
                </button>
                <button
                  type="button"
                  onClick={() => setFollowUpAt(getTomorrow11Am())}
                  className="px-2 py-1 rounded-lg border border-slate-200/80 dark:border-white/[0.12] bg-white dark:bg-[#181a21] text-[11px] cursor-pointer"
                >
                  Tomorrow 11 AM
                </button>
                <button
                  type="button"
                  onClick={() => setFollowUpAt(getNextSaturday11Am())}
                  className="px-2 py-1 rounded-lg border border-slate-200/80 dark:border-white/[0.12] bg-white dark:bg-[#181a21] text-[11px] cursor-pointer"
                >
                  Saturday 11 AM
                </button>
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                <SalonDatePicker
                  aria-label="Follow-up date"
                  value={followUpAt ? followUpAt.slice(0, 10) : ''}
                  onValueChange={(dateStr) => {
                    const timePart =
                      followUpAt && followUpAt.includes('T') ? followUpAt.slice(11, 16) : '11:00';
                    setFollowUpAt(dateStr ? `${dateStr}T${timePart || '11:00'}` : '');
                  }}
                  className={CLEAN_INPUT_CLASS}
                />
                <SalonTimePicker
                  aria-label="Follow-up time"
                  value={followUpAt && followUpAt.includes('T') ? followUpAt.slice(11, 16) : '11:00'}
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
          )}

          {selectedDisposition === 'site_visit' && (
            <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-white/[0.03] border border-slate-200/80 dark:border-white/[0.08] space-y-2">
              <div className="flex items-center gap-1.5 font-semibold text-slate-800 dark:text-zinc-200">
                <Calendar className="w-3.5 h-3.5 text-emerald-600" />
                <span>Inline Site Visit Booking</span>
              </div>
              <input
                type="text"
                value={visitProject}
                onChange={(e) => setVisitProject(e.target.value)}
                placeholder="Project or Experience Centre"
                className={CLEAN_INPUT_CLASS}
              />
              <div className="grid grid-cols-2 gap-1.5">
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
              <input
                type="text"
                value={visitPickup}
                onChange={(e) => setVisitPickup(e.target.value)}
                placeholder="Pickup address (optional)"
                className={CLEAN_INPUT_CLASS}
              />
            </div>
          )}

          {selectedDisposition === 'not_interested' && (
            <div className="flex flex-wrap gap-1.5">
              {['Budget Mismatch', 'Location', 'Bought Elsewhere', 'Invalid Number'].map((reason) => (
                <button
                  key={reason}
                  type="button"
                  onClick={() => {
                    setNotInterestedReason(reason);
                    setNotes(`Not interested (${reason}).`);
                  }}
                  className={`px-2 py-1 rounded border text-[11px] cursor-pointer ${
                    notInterestedReason === reason
                      ? 'bg-slate-900 text-white border-slate-900 dark:bg-white dark:text-slate-900'
                      : 'bg-white dark:bg-[#181a21] border-slate-200/80 dark:border-white/[0.10] text-slate-600 dark:text-zinc-300'
                  }`}
                >
                  {reason}
                </button>
              ))}
            </div>
          )}

          {/* Notes + Save */}
          <div>
            <div className="flex items-center justify-between mb-1">
              <span className="text-[11px] font-medium text-slate-600 dark:text-zinc-400">
                Call Summary Notes
              </span>
              {notes.trim().length > 10 && (
                <button
                  type="button"
                  onClick={handleAssistNotes}
                  disabled={isAssisting}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer"
                >
                  {isAssisting ? (
                    <Loader2 className="w-3 h-3 animate-spin" />
                  ) : (
                    <Sparkles className="w-3 h-3" />
                  )}
                  <span>Polish with AI</span>
                </button>
              )}
            </div>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="One-line outcome or unit preference (Cmd+Enter to save)"
              className={CLEAN_INPUT_CLASS}
            />
          </div>

          <div className="flex items-center justify-between gap-2 pt-1">
            <span className="text-[11px] text-slate-400">Cmd+Enter to save</span>
            <button
              type="button"
              onClick={() => void handleSaveDisposition()}
              disabled={isSaving}
              className={CLEAN_BTN_PRIMARY}
            >
              {isSaving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>
                {selectedDisposition === 'site_visit'
                  ? 'Save Call & Book Visit'
                  : 'Save & Sync to Chats'}
              </span>
            </button>
          </div>
        </div>
      )}
    </motion.div>
  );
};
