'use client';

import React, { useState, useEffect, useRef } from 'react';
import {
  PanelLeft,
  Search,
  Plus,
  PanelRightClose,
  Mic,
  Square,
  Loader2,
  ArrowRight,
  RotateCcw,
  CheckCircle2,
  AlertCircle,
  ThumbsUp,
  ThumbsDown,
  Clock,
  X,
  Zap,
  Send,
  FileCheck2,
  SlidersHorizontal
} from 'lucide-react';
import { PipoAIIcon } from './PipoAIIcon';
import { apiClient, getAuthToken, getStoredTenantId } from '@/lib/api';
import { runCashfreeAddonCheckout } from '@/lib/cashfreeClient';
import { useBranch } from '@/context/BranchContext';
import { usePipoVoiceRecorder } from './usePipoVoiceRecorder';
import styles from '../layout/TahoeShell.module.css';
import {
  PipoActionPreviewCard,
  PipoDisambiguationCard,
  PipoDisambiguationData,
  PipoExecutedStepResult,
  PipoFactualCard,
  PipoFactualCardsList,
  PipoStagedActionData
} from './PipoActionPreviewCard';

interface PipoAdvisorCard {
  title: string;
  detail?: string;
  diagnosis?: string;
  metric?: string;
  fixActionLabel?: string;
  fixPrompt?: string;
}

interface PipoSuggestedAction {
  label: string;
  prompt: string;
}

type PipoAvailableTemplate =
  | string
  | {
      name: string;
      category?: string;
      language?: string;
    };

interface PipoClarificationOption {
  label: string;
  value: string;
  tone?: 'primary' | 'danger' | 'neutral';
  patchStepId?: string;
  patchField?: string;
}

interface PipoClarificationData {
  question: string;
  kind: 'yes_no' | 'choice' | 'missing_fields';
  missingFields?: string[];
  options: PipoClarificationOption[];
}

interface PipoMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  isVoice?: boolean;
  action?: string;
  affectedModel?: string;
  latencyMs?: number;
  undoToken?: string;
  isUndone?: boolean;
  isError?: boolean;
  feedback?: 'up' | 'down' | null;
  requiresConfirmation?: boolean;
  stagedPayload?: Record<string, unknown>;
  confirmed?: boolean;
  dismissed?: boolean;
  advisorCards?: PipoAdvisorCard[];
  suggestedActions?: Array<PipoSuggestedAction | string>;
  errorCode?: string;
  availableTemplates?: PipoAvailableTemplate[];
  creditsCharged?: number;
  v2StagedAction?: PipoStagedActionData;
  v2StagedStatus?: 'PENDING' | 'EXECUTED' | 'CANCELLED';
  v2ExecutionResults?: PipoExecutedStepResult[];
  v2Disambiguation?: PipoDisambiguationData;
  v2DisambiguationResolved?: boolean;
  v2Clarification?: PipoClarificationData;
  v2ClarificationResolved?: boolean;
  v2Cards?: PipoFactualCard[];
  createdAt: string;
}

interface PipoQuotaState {
  canViewOrgQuota?: boolean;
  canManageAllocations?: boolean;
  pipoCredits: {
    scope?: 'branch' | 'org';
    canViewOrgQuota?: boolean;
    canManageAllocations?: boolean;
    branchAllocationEnabled?: boolean;
    branchId?: string;
    branchName?: string;
    planTierKey?: string;
    monthlyQuota: number;
    monthlyRemaining: number;
    topUpBalance: number;
    totalAvailable: number;
    unallocatedPool?: number;
  };
}

interface PipoThread {
  id: string;
  title: string;
  messages: PipoMessage[];
  updatedAt: string;
}

interface PipoAIDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  onOpen: () => void;
  tenantId?: string;
  vertical?: string;
  activeSubTab?: string;
  onNavigateSubTab?: (subTab: string) => void;
  onActionComplete?: () => void;
  isDarkMode?: boolean;
}

const STARTER_PROMPTS = [
  'Book appointment tomorrow 4 PM',
  'Tag latest lead as VIP',
  'Ask Pipo Business Advisor: where are we losing revenue?',
  'Summarize open follow-ups'
];

const SALON_STARTER_PROMPTS = [
  'Show today’s salon briefing & floor pulse',
  'Book French Balayage with Meera tomorrow 4 PM for Kavita',
  'List low-stock retail & backbar products',
  'Show stylist floor availability & waitlist'
];

const BROKER_STARTER_PROMPTS = [
  'Show my day briefing and AI triage alerts',
  'Add client Vikram Shah +91 9820112233, 3 BHK Bandra West budget 6 Cr, and book a follow-up task tomorrow 11 AM',
  'Calculate 2% brokerage on 4.5 Cr with 35% sub-broker split, GST and TDS',
  'List today’s site visits and expiring CP tags'
];

const DEVELOPER_STARTER_PROMPTS = [
  'List overdue milestone demands this week',
  'Show new buyer enquiries today',
  'Ask Pipo Business Advisor: where is pipeline stalling?',
  'Update site visit status for Ananya'
];

const DENTAL_STARTER_PROMPTS = [
  'Book dental checkup tomorrow 11 AM',
  'Show pending recall patients',
  'Ask Pipo Business Advisor: where are chair slots leaking?',
  'Add patient Rohan +91 9820111223'
];

const WEDDING_STARTER_PROMPTS = [
  'Summarize confirmed heads and Jain / Veg catering count',
  'List pending families yet to RSVP',
  'Show unassigned airport arrivals needing pickup batches',
  'Draft WhatsApp reminder for pending households',
];

const WEDDING_QUICK_PRESETS = [
  'Summarize confirmed heads and Jain / Veg catering count',
  'List pending families yet to RSVP',
  'Check unassigned stay-needing households & rooms inventory',
  'Draft WhatsApp reminder for pending households',
];

function getStarterPromptsForVertical(vertical?: string): string[] {
  const v = (vertical || '').toLowerCase();
  if (v === 'salon') return SALON_STARTER_PROMPTS;
  if (v === 'wedding_os') return WEDDING_STARTER_PROMPTS;
  if (v.includes('broker') || v === 'channel_partner') return BROKER_STARTER_PROMPTS;
  if (v.includes('developer')) return DEVELOPER_STARTER_PROMPTS;
  if (v.includes('dental') || v.includes('clinic')) return DENTAL_STARTER_PROMPTS;
  return STARTER_PROMPTS;
}

function getPresetsForVertical(vertical?: string): string[] {
  const v = (vertical || '').toLowerCase();
  if (v === 'salon') return SALON_QUICK_PRESETS;
  if (v === 'wedding_os') return WEDDING_QUICK_PRESETS;
  return QUICK_PRESETS;
}

const QUICK_PRESETS = [
  'Schedule site visit for tomorrow 11 AM',
  'Move lead to Qualified stage',
  'Ask Pipo Business Advisor how to recover pending leads',
  'Draft WhatsApp follow-up reminder'
];

const SALON_QUICK_PRESETS = [
  'Book Keratin Infusion with Meera tomorrow 3 PM',
  'Add VIP client Ananya +91 9820111223',
  'Add ₹1,850 UPI expense for laundry & towels',
  'List waiting walk-in guests on waitlist'
];

const LEGACY_STORAGE_KEY = 'tharo_pipo_threads';

function normalizeVerticalKey(vertical?: string): string {
  const v = String(vertical || '').trim().toLowerCase();
  if (v === 'salon') return 'salon';
  if (v === 'wedding_os') return 'wedding_os';
  if (v.includes('broker') || v === 'channel_partner') return 'broker_os';
  if (v.includes('developer')) return 'developer_os';
  if (v.includes('dental') || v.includes('clinic')) return 'dental';
  return 'general';
}

function getActivePersonaRole(): string {
  if (typeof window === 'undefined') return '';
  try {
    const raw = localStorage.getItem('tharo_demo_persona');
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed?.id) return String(parsed.id);
    }
  } catch {}
  return '';
}

function getThreadStorageKey(
  tenantId?: string | null,
  vertical?: string,
  branchId?: string | null
): string {
  const tid = String(tenantId || 'default').trim() || 'default';
  const bid = String(branchId || 'main').trim() || 'main';
  const vKey = normalizeVerticalKey(vertical);
  return `tharo_pipo_threads_${tid}_${bid}_${vKey}`;
}

