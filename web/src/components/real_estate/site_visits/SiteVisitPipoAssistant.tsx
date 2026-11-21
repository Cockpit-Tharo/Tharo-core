'use client';

import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  Mic,
  MicOff,
  Send,
  Square,
  RotateCcw,
  Check,
  X,
  Loader2,
  Calendar,
  MapPin,
  User,
  Car,
  Phone,
  Activity,
  ChevronDown,
  ChevronUp,
  Cpu
} from 'lucide-react';
import { getAuthToken, getStoredTenantId } from '@/lib/api';
import { RE_SURFACE, RE_INPUT, RE_BTN_PRIMARY, RE_BTN_SECONDARY } from '../shared/RealEstatePrimitives';

export interface ISiteVisitStagedData {
  clientName: string;
  clientPhone: string;
  projectNameOrProperty: string;
  scheduledAt: string;
  formattedDate?: string;
  cabPickupLocation?: string;
  driverAssigned?: string;
  agentName?: string;
}

export interface ISiteVisitAction {
  actionType: 'CREATE' | 'UPDATE' | 'DELETE';
  targetVisitId?: string;
  clientName: string;
  clientPhone?: string;
  projectNameOrProperty?: string;
  scheduledAt?: string;
  formattedDate?: string;
  cabPickupLocation?: string;
  driverAssigned?: string;
  agentName?: string;
  originalDetails?: {
    scheduledAt: string;
    formattedDate?: string;
    projectNameOrProperty: string;
    cabPickupLocation?: string;
  };
}

export interface ISuggestedOption {
  label: string;
  value: string;
  field: 'time' | 'project' | 'visitId';
}

export interface ISiteVisitTelemetry {
  stt?: {
    model: string;
    transcription: string;
    durationMs: number;
    audioBytes?: number;
  };
  llm: {
    model: string;
    engine: 'Google Gemini' | 'Groq Cloud';
    temperature: number;
    durationMs: number;
    extracted: Record<string, any>;
  };
  workflow: {
    stage: 'NEED_INFO' | 'READY_TO_STAGE' | 'REJECTED_OFF_TOPIC';
    missingFields?: string[];
    nextAction: string;
  };
  totalLatencyMs: number;
}

export interface ISiteVisitAgentResponse {
  success: boolean;
  status: 'NEED_INFO' | 'READY_TO_STAGE' | 'REJECTED_OFF_TOPIC';
  message: string;
  missingFields?: string[];
  suggestedOptions?: ISuggestedOption[];
  accumulatedData?: Partial<ISiteVisitStagedData>;
  preview?: ISiteVisitStagedData;
  previews?: ISiteVisitStagedData[];
  actions?: ISiteVisitAction[];
  sessionId: string;
  transcription?: string;
  telemetry?: ISiteVisitTelemetry;
  error?: string;
}

interface Message {
  id: string;
  sender: 'user' | 'assistant';
  text: string;
  transcription?: string;
}

interface SiteVisitPipoAssistantProps {
  onVisitCreated?: () => void;
}

