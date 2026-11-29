'use client';

import React, { useEffect, useRef, useState } from 'react';
import {
  Phone,
  PhoneCall,
  Sparkles,
  RefreshCw,
  CheckCircle2,
  AlertTriangle,
  Clock,
  Loader2,
  Play,
  Square,
  MessageSquare,
  Mic,
  Upload
} from 'lucide-react';
import { apiClient, getAuthToken } from '@/lib/api';
import { usePipoVoiceRecorder } from '@/components/pipo/usePipoVoiceRecorder';
import { CallRecord } from '@/types/realEstate';
import { ReModal } from '../shared/RealEstatePrimitives';
import { ReSelect } from '../shared/ReSelect';
import { SalonDatePicker } from '@/components/salon/shared/SalonDatePicker';
import { SalonTimePicker } from '@/components/salon/shared/SalonTimePicker';
import { SalonSegmentedControl } from '@/components/salon/shared/SalonSegmentedControl';
import { TahoeConfirmPopover } from '@/components/shared/TahoeConfirmPopover';
import { extractErrorMessage } from '../shared/realEstateUtils';
import {
  CALL_OUTCOMES,
  CLEAN_BTN_PRIMARY,
  CLEAN_BTN_SECONDARY,
  CLEAN_INPUT_CLASS,
  CLIENT_STAGES,
  FIELD_LABEL_CLASS,
  PRESET_SEGMENTS,
  formatCallDuration,
  formatSentimentLabel
} from './clientHelpers';

interface CallWorkflowModalProps {
  open: boolean;
  onClose: () => void;
  initialMode?: 'twilio' | 'manual';
  leadId?: string;
  customerId?: string;
  phone: string;
  contactName?: string;
  project?: string;
  agentName?: string;
  onCallSaved?: (payload: { callRecord?: CallRecord }) => void;
}