function makeInitialThread(vertical?: string, branchId?: string): PipoThread {
  const vKey = normalizeVerticalKey(vertical);
  const bKey = String(branchId || 'main').trim().replace(/[^a-zA-Z0-9_-]/g, '') || 'main';
  return {
    id: `thread_${vKey}_${bKey}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    title: 'New Conversation',
    messages: [],
    updatedAt: ''
  };
}

function getActiveBranchId(): string {
  if (typeof window === 'undefined') return '';
  const stored = localStorage.getItem('tharo_active_branch_id') || '';
  return stored && stored !== 'all' ? stored : '';
}

function dispatchVerticalDataUpdated(vertical?: string): void {
  if (typeof window === 'undefined') return;
  const vKey = normalizeVerticalKey(vertical);
  if (vKey === 'salon') {
    window.dispatchEvent(new CustomEvent('salon-data-updated'));
  } else if (vKey === 'broker_os') {
    window.dispatchEvent(new CustomEvent('tharo:broker_data_updated'));
  } else {
    window.dispatchEvent(new CustomEvent('salon-data-updated'));
    window.dispatchEvent(new CustomEvent('tharo:broker_data_updated'));
  }
}

const PIPO_WORKING_VERBS = [
  'Thinking…',
  'Cognitating…',
  'Orchestrating…',
  'Synthesizing…',
  'Resolving records…',
  'Routing domains…',
  'Crafting plan…',
  'Verifying guardrails…'
];

let msgSeqCounter = 0;
function generateMessageId(prefix: string): string {
  msgSeqCounter += 1;
  return `${prefix}_${Date.now()}_${msgSeqCounter}_${Math.random().toString(36).slice(2, 6)}`;
}

function formatRecordingTimer(totalSeconds: number): string {
  const mins = Math.floor(Math.max(0, totalSeconds) / 60);
  const secs = Math.floor(Math.max(0, totalSeconds) % 60);
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export const PipoAIDrawer: React.FC<PipoAIDrawerProps> = ({
  isOpen,
  onClose,
  onOpen,
  tenantId,
  vertical,
  activeSubTab,
  onNavigateSubTab,
  onActionComplete,
  isDarkMode = false
}) => {
  const { selectedBranchId, currentBranch, isSuperAdmin } = useBranch();
  const vKey = normalizeVerticalKey(vertical);
  const effectiveBranchId =
    selectedBranchId && selectedBranchId !== 'all'
      ? selectedBranchId
      : (currentBranch?.branchId && currentBranch.branchId !== 'all'
          ? currentBranch.branchId
          : currentBranch?.id && currentBranch.id !== 'all'
          ? currentBranch.id
          : getActiveBranchId()) || 'main';
  const resolvedTenantKey = tenantId || getStoredTenantId() || 'default';
  const storageKey = getThreadStorageKey(resolvedTenantKey, vertical, effectiveBranchId);

  const [threads, setThreads] = useState<PipoThread[]>(() => [makeInitialThread(vertical, effectiveBranchId)]);
  const [activeThreadId, setActiveThreadId] = useState<string>('');
  const [inputText, setInputText] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [workingVerbIndex, setWorkingVerbIndex] = useState(0);
  const [showHistory, setShowHistory] = useState(false);
  const [showThreadSearch, setShowThreadSearch] = useState(false);
  const [threadSearchQuery, setThreadSearchQuery] = useState('');
  const [showPresetsMenu, setShowPresetsMenu] = useState(false);
  const [undoingMsgId, setUndoingMsgId] = useState<string | null>(null);
  const [undoingStepToken, setUndoingStepToken] = useState<string | null>(null);
  const [confirmingMsgId, setConfirmingMsgId] = useState<string | null>(null);
  const [confirmErrorsByMsg, setConfirmErrorsByMsg] = useState<Record<string, string>>({});
  const [quota, setQuota] = useState<PipoQuotaState | null>(null);
  const [showTopUpStrip, setShowTopUpStrip] = useState(false);
  const [topUpLoadingPack, setTopUpLoadingPack] = useState<string | null>(null);
  const [topUpError, setTopUpError] = useState<string | null>(null);
  const [creditsExhausted, setCreditsExhausted] = useState(false);

  const feedEndRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const refreshQuota = React.useCallback(async () => {
    try {
      const headers: Record<string, string> = {};
      if (resolvedTenantKey && resolvedTenantKey !== 'default') headers['x-tenant-id'] = resolvedTenantKey;
      if (vertical) headers['x-vertical'] = vertical;
      if (effectiveBranchId) headers['x-branch-id'] = effectiveBranchId;
      const res = await apiClient<PipoQuotaState>('/api/pipo/quota', { headers });
      if (res?.pipoCredits) {
        setQuota(res);
        setCreditsExhausted((res.pipoCredits.totalAvailable ?? 0) <= 0);
      }
    } catch {
      // Ignore quota polling failures silently
    }
  }, [resolvedTenantKey, vertical, effectiveBranchId]);

  useEffect(() => {
    if (!isOpen || vertical === 'wedding_os') return;
    let active = true;
    const headers: Record<string, string> = {};
    if (resolvedTenantKey && resolvedTenantKey !== 'default') headers['x-tenant-id'] = resolvedTenantKey;
    if (vertical) headers['x-vertical'] = vertical;
    if (effectiveBranchId) headers['x-branch-id'] = effectiveBranchId;
    apiClient<PipoQuotaState>('/api/pipo/quota', { headers })
      .then((res) => {
        if (!active || !res?.pipoCredits) return;
        setQuota(res);
        setCreditsExhausted((res.pipoCredits.totalAvailable ?? 0) <= 0);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [isOpen, resolvedTenantKey, vertical, effectiveBranchId, isSuperAdmin]);

  const pipoAuthedFetch = async (url: string, init: RequestInit): Promise<Response> => {
    const token = await getAuthToken();
    const activeBranchId = effectiveBranchId || getActiveBranchId();
    const personaRole = getActivePersonaRole();
    const buildHeaders = (bearer: string, tid: string | undefined | null): Record<string, string> => ({
      ...(init.headers as Record<string, string>),
      ...(bearer ? { Authorization: `Bearer ${bearer}` } : {}),
      ...(tid ? { 'x-tenant-id': tid } : {}),
      ...(vertical ? { 'x-vertical': vertical, 'x-active-vertical': vertical } : {}),
      ...(activeBranchId ? { 'x-branch-id': activeBranchId } : {}),
      ...(personaRole ? { 'x-persona-role': personaRole } : {})
    });

    const activeTenantId = tenantId || getStoredTenantId();
    let response = await fetch(url, { ...init, headers: buildHeaders(token, activeTenantId) });
    if (response.status === 401) {
      const fresh = await getAuthToken(true);
      const refreshedTid = tenantId || getStoredTenantId();
      response = await fetch(url, { ...init, headers: buildHeaders(fresh, refreshedTid) });
    }
    return response;
  };

  const nextMsgId = generateMessageId;

  // Hydrate conversation threads scoped strictly per (tenantId, branchId, vertical) so each salon has its own isolated Pipo
  useEffect(() => {
    queueMicrotask(() => {
      setShowHistory(false);
      setShowThreadSearch(false);
      setThreadSearchQuery('');
      setShowPresetsMenu(false);
      setQuota(null);
      setCreditsExhausted(false);
      setShowTopUpStrip(false);
      const fallbackInitial = makeInitialThread(vertical, effectiveBranchId);
      try {
        let raw = localStorage.getItem(storageKey);
        if (!raw && vKey === 'broker_os') {
          raw = localStorage.getItem(LEGACY_STORAGE_KEY);
        }
        if (raw) {
          const parsed = JSON.parse(raw) as PipoThread[];
          if (Array.isArray(parsed) && parsed.length > 0) {
            const seenIds = new Set<string>();
            const sanitized = parsed.map((t) => ({
              ...t,
              messages: Array.isArray(t.messages)
                ? t.messages.map((m, idx) => {
                    let id = m.id;
                    if (!id || seenIds.has(id)) {
                      id = `${m.role === 'user' ? 'usr' : 'ast'}_${idx}_${Math.random().toString(36).slice(2, 7)}`;
                    }
                    seenIds.add(id);
                    return id === m.id ? m : { ...m, id };
                  })
                : []
            }));
            setThreads(sanitized);
            setActiveThreadId(sanitized[0].id);
            return;
          }
        }
      } catch {}
      setThreads([fallbackInitial]);
      setActiveThreadId(fallbackInitial.id);
    });
  }, [storageKey, vKey, vertical, effectiveBranchId]);

  const persistThreads = (nextThreads: PipoThread[]) => {
    setThreads(nextThreads);
    try {
      localStorage.setItem(storageKey, JSON.stringify(nextThreads.slice(0, 20)));
    } catch {}
  };

  const activeThread =
    threads.find((t) => t.id === activeThreadId) || threads[0] || makeInitialThread(vertical, effectiveBranchId);

  // Keep view scrolled to latest reply
  useEffect(() => {
    if (isOpen) {
      feedEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [activeThread.messages.length, isOpen]);

  // Focus prompt input when drawer opens
  useEffect(() => {
    if (isOpen) {
      const timer = setTimeout(() => textareaRef.current?.focus(), 180);
      return () => clearTimeout(timer);
    }
  }, [isOpen]);

  const appendMessagesToThread = (userMsg: PipoMessage, assistantMsg: PipoMessage) => {
    setThreads((prev) => {
      const exists = prev.some((t) => t.id === activeThread.id);
      const baseList = exists ? prev : [activeThread, ...prev];
      const next = baseList.map((t) => {
        if (t.id !== activeThread.id) return t;
        const nextTitle =
          t.messages.length === 0
            ? userMsg.text.slice(0, 38) + (userMsg.text.length > 38 ? '...' : '')
            : t.title;
        return {
          ...t,
          title: nextTitle,
          messages: [...t.messages, userMsg, assistantMsg],
          updatedAt: new Date().toISOString()
        };
      });
      try {
        localStorage.setItem(storageKey, JSON.stringify(next.slice(0, 20)));
      } catch {}
      return next;
    });
  };

  const handleAudioComplete = async (audioBlob: Blob, durationSeconds?: number) => {
    const userMsg: PipoMessage = {
      id: nextMsgId('usr'),
      role: 'user',
      text: 'Voice command recorded',
      isVoice: true,
      createdAt: new Date().toISOString()
    };

    try {
      const formData = new FormData();
      const ext = audioBlob.type.includes('mp4') ? 'm4a' : 'webm';
      formData.append('audio', audioBlob, `command.${ext}`);
      if (typeof durationSeconds === 'number' && durationSeconds > 0) {
        formData.append('durationSeconds', String(durationSeconds));
      }
      if (vertical) formData.append('vertical', vertical);
      formData.append('branchId', effectiveBranchId);
      formData.append('sessionId', activeThread.id);
      if (activeSubTab) formData.append('activeSubTab', activeSubTab);

      const response = await pipoAuthedFetch('/api/pipo/command', {
        method: 'POST',
        body: formData
      });
      const data = await response.json();

      if (response.status === 402 || data.errorCode === 'PIPO_CREDITS_EXHAUSTED') {
        setCreditsExhausted(true);
        setShowTopUpStrip(true);
      }

      if (typeof data.walletBalanceAfter === 'number') {
        setQuota((prev) =>
          prev?.pipoCredits
            ? {
                ...prev,
                pipoCredits: {
                  ...prev.pipoCredits,
                  totalAvailable: data.walletBalanceAfter,
                  monthlyRemaining: data.monthlyRemaining ?? prev.pipoCredits.monthlyRemaining,
                  topUpBalance: data.topUpBalance ?? prev.pipoCredits.topUpBalance
                }
              }
            : prev
        );
      }

      if (data.success) {
        const transcriptText = data.transcript || userMsg.text;
        if (data.navigateTo?.subTab && onNavigateSubTab) {
          onNavigateSubTab(data.navigateTo.subTab);
        }
        appendMessagesToThread(
          { ...userMsg, text: transcriptText },
          {
            id: nextMsgId('ast'),
            role: 'assistant',
            text: data.summary || data.message || 'Action completed.',
            action: data.action,
            affectedModel: data.affectedModel,
            latencyMs: data.latencyMs,
            undoToken: data.undoToken,
            requiresConfirmation: Boolean(data.requiresConfirmation && !data.stagedAction),
            stagedPayload: data.stagedPayload,
            advisorCards: data.advisorCards,
            suggestedActions: data.suggestedActions,
            errorCode: data.errorCode,
            availableTemplates: data.availableTemplates,
            creditsCharged: data.creditsCharged,
            v2StagedAction: data.stagedAction,
            v2StagedStatus: data.stagedAction ? 'PENDING' : undefined,
            v2Disambiguation: data.disambiguation,
            v2Clarification: data.clarification,
            v2Cards: data.cards,
            createdAt: new Date().toISOString()
          }
        );
        void refreshQuota();
        dispatchVerticalDataUpdated(vertical);
        onActionComplete?.();
      } else {
        appendMessagesToThread(userMsg, {
          id: nextMsgId('err'),
          role: 'assistant',
          text: data.message || data.error || 'Could not process voice command. Try rephrasing clearly.',
          errorCode: data.errorCode,
          availableTemplates: data.availableTemplates,
          isError: true,
          createdAt: new Date().toISOString()
        });
      }
    } catch {
      appendMessagesToThread(userMsg, {
        id: nextMsgId('err'),
        role: 'assistant',
        text: 'Unable to reach Pipo AI service. Check server connection and retry.',
        isError: true,
        createdAt: new Date().toISOString()
      });
    }
  };

  const {
    isRecording,
    isProcessing,
    audioLevel,
    waveformLevels,
    elapsedSeconds,
    error: recorderError,
    toggleRecording
  } = usePipoVoiceRecorder({
    onRecordingComplete: handleAudioComplete,
    keyboardShortcut: 'v',
    maxDurationSeconds: process.env.NODE_ENV === 'production' ? 30 : 120
  });

  const isPipoWorking = isSubmitting || isProcessing || confirmingMsgId !== null;
  useEffect(() => {
    if (!isPipoWorking) return;
    const resetTimer = window.setTimeout(() => setWorkingVerbIndex(0), 0);
    const timer = window.setInterval(() => {
      setWorkingVerbIndex((prev) => (prev + 1) % PIPO_WORKING_VERBS.length);
    }, 1500);
    return () => {
      window.clearTimeout(resetTimer);
      window.clearInterval(timer);
    };
  }, [isPipoWorking]);

  // Automatically open Pipo drawer when user invokes Alt+V shortcut
  useEffect(() => {
    if (isRecording && !isOpen) {
      onOpen();
    }
  }, [isRecording, isOpen, onOpen]);

  const dispatchTextCommand = async (rawText: string) => {
    const trimmed = rawText.trim();
    if (!trimmed || isSubmitting) return;

    setInputText('');
    setShowPresetsMenu(false);
    setIsSubmitting(true);

    const userMsg: PipoMessage = {
      id: nextMsgId('usr'),
      role: 'user',
      text: trimmed,
      createdAt: new Date().toISOString()
    };

    if (normalizeVerticalKey(vertical) === 'wedding_os') {
      try {
        const { weddingApiFetch } = await import('@/weds/lib/apiClient');
        let activeWeddingId =
          typeof window !== 'undefined'
            ? (window.localStorage.getItem('tharo_wedding_active_id') || '').trim()
            : '';
        if (!activeWeddingId) {
          const wedList = await weddingApiFetch<{ weddings?: Array<{ _id: string }> }>(
            '/planner/weddings'
          ).catch(() => ({ weddings: [] }));
          activeWeddingId = String(wedList?.weddings?.[0]?._id || '').trim();
          if (activeWeddingId && typeof window !== 'undefined') {
            window.localStorage.setItem('tharo_wedding_active_id', activeWeddingId);
          }
        }
        if (!activeWeddingId) {
          appendMessagesToThread(userMsg, {
            id: nextMsgId('ast'),
            role: 'assistant',
            text: 'Select or create a wedding first so Pipo can inspect live RSVPs, catering counts, arrivals, or rooms.',
            suggestedActions: [{ label: 'Open All Weddings', subTab: 'portfolio', prompt: '' } as any],
            createdAt: new Date().toISOString(),
          });
          return;
        }
        const history = activeThread.messages.slice(-8).map((m) => ({
          role: m.role === 'assistant' ? 'assistant' : 'user',
          text: m.text,
        }));
        const data = await weddingApiFetch<any>(
          `/planner/weddings/${encodeURIComponent(activeWeddingId)}/pipo/chat`,
          {
            method: 'POST',
            body: JSON.stringify({ message: trimmed, history }),
          }
        );
        const previewBlock =
          data?.stagedAction?.previewText || data?.stagedAction?.summary
            ? `\n\nPreview: ${data.stagedAction.previewText || data.stagedAction.summary}`
            : '';
        appendMessagesToThread(userMsg, {
          id: nextMsgId('ast'),
          role: 'assistant',
          text: `${String(data?.reply || 'Done.')}${previewBlock}`,
          requiresConfirmation: Boolean(data?.requiresConfirmation && data?.stagedAction?.confirmToken),
          stagedPayload: data?.stagedAction
            ? { weddingId: activeWeddingId, ...data.stagedAction }
            : undefined,
          suggestedActions: Array.isArray(data?.suggestedActions) ? data.suggestedActions : [],
          createdAt: new Date().toISOString(),
        });
      } catch (err: any) {
        appendMessagesToThread(userMsg, {
          id: nextMsgId('err'),
          role: 'assistant',
          text: err?.message || 'Unable to reach Wedding Pipo Copilot right now.',
          isError: true,
          createdAt: new Date().toISOString(),
        });
      } finally {
        setIsSubmitting(false);
      }
      return;
    }

    try {
      const response = await pipoAuthedFetch('/api/pipo/command', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          transcript: trimmed,
          sessionId: activeThread.id,
          ...(vertical ? { vertical } : {}),
          branchId: effectiveBranchId,
          ...(activeSubTab ? { activeSubTab } : {})
        })
      });
      const data = await response.json();

      if (response.status === 402 || data.errorCode === 'PIPO_CREDITS_EXHAUSTED') {
        setCreditsExhausted(true);
        setShowTopUpStrip(true);
      }

      if (typeof data.walletBalanceAfter === 'number') {
        setQuota((prev) =>
          prev?.pipoCredits
            ? {
                ...prev,
                pipoCredits: {
                  ...prev.pipoCredits,
                  totalAvailable: data.walletBalanceAfter,
                  monthlyRemaining: data.monthlyRemaining ?? prev.pipoCredits.monthlyRemaining,
                  topUpBalance: data.topUpBalance ?? prev.pipoCredits.topUpBalance
                }
              }
            : prev
        );
      }

      if (data.success) {
        if (data.navigateTo?.subTab && onNavigateSubTab) {
          onNavigateSubTab(data.navigateTo.subTab);
        }
        appendMessagesToThread(userMsg, {
          id: nextMsgId('ast'),
          role: 'assistant',
          text: data.summary || data.message || 'Action completed successfully.',
          action: data.action,
          affectedModel: data.affectedModel,
          latencyMs: data.latencyMs,
          undoToken: data.undoToken,
          requiresConfirmation: Boolean(data.requiresConfirmation && !data.stagedAction),
          stagedPayload: data.stagedPayload,
          advisorCards: data.advisorCards,
          suggestedActions: data.suggestedActions,
          errorCode: data.errorCode,
          availableTemplates: data.availableTemplates,
          creditsCharged: data.creditsCharged,
          v2StagedAction: data.stagedAction,
          v2StagedStatus: data.stagedAction ? 'PENDING' : undefined,
          v2Disambiguation: data.disambiguation,
          v2Clarification: data.clarification,
          v2Cards: data.cards,
          createdAt: new Date().toISOString()
        });
        void refreshQuota();
        dispatchVerticalDataUpdated(vertical);
        onActionComplete?.();
      } else {
        appendMessagesToThread(userMsg, {
          id: nextMsgId('err'),
          role: 'assistant',
          text: data.message || data.error || 'Pipo could not match an action for that instruction.',
          errorCode: data.errorCode,
          availableTemplates: data.availableTemplates,
          isError: true,
          createdAt: new Date().toISOString()
        });
      }
    } catch {
      appendMessagesToThread(userMsg, {
        id: nextMsgId('err'),
        role: 'assistant',
        text: 'Network error while reaching Pipo AI. Please retry.',
        isError: true,
        createdAt: new Date().toISOString()
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleConfirmStaged = async (msg: PipoMessage) => {
    if (!msg.stagedPayload || confirmingMsgId) return;
    setConfirmingMsgId(msg.id);
    if (normalizeVerticalKey(vertical) === 'wedding_os' && msg.stagedPayload?.confirmToken) {
      try {
        const { weddingApiFetch } = await import('@/weds/lib/apiClient');
        const targetWeddingId =
          String(msg.stagedPayload.weddingId || '').trim() ||
          (typeof window !== 'undefined'
            ? (window.localStorage.getItem('tharo_wedding_active_id') || '').trim()
            : '');
        const res = await weddingApiFetch<any>(
          `/planner/weddings/${encodeURIComponent(targetWeddingId)}/pipo/confirm-action`,
          {
            method: 'POST',
            body: JSON.stringify({ confirmToken: msg.stagedPayload.confirmToken }),
          }
        );
        const nextThreads = threads.map((t) =>
          t.id !== activeThread.id
            ? t
            : {
                ...t,
                messages: t.messages.map((m) =>
                  m.id === msg.id ? { ...m, confirmed: true, requiresConfirmation: false } : m
                ),
              }
        );
        persistThreads(nextThreads);
        if (res?.message) {
          setThreads((prev) =>
            prev.map((t) =>
              t.id !== activeThread.id
                ? t
                : {
                    ...t,
                    messages: [
                      ...t.messages,
                      {
                        id: nextMsgId('ast'),
                        role: 'assistant',
                        text: String(res.message),
                        createdAt: new Date().toISOString(),
                      },
                    ],
                  }
            )
          );
        }
        onActionComplete?.();
      } catch (err: any) {
        setThreads((prev) =>
          prev.map((t) =>
            t.id !== activeThread.id
              ? t
              : {
                  ...t,
                  messages: [
                    ...t.messages,
                    {
                      id: nextMsgId('err'),
                      role: 'assistant',
                      text: err?.message || 'Confirmation failed or token expired.',
                      isError: true,
                      createdAt: new Date().toISOString(),
                    },
                  ],
                }
          )
        );
      } finally {
        setConfirmingMsgId(null);
      }
      return;
    }
    try {
      const headers: Record<string, string> = {};
      if (resolvedTenantKey && resolvedTenantKey !== 'default') headers['x-tenant-id'] = resolvedTenantKey;
      if (vertical) headers['x-vertical'] = vertical;
      if (effectiveBranchId) headers['x-branch-id'] = effectiveBranchId;
      const res = await apiClient('/api/pipo/confirm-staged', {
        method: 'POST',
        headers,
        body: JSON.stringify(msg.stagedPayload)
      });
      if (res?.success) {
        const nextThreads = threads.map((t) =>
          t.id !== activeThread.id
            ? t
            : {
                ...t,
                messages: t.messages.map((m) =>
                  m.id === msg.id ? { ...m, confirmed: true, requiresConfirmation: false } : m
                )
              }
        );
        persistThreads(nextThreads);
        void refreshQuota();
        dispatchVerticalDataUpdated(vertical);
        onActionComplete?.();
      }
    } catch {
      // Keep staged button available if network failed
    } finally {
      setConfirmingMsgId(null);
    }
  };

  const handleQuickTopUp = async (packId: 'pipo_499' | 'pipo_999') => {
    if (topUpLoadingPack) return;
    setTopUpError(null);
    setTopUpLoadingPack(packId);
    try {
      const headers: Record<string, string> = {};
      if (resolvedTenantKey && resolvedTenantKey !== 'default') headers['x-tenant-id'] = resolvedTenantKey;
      if (vertical) headers['x-vertical'] = vertical;
      if (effectiveBranchId) headers['x-branch-id'] = effectiveBranchId;
      const res = await runCashfreeAddonCheckout({
        orderType: 'pipo_credit_pack',
        packId,
        headers,
      });
      if (res.status === 'cancelled') {
        setTopUpError('Checkout cancelled — credits unchanged.');
        return;
      }
      if (res.status === 'pending') {
        setTopUpError('Payment is confirming via Cashfree webhook.');
        return;
      }
      await refreshQuota();
      setCreditsExhausted(false);
      setShowTopUpStrip(false);
    } catch (err) {
      setTopUpError(err instanceof Error ? err.message : 'Unable to start Cashfree top-up.');
    } finally {
      setTopUpLoadingPack(null);
    }
  };

  const handleUndoMessage = async (msg: PipoMessage) => {
    if (!msg.undoToken || undoingMsgId) return;
    setUndoingMsgId(msg.id);
    try {
      const headers: Record<string, string> = {};
      if (resolvedTenantKey && resolvedTenantKey !== 'default') headers['x-tenant-id'] = resolvedTenantKey;
      if (vertical) headers['x-vertical'] = vertical;
      if (effectiveBranchId) headers['x-branch-id'] = effectiveBranchId;
      const res = await apiClient('/api/pipo/undo', {
        method: 'POST',
        headers,
        body: JSON.stringify({ undoToken: msg.undoToken })
      });
      if (res && res.success) {
        const nextThreads = threads.map((t) =>
          t.id !== activeThread.id
            ? t
            : {
                ...t,
                messages: t.messages.map((m) =>
                  m.id === msg.id ? { ...m, isUndone: true } : m
                )
              }
        );
        persistThreads(nextThreads);
        dispatchVerticalDataUpdated(vertical);
        onActionComplete?.();
      }
    } catch {
      // Undo expired or failed; keep token state intact
    } finally {
      setUndoingMsgId(null);
    }
  };

  const handleFeedback = (msgId: string, vote: 'up' | 'down') => {
    const nextThreads = threads.map((t) =>
      t.id !== activeThread.id
        ? t
        : {
            ...t,
            messages: t.messages.map((m) =>
              m.id === msgId ? { ...m, feedback: m.feedback === vote ? null : vote } : m
            )
          }
    );
    persistThreads(nextThreads);
  };

  const handleDismissStaged = (msgId: string) => {
    const nextThreads = threads.map((t) =>
      t.id !== activeThread.id
        ? t
        : {
            ...t,
            messages: t.messages.map((m) =>
              m.id === msgId ? { ...m, requiresConfirmation: false, dismissed: true } : m
            )
          }
    );
    persistThreads(nextThreads);
  };

  const handleConfirmV2Action = async (
    msg: PipoMessage,
    enabledStepIds: string[],
    inlineOverrides: Record<string, Record<string, string>>
  ) => {
    if (!msg.v2StagedAction || confirmingMsgId) return;
    setConfirmingMsgId(msg.id);
    setConfirmErrorsByMsg((prev) => {
      if (!prev[msg.id]) return prev;
      const next = { ...prev };
      delete next[msg.id];
      return next;
    });
    try {
      const response = await pipoAuthedFetch('/api/pipo/confirm-action', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          stagedActionId: msg.v2StagedAction.stagedActionId,
          enabledStepIds,
          inlineOverrides,
          branchId: effectiveBranchId
        })
      });
      const data = await response.json().catch(() => ({}));
      if (typeof data.walletBalanceAfter === 'number') {
        setQuota((prev) =>
          prev?.pipoCredits
            ? {
                ...prev,
                pipoCredits: {
                  ...prev.pipoCredits,
                  totalAvailable: data.walletBalanceAfter,
                  monthlyRemaining: data.monthlyRemaining ?? prev.pipoCredits.monthlyRemaining,
                  topUpBalance: data.topUpBalance ?? prev.pipoCredits.topUpBalance
                }
              }
            : prev
        );
      }
      if (response.ok && data?.success === true) {
        const nextThreads = threads.map((t) =>
          t.id !== activeThread.id
            ? t
            : {
                ...t,
                messages: t.messages.map((m) =>
                  m.id === msg.id
                    ? {
                        ...m,
                        text: data.message || m.text,
                        v2StagedStatus: 'EXECUTED' as const,
                        v2ExecutionResults: Array.isArray(data.executionResults) ? data.executionResults : [],
                        creditsCharged: data.creditsCharged ?? m.creditsCharged
                      }
                    : m
                )
              }
        );
        persistThreads(nextThreads);
        void refreshQuota();
        dispatchVerticalDataUpdated(vertical);
        onActionComplete?.();
      } else {
        setConfirmErrorsByMsg((prev) => ({
          ...prev,
          [msg.id]:
            typeof data?.error === 'string' && data.error.trim()
              ? data.error
              : typeof data?.message === 'string' && data.message.trim()
              ? data.message
              : 'Could not execute this action. Review parameters and retry.'
        }));
      }
    } catch {
      setConfirmErrorsByMsg((prev) => ({
        ...prev,
        [msg.id]: 'Network error while confirming action. Please retry.'
      }));
    } finally {
      setConfirmingMsgId(null);
    }
  };

  const handleCancelV2Action = async (msg: PipoMessage) => {
    if (!msg.v2StagedAction) return;
    try {
      await pipoAuthedFetch('/api/pipo/cancel-action', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ stagedActionId: msg.v2StagedAction.stagedActionId })
      });
    } catch {
      // Non-blocking cancel
    }
    const nextThreads = threads.map((t) =>
      t.id !== activeThread.id
        ? t
        : {
            ...t,
            messages: t.messages.map((m) =>
              m.id === msg.id ? { ...m, v2StagedStatus: 'CANCELLED' as const } : m
            )
          }
    );
    persistThreads(nextThreads);
  };

  const handleUndoV2Step = async (msgId: string, undoToken: string, stepId: string) => {
    if (undoingStepToken) return;
    setUndoingStepToken(undoToken);
    try {
      const response = await pipoAuthedFetch('/api/pipo/undo', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ undoToken })
      });
      const data = await response.json();
      if (data?.success) {
        const nextThreads = threads.map((t) =>
          t.id !== activeThread.id
            ? t
            : {
                ...t,
                messages: t.messages.map((m) =>
                  m.id !== msgId
                    ? m
                    : {
                        ...m,
                        v2ExecutionResults: (m.v2ExecutionResults || []).map((r) =>
                          r.stepId === stepId ? { ...r, status: 'UNDONE' as const } : r
                        )
                      }
                )
              }
        );
        persistThreads(nextThreads);
        window.dispatchEvent(new CustomEvent('salon-data-updated'));
        window.dispatchEvent(new CustomEvent('tharo:broker_data_updated'));
        onActionComplete?.();
      }
    } catch {
      // Keep Undo button intact on failure
    } finally {
      setUndoingStepToken(null);
    }
  };

  const handleDisambiguationSelect = async (
    msg: PipoMessage,
    candidate: { id: string; label: string }
  ) => {
    if (!msg.v2Disambiguation || isSubmitting) return;
    setIsSubmitting(true);
    try {
      const response = await pipoAuthedFetch('/api/pipo/command', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          transcript: candidate.label,
          sessionId: activeThread.id,
          ...(vertical ? { vertical } : {}),
          branchId: effectiveBranchId,
          ...(activeSubTab ? { activeSubTab } : {}),
          disambiguationPick: {
            stepId: msg.v2Disambiguation.stepId,
            fieldKey: msg.v2Disambiguation.fieldKey,
            entityId: candidate.id,
            label: candidate.label
          }
        })
      });
      const data = await response.json();
      const userPickMsg: PipoMessage = {
        id: nextMsgId('usr'),
        role: 'user',
        text: `Selected: ${candidate.label}`,
        createdAt: new Date().toISOString()
      };
      const astMsg: PipoMessage = {
        id: nextMsgId('ast'),
        role: 'assistant',
        text: data.summary || data.message || 'Resolved selection.',
        action: data.action,
        latencyMs: data.latencyMs,
        suggestedActions: data.suggestedActions,
        creditsCharged: data.creditsCharged,
        v2StagedAction: data.stagedAction,
        v2StagedStatus: data.stagedAction ? 'PENDING' : undefined,
        v2Disambiguation: data.disambiguation,
        v2Clarification: data.clarification,
        v2Cards: data.cards,
        isError: !data.success,
        createdAt: new Date().toISOString()
      };
      const nextThreads = threads.map((t) =>
        t.id !== activeThread.id
          ? t
          : {
              ...t,
              messages: [
                ...t.messages.map((m) =>
                  m.id === msg.id ? { ...m, v2DisambiguationResolved: true } : m
                ),
                userPickMsg,
                astMsg
              ],
              updatedAt: new Date().toISOString()
            }
      );
      persistThreads(nextThreads);
      void refreshQuota();
    } catch {
      // Non-blocking
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleClarificationSelect = async (msg: PipoMessage, option: PipoClarificationOption) => {
    if (!msg.v2Clarification || isSubmitting) return;
    setIsSubmitting(true);
    try {
      const response = await pipoAuthedFetch('/api/pipo/command', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          transcript: option.label,
          sessionId: activeThread.id,
          ...(vertical ? { vertical } : {}),
          branchId: effectiveBranchId,
          ...(activeSubTab ? { activeSubTab } : {}),
          clarificationReply: option
        })
      });
      const data = await response.json();
      if (data.navigateTo?.subTab && onNavigateSubTab) {
        onNavigateSubTab(data.navigateTo.subTab);
      }
      const userPickMsg: PipoMessage = {
        id: nextMsgId('usr'),
        role: 'user',
        text: option.label,
        createdAt: new Date().toISOString()
      };
      const astMsg: PipoMessage = {
        id: nextMsgId('ast'),
        role: 'assistant',
        text: data.summary || data.message || 'Updated.',
        action: data.action,
        latencyMs: data.latencyMs,
        suggestedActions: data.suggestedActions,
        creditsCharged: data.creditsCharged,
        v2StagedAction: data.stagedAction,
        v2StagedStatus: data.stagedAction ? 'PENDING' : undefined,
        v2Disambiguation: data.disambiguation,
        v2Clarification: data.clarification,
        v2Cards: data.cards,
        isError: !data.success,
        createdAt: new Date().toISOString()
      };
      const nextThreads = threads.map((t) =>
        t.id !== activeThread.id
          ? t
          : {
              ...t,
              messages: [
                ...t.messages.map((m) =>
                  m.id === msg.id ? { ...m, v2ClarificationResolved: true } : m
                ),
                userPickMsg,
                astMsg
              ],
              updatedAt: new Date().toISOString()
            }
      );
      persistThreads(nextThreads);
      void refreshQuota();
      dispatchVerticalDataUpdated(vertical);
      onActionComplete?.();
    } catch {
      // Non-blocking
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleCreateNewThread = () => {
    const fresh: PipoThread = {
      id: nextMsgId(`thread_${vKey}`),
      title: 'New Conversation',
      messages: [],
      updatedAt: new Date().toISOString()
    };
    persistThreads([fresh, ...threads]);
    setActiveThreadId(fresh.id);
    setShowHistory(false);
  };

  const visibleMessages = !threadSearchQuery.trim()
    ? activeThread.messages
    : activeThread.messages.filter((m) =>
        m.text.toLowerCase().includes(threadSearchQuery.toLowerCase().trim())
      );

  return (
    <aside
      aria-label="Pipo AI Conversation"
      data-testid="pipo-ai-drawer"
      data-tahoe-tooltip-scope="true"
      data-open={isOpen ? 'true' : 'false'}
      className={`fixed top-[calc(54px+env(safe-area-inset-top))] lg:top-0 right-0 bottom-[var(--keyboard-inset,0px)] lg:static flex flex-col shrink-0 h-[calc(100dvh-54px-env(safe-area-inset-top)-var(--keyboard-inset,0px))] lg:h-full select-none z-[115] lg:z-20 pb-[env(safe-area-inset-bottom)] lg:pb-0 transition-[width] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] ${
        isOpen
          ? 'w-full sm:w-[348px] xl:w-[368px] opacity-100 pointer-events-auto'
          : 'w-0 opacity-0 border-l-0 overflow-hidden pointer-events-none'
      } ${isDarkMode ? styles.pipoDrawerDark : styles.pipoDrawerLight}`}
    >
      {/* Unified Drawer Header */}
      <div className="h-11 px-2.5 flex items-center justify-between gap-2 border-b border-slate-200/70 dark:border-white/[0.08] shrink-0">
        <div className="flex items-center gap-1 min-w-0">
          <button
            type="button"
            onClick={() => setShowHistory((prev) => !prev)}
            data-tahoe-tooltip="Conversation History"
            aria-label="Toggle Conversation History"
            aria-expanded={showHistory}
            className={`relative w-7 h-7 rounded-lg flex items-center justify-center transition-colors cursor-pointer shrink-0 after:content-[''] after:absolute after:-inset-2 sm:after:inset-0 ${
              showHistory
                ? 'bg-slate-900/8 dark:bg-white/12 text-slate-950 dark:text-white'
                : 'text-slate-500 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-900/5 dark:hover:bg-white/8'
            }`}
          >
            <PanelLeft className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => setShowThreadSearch((prev) => !prev)}
            data-tahoe-tooltip="Search Messages"
            aria-label="Search Conversation"
            aria-expanded={showThreadSearch}
            className={`relative w-7 h-7 rounded-lg flex items-center justify-center transition-colors cursor-pointer shrink-0 after:content-[''] after:absolute after:-inset-2 sm:after:inset-0 ${
              showThreadSearch
                ? 'bg-slate-900/8 dark:bg-white/12 text-slate-950 dark:text-white'
                : 'text-slate-500 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-900/5 dark:hover:bg-white/8'
            }`}
          >
            <Search className="w-4 h-4" />
          </button>

          <span className="ml-1 text-[13px] font-semibold text-slate-900 dark:text-zinc-100 whitespace-normal break-words line-clamp-1">
            {activeThread.messages.length === 0 ? 'Pipo Assistant' : activeThread.title}
          </span>
        </div>

        <div className="flex items-center gap-0.5 shrink-0">
          <button
            type="button"
            onClick={() => {
              if (typeof window !== 'undefined') {
                window.dispatchEvent(
                  new CustomEvent('tharo-open-settings-section', { detail: 'ai_receptionist' })
                );
              }
            }}
            data-tahoe-tooltip="Configure AI Brain, Context & Habits"
            aria-label="Configure AI Brain, Context & Habits"
            className="relative w-7 h-7 rounded-lg flex items-center justify-center text-slate-500 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-900/5 dark:hover:bg-white/8 transition-colors cursor-pointer after:content-[''] after:absolute after:-inset-2 sm:after:inset-0"
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={handleCreateNewThread}
            data-tahoe-tooltip="New Conversation"
            aria-label="New Conversation"
            className="relative w-7 h-7 rounded-lg flex items-center justify-center text-slate-500 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-900/5 dark:hover:bg-white/8 transition-colors cursor-pointer after:content-[''] after:absolute after:-inset-2 sm:after:inset-0"
          >
            <Plus className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={onClose}
            data-tahoe-tooltip="Close Pipo AI Drawer"
            aria-label="Close Pipo AI Drawer"
            data-testid="pipo-drawer-close"
            className="relative w-7 h-7 rounded-lg flex items-center justify-center text-slate-500 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-900/5 dark:hover:bg-white/8 transition-colors cursor-pointer after:content-[''] after:absolute after:-inset-2 sm:after:inset-0"
          >
            <PanelRightClose className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Inline AI Credits Strip (Non-Super-Admin sees ONLY branch balance, zero chain recharge/quota) */}
      {(showTopUpStrip || creditsExhausted || (quota?.pipoCredits && quota.pipoCredits.totalAvailable <= 50)) && (
        <div className="px-3 py-2 bg-amber-50/75 dark:bg-amber-950/25 border-b border-amber-300/70 dark:border-amber-500/30 space-y-1.5 text-[11px] shrink-0">
          <div className="flex items-center justify-between gap-2">
          <span className="text-slate-700 dark:text-zinc-200 font-medium leading-snug tabular-nums">
            {creditsExhausted
              ? isSuperAdmin && quota?.pipoCredits?.canManageAllocations !== false
                ? 'AI credits exhausted. Add a pack or allocate credits to this branch:'
                : 'This salon’s Pipo credits are exhausted. Ask your Super Admin to allocate more credits.'
              : `${quota?.pipoCredits?.scope === 'branch' ? 'Salon AI Credits' : 'AI Credits'}: ${quota?.pipoCredits.totalAvailable.toLocaleString() ?? 0} Cr left`}
          </span>
          {isSuperAdmin && quota?.pipoCredits?.canManageAllocations !== false && (
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                disabled={topUpLoadingPack !== null}
                onClick={() => void handleQuickTopUp('pipo_499')}
                className="h-7 px-2.5 rounded-xl bg-[#0f766e] hover:bg-[#0d655e] dark:bg-teal-600 dark:hover:bg-teal-500 text-white font-semibold tabular-nums cursor-pointer disabled:opacity-50 transition-colors"
              >
                {topUpLoadingPack === 'pipo_499' ? 'Adding' : '+₹499 (2k Cr)'}
              </button>
              <button
                type="button"
                disabled={topUpLoadingPack !== null}
                onClick={() => void handleQuickTopUp('pipo_999')}
                className="h-7 px-2.5 rounded-xl bg-white/85 dark:bg-white/[0.08] border border-slate-200/80 dark:border-white/[0.12] hover:bg-white dark:hover:bg-white/[0.14] text-slate-800 dark:text-zinc-100 font-semibold tabular-nums cursor-pointer disabled:opacity-50 transition-colors"
              >
                {topUpLoadingPack === 'pipo_999' ? 'Adding' : '+₹999 (4.5k Cr)'}
              </button>
            </div>
          )}
          </div>
          {topUpError && (
            <div className="text-[10.5px] font-medium text-amber-800 dark:text-amber-300">
              {topUpError}
            </div>
          )}
        </div>
      )}

      {/* Inline Neutral Monochrome Search Well */}
      {showThreadSearch && (
        <div className="px-3 py-2 border-b border-slate-200/70 dark:border-white/[0.08] shrink-0">
          <div className="h-8 px-2.5 rounded-xl bg-white/82 dark:bg-white/[0.06] border border-slate-200/80 dark:border-white/[0.10] focus-within:border-slate-400/70 dark:focus-within:border-white/25 focus-within:ring-1 focus-within:ring-slate-400/40 flex items-center gap-2 transition-colors">
            <Search className="w-3.5 h-3.5 text-slate-400 dark:text-zinc-500 shrink-0" />
            <input
              type="text"
              value={threadSearchQuery}
              onChange={(e) => setThreadSearchQuery(e.target.value)}
              placeholder="Filter conversation"
              aria-label="Filter conversation messages"
              className="flex-1 bg-transparent text-xs text-slate-900 dark:text-zinc-100 placeholder:text-slate-400 dark:placeholder:text-zinc-500 focus:outline-none"
            />
            {threadSearchQuery && (
              <button
                type="button"
                onClick={() => setThreadSearchQuery('')}
                data-tahoe-tooltip="Clear filter"
                aria-label="Clear conversation filter"
                className="w-4 h-4 rounded-full bg-slate-200/80 dark:bg-white/15 flex items-center justify-center text-slate-600 dark:text-zinc-300 hover:bg-slate-300/80 dark:hover:bg-white/25 cursor-pointer"
              >
                <X className="w-2.5 h-2.5" />
              </button>
            )}
          </div>
        </div>
      )}

      {/* Main Content Area: History List OR Live Conversation Stream */}
      {showHistory ? (
        <div className="flex-1 min-h-0 overflow-y-auto p-3 space-y-1.5 [scrollbar-width:thin]">
          <div className="px-1 pb-1 text-[11.5px] font-semibold text-slate-400 dark:text-zinc-500">
            Recent Conversations
          </div>
          {threads.map((t) => {
            const isSelected = t.id === activeThread.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  setActiveThreadId(t.id);
                  setShowHistory(false);
                }}
                className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl text-left transition-colors cursor-pointer ${
                  isSelected
                    ? 'bg-slate-900/7 dark:bg-white/10 text-slate-950 dark:text-white font-semibold'
                    : 'hover:bg-slate-900/4 dark:hover:bg-white/6 text-slate-700 dark:text-zinc-300'
                }`}
              >
                <div className="min-w-0 flex-1">
                  <div className="text-[12.5px] whitespace-normal break-words">{t.title}</div>
                  <div className="text-[11px] text-slate-400 dark:text-zinc-500 mt-0.5 tabular-nums">
                    {t.messages.length} messages
                  </div>
                </div>
                <Clock className="w-3.5 h-3.5 text-slate-400 dark:text-zinc-500 shrink-0" />
              </button>
            );
          })}
        </div>
      ) : (
        <div className="flex-1 min-h-0 overflow-y-auto p-3.5 space-y-4 [scrollbar-width:thin]">
          {visibleMessages.length === 0 ? (
            <div className="py-6 space-y-4">
              <div className="space-y-1.5">
                <PipoAIIcon
                  isRotated={isOpen}
                  className="w-9 h-9 shrink-0 drop-shadow-[0_4px_10px_rgba(17,50,126,0.26)]"
                />
                <h3 className="text-[14px] font-semibold text-slate-900 dark:text-zinc-100">
                  {vKey === 'salon'
                    ? `Pipo Salon Copilot${currentBranch?.name ? ` · ${currentBranch.name}` : ''}`
                    : vKey === 'wedding_os'
                    ? 'Pipo Wedding Copilot'
                    : vKey === 'broker_os'
                    ? 'Pipo Brokerage Copilot'
                    : 'Pipo Voice & Action Copilot'}
                </h3>
                <p className="text-[12px] leading-relaxed text-slate-500 dark:text-zinc-400">
                  {vKey === 'salon'
                    ? 'Issue natural instructions by text or voice (Alt+V) to book appointments, check floor status, update clients, track inventory, or log expenses with instant Undo'
                    : vKey === 'wedding_os'
                    ? 'Ask for live RSVP & Jain/Veg catering counts, pending households, unassigned arrivals & rooms, or stage WhatsApp reminders with preview confirmation'
                    : 'Issue natural instructions by text or voice (Alt+V) to update clients, schedule visits, or manage records with instant Undo'}
                </p>
              </div>

              <div className="space-y-1.5">
                <div className="text-[11.5px] font-medium text-slate-400 dark:text-zinc-500">
                  Suggested commands
                </div>
                {getStarterPromptsForVertical(vertical).map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    onClick={() => void dispatchTextCommand(prompt)}
                    className="w-full text-left px-3 py-2 rounded-xl bg-slate-900/4 dark:bg-white/5 hover:bg-slate-900/8 dark:hover:bg-white/9 text-[12px] text-slate-700 dark:text-zinc-200 transition-colors cursor-pointer flex items-center justify-between gap-2"
                  >
                    <span className="whitespace-normal break-words">{prompt}</span>
                    <ArrowRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  </button>
                ))}
              </div>
            </div>
          ) : (
            visibleMessages.map((msg) => (
              <div key={msg.id} className="space-y-1.5">
                {msg.role === 'user' ? (
                  <div className="rounded-2xl bg-slate-900/5 dark:bg-white/7 border border-slate-200/70 dark:border-white/8 px-3 py-2.5 text-[12.5px] leading-relaxed text-slate-900 dark:text-zinc-100">
                    {msg.isVoice && (
                      <div className="flex items-center gap-1 text-[10.5px] font-medium text-slate-500 dark:text-zinc-400 mb-1">
                        <Mic className="w-3 h-3" />
                        <span>Voice Transcript</span>
                      </div>
                    )}
                    <p className="whitespace-pre-wrap break-words">{msg.text}</p>
                  </div>
                ) : (
                  <div className="space-y-2 px-1">
                    <div className="flex items-start gap-2">
                      {msg.isError ? (
                        <AlertCircle className="w-4 h-4 text-rose-500 shrink-0 mt-0.5" />
                      ) : (
                        <CheckCircle2 className="w-4 h-4 text-[#008069] dark:text-emerald-400 shrink-0 mt-0.5" />
                      )}
                      <div className="min-w-0 flex-1 space-y-1.5">
                        <p className="text-[12.5px] leading-relaxed text-slate-800 dark:text-zinc-200 whitespace-pre-wrap break-words">
                          {msg.text}
                        </p>

                        {msg.advisorCards && msg.advisorCards.length > 0 && (
                          <div className="space-y-2 pt-1">
                            {msg.advisorCards.map((card, cardIdx) => (
                              <div
                                key={`${msg.id}_card_${cardIdx}`}
                                className="rounded-xl bg-white/80 dark:bg-white/[0.06] border border-slate-200/80 dark:border-white/10 p-2.5 space-y-1.5"
                              >
                                <div className="flex items-start justify-between gap-2">
                                  <span className="text-[12px] font-semibold text-slate-900 dark:text-zinc-100 leading-snug">
                                    {card.title}
                                  </span>
                                  {card.metric && (
                                    <span className="text-[10.5px] font-semibold tabular-nums px-1.5 py-0.5 rounded-md bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 shrink-0">
                                      {card.metric}
                                    </span>
                                  )}
                                </div>
                                <p className="text-[11.5px] text-slate-600 dark:text-zinc-300 leading-relaxed whitespace-normal break-words">
                                  {card.diagnosis || card.detail}
                                </p>
                                {card.fixPrompt && (
                                  <button
                                    type="button"
                                    onClick={() => void dispatchTextCommand(card.fixPrompt!)}
                                    className="px-2.5 py-1 rounded-lg bg-slate-900/6 dark:bg-white/10 hover:bg-slate-900/12 text-[11px] font-semibold text-slate-800 dark:text-zinc-100 flex items-center gap-1 transition-colors cursor-pointer"
                                  >
                                    <span>{card.fixActionLabel || 'Apply fix'}</span>
                                    <ArrowRight className="w-3 h-3" />
                                  </button>
                                )}
                              </div>
                            ))}
                          </div>
                        )}

                        {msg.errorCode === 'TEMPLATE_NOT_APPROVED' && (
                          <div className="rounded-xl bg-white/85 dark:bg-white/[0.07] border border-amber-300/70 dark:border-amber-500/30 p-2.5 space-y-1.5 text-[11.5px]">
                            <div className="font-semibold text-amber-800 dark:text-amber-300">
                              Approved Meta Template Required
                            </div>
                            {msg.availableTemplates && msg.availableTemplates.length > 0 ? (
                              <div className="flex flex-wrap gap-1.5">
                                {msg.availableTemplates.slice(0, 6).map((tpl) => {
                                  const tplName = typeof tpl === 'string' ? tpl : tpl.name;
                                  return (
                                    <button
                                      key={tplName}
                                      type="button"
                                      onClick={() => void dispatchTextCommand(`Send WhatsApp template ${tplName}`)}
                                      className="px-2 py-1 rounded-lg bg-emerald-500/10 hover:bg-emerald-500/18 text-emerald-800 dark:text-emerald-300 font-medium cursor-pointer flex items-center gap-1"
                                    >
                                      <FileCheck2 className="w-3 h-3 shrink-0" />
                                      <span>{tplName}</span>
                                    </button>
                                  );
                                })}
                              </div>
                            ) : (
                              <p className="text-slate-600 dark:text-zinc-300">
                                Create and get a template approved under Meta Templates before dispatching outbound WhatsApp campaigns.
                              </p>
                            )}
                          </div>
                        )}

                        {msg.isError && msg.errorCode !== 'TEMPLATE_NOT_APPROVED' && msg.errorCode !== 'PIPO_CREDITS_EXHAUSTED' && (
                          <div className="pt-1 space-y-1">
                            <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                              Try a workspace command:
                            </p>
                            <div className="flex flex-wrap gap-1.5">
                              {getStarterPromptsForVertical(vertical)
                                .slice(0, 2)
                                .map((example) => (
                                  <button
                                    key={`${msg.id}_ex_${example}`}
                                    type="button"
                                    onClick={() => void dispatchTextCommand(example)}
                                    className="px-2.5 py-1 rounded-xl bg-slate-900/5 dark:bg-white/[0.07] hover:bg-slate-900/10 dark:hover:bg-white/[0.12] text-[11px] font-medium text-slate-700 dark:text-zinc-200 transition-colors cursor-pointer text-left whitespace-normal break-words"
                                  >
                                    {example}
                                  </button>
                                ))}
                            </div>
                          </div>
                        )}

                        {msg.requiresConfirmation && msg.stagedPayload && !msg.confirmed && (
                          <div className="pt-1 flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              onClick={() => void handleConfirmStaged(msg)}
                              disabled={confirmingMsgId === msg.id}
                              className="h-8 px-3 rounded-xl bg-[#0f766e] hover:bg-[#0d655e] dark:bg-teal-600 dark:hover:bg-teal-500 text-white text-[11.5px] font-semibold flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50"
                            >
                              {confirmingMsgId === msg.id ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              ) : (
                                <Send className="w-3.5 h-3.5" />
                              )}
                              <span>
                                {confirmingMsgId === msg.id
                                  ? vKey === 'wedding_os'
                                    ? 'Confirming'
                                    : 'Sending'
                                  : vKey === 'wedding_os'
                                  ? 'Confirm & Execute'
                                  : 'Confirm & Send'}
                              </span>
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDismissStaged(msg.id)}
                              disabled={confirmingMsgId === msg.id}
                              className="h-8 px-3 rounded-xl bg-white/82 dark:bg-white/[0.08] border border-slate-200/80 dark:border-white/[0.12] hover:bg-white dark:hover:bg-white/[0.14] text-slate-700 dark:text-zinc-200 text-[11.5px] font-medium transition-colors cursor-pointer disabled:opacity-50"
                            >
                              Dismiss
                            </button>
                          </div>
                        )}

                        {msg.dismissed && (
                          <div className="text-[11px] font-medium text-slate-500 dark:text-zinc-400">
                            Staged send dismissed
                          </div>
                        )}

                        {msg.confirmed && (
                          <div className="text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
                            {vKey === 'wedding_os'
                              ? 'Confirmed and executed'
                              : 'Confirmed and queued via Meta API'}
                          </div>
                        )}

                        {msg.v2Cards && msg.v2Cards.length > 0 && (
                          <PipoFactualCardsList
                            cards={msg.v2Cards}
                            vertical={vertical}
                            onNavigateSubTab={onNavigateSubTab}
                          />
                        )}

                        {msg.v2Disambiguation && !msg.v2DisambiguationResolved && (
                          <PipoDisambiguationCard
                            data={msg.v2Disambiguation}
                            disabled={isSubmitting}
                            onSelect={(cand) => void handleDisambiguationSelect(msg, cand)}
                          />
                        )}

                        {msg.v2Clarification && !msg.v2ClarificationResolved && (
                          <div className="rounded-2xl border border-slate-200/80 dark:border-white/[0.10] bg-white/80 dark:bg-white/[0.04] p-2.5 space-y-2">
                            <div className="text-[10.5px] font-semibold text-slate-500 dark:text-zinc-400">
                              {msg.v2Clarification.kind === 'yes_no'
                                ? 'Quick Confirmation'
                                : 'Choose an option or reply below'}
                            </div>
                            <div className="grid grid-cols-2 gap-1.5">
                              {msg.v2Clarification.options.map((opt, optIdx) => {
                                const isPrimary = opt.tone === 'primary';
                                const isDanger = opt.tone === 'danger';
                                return (
                                  <button
                                    key={`${msg.id}_clar_${optIdx}`}
                                    type="button"
                                    disabled={isSubmitting}
                                    onClick={() => void handleClarificationSelect(msg, opt)}
                                    className={`px-2.5 py-2 rounded-xl text-[11.5px] font-semibold text-left transition-colors cursor-pointer disabled:opacity-50 whitespace-normal break-words ${
                                      isPrimary
                                        ? 'bg-[#0f766e] hover:bg-[#0d655e] dark:bg-teal-600 dark:hover:bg-teal-500 text-white'
                                        : isDanger
                                        ? 'bg-rose-50/90 hover:bg-rose-100/90 dark:bg-rose-500/12 dark:hover:bg-rose-500/20 text-rose-700 dark:text-rose-300 border border-rose-200/80 dark:border-rose-500/25'
                                        : 'bg-slate-900/[0.04] hover:bg-slate-900/[0.08] dark:bg-white/[0.07] dark:hover:bg-white/[0.12] text-slate-800 dark:text-zinc-100 border border-slate-200/80 dark:border-white/[0.10]'
                                    }`}
                                  >
                                    {opt.label}
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        )}

                        {msg.v2StagedAction && (
                          <PipoActionPreviewCard
                            stagedAction={msg.v2StagedAction}
                            status={msg.v2StagedStatus || 'PENDING'}
                            executionResults={msg.v2ExecutionResults}
                            isExecuting={confirmingMsgId === msg.id}
                            errorMessage={confirmErrorsByMsg[msg.id] || null}
                            undoingStepToken={undoingStepToken}
                            vertical={vertical}
                            onConfirm={(enabledStepIds, inlineOverrides) =>
                              void handleConfirmV2Action(msg, enabledStepIds, inlineOverrides)
                            }
                            onCancel={() => void handleCancelV2Action(msg)}
                            onUndoStep={(token, stepId) => void handleUndoV2Step(msg.id, token, stepId)}
                            onNavigateSubTab={onNavigateSubTab}
                          />
                        )}

                        {msg.suggestedActions &&
                          msg.suggestedActions.length > 0 &&
                          !(msg.v2Clarification && !msg.v2ClarificationResolved) && (
                          <div className="flex flex-wrap gap-1.5 pt-0.5">
                            {msg.suggestedActions.map((act, actIdx) => {
                              const label = typeof act === 'string' ? act : act.label;
                              const prompt = typeof act === 'string' ? act : act.prompt;
                              const targetSubTab = typeof act === 'string' ? undefined : (act as any).subTab;
                              return (
                                <button
                                  key={`${msg.id}_act_${actIdx}`}
                                  type="button"
                                  onClick={() => {
                                    if (targetSubTab && onNavigateSubTab && !prompt) {
                                      onNavigateSubTab(String(targetSubTab));
                                      return;
                                    }
                                    if (prompt) void dispatchTextCommand(prompt);
                                  }}
                                  className="px-2.5 py-1 rounded-full bg-slate-900/5 dark:bg-white/8 hover:bg-slate-900/10 dark:hover:bg-white/14 text-[11px] font-medium text-slate-700 dark:text-zinc-200 transition-colors cursor-pointer text-left whitespace-normal break-words"
                                >
                                  {label}
                                </button>
                              );
                            })}
                          </div>
                        )}

                        {(msg.affectedModel || msg.isUndone) && (
                          <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-400 dark:text-zinc-500">
                            {msg.affectedModel && <span>{msg.affectedModel}</span>}
                            {msg.isUndone && (
                              <span className="text-amber-600 dark:text-amber-400 font-medium">
                                Action reverted
                              </span>
                            )}
                          </div>
                        )}

                        <div className="flex items-center gap-2 pt-0.5">
                          {msg.undoToken && !msg.isUndone && (
                            <button
                              type="button"
                              onClick={() => void handleUndoMessage(msg)}
                              disabled={undoingMsgId === msg.id}
                              className="px-2.5 py-1 rounded-full bg-slate-900/6 dark:bg-white/10 hover:bg-slate-900/12 dark:hover:bg-white/16 text-[11px] font-semibold text-slate-800 dark:text-zinc-100 flex items-center gap-1 transition-colors cursor-pointer disabled:opacity-50"
                            >
                              <RotateCcw className="w-3 h-3" />
                              <span>{undoingMsgId === msg.id ? 'Undoing action' : 'Undo'}</span>
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={() => handleFeedback(msg.id, 'up')}
                            data-tahoe-tooltip="Helpful response"
                            aria-label="Helpful response"
                            className={`relative p-1 rounded-md transition-colors cursor-pointer after:content-[''] after:absolute after:-inset-2 sm:after:inset-0 ${
                              msg.feedback === 'up'
                                ? 'text-[#008069] dark:text-emerald-400'
                                : 'text-slate-400 dark:text-zinc-500 hover:text-slate-700 dark:hover:text-zinc-200'
                            }`}
                          >
                            <ThumbsUp className="w-3.5 h-3.5" />
                          </button>

                          <button
                            type="button"
                            onClick={() => handleFeedback(msg.id, 'down')}
                            data-tahoe-tooltip="Needs improvement"
                            aria-label="Needs improvement"
                            className={`relative p-1 rounded-md transition-colors cursor-pointer after:content-[''] after:absolute after:-inset-2 sm:after:inset-0 ${
                              msg.feedback === 'down'
                                ? 'text-rose-500'
                                : 'text-slate-400 dark:text-zinc-500 hover:text-slate-700 dark:hover:text-zinc-200'
                            }`}
                          >
                            <ThumbsDown className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            ))
          )}

          {isPipoWorking && (
            <div className="flex items-center gap-2.5 px-3 py-2 rounded-2xl bg-white/75 dark:bg-white/[0.06] border border-slate-200/70 dark:border-white/[0.08] text-xs text-slate-600 dark:text-zinc-300 shadow-2xs w-fit">
              <PipoAIIcon isRotated={isOpen} className="w-4 h-4 animate-pulse shrink-0" />
              <span className="font-medium tracking-tight animate-pulse">
                {isProcessing
                  ? 'Listening & transcribing…'
                  : PIPO_WORKING_VERBS[workingVerbIndex]}
              </span>
            </div>
          )}

          {recorderError && (
            <div className="px-3 py-2 rounded-xl bg-amber-50/85 dark:bg-amber-950/25 border border-amber-300/70 dark:border-amber-500/30 text-amber-800 dark:text-amber-300 text-[11.5px]">
              {recorderError}
            </div>
          )}

          <div ref={feedEndRef} />
        </div>
      )}

      {/* Bottom Pinned Composer */}
      <div className="p-3 shrink-0 relative space-y-1.5">
        {showPresetsMenu && (
          <div className="absolute bottom-[calc(100%-4px)] left-3 right-3 rounded-2xl bg-white dark:bg-[#14161c]/95 border border-slate-200/80 dark:border-white/[0.12] shadow-xl p-1.5 z-20 space-y-0.5">
            <div className="px-2.5 py-1 text-[11px] font-semibold text-slate-400 dark:text-zinc-500">
              Quick Command Templates
            </div>
            {getPresetsForVertical(vertical).map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => {
                  setInputText(preset);
                  setShowPresetsMenu(false);
                  textareaRef.current?.focus();
                }}
                className="w-full text-left px-2.5 py-1.5 rounded-xl text-xs text-slate-700 dark:text-zinc-200 hover:bg-slate-900/5 dark:hover:bg-white/8 transition-colors cursor-pointer whitespace-normal break-words"
              >
                {preset}
              </button>
            ))}
          </div>
        )}

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void dispatchTextCommand(inputText);
          }}
          className="rounded-2xl bg-white/82 dark:bg-[#14161c]/90 border border-slate-200/80 dark:border-white/[0.10] focus-within:border-slate-400/70 dark:focus-within:border-white/25 focus-within:ring-1 focus-within:ring-slate-400/40 p-2.5 flex flex-col gap-2 transition-colors"
        >
          {isRecording ? (
            <div className="flex items-center justify-between gap-2.5 px-1.5 py-2 rounded-xl bg-rose-500/[0.07] dark:bg-rose-500/12 border border-rose-500/20 min-h-[46px]">
              <div className="flex items-center gap-1.5 shrink-0">
                <span className="w-2 h-2 rounded-full bg-rose-500 animate-pulse" />
                <span className="text-[11.5px] font-semibold text-rose-600 dark:text-rose-400 tabular-nums">
                  {formatRecordingTimer(elapsedSeconds)}
                </span>
              </div>
              <div
                aria-label="Live voice waveform"
                className="flex-1 flex items-center justify-center gap-[3px] h-7 px-1 overflow-hidden"
              >
                {waveformLevels.map((lvl, idx) => (
                  <span
                    key={idx}
                    style={{ height: `${Math.round(Math.max(18, lvl * 100))}%` }}
                    className="w-[3px] rounded-full bg-rose-500/85 dark:bg-rose-400 transition-[height] duration-75 ease-out"
                  />
                ))}
              </div>
              <span className="text-[10.5px] font-medium text-rose-600/85 dark:text-rose-300/90 shrink-0 whitespace-nowrap">
                Listening
              </span>
            </div>
          ) : (
            <textarea
              ref={textareaRef}
              rows={2}
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  void dispatchTextCommand(inputText);
                }
              }}
              placeholder="Ask anything, or command Pipo AI (Alt+V)"
              className="w-full resize-none bg-transparent text-[12.5px] leading-relaxed text-slate-900 dark:text-zinc-100 placeholder:text-slate-400 dark:placeholder:text-zinc-500 focus:outline-none"
            />
          )}

          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 min-w-0">
              <button
                type="button"
                onClick={() => setShowPresetsMenu((prev) => !prev)}
                aria-label="Quick command presets"
                data-tahoe-tooltip="Quick Command Presets"
                className="relative w-7 h-7 rounded-full flex items-center justify-center text-slate-500 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-900/6 dark:hover:bg-white/10 transition-colors cursor-pointer after:content-[''] after:absolute after:-inset-2 sm:after:inset-0"
              >
                <Plus className="w-4 h-4" />
              </button>
              {creditsExhausted ? (
                <button
                  type="button"
                  onClick={() => setShowTopUpStrip((prev) => !prev)}
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-amber-700 dark:text-amber-300 cursor-pointer"
                >
                  <Zap className="w-3 h-3 shrink-0" />
                  <span>Top up credits</span>
                </button>
              ) : (
                <span className="text-[11px] font-medium text-slate-500 dark:text-zinc-400">
                  Pipo Copilot
                </span>
              )}
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={toggleRecording}
                aria-label={isRecording ? 'Stop voice recording' : 'Start voice command (Alt+V)'}
                data-tahoe-tooltip={isRecording ? 'Stop recording' : 'Voice command (Alt+V)'}
                className={`relative w-7 h-7 rounded-full flex items-center justify-center transition-colors cursor-pointer after:content-[''] after:absolute after:-inset-2 sm:after:inset-0 ${
                  isRecording
                    ? 'bg-rose-500 text-white'
                    : isProcessing
                    ? 'bg-amber-500 text-white'
                    : 'text-slate-500 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-900/6 dark:hover:bg-white/10'
                }`}
              >
                {isRecording && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-0 rounded-full ring-2 ring-rose-400/70"
                    style={{ opacity: Math.max(0.35, audioLevel) }}
                  />
                )}
                {isProcessing ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : isRecording ? (
                  <Square className="w-3 h-3 fill-current" />
                ) : (
                  <Mic className="w-3.5 h-3.5" />
                )}
              </button>

              <button
                type="submit"
                disabled={isSubmitting || !inputText.trim()}
                data-tahoe-tooltip="Send command"
                aria-label="Send command to Pipo AI"
                className="relative w-7 h-7 rounded-full bg-[#0f766e] hover:bg-[#0d655e] dark:bg-teal-600 dark:hover:bg-teal-500 disabled:opacity-40 text-white flex items-center justify-center transition-colors cursor-pointer after:content-[''] after:absolute after:-inset-2 sm:after:inset-0"
              >
                {isSubmitting ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <ArrowRight className="w-3.5 h-3.5" />
                )}
              </button>
            </div>
          </div>
        </form>

        <p className="px-1 text-[10.5px] leading-snug text-slate-400 dark:text-zinc-500">
          Review staged sends before confirming. Automated record changes include instant Undo.
        </p>
      </div>
    </aside>
  );
};