export const SiteVisitPipoAssistant: React.FC<SiteVisitPipoAssistantProps> = ({ onVisitCreated }) => {
  const [sessionId, setSessionId] = useState<string>('');
  const [messages, setMessages] = useState<Message[]>([]);
  const [inputText, setInputText] = useState('');
  const [isProcessing, setIsProcessing] = useState(false);

  // Suggested options for interactive disambiguation (one-click selection)
  const [activeSuggestedOptions, setActiveSuggestedOptions] = useState<ISuggestedOption[]>([]);

  // Voice recording state
  const [isRecording, setIsRecording] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const recordTimerRef = useRef<NodeJS.Timeout | null>(null);

  // Staging preview & 15-second auto-commit timer (single, bulk, & compound actions)
  const [stagedActions, setStagedActions] = useState<ISiteVisitAction[] | null>(null);
  const [stagedPreview, setStagedPreview] = useState<ISiteVisitStagedData | null>(null);
  const [stagedPreviews, setStagedPreviews] = useState<ISiteVisitStagedData[] | null>(null);
  const [countdownSeconds, setCountdownSeconds] = useState<number>(15);
  const [isCommitting, setIsCommitting] = useState(false);
  const committingRef = useRef(false);
  const countdownIntervalRef = useRef<NodeJS.Timeout | null>(null);

  // 60-second undo state
  const [undoToken, setUndoToken] = useState<string | null>(null);
  const [undoSecondsRemaining, setUndoSecondsRemaining] = useState<number>(0);
  const [undoSuccessMessage, setUndoSuccessMessage] = useState<string | null>(null);
  const undoIntervalRef = useRef<NodeJS.Timeout | null>(null);

  // Live workflow telemetry & inspector (testing mode)
  const [telemetry, setTelemetry] = useState<ISiteVisitTelemetry | null>(null);
  const [showInspector, setShowInspector] = useState(true);
  const [liveStage, setLiveStage] = useState<'idle' | 'recording' | 'transcribing' | 'reasoning' | 'staged'>('idle');

  // Initialize session ID on client mount
  useEffect(() => {
    const id = `sv_client_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
    setSessionId(id);
  }, []);

  // Cleanup timers on unmount
  useEffect(() => {
    return () => {
      if (recordTimerRef.current) clearInterval(recordTimerRef.current);
      if (countdownIntervalRef.current) clearInterval(countdownIntervalRef.current);
      if (undoIntervalRef.current) clearInterval(undoIntervalRef.current);
    };
  }, []);

  // Helper for authenticated requests
  const getAuthHeaders = useCallback(async (isJson = true): Promise<Record<string, string>> => {
    const token = await getAuthToken();
    const tenantId = getStoredTenantId();
    const headers: Record<string, string> = {};
    if (isJson) headers['Content-Type'] = 'application/json';
    if (token) headers['Authorization'] = `Bearer ${token}`;
    if (tenantId) headers['x-tenant-id'] = tenantId;
    return headers;
  }, []);

  // 15-second countdown logic for staged preview (supports single and bulk)
  useEffect(() => {
    if (!stagedPreviews || stagedPreviews.length === 0) {
      if (countdownIntervalRef.current) {
        clearInterval(countdownIntervalRef.current);
        countdownIntervalRef.current = null;
      }
      return;
    }

    setCountdownSeconds(15);

    countdownIntervalRef.current = setInterval(() => {
      setCountdownSeconds((prev) => {
        if (prev <= 1) {
          if (countdownIntervalRef.current) {
            clearInterval(countdownIntervalRef.current);
            countdownIntervalRef.current = null;
          }
          // Auto-commit all staged previews at 0
          void commitStagedVisit(stagedPreviews);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => {
      if (countdownIntervalRef.current) {
        clearInterval(countdownIntervalRef.current);
        countdownIntervalRef.current = null;
      }
    };
  }, [stagedPreviews]);

  // 60-second countdown for undo window
  useEffect(() => {
    if (!undoToken) {
      if (undoIntervalRef.current) {
        clearInterval(undoIntervalRef.current);
        undoIntervalRef.current = null;
      }
      return;
    }

    setUndoSecondsRemaining(60);

    undoIntervalRef.current = setInterval(() => {
      setUndoSecondsRemaining((prev) => {
        if (prev <= 1) {
          if (undoIntervalRef.current) {
            clearInterval(undoIntervalRef.current);
            undoIntervalRef.current = null;
          }
          setUndoToken(null);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => {
      if (undoIntervalRef.current) {
        clearInterval(undoIntervalRef.current);
        undoIntervalRef.current = null;
      }
    };
  }, [undoToken]);

  // Process agent turn result
  const handleAgentResponse = (res: ISiteVisitAgentResponse, userDisplayPrompt?: string) => {
    if (res.telemetry) {
      setTelemetry(res.telemetry);
    }

    if (userDisplayPrompt) {
      setMessages((prev) => [
        ...prev,
        {
          id: `usr_${Date.now()}_${Math.random()}`,
          sender: 'user',
          text: userDisplayPrompt,
          transcription: res.transcription
        }
      ]);
    }

    if (res.sessionId && res.sessionId !== sessionId) {
      setSessionId(res.sessionId);
    }

    // Assistant reply message
    setMessages((prev) => [
      ...prev,
      {
        id: `ast_${Date.now()}_${Math.random()}`,
        sender: 'assistant',
        text: res.message || 'Understood.'
      }
    ]);

    if (res.status === 'NEED_INFO') {
      setActiveSuggestedOptions(res.suggestedOptions || []);
      setStagedActions(null);
      setStagedPreviews(null);
      setStagedPreview(null);
      setLiveStage('idle');
    } else if (res.status === 'READY_TO_STAGE') {
      setActiveSuggestedOptions([]);
      const actionsList = res.actions && res.actions.length > 0 ? res.actions : null;
      const previewsList =
        res.previews && res.previews.length > 0
          ? res.previews
          : res.preview
          ? [res.preview]
          : null;

      setStagedActions(actionsList);
      setStagedPreviews(previewsList);
      setStagedPreview(previewsList ? previewsList[0] : null);
      setLiveStage('staged');
    } else {
      setActiveSuggestedOptions([]);
      setStagedActions(null);
      setStagedPreviews(null);
      setStagedPreview(null);
      setLiveStage('idle');
    }
  };

  // Submit typed text or clicked option
  const sendTextMessage = async (textToSend: string) => {
    const prompt = textToSend.trim();
    if (!prompt || isProcessing) return;

    setIsProcessing(true);
    setLiveStage('reasoning');

    try {
      const headers = await getAuthHeaders(true);
      const res = await fetch('/api/pipo/site-visit/chat', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          text: prompt,
          sessionId
        })
      });

      const data: ISiteVisitAgentResponse = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Failed to process request.');
      }

      handleAgentResponse(data, prompt);
    } catch (err: any) {
      setMessages((prev) => [
        ...prev,
        {
          id: `usr_${Date.now()}`,
          sender: 'user',
          text: prompt
        },
        {
          id: `ast_err_${Date.now()}`,
          sender: 'assistant',
          text: err.message || 'Could not communicate with the site visit agent.'
        }
      ]);
    } finally {
      setIsProcessing(false);
    }
  };

  const handleSubmitText = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const prompt = inputText.trim();
    if (!prompt || isProcessing) return;
    setInputText('');
    await sendTextMessage(prompt);
  };

  const handleSelectOption = (opt: ISuggestedOption) => {
    void sendTextMessage(opt.value);
  };

  // Start voice recording with MediaRecorder
  const startRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      audioChunksRef.current = [];

      const mimeType = MediaRecorder.isTypeSupported('audio/webm')
        ? 'audio/webm'
        : MediaRecorder.isTypeSupported('audio/ogg;codecs=opus')
        ? 'audio/ogg;codecs=opus'
        : '';

      const recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);

      recorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) {
          audioChunksRef.current.push(event.data);
        }
      };

      recorder.onstop = async () => {
        stream.getTracks().forEach((track) => track.stop());
        const audioBlob = new Blob(audioChunksRef.current, { type: mimeType || 'audio/webm' });
        await sendAudioPayload(audioBlob);
      };

      mediaRecorderRef.current = recorder;
      recorder.start();
      setIsRecording(true);
      setLiveStage('recording');
      setRecordingSeconds(0);

      recordTimerRef.current = setInterval(() => {
        setRecordingSeconds((prev) => {
          if (prev >= 44) {
            // Auto-stop at 45 seconds to prevent unbounded audio file sizes and API credit loss
            stopRecording();
            return 45;
          }
          return prev + 1;
        });
      }, 1000);
    } catch (err: any) {
      console.error('Microphone access failed:', err);
      alert('Microphone access is required for voice commands. Please check browser permissions.');
    }
  };

  // Stop recording and send audio
  const stopRecording = () => {
    if (recordTimerRef.current) {
      clearInterval(recordTimerRef.current);
      recordTimerRef.current = null;
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }
    setIsRecording(false);
  };

  // Dispatch audio blob to backend Groq Whisper v3 + Gemini Flash-Lite pipeline
  const sendAudioPayload = async (audioBlob: Blob) => {
    setIsProcessing(true);
    setLiveStage('transcribing');
    try {
      const formData = new FormData();
      formData.append('audio', audioBlob, 'site_visit_voice.webm');
      formData.append('sessionId', sessionId);

      const headers = await getAuthHeaders(false);
      const res = await fetch('/api/pipo/site-visit/chat', {
        method: 'POST',
        headers,
        body: formData
      });

      const data: ISiteVisitAgentResponse = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Failed to process voice command.');
      }

      handleAgentResponse(data, data.transcription || 'Voice message sent');
    } catch (err: any) {
      setMessages((prev) => [
        ...prev,
        {
          id: `ast_err_${Date.now()}`,
          sender: 'assistant',
          text: err.message || 'Voice transcription failed. Please try again or type your command.'
        }
      ]);
    } finally {
      setIsProcessing(false);
    }
  };

  // Commit staged visit(s) / actions immediately
  const commitStagedVisit = async (previewsToCommit?: ISiteVisitStagedData[]) => {
    if (committingRef.current) return;
    const list = previewsToCommit || stagedPreviews || (stagedPreview ? [stagedPreview] : []);
    if (!list.length && !stagedActions?.length) return;
    if (isCommitting) return;

    committingRef.current = true;
    if (countdownIntervalRef.current) {
      clearInterval(countdownIntervalRef.current);
      countdownIntervalRef.current = null;
    }

    setIsCommitting(true);
    try {
      const headers = await getAuthHeaders(true);
      const res = await fetch('/api/pipo/site-visit/commit', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          actions: stagedActions,
          previews: list,
          preview: list[0],
          sessionId
        })
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Failed to commit site visit action(s).');
      }

      setStagedActions(null);
      setStagedPreview(null);
      setStagedPreviews(null);
      setUndoToken(data.undoToken);
      setUndoSuccessMessage(
        data.message || `${stagedActions?.length || list.length} action(s) confirmed successfully.`
      );

      // Notify parent to refresh list immediately
      if (onVisitCreated) {
        onVisitCreated();
      }
    } catch (err: any) {
      setMessages((prev) => [
        ...prev,
        {
          id: `ast_err_${Date.now()}`,
          sender: 'assistant',
          text: `Failed to confirm action(s): ${err.message}`
        }
      ]);
    } finally {
      setIsCommitting(false);
      committingRef.current = false;
    }
  };

  // Cancel staged visit(s)
  const cancelStagedVisit = async () => {
    if (countdownIntervalRef.current) {
      clearInterval(countdownIntervalRef.current);
      countdownIntervalRef.current = null;
    }

    setStagedActions(null);
    setStagedPreview(null);
    setStagedPreviews(null);

    try {
      const headers = await getAuthHeaders(true);
      await fetch('/api/pipo/site-visit/cancel', {
        method: 'POST',
        headers,
        body: JSON.stringify({ sessionId })
      });
    } catch {
      // Session clear failure is non-blocking
    }

    setMessages((prev) => [
      ...prev,
      {
        id: `ast_${Date.now()}`,
        sender: 'assistant',
        text: 'Site visit scheduling discarded.'
      }
    ]);
  };

  // Remove individual bifurcated task from staging before confirmation
  const handleRemoveAction = (indexToRemove: number) => {
    if (stagedActions && stagedActions.length > 0) {
      const nextActions = stagedActions.filter((_, idx) => idx !== indexToRemove);
      if (nextActions.length === 0) {
        void cancelStagedVisit();
      } else {
        setStagedActions(nextActions);
        const nextPreviews = nextActions.map((a) => ({
          clientName: a.clientName,
          clientPhone: a.clientPhone || '+919876543210',
          projectNameOrProperty: a.projectNameOrProperty || 'Skyline Elysium Towers',
          scheduledAt: a.scheduledAt || '',
          formattedDate: a.formattedDate,
          cabPickupLocation: a.cabPickupLocation,
          driverAssigned: a.driverAssigned,
          agentName: a.agentName,
        }));
        setStagedPreviews(nextPreviews);
        setStagedPreview(nextPreviews[0]);
      }
    } else if (stagedPreviews && stagedPreviews.length > 0) {
      const nextPreviews = stagedPreviews.filter((_, idx) => idx !== indexToRemove);
      if (nextPreviews.length === 0) {
        void cancelStagedVisit();
      } else {
        setStagedPreviews(nextPreviews);
        setStagedPreview(nextPreviews[0]);
      }
    }
  };

  // Revert a committed site visit within the 60-second undo window
  const handleUndo = async () => {
    if (!undoToken) return;

    try {
      const headers = await getAuthHeaders(true);
      const res = await fetch(`/api/pipo/site-visit/undo/${undoToken}`, {
        method: 'POST',
        headers
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Failed to revert site visit.');
      }

      setUndoToken(null);
      setUndoSuccessMessage('Site visit was cancelled and removed.');

      if (onVisitCreated) {
        onVisitCreated();
      }
    } catch (err: any) {
      alert(`Undo failed: ${err.message}`);
    }
  };

  const formatTimer = (totalSeconds: number) => {
    const mins = Math.floor(totalSeconds / 60);
    const secs = totalSeconds % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  return (
    <div className={`${RE_SURFACE} p-5 space-y-4`}>
      {/* Top Header */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-sm font-semibold text-slate-900 dark:text-zinc-100 tracking-tight">
            Pipo Voice Assistant
          </h2>
          <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">
            Developer OS Site Visits &amp; Chauffeur Fleet
          </p>
        </div>

        <div className="text-right">
          <span className="text-xs text-slate-400 dark:text-zinc-500">
            {isRecording ? 'Listening' : isProcessing ? 'Processing' : 'Ready'}
          </span>
        </div>
      </div>

      {/* Undo Banner (Active for 60s after commit) */}
      {undoToken && (
        <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 dark:bg-[#18181d] dark:border-white/[0.08] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Check className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <span className="text-xs text-slate-800 dark:text-zinc-200">
              {undoSuccessMessage || 'Site visit scheduled successfully.'}
            </span>
          </div>
          <button
            type="button"
            onClick={handleUndo}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:bg-[#232328] dark:border-white/[0.08] dark:text-zinc-200 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Undo ({undoSecondsRemaining}s)
          </button>
        </div>
      )}

      {/* Multi-Turn Clarification Messages */}
      {messages.length > 0 && (
        <div className="space-y-2.5 max-h-56 overflow-y-auto pr-1">
          {messages.map((m) => (
            <div
              key={m.id}
              className={`flex ${m.sender === 'user' ? 'justify-end' : 'justify-start'}`}
            >
              <div
                className={`max-w-[85%] rounded-xl px-3.5 py-2 text-xs leading-relaxed ${
                  m.sender === 'user'
                    ? 'bg-slate-900 text-white dark:bg-white dark:text-zinc-900 font-medium'
                    : 'bg-slate-100 text-slate-800 dark:bg-[#1d1d23] dark:text-zinc-200'
                }`}
              >
                {m.text}
              </div>
            </div>
          ))}
          {isProcessing && (
            <div className="flex justify-start">
              <div className="rounded-xl px-3.5 py-2 text-xs bg-slate-100 text-slate-500 dark:bg-[#1d1d23] dark:text-zinc-400 flex items-center gap-2">
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                Thinking...
              </div>
            </div>
          )}
        </div>
      )}

      {/* Interactive Clarification Option Buttons (One-Click Selection) */}
      {activeSuggestedOptions.length > 0 && !isProcessing && (
        <div className="flex flex-wrap gap-2 pt-0.5">
          {activeSuggestedOptions.map((opt, i) => (
            <button
              key={i}
              type="button"
              onClick={() => handleSelectOption(opt)}
              className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50 hover:border-slate-300 dark:bg-[#1d1d23] dark:border-white/[0.08] dark:text-zinc-200 dark:hover:bg-[#25252c] cursor-pointer transition-colors"
            >
              {opt.label}
            </button>
          ))}
        </div>
      )}

      {/* 15-Second Staged Preview Card (Single, Bulk, & Compound Actions) */}
      {((stagedActions && stagedActions.length > 0) || (stagedPreviews && stagedPreviews.length > 0)) && (
        <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 dark:bg-[#18181d] dark:border-white/[0.08] space-y-3.5">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-semibold text-slate-900 dark:text-zinc-100">
              {stagedActions && stagedActions.length > 1
                ? `Staged Actions Preview (${stagedActions.length} Operations)`
                : stagedPreviews && stagedPreviews.length > 1
                ? `Bulk Site Visit Itinerary Preview (${stagedPreviews.length} Visits)`
                : 'Site Visit Action Preview'}
            </h3>
            <span className="text-xs text-slate-500 dark:text-zinc-400">
              Auto-confirming in {countdownSeconds}s
            </span>
          </div>

          {/* Progress Countdown Bar */}
          <div className="w-full h-1 bg-slate-200 dark:bg-zinc-800 rounded-full overflow-hidden">
            <div
              className="h-full bg-emerald-600 transition-all duration-1000 ease-linear rounded-full"
              style={{ width: `${(countdownSeconds / 15) * 100}%` }}
            />
          </div>

          {/* Compound Actions List */}
          {stagedActions && stagedActions.length > 0 ? (
            <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
              {stagedActions.map((act, idx) => (
                <div
                  key={idx}
                  className="p-3 rounded-lg bg-white border border-slate-200/80 dark:bg-[#1d1d23] dark:border-white/[0.06] text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                >
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-slate-900 dark:text-zinc-100">
                        {act.clientName}
                      </span>
                      <span className="text-[11px] font-medium text-slate-500 dark:text-zinc-400">
                        &middot; {act.actionType === 'UPDATE' ? 'Reschedule' : act.actionType === 'DELETE' ? 'Cancel Visit' : 'New Booking'}
                      </span>
                    </div>
                    <p className="text-slate-600 dark:text-zinc-400 text-[11px]">
                      {act.projectNameOrProperty}
                    </p>
                    {act.originalDetails && (
                      <p className="text-slate-400 dark:text-zinc-500 text-[10px]">
                        Shifted from {act.originalDetails.formattedDate || act.originalDetails.scheduledAt}
                      </p>
                    )}
                  </div>

                  <div className="flex items-center gap-3">
                    <div className="text-left sm:text-right space-y-0.5">
                      <p className="font-medium text-slate-800 dark:text-zinc-200 text-[11px]">
                        {act.actionType === 'DELETE' ? 'Cancelling' : act.formattedDate || act.scheduledAt}
                      </p>
                      <p className="text-slate-400 dark:text-zinc-500 text-[10px]">
                        {act.cabPickupLocation || 'Direct Site'}
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleRemoveAction(idx)}
                      disabled={isCommitting}
                      className="p-1 rounded text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 cursor-pointer transition-colors"
                      title="Remove this task from staging"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          ) : stagedPreviews && stagedPreviews.length === 1 ? (
            /* Single Visit Layout */
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="flex items-start gap-2">
                <User className="w-4 h-4 text-slate-400 dark:text-zinc-500 mt-0.5 shrink-0" />
                <div>
                  <p className="text-[11px] text-slate-500 dark:text-zinc-400">Buyer</p>
                  <p className="font-semibold text-slate-900 dark:text-zinc-100">
                    {stagedPreviews[0].clientName}
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-2">
                <Phone className="w-4 h-4 text-slate-400 dark:text-zinc-500 mt-0.5 shrink-0" />
                <div>
                  <p className="text-[11px] text-slate-500 dark:text-zinc-400">Phone</p>
                  <p className="font-medium text-slate-900 dark:text-zinc-100">
                    {stagedPreviews[0].clientPhone}
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-2">
                <MapPin className="w-4 h-4 text-slate-400 dark:text-zinc-500 mt-0.5 shrink-0" />
                <div>
                  <p className="text-[11px] text-slate-500 dark:text-zinc-400">Project Destination</p>
                  <p className="font-semibold text-slate-900 dark:text-zinc-100">
                    {stagedPreviews[0].projectNameOrProperty}
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-2">
                <Calendar className="w-4 h-4 text-slate-400 dark:text-zinc-500 mt-0.5 shrink-0" />
                <div>
                  <p className="text-[11px] text-slate-500 dark:text-zinc-400">Schedule Date &amp; Time</p>
                  <p className="font-medium text-slate-900 dark:text-zinc-100">
                    {stagedPreviews[0].formattedDate || stagedPreviews[0].scheduledAt}
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-2 sm:col-span-2">
                <Car className="w-4 h-4 text-slate-400 dark:text-zinc-500 mt-0.5 shrink-0" />
                <div>
                  <p className="text-[11px] text-slate-500 dark:text-zinc-400">Fleet Chauffeur &amp; Pickup</p>
                  <p className="font-medium text-slate-900 dark:text-zinc-100">
                    {stagedPreviews[0].cabPickupLocation} ({stagedPreviews[0].driverAssigned})
                  </p>
                </div>
              </div>
            </div>
          ) : stagedPreviews && stagedPreviews.length > 1 ? (
            /* Bulk Visits Clean List */
            <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
              {stagedPreviews.map((pv, idx) => (
                <div
                  key={idx}
                  className="p-3 rounded-lg bg-white border border-slate-200/80 dark:bg-[#1d1d23] dark:border-white/[0.06] text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                >
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-slate-900 dark:text-zinc-100">
                        {pv.clientName}
                      </span>
                      <span className="text-[11px] text-slate-400 dark:text-zinc-500">
                        {pv.clientPhone}
                      </span>
                    </div>
                    <p className="text-slate-600 dark:text-zinc-400 text-[11px]">
                      {pv.projectNameOrProperty}
                    </p>
                  </div>

                  <div className="flex items-center gap-3">
                    <div className="text-left sm:text-right space-y-0.5">
                      <p className="font-medium text-slate-800 dark:text-zinc-200 text-[11px]">
                        {pv.formattedDate || pv.scheduledAt}
                      </p>
                      <p className="text-slate-400 dark:text-zinc-500 text-[10px]">
                        {pv.cabPickupLocation || 'Direct Site'}
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleRemoveAction(idx)}
                      disabled={isCommitting}
                      className="p-1 rounded text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 cursor-pointer transition-colors"
                      title="Remove this task from staging"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          ) : null}

          {/* Action Buttons */}
          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={cancelStagedVisit}
              disabled={isCommitting}
              className={RE_BTN_SECONDARY}
            >
              <X className="w-3.5 h-3.5" /> Discard
            </button>
            <button
              type="button"
              onClick={() => commitStagedVisit()}
              disabled={isCommitting}
              className={RE_BTN_PRIMARY}
            >
              {isCommitting ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" /> Confirming...
                </>
              ) : (
                <>
                  <Check className="w-3.5 h-3.5" />{' '}
                  {stagedActions && stagedActions.length > 1
                    ? `Proceed Now (${stagedActions.length} Operations)`
                    : stagedPreviews && stagedPreviews.length > 1
                    ? `Proceed Now (${stagedPreviews.length} Visits)`
                    : 'Proceed Now'}
                </>
              )}
            </button>
          </div>
        </div>
      )}

      {/* Input Controls (Voice & Text) */}
      <form onSubmit={handleSubmitText} className="flex items-center gap-2">
        {/* Voice Record / Stop Button */}
        {isRecording ? (
          <button
            type="button"
            onClick={stopRecording}
            className="inline-flex items-center gap-1.5 px-3 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold shrink-0 cursor-pointer"
            title="Stop recording and submit"
          >
            <Square className="w-3.5 h-3.5" />
            <span>{formatTimer(recordingSeconds)}</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={startRecording}
            disabled={isProcessing || Boolean(stagedPreviews && stagedPreviews.length > 0)}
            className="inline-flex items-center justify-center w-9 h-9 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 dark:bg-[#1d1d23] dark:hover:bg-[#282830] dark:text-zinc-200 shrink-0 cursor-pointer disabled:opacity-40"
            title="Record voice instruction"
          >
            <Mic className="w-4 h-4" />
          </button>
        )}

        {/* Text Input */}
        <input
          type="text"
          value={inputText}
          onChange={(e) => setInputText(e.target.value)}
          maxLength={500}
          placeholder={
            isRecording
              ? 'Listening to speech...'
              : 'Voice or text: "Schedule visit for Sharma ji tomorrow at 11am BKC pickup"...'
          }
          disabled={isRecording || isProcessing || Boolean(stagedPreviews && stagedPreviews.length > 0)}
          className={RE_INPUT}
        />

        {/* Send Button */}
        <button
          type="submit"
          disabled={!inputText.trim() || isProcessing || isRecording || Boolean(stagedPreviews && stagedPreviews.length > 0)}
          className="inline-flex items-center justify-center w-9 h-9 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white shrink-0 cursor-pointer disabled:opacity-40"
          title="Send message"
        >
          <Send className="w-4 h-4" />
        </button>
      </form>

      {/* Live Pipeline Telemetry Inspector (Testing View) */}
      <div className="pt-2 border-t border-slate-100 dark:border-white/[0.05]">
        <button
          type="button"
          onClick={() => setShowInspector((prev) => !prev)}
          className="flex items-center justify-between w-full text-xs font-semibold text-slate-700 dark:text-zinc-300 py-1 cursor-pointer hover:text-slate-900 dark:hover:text-white"
        >
          <span className="flex items-center gap-2">
            <Activity className="w-3.5 h-3.5 text-slate-400 dark:text-zinc-500" />
            Live Workflow Telemetry &amp; Pipeline Inspector
          </span>
          {showInspector ? (
            <ChevronUp className="w-3.5 h-3.5 text-slate-400" />
          ) : (
            <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
          )}
        </button>

        {showInspector && (
          <div className="mt-3 p-4 rounded-xl bg-slate-50 border border-slate-200 dark:bg-[#141418] dark:border-white/[0.06] space-y-4 text-xs">
            {/* Real-Time Processing Stepper */}
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
              <div
                className={`p-2.5 rounded-lg border ${
                  liveStage === 'recording'
                    ? 'border-slate-900 bg-white dark:border-white dark:bg-[#1f1f26]'
                    : 'border-slate-200/60 bg-white/60 dark:border-white/[0.05] dark:bg-[#18181d]'
                }`}
              >
                <p className="text-[11px] text-slate-500 dark:text-zinc-400">Step 1: Input Ingestion</p>
                <p className="font-semibold text-slate-800 dark:text-zinc-200 mt-0.5">
                  {isRecording ? `Recording (${recordingSeconds}s)` : 'Audio / Text Stream'}
                </p>
              </div>

              <div
                className={`p-2.5 rounded-lg border ${
                  liveStage === 'transcribing'
                    ? 'border-slate-900 bg-white dark:border-white dark:bg-[#1f1f26]'
                    : 'border-slate-200/60 bg-white/60 dark:border-white/[0.05] dark:bg-[#18181d]'
                }`}
              >
                <p className="text-[11px] text-slate-500 dark:text-zinc-400">Step 2: Groq Whisper v3</p>
                <p className="font-semibold text-slate-800 dark:text-zinc-200 mt-0.5">
                  {liveStage === 'transcribing'
                    ? 'Transcribing audio...'
                    : telemetry?.stt
                    ? `${telemetry.stt.durationMs}ms`
                    : 'Speech-to-Text'}
                </p>
              </div>

              <div
                className={`p-2.5 rounded-lg border ${
                  liveStage === 'reasoning'
                    ? 'border-slate-900 bg-white dark:border-white dark:bg-[#1f1f26]'
                    : 'border-slate-200/60 bg-white/60 dark:border-white/[0.05] dark:bg-[#18181d]'
                }`}
              >
                <p className="text-[11px] text-slate-500 dark:text-zinc-400">Step 3: LLM Reasoning</p>
                <p className="font-semibold text-slate-800 dark:text-zinc-200 mt-0.5 truncate">
                  {liveStage === 'reasoning'
                    ? 'Extracting entities...'
                    : telemetry?.llm
                    ? `${telemetry.llm.model} (${telemetry.llm.durationMs}ms)`
                    : 'Gemini 3.1 Flash-Lite'}
                </p>
              </div>

              <div
                className={`p-2.5 rounded-lg border ${
                  stagedPreviews && stagedPreviews.length > 0
                    ? 'border-emerald-600 bg-emerald-50/50 dark:border-emerald-500/40 dark:bg-emerald-950/20'
                    : 'border-slate-200/60 bg-white/60 dark:border-white/[0.05] dark:bg-[#18181d]'
                }`}
              >
                <p className="text-[11px] text-slate-500 dark:text-zinc-400">Step 4: Output &amp; Staging</p>
                <p className="font-semibold text-slate-800 dark:text-zinc-200 mt-0.5">
                  {stagedPreviews && stagedPreviews.length > 0
                    ? stagedPreviews.length > 1
                      ? `Bulk (${stagedPreviews.length}) · ${countdownSeconds}s`
                      : `15s Countdown (${countdownSeconds}s)`
                    : telemetry?.workflow
                    ? telemetry.workflow.stage
                    : 'Awaiting Command'}
                </p>
              </div>
            </div>

            {/* Detailed Stage Telemetry */}
            {telemetry && (
              <div className="space-y-3 pt-2 border-t border-slate-200/60 dark:border-white/[0.05]">
                {telemetry.stt && (
                  <div>
                    <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-zinc-400 font-semibold mb-1">
                      <span>Whisper Large v3 Raw Output</span>
                      <span>{telemetry.stt.durationMs}ms &middot; {telemetry.stt.audioBytes ? `${Math.round(telemetry.stt.audioBytes / 1024)} KB` : ''}</span>
                    </div>
                    <p className="p-2.5 rounded-lg bg-white border border-slate-200 dark:bg-[#1c1c22] dark:border-white/[0.08] text-slate-800 dark:text-zinc-200 font-mono text-[11px]">
                      &quot;{telemetry.stt.transcription}&quot;
                    </p>
                  </div>
                )}

                <div>
                  <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-zinc-400 font-semibold mb-1">
                    <span>
                      LLM Entity Extraction ({telemetry.llm.engine} &middot; temp: {telemetry.llm.temperature})
                    </span>
                    <span>
                      LLM: {telemetry.llm.durationMs}ms &middot; Total Turn: {telemetry.totalLatencyMs}ms
                    </span>
                  </div>
                  <pre className="p-2.5 rounded-lg bg-white border border-slate-200 dark:bg-[#1c1c22] dark:border-white/[0.08] text-slate-800 dark:text-zinc-200 font-mono text-[11px] overflow-x-auto leading-relaxed">
                    {JSON.stringify(telemetry.llm.extracted, null, 2)}
                  </pre>
                </div>

                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-[11px] text-slate-600 dark:text-zinc-400 pt-1">
                  <div>
                    Decision Stage: <strong className="text-slate-900 dark:text-zinc-100">{telemetry.workflow.stage}</strong>
                    {telemetry.workflow.missingFields && telemetry.workflow.missingFields.length > 0 && (
                      <span className="ml-2 text-amber-600 dark:text-amber-400 font-medium">
                        (Missing: {telemetry.workflow.missingFields.join(', ')})
                      </span>
                    )}
                  </div>
                  <div>
                    Next Action: <span className="text-slate-900 dark:text-zinc-100 font-medium">{telemetry.workflow.nextAction}</span>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

export default SiteVisitPipoAssistant;