export const CallWorkflowModal: React.FC<CallWorkflowModalProps> = ({
  open,
  onClose,
  initialMode = 'twilio',
  leadId,
  customerId,
  phone,
  contactName,
  project,
  agentName,
  onCallSaved
}) => {
  const [mode, setMode] = useState<'twilio' | 'manual'>(initialMode);
  const [twilioConfig, setTwilioConfig] = useState<{
    twilioConfigured?: boolean;
    plivoConfigured?: boolean;
    didActive?: boolean;
    phoneNumber?: string;
    accountSidMasked?: string;
    pipoCredits?: {
      totalAvailable: number;
      monthlyRemaining: number;
      topUpBalance: number;
    };
    callingCredits?: {
      didActive: boolean;
      didNumber?: string;
      totalAvailable: number;
      estimatedMinutesRemaining: number;
      creditsPerMinute: number;
    };
  } | null>(null);
  const [callingExhausted, setCallingExhausted] = useState(false);
  const [topUpLoading, setTopUpLoading] = useState<string | null>(null);
  const [isUploadingRecording, setIsUploadingRecording] = useState(false);
  const recordingInputRef = useRef<HTMLInputElement | null>(null);

  // Twilio state
  const [isDialingTwilio, setIsDialingTwilio] = useState(false);
  const [activeCallSid, setActiveCallSid] = useState<string | null>(null);
  const [activeCallRecordId, setActiveCallRecordId] = useState<string | null>(null);
  const [transcriptText, setTranscriptText] = useState('');
  const [twilioDurationSec, setTwilioDurationSec] = useState('165');
  const [isProcessingTranscript, setIsProcessingTranscript] = useState(false);
  const [showTranscriptBox, setShowTranscriptBox] = useState(false);
  const [completedCall, setCompletedCall] = useState<CallRecord | null>(null);

  // Manual call state
  const [timerRunning, setTimerRunning] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [manualDurationMin, setManualDurationMin] = useState('2');
  const [manualDurationSec, setManualDurationSec] = useState('30');
  const [outcome, setOutcome] = useState<string>('Connected');
  const [sentiment, setSentiment] = useState<string>('POSITIVE');
  const [rawNotes, setRawNotes] = useState('');
  const [manualSummary, setManualSummary] = useState('');
  const [actionItemsText, setActionItemsText] = useState('');
  const [nextFollowUpAt, setNextFollowUpAt] = useState('');
  const [stageUpdate, setStageUpdate] = useState('');
  const [selectedSegments, setSelectedSegments] = useState<string[]>([]);
  const [isAssisting, setIsAssisting] = useState(false);
  const [isSavingManual, setIsSavingManual] = useState(false);

  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isSendingFollowUp, setIsSendingFollowUp] = useState(false);

  // Live auto-refresh via SSE `call:completed` + fallback 4s poll while active Twilio call is pending
  useEffect(() => {
    if (!open || !activeCallSid) return;
    let active = true;

    const checkLatestCall = async () => {
      try {
        const qs = leadId
          ? `leadId=${encodeURIComponent(leadId)}`
          : customerId
          ? `customerId=${encodeURIComponent(customerId)}`
          : `phone=${encodeURIComponent(phone)}`;
        const res = await apiClient(`/api/telephony/calls?${qs}&mode=twilio&limit=3`);
        if (!active) return;
        const matched = (res?.calls || []).find(
          (c: CallRecord) => c.callSid === activeCallSid || c._id === activeCallRecordId
        ) as CallRecord | undefined;
        if (matched && (matched.transcriptionStatus === 'completed' || ['no-answer', 'busy', 'failed', 'canceled'].includes(matched.status))) {
          setCompletedCall(matched);
          setStatusMsg(
            matched.transcriptionStatus === 'completed'
              ? 'Cloud call recording transcribed and AI summary synced automatically to Lead and Chats.'
              : `Call ended (${matched.status}). You can send a 1-click WhatsApp follow-up below.`
          );
          onCallSaved?.({ callRecord: matched });
        }
      } catch {
        // Silent background check
      }
    };

    const onRealtime = (ev: Event) => {
      const detail = (ev as CustomEvent<{ eventName?: string }>).detail;
      if (detail?.eventName === 'call:completed') {
        void checkLatestCall();
      }
    };
    window.addEventListener('tharo:realtime', onRealtime);

    const pollId = setInterval(() => {
      if (completedCall?.transcriptionStatus === 'completed') return;
      void checkLatestCall();
    }, 4500);

    return () => {
      active = false;
      window.removeEventListener('tharo:realtime', onRealtime);
      clearInterval(pollId);
    };
  }, [open, activeCallSid, activeCallRecordId, leadId, customerId, phone, completedCall?.transcriptionStatus, onCallSaved]);

  const handleSendMissedCallFollowUp = async () => {
    if (!leadId) return;
    setIsSendingFollowUp(true);
    setErrorMsg(null);
    try {
      await apiClient(`/api/real-estate/leads/${leadId}/followup-whatsapp`, {
        method: 'POST',
        headers: { 'x-active-vertical': 'developer_os' },
        body: JSON.stringify({})
      });
      setStatusMsg('WhatsApp follow-up dispatched and logged in Chats.');
      window.dispatchEvent(new Event('tharo:metadata_updated'));
    } catch (err: unknown) {
      setErrorMsg(extractErrorMessage(err, 'Could not send WhatsApp follow-up.'));
    } finally {
      setIsSendingFollowUp(false);
    }
  };

  useEffect(() => {
    if (!open) return;
    let active = true;
    apiClient('/api/telephony/config')
      .then((res) => {
        if (!active || !res?.success) return;
        setMode(initialMode);
        setErrorMsg(null);
        setStatusMsg(null);
        setCompletedCall(null);
        setActiveCallSid(null);
        setActiveCallRecordId(null);
        setTwilioConfig(res);
        setCallingExhausted(Boolean(res.callingCredits && res.callingCredits.totalAvailable < 12));
        if (!res.plivoConfigured && !res.twilioConfigured) {
          setShowTranscriptBox(true);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [open, initialMode]);

  const refreshTelephonyConfig = async () => {
    try {
      const res = await apiClient('/api/telephony/config');
      if (res?.success) {
        setTwilioConfig(res);
        setCallingExhausted(Boolean(res.callingCredits && res.callingCredits.totalAvailable < 12));
      }
    } catch {
      // Ignore silent refresh error
    }
  };

  const uploadAuthedFormData = async (url: string, formData: FormData) => {
    let token = await getAuthToken();
    const doPost = (bearer: string) =>
      fetch(url, {
        method: 'POST',
        headers: {
          ...(bearer ? { Authorization: `Bearer ${bearer}` } : {})
        },
        body: formData
      });
    let res = await doPost(token);
    if (res.status === 401) {
      token = await getAuthToken(true);
      res = await doPost(token);
    }
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || `Request failed (${res.status})`);
    }
    return data;
  };

  useEffect(() => {
    if (!timerRunning) return;
    const id = setInterval(() => {
      setElapsedSec((prev) => {
        const next = prev + 1;
        setManualDurationMin(String(Math.floor(next / 60)));
        setManualDurationSec(String(next % 60));
        return next;
      });
    }, 1000);
    return () => clearInterval(id);
  }, [timerRunning]);

  const handleStartTwilioCall = async () => {
    setErrorMsg(null);
    setStatusMsg(null);
    setIsDialingTwilio(true);
    try {
      const res = await apiClient('/api/telephony/call', {
        method: 'POST',
        body: JSON.stringify({
          leadId,
          customerId,
          toPhone: phone,
          contactName,
          agentName,
          provider: twilioConfig?.plivoConfigured ? 'plivo' : undefined
        })
      });
      setActiveCallSid(res.callSid || null);
      setActiveCallRecordId(res.callRecord?._id || null);
      setStatusMsg(
        `Cloud Dialer call initiated (${res.callSid || 'Connected'}). Recording, Soniox transcription and AI summary run automatically when the call ends.`
      );
      void refreshTelephonyConfig();
      window.dispatchEvent(new Event('tharo:metadata_updated'));
      onCallSaved?.({ callRecord: res.callRecord });
    } catch (err: unknown) {
      const msg = extractErrorMessage(
        err,
        'Could not initiate Cloud Dialer call. Check Calling Credits or paste transcript below.'
      );
      if (msg.toLowerCase().includes('exhausted') || msg.toLowerCase().includes('calling credits')) {
        setCallingExhausted(true);
      }
      setErrorMsg(msg);
      setShowTranscriptBox(true);
    } finally {
      setIsDialingTwilio(false);
    }
  };

  const [pendingWalletConfirm, setPendingWalletConfirm] = useState<{
    anchorEl: HTMLElement | null;
    kind: 'did' | 'pack';
    packId?: 'call_499' | 'call_999';
    title: string;
    description: string;
    confirmLabel: string;
  } | null>(null);

  const handleCallingTopUp = async (packId: 'call_499' | 'call_999') => {
    setTopUpLoading(packId);
    setErrorMsg(null);
    try {
      await apiClient('/api/pipo/calling-topup', {
        method: 'POST',
        body: JSON.stringify({ packId })
      });
      await refreshTelephonyConfig();
      setCallingExhausted(false);
      setStatusMsg('Calling balance topped up.');
    } catch (err: unknown) {
      setErrorMsg(extractErrorMessage(err, 'Could not add calling balance.'));
    } finally {
      setTopUpLoading(null);
    }
  };

  const handleActivateDid = async () => {
    setTopUpLoading('activate_did');
    setErrorMsg(null);
    try {
      await apiClient('/api/pipo/activate-did', {
        method: 'POST',
        body: JSON.stringify({ didCount: 1 })
      });
      await refreshTelephonyConfig();
      setCallingExhausted(false);
      setStatusMsg('+91 Calling Line activated (840 Cr / 70 mins credited).');
    } catch (err: unknown) {
      setErrorMsg(extractErrorMessage(err, 'Could not activate +91 Calling Line.'));
    } finally {
      setTopUpLoading(null);
    }
  };

  const executePendingWalletConfirm = async () => {
    const req = pendingWalletConfirm;
    if (!req) return;
    setPendingWalletConfirm(null);
    if (req.kind === 'did') {
      await handleActivateDid();
    } else if (req.kind === 'pack' && req.packId) {
      await handleCallingTopUp(req.packId);
    }
  };

  const handleRefreshCallStatus = async () => {
    setErrorMsg(null);
    try {
      const qs = leadId
        ? `leadId=${encodeURIComponent(leadId)}`
        : customerId
        ? `customerId=${encodeURIComponent(customerId)}`
        : `phone=${encodeURIComponent(phone)}`;
      const res = await apiClient(`/api/telephony/calls?${qs}&mode=twilio&limit=1`);
      const latest = res?.calls?.[0] as CallRecord | undefined;
      if (latest) {
        setCompletedCall(latest);
        if (latest.transcriptionStatus === 'completed') {
          setStatusMsg('Transcription and AI summary synced to Lead and Chats.');
          onCallSaved?.({ callRecord: latest });
          window.dispatchEvent(new Event('tharo:metadata_updated'));
        } else {
          setStatusMsg(`Latest call status: ${latest.status} (transcription ${latest.transcriptionStatus}).`);
        }
      } else {
        setStatusMsg('No completed cloud call record yet.');
      }
    } catch (err: unknown) {
      setErrorMsg(extractErrorMessage(err, 'Failed to check call status.'));
    }
  };

  const handleProcessTranscript = async () => {
    if (!transcriptText.trim()) {
      setErrorMsg('Enter or paste a call transcript to run transcription summary.');
      return;
    }
    setErrorMsg(null);
    setIsProcessingTranscript(true);
    try {
      const res = await apiClient('/api/telephony/calls/process-transcript', {
        method: 'POST',
        body: JSON.stringify({
          callRecordId: activeCallRecordId || undefined,
          leadId,
          customerId,
          phone,
          contactName,
          agentName,
          durationSeconds: Math.max(10, Number(twilioDurationSec || 120)),
          transcript: transcriptText.trim()
        })
      });
      setCompletedCall(res.callRecord || null);
      setStatusMsg('Transcript analyzed. AI summary, segments and transcript saved to Lead and Chats.');
      window.dispatchEvent(new Event('tharo:metadata_updated'));
      onCallSaved?.({ callRecord: res.callRecord });
    } catch (err: unknown) {
      setErrorMsg(extractErrorMessage(err, 'Failed to analyze transcript.'));
    } finally {
      setIsProcessingTranscript(false);
    }
  };

  const handleAssistManualNotes = async () => {
    const sourceText = rawNotes.trim() || manualSummary.trim();
    if (!sourceText) {
      setErrorMsg('Write or dictate rough call notes first so AI can structure your summary.');
      return;
    }
    setErrorMsg(null);
    setIsAssisting(true);
    try {
      const res = await apiClient('/api/telephony/manual-call/assist', {
        method: 'POST',
        body: JSON.stringify({
          notes: sourceText,
          contactName,
          project
        })
      });
      const a = res?.analysis;
      if (a) {
        if (a.summaryParagraph) setManualSummary(a.summaryParagraph);
        if (a.sentiment) setSentiment(a.sentiment);
        if (Array.isArray(a.actionItems) && a.actionItems.length > 0) {
          setActionItemsText(a.actionItems.join('\n'));
        }
        if (Array.isArray(a.suggestedSegments) && a.suggestedSegments.length > 0) {
          setSelectedSegments((prev) => Array.from(new Set([...prev, ...a.suggestedSegments])));
        }
        setStatusMsg('Drafted structured summary, action items and suggested segments from your notes.');
        void refreshTelephonyConfig();
      }
    } catch (err: unknown) {
      setErrorMsg(extractErrorMessage(err, 'Could not structure notes.'));
    } finally {
      setIsAssisting(false);
    }
  };

  const handleMicDictateComplete = async (audioBlob: Blob, durationSeconds?: number) => {
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const fd = new FormData();
      const ext = audioBlob.type.includes('mp4') ? 'm4a' : 'webm';
      fd.append('audio', audioBlob, `manual_note.${ext}`);
      fd.append('durationSeconds', String(Math.min(60, durationSeconds || 15)));
      fd.append('summarize', 'true');
      if (contactName) fd.append('contactName', contactName);
      if (project) fd.append('project', project);

      const res = await uploadAuthedFormData('/api/telephony/manual-call/transcribe-mic', fd);
      if (res?.transcript) {
        setRawNotes((prev) => (prev.trim() ? `${prev.trim()}\n${res.transcript}` : res.transcript));
      }
      const a = res?.analysis;
      if (a) {
        if (a.summaryParagraph) setManualSummary(a.summaryParagraph);
        if (a.sentiment) setSentiment(a.sentiment);
        if (Array.isArray(a.actionItems) && a.actionItems.length > 0) {
          setActionItemsText(a.actionItems.join('\n'));
        }
        if (Array.isArray(a.suggestedSegments) && a.suggestedSegments.length > 0) {
          setSelectedSegments((prev) => Array.from(new Set([...prev, ...a.suggestedSegments])));
        }
      }
      setStatusMsg(
        `Transcribed voice note via ${res.providerUsed || 'Soniox'} (-${res.creditsCharged ?? 2} Pipo Cr).`
      );
      void refreshTelephonyConfig();
    } catch (err: unknown) {
      setErrorMsg(extractErrorMessage(err, 'Could not transcribe voice note.'));
    }
  };

  const {
    isRecording: isMicRecording,
    isProcessing: isMicProcessing,
    toggleRecording: toggleMicDictate
  } = usePipoVoiceRecorder({
    onRecordingComplete: handleMicDictateComplete,
    maxDurationSeconds: 60
  });

  const handleUploadPhoneRecording = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    setErrorMsg(null);
    setStatusMsg(null);
    setIsUploadingRecording(true);
    try {
      const fd = new FormData();
      fd.append('recording', file);
      fd.append('phone', phone);
      if (leadId) fd.append('leadId', leadId);
      if (customerId) fd.append('customerId', customerId);
      if (contactName) fd.append('contactName', contactName);
      const totalSec =
        Math.max(0, Number(manualDurationMin || 0)) * 60 +
        Math.max(0, Number(manualDurationSec || 0));
      if (totalSec > 0) fd.append('durationSeconds', String(totalSec));

      const res = await uploadAuthedFormData('/api/telephony/manual-call/upload-recording', fd);
      if (res?.callRecord) {
        if (res.callRecord.transcript) setRawNotes(res.callRecord.transcript);
        if (res.callRecord.summary) setManualSummary(res.callRecord.summary);
        if (res.callRecord.sentiment) setSentiment(res.callRecord.sentiment);
        if (Array.isArray(res.callRecord.actionItems) && res.callRecord.actionItems.length > 0) {
          setActionItemsText(res.callRecord.actionItems.join('\n'));
        }
        onCallSaved?.({ callRecord: res.callRecord });
      }
      setStatusMsg(
        `Phone recording processed (${res.billedMinutes || 1}m · -${res.creditsCharged ?? 3} Pipo Cr) and synced to Chats.`
      );
      void refreshTelephonyConfig();
      window.dispatchEvent(new Event('tharo:metadata_updated'));
    } catch (err: unknown) {
      setErrorMsg(extractErrorMessage(err, 'Could not upload or transcribe recording.'));
    } finally {
      setIsUploadingRecording(false);
    }
  };

  const handleSaveManualCall = async () => {
    setErrorMsg(null);
    const totalSec =
      Math.max(0, Number(manualDurationMin || 0)) * 60 +
      Math.max(0, Number(manualDurationSec || 0));

    if (!manualSummary.trim() && !rawNotes.trim()) {
      setErrorMsg('Enter a manual call summary or notes before saving.');
      return;
    }

    setIsSavingManual(true);
    try {
      const res = await apiClient('/api/telephony/manual-call', {
        method: 'POST',
        body: JSON.stringify({
          leadId,
          customerId,
          phone,
          contactName,
          agentName,
          outcome,
          sentiment,
          durationSeconds: totalSec,
          summary: manualSummary.trim(),
          notes: rawNotes.trim(),
          actionItems: actionItemsText
            .split('\n')
            .map((s) => s.trim())
            .filter(Boolean),
          segments: selectedSegments,
          stage: stageUpdate || undefined,
          nextFollowUpAt: nextFollowUpAt || undefined,
          autoSummarizeNotes: !manualSummary.trim() && Boolean(rawNotes.trim())
        })
      });

      setCompletedCall(res.callRecord || null);
      setTimerRunning(false);
      setStatusMsg('Manual call summary saved and synced to Lead and Chats.');
      window.dispatchEvent(new Event('tharo:metadata_updated'));
      onCallSaved?.({ callRecord: res.callRecord });
      onClose();
    } catch (err: unknown) {
      setErrorMsg(extractErrorMessage(err, 'Failed to log manual call.'));
    } finally {
      setIsSavingManual(false);
    }
  };

  const toggleSegment = (seg: string) => {
    setSelectedSegments((prev) =>
      prev.includes(seg) ? prev.filter((s) => s !== seg) : [...prev, seg]
    );
  };

  const applyQuickPreset = (
    preset: 'no_answer' | 'callback' | 'interested' | 'site_visit' | 'not_interested'
  ) => {
    const tomorrow11 = (() => {
      const d = new Date(Date.now() + 86400000);
      d.setHours(11, 0, 0, 0);
      const pad = (n: number) => String(n).padStart(2, '0');
      return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T11:00`;
    })();
    const in3Hours = (() => {
      const d = new Date(Date.now() + 3 * 3600000);
      const pad = (n: number) => String(n).padStart(2, '0');
      return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(
        d.getHours()
      )}:${pad(d.getMinutes())}`;
    })();

    if (preset === 'no_answer') {
      setOutcome('No Answer');
      setSentiment('NEUTRAL');
      setStageUpdate('');
      setNextFollowUpAt(in3Hours);
      if (!manualSummary.trim()) setManualSummary('Attempted call, client did not answer. Scheduled retry.');
    } else if (preset === 'callback') {
      setOutcome('Callback Requested');
      setSentiment('POSITIVE');
      setStageUpdate('Contacted');
      setNextFollowUpAt(tomorrow11);
      setSelectedSegments((prev) => Array.from(new Set([...prev, 'Callback Requested'])));
      if (!manualSummary.trim()) setManualSummary('Client requested a callback to review project pricing.');
    } else if (preset === 'interested') {
      setOutcome('Interested');
      setSentiment('HIGH_BUYING_INTENT');
      setStageUpdate('Contacted');
      setNextFollowUpAt(tomorrow11);
      setSelectedSegments((prev) => Array.from(new Set([...prev, 'Hot Prospect'])));
      if (!manualSummary.trim()) setManualSummary('Client interested in unit options and requested brochure.');
    } else if (preset === 'site_visit') {
      setOutcome('Site Visit Booked');
      setSentiment('HIGH_BUYING_INTENT');
      setStageUpdate('Site Visit Scheduled');
      setNextFollowUpAt(tomorrow11);
      setSelectedSegments((prev) => Array.from(new Set([...prev, 'Site Visit Ready'])));
      if (!manualSummary.trim()) setManualSummary('Confirmed site visit schedule for experience centre walkthrough.');
    } else {
      setOutcome('Not Interested');
      setSentiment('NEUTRAL');
      setStageUpdate('Lost');
      setNextFollowUpAt('');
      if (!manualSummary.trim()) setManualSummary('Client indicated they are not pursuing at this time.');
    }
  };

  return (
    <ReModal
      open={open}
      onClose={onClose}
      title={`Call ${contactName || phone}`}
      subtitle={`${phone}${project ? ` · ${project}` : ''} · Syncs automatically with Leads and Chats`}
      maxWidthClass="max-w-2xl"
    >
      <div className="space-y-4 text-xs">
        {/* Calm Inline Balance Caption */}
        {(twilioConfig?.callingCredits || twilioConfig?.pipoCredits) && (
          <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-[11px] text-slate-500 dark:text-zinc-400 tabular-nums">
            <span>
              Calling Balance:{' '}
              <strong className="font-semibold text-slate-800 dark:text-zinc-200">
                {(twilioConfig?.callingCredits?.totalAvailable ?? 0).toLocaleString()} Cr
              </strong>{' '}
              (~{twilioConfig?.callingCredits?.estimatedMinutesRemaining ?? 0} mins) · AI Credits:{' '}
              <strong className="font-semibold text-slate-800 dark:text-zinc-200">
                {(twilioConfig?.pipoCredits?.totalAvailable ?? 0).toLocaleString()} Cr
              </strong>
            </span>
            <span>12 Cr/min</span>
          </div>
        )}

        {/* Calm Recharge Banner on Exhausted Calling Balance */}
        {callingExhausted && (
          <div className="p-3 rounded-xl bg-amber-50/75 dark:bg-amber-950/25 border border-amber-300/70 dark:border-amber-500/35 flex flex-wrap items-center justify-between gap-2">
            <div className="space-y-0.5">
              <div className="font-semibold text-slate-900 dark:text-zinc-100">
                {twilioConfig?.didActive ? 'Calling balance exhausted' : 'Activate +91 Calling Line (₹279/mo + ₹400 Setup)'}
              </div>
              <div className="text-[11px] text-slate-600 dark:text-zinc-300">
                Manual call logging and Pipo AI remain active while you add calling minutes.
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              {!twilioConfig?.didActive && (
                <button
                  type="button"
                  disabled={topUpLoading !== null}
                  onClick={(e) =>
                    setPendingWalletConfirm({
                      anchorEl: e.currentTarget,
                      kind: 'did',
                      title: 'Activate +91 Calling Line?',
                      description: 'Activates a dedicated +91 number at ₹279/mo plus ₹400 one-time setup (includes 840 Cr / 70 mins).',
                      confirmLabel: 'Activate +91 Line'
                    })
                  }
                  className="h-8 px-3 rounded-xl bg-[#0f766e] hover:bg-[#0d655e] dark:bg-teal-600 dark:hover:bg-teal-500 text-white text-[11px] font-semibold cursor-pointer disabled:opacity-50"
                >
                  {topUpLoading === 'activate_did' ? 'Activating' : 'Activate +91 Line (70m)'}
                </button>
              )}
              <button
                type="button"
                disabled={topUpLoading !== null}
                onClick={(e) =>
                  setPendingWalletConfirm({
                    anchorEl: e.currentTarget,
                    kind: 'pack',
                    packId: 'call_499',
                    title: 'Add 200 Calling Minutes?',
                    description: 'Charge ₹499 to credit 200 minutes (2,400 calling credits) to your calling balance.',
                    confirmLabel: 'Add ₹499'
                  })
                }
                className="h-8 px-2.5 rounded-xl bg-white/85 dark:bg-white/[0.08] border border-slate-200/80 dark:border-white/[0.12] hover:bg-white dark:hover:bg-white/[0.14] text-slate-800 dark:text-zinc-100 text-[11px] font-semibold tabular-nums cursor-pointer disabled:opacity-50"
              >
                {topUpLoading === 'call_499' ? 'Adding' : '+₹499 (200m)'}
              </button>
              <button
                type="button"
                disabled={topUpLoading !== null}
                onClick={(e) =>
                  setPendingWalletConfirm({
                    anchorEl: e.currentTarget,
                    kind: 'pack',
                    packId: 'call_999',
                    title: 'Add 450 Calling Minutes?',
                    description: 'Charge ₹999 to credit 450 minutes (5,400 calling credits) to your calling balance.',
                    confirmLabel: 'Add ₹999'
                  })
                }
                className="h-8 px-2.5 rounded-xl bg-white/85 dark:bg-white/[0.08] border border-slate-200/80 dark:border-white/[0.12] hover:bg-white dark:hover:bg-white/[0.14] text-slate-800 dark:text-zinc-100 text-[11px] font-semibold tabular-nums cursor-pointer disabled:opacity-50"
              >
                {topUpLoading === 'call_999' ? 'Adding' : '+₹999 (450m)'}
              </button>
            </div>
          </div>
        )}

        {/* Concentric Segmented Mode Switcher */}
        <SalonSegmentedControl
          layoutId="call-workflow-mode"
          compact={false}
          equalWidth
          ariaLabel="Select call mode"
          value={mode}
          onChange={(val) => setMode(val as 'twilio' | 'manual')}
          options={[
            { value: 'twilio', label: 'Cloud Call (+91 · 12 Cr/min)' },
            { value: 'manual', label: 'Manual Call & AI Notes' }
          ]}
        />

        {mode === 'twilio' ? (
          <div className="space-y-4">
            <div className="p-3.5 rounded-xl border border-slate-200/80 dark:border-white/[0.08] bg-slate-50/75 dark:bg-white/[0.03] space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <div className="font-semibold text-slate-900 dark:text-zinc-100">
                    Cloud Voice Bridge (+91)
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-zinc-400">
                    {twilioConfig?.plivoConfigured || twilioConfig?.twilioConfigured
                      ? `Connected · Caller ID ${twilioConfig.phoneNumber || twilioConfig?.callingCredits?.didNumber || '+91 Calling Line'}`
                      : 'Activate your +91 Calling Line under Billing, or paste a call transcript below.'}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  {activeCallSid && (
                    <button
                      type="button"
                      onClick={handleRefreshCallStatus}
                      className={CLEAN_BTN_SECONDARY}
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      <span>Fetch Summary</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={handleStartTwilioCall}
                    disabled={isDialingTwilio}
                    className={CLEAN_BTN_PRIMARY}
                  >
                    {isDialingTwilio ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <PhoneCall className="w-3.5 h-3.5" />
                    )}
                    <span>{isDialingTwilio ? 'Dialing' : 'Start Cloud Call'}</span>
                  </button>
                </div>
              </div>
              <p className="text-[11px] text-slate-500 dark:text-zinc-400 leading-relaxed">
                Records India PSTN audio natively at zero recording surcharge, transcribes via Soniox + Whisper backup, identifies Agent &amp; Buyer speakers with Gemini 3.1 Flash-Lite, and syncs action items into Chats.
              </p>
            </div>

            <div>
              <button
                type="button"
                onClick={() => setShowTranscriptBox((v) => !v)}
                className="text-xs font-medium text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer"
              >
                {showTranscriptBox
                  ? 'Hide manual transcript processor'
                  : 'Paste or simulate call transcript for instant AI summary'}
              </button>

              {showTranscriptBox && (
                <div className="mt-2.5 p-3.5 rounded-xl border border-slate-200 dark:border-white/[0.08] space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="sm:col-span-2">
                      <label className={FIELD_LABEL_CLASS}>Call Transcript Text</label>
                      <textarea
                        rows={4}
                        value={transcriptText}
                        onChange={(e) => setTranscriptText(e.target.value)}
                        placeholder={'Agent: Hello, calling regarding Skyline Elysium Towers.\nClient: Yes, our budget is ₹8 Cr and we would like a site visit this Saturday.'}
                        className={CLEAN_INPUT_CLASS}
                      />
                    </div>
                    <div>
                      <label className={FIELD_LABEL_CLASS}>Duration (Seconds)</label>
                      <input
                        type="number"
                        min={10}
                        value={twilioDurationSec}
                        onChange={(e) => setTwilioDurationSec(e.target.value)}
                        className={CLEAN_INPUT_CLASS}
                      />
                      <button
                        type="button"
                        onClick={handleProcessTranscript}
                        disabled={isProcessingTranscript}
                        className={`${CLEAN_BTN_PRIMARY} w-full mt-3`}
                      >
                        {isProcessingTranscript ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Sparkles className="w-3.5 h-3.5" />
                        )}
                        <span>Run AI Summary</span>
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {completedCall && (
              <div className="p-3.5 rounded-xl border border-emerald-200 dark:border-emerald-500/30 bg-emerald-50/50 dark:bg-emerald-950/20 space-y-2">
                <div className="flex items-center justify-between font-semibold text-slate-900 dark:text-zinc-100">
                  <span>AI Call Summary ({formatCallDuration(completedCall.durationSeconds)})</span>
                  <span className="text-emerald-700 dark:text-emerald-400">
                    {formatSentimentLabel(completedCall.sentiment)}
                  </span>
                </div>
                {completedCall.summary && (
                  <p className="text-slate-700 dark:text-zinc-300 leading-relaxed">
                    {completedCall.summary}
                  </p>
                )}
                {completedCall.summaryBullets?.length > 0 && (
                  <ul className="list-disc pl-4 space-y-0.5 text-slate-700 dark:text-zinc-300">
                    {completedCall.summaryBullets.map((b, i) => (
                      <li key={i}>{b}</li>
                    ))}
                  </ul>
                )}
                {completedCall.suggestedSegments?.length > 0 && (
                  <div className="text-[11px] text-slate-600 dark:text-zinc-400">
                    Segments synced: {completedCall.suggestedSegments.join(', ')}
                  </div>
                )}
                {leadId &&
                  ['no-answer', 'busy', 'failed', 'canceled'].includes(completedCall.status) && (
                    <div className="pt-1.5">
                      <button
                        type="button"
                        onClick={handleSendMissedCallFollowUp}
                        disabled={isSendingFollowUp}
                        className={CLEAN_BTN_SECONDARY}
                      >
                        {isSendingFollowUp ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <MessageSquare className="w-3.5 h-3.5 text-emerald-600" />
                        )}
                        <span>Send Missed-Call WhatsApp Follow-Up</span>
                      </button>
                    </div>
                  )}
              </div>
            )}
          </div>
        ) : (
          <div className="space-y-3.5">
            {/* 1-Click Quick Dispositions */}
            <div>
              <label className={FIELD_LABEL_CLASS}>Quick Disposition Presets</label>
              <div className="flex flex-wrap gap-1.5">
                {[
                  { key: 'no_answer' as const, label: 'No Answer / RNR' },
                  { key: 'callback' as const, label: 'Callback Tomorrow' },
                  { key: 'interested' as const, label: 'Interested' },
                  { key: 'site_visit' as const, label: 'Site Visit Booked' },
                  { key: 'not_interested' as const, label: 'Not Interested' }
                ].map((p) => (
                  <button
                    key={p.key}
                    type="button"
                    onClick={() => applyQuickPreset(p.key)}
                    className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-white/[0.1] bg-slate-50/80 dark:bg-white/[0.03] hover:border-emerald-500/60 text-slate-700 dark:text-zinc-200 text-[11px] font-medium cursor-pointer"
                  >
                    {p.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Click-to-dial & Timer Row */}
            <div className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-xl border border-slate-200 dark:border-white/[0.08] bg-slate-50/70 dark:bg-white/[0.02]">
              <div className="flex items-center gap-2">
                <a
                  href={`tel:${phone}`}
                  className={CLEAN_BTN_SECONDARY}
                >
                  <Phone className="w-3.5 h-3.5 text-emerald-600" />
                  <span>Dial on Device ({phone})</span>
                </a>
                <button
                  type="button"
                  onClick={() => setTimerRunning((v) => !v)}
                  className={CLEAN_BTN_SECONDARY}
                >
                  {timerRunning ? (
                    <>
                      <Square className="w-3.5 h-3.5 text-rose-600" />
                      <span>Stop Timer ({formatCallDuration(elapsedSec)})</span>
                    </>
                  ) : (
                    <>
                      <Play className="w-3.5 h-3.5 text-emerald-600" />
                      <span>Start Call Timer</span>
                    </>
                  )}
                </button>
              </div>
              <div className="flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-zinc-400">
                <Clock className="w-3.5 h-3.5" />
                <span>Duration:</span>
                <input
                  type="number"
                  min={0}
                  value={manualDurationMin}
                  onChange={(e) => setManualDurationMin(e.target.value)}
                  className="w-12 px-2 py-1 rounded border border-slate-200 dark:border-white/[0.1] bg-white dark:bg-[#0d0e11] text-center tabular-nums"
                  aria-label="Duration minutes"
                />
                <span>m</span>
                <input
                  type="number"
                  min={0}
                  max={59}
                  value={manualDurationSec}
                  onChange={(e) => setManualDurationSec(e.target.value)}
                  className="w-12 px-2 py-1 rounded border border-slate-200 dark:border-white/[0.1] bg-white dark:bg-[#0d0e11] text-center tabular-nums"
                  aria-label="Duration seconds"
                />
                <span>s</span>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className={FIELD_LABEL_CLASS}>Call Outcome</label>
                <ReSelect
                  ariaLabel="Call Outcome"
                  value={outcome}
                  onChange={setOutcome}
                  options={CALL_OUTCOMES.map((o) => ({ value: o, label: o }))}
                  triggerClassName={CLEAN_INPUT_CLASS}
                />
              </div>
              <div>
                <label className={FIELD_LABEL_CLASS}>Client Sentiment</label>
                <ReSelect
                  ariaLabel="Client Sentiment"
                  value={sentiment}
                  onChange={setSentiment}
                  options={[
                    { value: 'HIGH_BUYING_INTENT', label: 'High Buying Intent' },
                    { value: 'POSITIVE', label: 'Positive' },
                    { value: 'NEUTRAL', label: 'Neutral' },
                    { value: 'FRUSTRATED', label: 'Frustrated' },
                    { value: 'URGENT_ESCALATION', label: 'Urgent Escalation' }
                  ]}
                  triggerClassName={CLEAN_INPUT_CLASS}
                />
              </div>
              <div>
                <label className={FIELD_LABEL_CLASS}>Update Lead Stage</label>
                <ReSelect
                  ariaLabel="Update Lead Stage"
                  value={stageUpdate}
                  onChange={setStageUpdate}
                  placeholder="Keep Current Stage"
                  options={[
                    { value: '', label: 'Keep Current Stage' },
                    ...CLIENT_STAGES.map((st) => ({ value: st, label: st }))
                  ]}
                  triggerClassName={CLEAN_INPUT_CLASS}
                />
              </div>
            </div>

            <div className="space-y-2">
              <label className={FIELD_LABEL_CLASS}>
                Raw Call Notes / Transcript
              </label>
              <div className="flex flex-wrap items-center gap-1.5 p-1 rounded-xl bg-slate-900/[0.04] dark:bg-white/[0.05] border border-slate-200/70 dark:border-white/[0.08] w-fit">
                <button
                  type="button"
                  onClick={toggleMicDictate}
                  disabled={isMicProcessing}
                  className={`inline-flex items-center gap-1.5 h-7 px-2.5 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer disabled:opacity-50 ${
                    isMicRecording
                      ? 'bg-rose-500 text-white'
                      : 'bg-white/90 dark:bg-white/[0.08] text-slate-700 dark:text-zinc-200 hover:bg-white dark:hover:bg-white/[0.14]'
                  }`}
                >
                  {isMicProcessing ? (
                    <Loader2 className="w-3 h-3 animate-spin" />
                  ) : isMicRecording ? (
                    <Square className="w-3 h-3 fill-current" />
                  ) : (
                    <Mic className="w-3 h-3 text-rose-500" />
                  )}
                  <span className="tabular-nums">
                    {isMicRecording
                      ? 'Stop Dictate'
                      : isMicProcessing
                      ? 'Transcribing'
                      : 'Dictate ≤60s (2 Cr)'}
                  </span>
                </button>

                <input
                  ref={recordingInputRef}
                  type="file"
                  accept=".m4a,.mp3,.wav,audio/mp4,audio/mpeg,audio/wav"
                  onChange={handleUploadPhoneRecording}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => recordingInputRef.current?.click()}
                  disabled={isUploadingRecording}
                  className="inline-flex items-center gap-1.5 h-7 px-2.5 rounded-lg bg-white/90 dark:bg-white/[0.08] hover:bg-white dark:hover:bg-white/[0.14] text-[11px] font-semibold text-slate-700 dark:text-zinc-200 transition-colors cursor-pointer disabled:opacity-50 tabular-nums"
                >
                  {isUploadingRecording ? (
                    <Loader2 className="w-3 h-3 animate-spin" />
                  ) : (
                    <Upload className="w-3 h-3 text-sky-600 dark:text-sky-400" />
                  )}
                  <span>{isUploadingRecording ? 'Uploading' : 'Upload .m4a/.mp3 (3 Cr/m)'}</span>
                </button>

                <button
                  type="button"
                  onClick={handleAssistManualNotes}
                  disabled={isAssisting}
                  className="inline-flex items-center gap-1.5 h-7 px-2.5 rounded-lg bg-[#0f766e]/10 dark:bg-teal-500/15 hover:bg-[#0f766e]/18 dark:hover:bg-teal-500/25 text-[11px] font-semibold text-[#0f766e] dark:text-teal-300 transition-colors cursor-pointer disabled:opacity-50 tabular-nums"
                >
                  {isAssisting ? (
                    <Loader2 className="w-3 h-3 animate-spin" />
                  ) : (
                    <Sparkles className="w-3 h-3" />
                  )}
                  <span>Summarize with AI (1 Cr)</span>
                </button>
              </div>
              <textarea
                rows={2}
                value={rawNotes}
                onChange={(e) => setRawNotes(e.target.value)}
                placeholder="Jot quick notes, dictate a 60s voice note, or upload a phone call recording"
                className={CLEAN_INPUT_CLASS}
              />
            </div>

            <div>
              <label className={FIELD_LABEL_CLASS}>Manual Call Summary (Synced to Lead &amp; Chats)</label>
              <textarea
                rows={3}
                value={manualSummary}
                onChange={(e) => setManualSummary(e.target.value)}
                placeholder="Concise summary of client interest, unit preference, budget discussion and next steps"
                className={CLEAN_INPUT_CLASS}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className={FIELD_LABEL_CLASS}>Action Items (One per line)</label>
                <textarea
                  rows={2}
                  value={actionItemsText}
                  onChange={(e) => setActionItemsText(e.target.value)}
                  placeholder={'Send floor plan brochure on WhatsApp\nConfirm Saturday cab pickup'}
                  className={CLEAN_INPUT_CLASS}
                />
              </div>
              <div>
                <label className={FIELD_LABEL_CLASS}>Next Follow-Up Date &amp; Time</label>
                <div className="grid grid-cols-2 gap-2">
                  <SalonDatePicker
                    aria-label="Follow-up date"
                    value={nextFollowUpAt ? nextFollowUpAt.slice(0, 10) : ''}
                    onValueChange={(dateStr) => {
                      const timePart =
                        nextFollowUpAt && nextFollowUpAt.includes('T')
                          ? nextFollowUpAt.slice(11, 16)
                          : '11:00';
                      setNextFollowUpAt(dateStr ? `${dateStr}T${timePart || '11:00'}` : '');
                    }}
                    className={CLEAN_INPUT_CLASS}
                  />
                  <SalonTimePicker
                    aria-label="Follow-up time"
                    value={
                      nextFollowUpAt && nextFollowUpAt.includes('T')
                        ? nextFollowUpAt.slice(11, 16)
                        : '11:00'
                    }
                    onValueChange={(timeStr) => {
                      const datePart = nextFollowUpAt
                        ? nextFollowUpAt.slice(0, 10)
                        : new Date().toISOString().slice(0, 10);
                      setNextFollowUpAt(`${datePart}T${timeStr}`);
                    }}
                    className={CLEAN_INPUT_CLASS}
                  />
                </div>
              </div>
            </div>

            <div>
              <label className={FIELD_LABEL_CLASS}>Attach Segments (Synced to Chats Tags)</label>
              <div className="flex flex-wrap gap-1.5">
                {PRESET_SEGMENTS.slice(0, 8).map((seg) => {
                  const active = selectedSegments.includes(seg);
                  return (
                    <button
                      key={seg}
                      type="button"
                      onClick={() => toggleSegment(seg)}
                      className={`px-2.5 py-1 rounded-xl border text-[11px] font-medium transition-colors cursor-pointer ${
                        active
                          ? 'bg-[#0f766e] border-[#0f766e] dark:bg-teal-600 dark:border-teal-600 text-white'
                          : 'bg-white/85 border-slate-200/80 text-slate-600 hover:bg-slate-50 dark:bg-[#181a21] dark:border-white/[0.10] dark:text-zinc-300'
                      }`}
                    >
                      {seg}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-200/80 dark:border-white/[0.08]">
              <button type="button" onClick={onClose} className={CLEAN_BTN_SECONDARY}>
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSaveManualCall}
                disabled={isSavingManual}
                className={CLEAN_BTN_PRIMARY}
              >
                {isSavingManual && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>Save Manual Call & Sync to Chats</span>
              </button>
            </div>
          </div>
        )}

        {statusMsg && (
          <div className="p-3 rounded-xl border border-emerald-300/70 bg-white/85 dark:bg-white/[0.06] dark:border-teal-500/35 text-slate-800 dark:text-zinc-100 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-[#0f766e] dark:text-teal-400 shrink-0" />
            <span>{statusMsg}</span>
          </div>
        )}

        {errorMsg && (
          <div className="p-3 rounded-xl border border-amber-300/70 bg-amber-50/75 dark:bg-amber-950/25 dark:border-amber-500/35 text-amber-800 dark:text-amber-300 flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}
      </div>

      <TahoeConfirmPopover
        open={Boolean(pendingWalletConfirm)}
        anchorEl={pendingWalletConfirm?.anchorEl ?? null}
        title={pendingWalletConfirm?.title ?? ''}
        description={pendingWalletConfirm?.description ?? ''}
        confirmLabel={pendingWalletConfirm?.confirmLabel ?? 'Confirm'}
        tone="primary"
        accentTheme="teal"
        isBusy={topUpLoading !== null}
        onCancel={() => setPendingWalletConfirm(null)}
        onConfirm={() => void executePendingWalletConfirm()}
      />
    </ReModal>
  );
};
