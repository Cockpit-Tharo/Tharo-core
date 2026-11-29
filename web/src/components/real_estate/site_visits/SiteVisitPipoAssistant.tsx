'use client';

import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  Mic,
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
  Pause,
  Play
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
  const streamRef = useRef<MediaStream | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const recordTimerRef = useRef<NodeJS.Timeout | null>(null);

  // Staging preview & 15-second auto-commit timer (single, bulk, & compound actions)
  const [stagedActions, setStagedActions] = useState<ISiteVisitAction[] | null>(null);
  const [stagedPreview, setStagedPreview] = useState<ISiteVisitStagedData | null>(null);
  const [stagedPreviews, setStagedPreviews] = useState<ISiteVisitStagedData[] | null>(null);
  const [countdownSeconds, setCountdownSeconds] = useState<number>(15);
  const [isCountdownPaused, setIsCountdownPaused] = useState(false);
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

  // Cleanup timers and active microphone stream on unmount
  useEffect(() => {
    return () => {
      if (recordTimerRef.current) clearInterval(recordTimerRef.current);
      if (countdownIntervalRef.current) clearInterval(countdownIntervalRef.current);
      if (undoIntervalRef.current) clearInterval(undoIntervalRef.current);
      if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'recording') {
        try {
          mediaRecorderRef.current.stop();
        } catch {
          // Ignore unmount recorder error
        }
      }
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((track) => track.stop());
        streamRef.current = null;
      }
    };
  }, []);

  // Helper for authenticated requests with automatic 401 token refresh
  const getAuthHeaders = useCallback(async (isJson = true, forceRefresh = false): Promise<Record<string, string>> => {
    const token = await getAuthToken(forceRefresh);
    const tenantId = getStoredTenantId();
    const headers: Record<string, string> = {};
    if (isJson) headers['Content-Type'] = 'application/json';
    if (token) headers['Authorization'] = `Bearer ${token}`;
    if (tenantId) headers['x-tenant-id'] = tenantId;
    return headers;
  }, []);

  const authedSiteVisitFetch = useCallback(
    async (url: string, init: RequestInit, isJson = true): Promise<Response> => {
      const headers = await getAuthHeaders(isJson, false);
      let res = await fetch(url, { ...init, headers: { ...headers, ...(init.headers as Record<string, string>) } });
      if (res.status === 401) {
        const refreshedHeaders = await getAuthHeaders(isJson, true);
        res = await fetch(url, { ...init, headers: { ...refreshedHeaders, ...(init.headers as Record<string, string>) } });
      }
      return res;
    },
    [getAuthHeaders]
  );

  // Reset 15-second countdown & pause flag whenever staged previews change
  useEffect(() => {
    setCountdownSeconds(15);
    setIsCountdownPaused(false);
  }, [stagedPreviews]);

  // 15-second countdown logic for staged preview (supports single, bulk & pause)
  useEffect(() => {
    if (!stagedPreviews || stagedPreviews.length === 0 || isCountdownPaused) {
      if (countdownIntervalRef.current) {
        clearInterval(countdownIntervalRef.current);
        countdownIntervalRef.current = null;
      }
      return;
    }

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
  }, [stagedPreviews, isCountdownPaused]);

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
      const res = await authedSiteVisitFetch(
        '/api/pipo/site-visit/chat',
        {
          method: 'POST',
          body: JSON.stringify({
            text: prompt,
            sessionId
          })
        },
        true
      );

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
      streamRef.current = stream;
      audioChunksRef.current = [];

      const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
        ? 'audio/webm;codecs=opus'
        : MediaRecorder.isTypeSupported('audio/webm')
        ? 'audio/webm'
        : MediaRecorder.isTypeSupported('audio/mp4')
        ? 'audio/mp4'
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
        if (streamRef.current === stream) {
          streamRef.current = null;
        }
        const resolvedMime = mimeType || recorder.mimeType || 'audio/webm';
        const audioBlob = new Blob(audioChunksRef.current, { type: resolvedMime });
        await sendAudioPayload(audioBlob);
      };

      mediaRecorderRef.current = recorder;
      recorder.start();
      setIsRecording(true);
      setLiveStage('recording');
      setRecordingSeconds(0);

      recordTimerRef.current = setInterval(() => {
        setRecordingSeconds((prev) => {
          if (prev >= 29) {
            // Auto-stop at 30 seconds to match Wallet 1 Pipo Voice Command cap
            stopRecording();
            return 30;
          }
          return prev + 1;
        });
      }, 1000);
    } catch (err: any) {
      console.error('Microphone access failed:', err);
      setMessages((prev) => [
        ...prev,
        {
          id: `ast_mic_err_${Date.now()}`,
          sender: 'assistant',
          text: 'Microphone access is required for voice commands. Allow microphone permission in your browser settings and retry.'
        }
      ]);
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
      const ext = audioBlob.type.includes('mp4') ? 'm4a' : 'webm';
      formData.append('audio', audioBlob, `site_visit_voice.${ext}`);
      formData.append('sessionId', sessionId);

      const res = await authedSiteVisitFetch(
        '/api/pipo/site-visit/chat',
        {
          method: 'POST',
          body: formData
        },
        false
      );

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
      const res = await authedSiteVisitFetch(
        '/api/pipo/site-visit/commit',
        {
          method: 'POST',
          body: JSON.stringify({
            actions: stagedActions,
            previews: list,
            preview: list[0],
            sessionId
          })
        },
        true
      );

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
      await authedSiteVisitFetch(
        '/api/pipo/site-visit/cancel',
        {
          method: 'POST',
          body: JSON.stringify({ sessionId })
        },
        true
      );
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
      const res = await authedSiteVisitFetch(
        `/api/pipo/site-visit/undo/${undoToken}`,
        { method: 'POST' },
        true
      );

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
      setMessages((prev) => [
        ...prev,
        {
          id: `ast_undo_err_${Date.now()}`,
          sender: 'assistant',
          text: `Undo failed: ${err.message}`
        }
      ]);
    }
  };

  const formatTimer = (totalSeconds: number) => {
    const mins = Math.floor(totalSeconds / 60);
    const secs = totalSeconds % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  return (
    <div data-tahoe-tooltip-scope="true" className={`${RE_SURFACE} p-5 space-y-4`}>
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
        <div className="p-3.5 rounded-xl bg-slate-50/90 border border-slate-200/80 dark:bg-[#181a21]/90 dark:border-white/[0.10] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Check className="w-4 h-4 text-[#0f766e] dark:text-teal-400 shrink-0" />
            <span className="text-xs text-slate-800 dark:text-zinc-200">
              {undoSuccessMessage || 'Site visit scheduled successfully.'}
            </span>
          </div>
          <button
            type="button"
            onClick={handleUndo}
            className="inline-flex items-center gap-1.5 h-8 px-3 rounded-xl bg-white/90 border border-slate-200/80 text-xs font-medium text-slate-700 hover:bg-white dark:bg-white/[0.08] dark:border-white/[0.12] dark:text-zinc-200 cursor-pointer tabular-nums"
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
                    : 'bg-slate-100/90 text-slate-800 dark:bg-[#1c1f27] dark:text-zinc-200'
                }`}
              >
                {m.text}
              </div>
            </div>
          ))}
          {isProcessing && (
            <div className="flex justify-start">
              <div className="rounded-xl px-3.5 py-2 text-xs bg-slate-100/90 text-slate-500 dark:bg-[#1c1f27] dark:text-zinc-400 flex items-center gap-2">
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                Analyzing instruction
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
              className="px-3 py-1.5 rounded-xl border border-slate-200/80 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50 hover:border-slate-300 dark:bg-[#1c1f27] dark:border-white/[0.10] dark:text-zinc-200 dark:hover:bg-white/[0.10] cursor-pointer transition-colors"
            >
              {opt.label}
            </button>
          ))}
        </div>
      )}

      {/* 15-Second Staged Preview Card (Single, Bulk, & Compound Actions) */}
      {((stagedActions && stagedActions.length > 0) || (stagedPreviews && stagedPreviews.length > 0)) && (
        <div className="p-4 rounded-xl bg-slate-50/90 border border-slate-200/80 dark:bg-[#181a21]/90 dark:border-white/[0.10] space-y-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-xs font-semibold text-slate-900 dark:text-zinc-100">
              {stagedActions && stagedActions.length > 1
                ? `Staged Actions Preview (${stagedActions.length} Operations)`
                : stagedPreviews && stagedPreviews.length > 1
                ? `Bulk Site Visit Itinerary Preview (${stagedPreviews.length} Visits)`
                : 'Site Visit Action Preview'}
            </h3>
            <div className="flex items-center gap-2">
              <span className="text-xs text-slate-500 dark:text-zinc-400 tabular-nums">
                {isCountdownPaused ? `Paused at ${countdownSeconds}s` : `Auto-confirming in ${countdownSeconds}s`}
              </span>
              <button
                type="button"
                onClick={() => setIsCountdownPaused((prev) => !prev)}
                data-tahoe-tooltip={isCountdownPaused ? 'Resume Auto-Confirm' : 'Pause Auto-Confirm'}
                aria-label={isCountdownPaused ? 'Resume auto-confirm countdown' : 'Pause auto-confirm countdown'}
                className="relative inline-flex items-center gap-1 h-7 px-2 rounded-lg border border-slate-200/80 dark:border-white/[0.12] bg-white/85 dark:bg-white/[0.06] text-[11px] font-medium text-slate-700 dark:text-zinc-200 hover:bg-white dark:hover:bg-white/[0.12] transition-colors cursor-pointer after:content-[''] after:absolute after:-inset-2 sm:after:inset-0"
              >
                {isCountdownPaused ? <Play className="w-3 h-3" /> : <Pause className="w-3 h-3" />}
                <span>{isCountdownPaused ? 'Resume' : 'Pause'}</span>
              </button>
            </div>
          </div>

          {/* Progress Countdown Bar */}
          <div className="w-full h-1 bg-slate-200 dark:bg-white/[0.08] rounded-full overflow-hidden">
            <div
              className="h-full bg-[#0f766e] dark:bg-teal-500 transition-all duration-1000 ease-linear rounded-full"
              style={{ width: `${(countdownSeconds / 15) * 100}%` }}
            />
          </div>

          {/* Compound Actions List */}
          {stagedActions && stagedActions.length > 0 ? (
            <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
              {stagedActions.map((act, idx) => (
                <div
                  key={idx}
                  className="p-3 rounded-lg bg-white border border-slate-200/80 dark:bg-[#1c1f27] dark:border-white/[0.08] text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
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
                      <p className="font-medium text-slate-800 dark:text-zinc-200 text-[11px] tabular-nums">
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
                      className="relative p-1 rounded text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 cursor-pointer transition-colors after:content-[''] after:absolute after:-inset-2 sm:after:inset-0"
                      data-tahoe-tooltip="Remove task from staging"
                      aria-label="Remove task from staging"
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
                  <p className="font-medium text-slate-900 dark:text-zinc-100 tabular-nums">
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
                  <p className="font-medium text-slate-900 dark:text-zinc-100 tabular-nums">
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
                  className="p-3 rounded-lg bg-white border border-slate-200/80 dark:bg-[#1c1f27] dark:border-white/[0.08] text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                >
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-slate-900 dark:text-zinc-100">
                        {pv.clientName}
                      </span>
                      <span className="text-[11px] text-slate-400 dark:text-zinc-500 tabular-nums">
                        {pv.clientPhone}
                      </span>
                    </div>
                    <p className="text-slate-600 dark:text-zinc-400 text-[11px]">
                      {pv.projectNameOrProperty}
                    </p>
                  </div>

                  <div className="flex items-center gap-3">
                    <div className="text-left sm:text-right space-y-0.5">
                      <p className="font-medium text-slate-800 dark:text-zinc-200 text-[11px] tabular-nums">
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
                      className="relative p-1 rounded text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 cursor-pointer transition-colors after:content-[''] after:absolute after:-inset-2 sm:after:inset-0"
                      data-tahoe-tooltip="Remove task from staging"
                      aria-label="Remove task from staging"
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
                  <Loader2 className="w-3.5 h-3.5 animate-spin" /> Confirming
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
            className="inline-flex items-center gap-1.5 min-h-[44px] sm:min-h-0 sm:h-8 px-3 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold shrink-0 cursor-pointer tabular-nums"
            data-tahoe-tooltip="Stop recording and submit"
            aria-label="Stop recording and submit"
          >
            <Square className="w-3.5 h-3.5" />
            <span>{formatTimer(recordingSeconds)}</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={startRecording}
            disabled={isProcessing || Boolean(stagedPreviews && stagedPreviews.length > 0)}
            className="relative inline-flex items-center justify-center w-8 h-8 rounded-xl bg-white/82 border border-slate-200/80 hover:bg-white text-slate-700 dark:bg-white/[0.08] dark:border-white/[0.12] dark:hover:bg-white/[0.14] dark:text-zinc-200 shrink-0 cursor-pointer disabled:opacity-40 after:content-[''] after:absolute after:-inset-2 sm:after:inset-0"
            data-tahoe-tooltip="Record voice instruction"
            aria-label="Record voice instruction"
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
              ? 'Listening to speech'
              : 'Voice or text: "Schedule visit for Sharma ji tomorrow at 11am BKC pickup"'
          }
          disabled={isRecording || isProcessing || Boolean(stagedPreviews && stagedPreviews.length > 0)}
          className={RE_INPUT}
        />

        {/* Send Button */}
        <button
          type="submit"
          disabled={!inputText.trim() || isProcessing || isRecording || Boolean(stagedPreviews && stagedPreviews.length > 0)}
          className="relative inline-flex items-center justify-center w-8 h-8 rounded-xl bg-[#0f766e] hover:bg-[#0d655e] dark:bg-teal-600 dark:hover:bg-teal-500 text-white shrink-0 cursor-pointer disabled:opacity-40 transition-colors after:content-[''] after:absolute after:-inset-2 sm:after:inset-0"
          data-tahoe-tooltip="Send message"
          aria-label="Send message"
        >
          <Send className="w-4 h-4" />
        </button>
      </form>

      {/* Live Pipeline Telemetry Inspector (Testing View) */}
      <div className="pt-2 border-t border-slate-200/70 dark:border-white/[0.08]">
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
          <div className="mt-3 p-4 rounded-xl bg-slate-50/90 border border-slate-200/80 dark:bg-[#14161c]/95 dark:border-white/[0.08] space-y-4 text-xs">
            {/* Real-Time Processing Stepper */}
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
              <div
                className={`p-2.5 rounded-lg border ${
                  liveStage === 'recording'
                    ? 'border-slate-900 bg-white dark:border-white/40 dark:bg-[#1c1f27]'
                    : 'border-slate-200/60 bg-white/70 dark:border-white/[0.08] dark:bg-[#181a21]'
                }`}
              >
                <p className="text-[11px] text-slate-500 dark:text-zinc-400">Step 1: Input Ingestion</p>
                <p className="font-semibold text-slate-800 dark:text-zinc-200 mt-0.5 tabular-nums">
                  {isRecording ? `Recording (${recordingSeconds}s)` : 'Audio / Text Stream'}
                </p>
              </div>

              <div
                className={`p-2.5 rounded-lg border ${
                  liveStage === 'transcribing'
                    ? 'border-slate-900 bg-white dark:border-white/40 dark:bg-[#1c1f27]'
                    : 'border-slate-200/60 bg-white/70 dark:border-white/[0.08] dark:bg-[#181a21]'
                }`}
              >
                <p className="text-[11px] text-slate-500 dark:text-zinc-400">Step 2: Soniox Speech (+ Whisper Backup)</p>
                <p className="font-semibold text-slate-800 dark:text-zinc-200 mt-0.5 tabular-nums">
                  {liveStage === 'transcribing'
                    ? 'Transcribing audio'
                    : telemetry?.stt
                    ? `${telemetry.stt.durationMs}ms`
                    : 'Speech-to-Text'}
                </p>
              </div>

              <div
                className={`p-2.5 rounded-lg border ${
                  liveStage === 'reasoning'
                    ? 'border-slate-900 bg-white dark:border-white/40 dark:bg-[#1c1f27]'
                    : 'border-slate-200/60 bg-white/70 dark:border-white/[0.08] dark:bg-[#181a21]'
                }`}
              >
                <p className="text-[11px] text-slate-500 dark:text-zinc-400">Step 3: LLM Reasoning</p>
                <p className="font-semibold text-slate-800 dark:text-zinc-200 mt-0.5 whitespace-normal break-words tabular-nums">
                  {liveStage === 'reasoning'
                    ? 'Extracting entities'
                    : telemetry?.llm
                    ? `${telemetry.llm.model} (${telemetry.llm.durationMs}ms)`
                    : 'Gemini 3.1 Flash-Lite'}
                </p>
              </div>

              <div
                className={`p-2.5 rounded-lg border ${
                  stagedPreviews && stagedPreviews.length > 0
                    ? 'border-emerald-600 bg-emerald-50/50 dark:border-teal-500/40 dark:bg-teal-950/20'
                    : 'border-slate-200/60 bg-white/70 dark:border-white/[0.08] dark:bg-[#181a21]'
                }`}
              >
                <p className="text-[11px] text-slate-500 dark:text-zinc-400">Step 4: Output &amp; Staging</p>
                <p className="font-semibold text-slate-800 dark:text-zinc-200 mt-0.5 tabular-nums">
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
              <div className="space-y-3 pt-2 border-t border-slate-200/60 dark:border-white/[0.08]">
                {telemetry.stt && (
                  <div>
                    <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-zinc-400 font-semibold mb-1 tabular-nums">
                      <span>Speech-to-Text Raw Output</span>
                      <span>{telemetry.stt.durationMs}ms &middot; {telemetry.stt.audioBytes ? `${Math.round(telemetry.stt.audioBytes / 1024)} KB` : ''}</span>
                    </div>
                    <p className="p-2.5 rounded-lg bg-white border border-slate-200/80 dark:bg-[#1c1f27] dark:border-white/[0.08] text-slate-800 dark:text-zinc-200 font-mono text-[11px]">
                      &quot;{telemetry.stt.transcription}&quot;
                    </p>
                  </div>
                )}

                <div>
                  <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-zinc-400 font-semibold mb-1 tabular-nums">
                    <span>
                      LLM Entity Extraction ({telemetry.llm.engine} &middot; temp: {telemetry.llm.temperature})
                    </span>
                    <span>
                      LLM: {telemetry.llm.durationMs}ms &middot; Total Turn: {telemetry.totalLatencyMs}ms
                    </span>
                  </div>
                  <pre className="p-2.5 rounded-lg bg-white border border-slate-200/80 dark:bg-[#1c1f27] dark:border-white/[0.08] text-slate-800 dark:text-zinc-200 font-mono text-[11px] overflow-x-auto leading-relaxed">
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
