'use client';

import React, { useState, useEffect, useRef } from 'react';
import { AnimatePresence, MotionConfig, motion } from 'framer-motion';
import {
  PanelLeft,
  Search,
  Plus,
  PanelRightClose,
  Loader2,
  ArrowRight,
  CheckCircle2,
  AlertCircle,
  ThumbsUp,
  ThumbsDown,
  Clock,
  X,
  Send,
} from 'lucide-react';
import { PipoAIIcon } from '@/components/pipo/PipoAIIcon';
import { WeddingReadOnlyGuard } from '@/components/weds/planner/WeddingFormControls';
import { weddingApiFetch } from '@/weds/lib/apiClient';
import {
  WEDDING_COMPANION_INNER_WIDTH_CLASS,
  getWeddingCompanionDrawerMotion,
  useWeddingDesktopViewport,
} from '@/components/weds/planner/WeddingSplitInspector';
import styles from '@/components/layout/TahoeShell.module.css';

interface WeddingPipoSuggestedAction {
  label: string;
  prompt?: string;
  subTab?: string;
}

interface WeddingPipoMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  isError?: boolean;
  feedback?: 'up' | 'down' | null;
  requiresConfirmation?: boolean;
  stagedPayload?: {
    weddingId?: string;
    confirmToken?: string;
    previewText?: string;
    summary?: string;
  };
  confirmed?: boolean;
  dismissed?: boolean;
  suggestedActions?: Array<WeddingPipoSuggestedAction | string>;
  createdAt: string;
}

interface WeddingPipoThread {
  id: string;
  title: string;
  messages: WeddingPipoMessage[];
  updatedAt: string;
}

interface WeddingPipoDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  weddingId?: string | null;
  weddingTitle?: string | null;
  isReadOnly?: boolean;
  onNavigateSubTab?: (subTab: string) => void;
  onActionComplete?: () => void;
  isDarkMode?: boolean;
}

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

const PIPO_WORKING_VERBS = [
  'Thinking…',
  'Inspecting RSVPs…',
  'Checking catering splits…',
  'Drafting response…',
];

let msgSeq = 0;
function nextMsgId(prefix: string): string {
  msgSeq += 1;
  return `${prefix}_${Date.now()}_${msgSeq}_${Math.random().toString(36).slice(2, 6)}`;
}

function getStorageKey(weddingId?: string | null): string {
  const wid = (weddingId || '').trim() || 'default';
  return `tharo_wedding_pipo_threads_v1_${wid}`;
}

function makeInitialThread(weddingId?: string | null): WeddingPipoThread {
  const wid = (weddingId || '').trim().replace(/[^a-zA-Z0-9_-]/g, '') || 'default';
  return {
    id: `wed_pipo_${wid}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    title: 'New Conversation',
    messages: [],
    updatedAt: '',
  };
}

export const WeddingPipoDrawer: React.FC<WeddingPipoDrawerProps> = ({
  isOpen,
  onClose,
  weddingId,
  weddingTitle,
  isReadOnly = false,
  onNavigateSubTab,
  onActionComplete,
  isDarkMode = false,
}) => {
  const [liveWeddingId, setLiveWeddingId] = useState<string>(() => {
    if (weddingId) return weddingId;
    if (typeof window === 'undefined') return '';
    try {
      return (window.localStorage.getItem('tharo_wedding_active_id') || '').trim();
    } catch {
      return '';
    }
  });

  useEffect(() => {
    if (weddingId) {
      setLiveWeddingId(weddingId);
      return;
    }
    if (typeof window === 'undefined') return;
    const syncWed = () => {
      try {
        setLiveWeddingId((window.localStorage.getItem('tharo_wedding_active_id') || '').trim());
      } catch {}
    };
    syncWed();
    window.addEventListener('tharo:wedding-active-changed', syncWed);
    return () => window.removeEventListener('tharo:wedding-active-changed', syncWed);
  }, [weddingId]);

  const storageKey = getStorageKey(liveWeddingId);
  const [threads, setThreads] = useState<WeddingPipoThread[]>(() => [makeInitialThread(liveWeddingId)]);
  const [activeThreadId, setActiveThreadId] = useState('');
  const [inputText, setInputText] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [workingVerbIndex, setWorkingVerbIndex] = useState(0);
  const [showHistory, setShowHistory] = useState(false);
  const [showThreadSearch, setShowThreadSearch] = useState(false);
  const [threadSearchQuery, setThreadSearchQuery] = useState('');
  const [showPresetsMenu, setShowPresetsMenu] = useState(false);
  const [confirmingMsgId, setConfirmingMsgId] = useState<string | null>(null);

  const feedEndRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const isDesktop = useWeddingDesktopViewport();
  const drawerMotion = getWeddingCompanionDrawerMotion(isDesktop);

  useEffect(() => {
    queueMicrotask(() => {
      setShowHistory(false);
      setShowThreadSearch(false);
      setThreadSearchQuery('');
      setShowPresetsMenu(false);
      const fallback = makeInitialThread(liveWeddingId);
      try {
        const raw = localStorage.getItem(storageKey);
        if (raw) {
          const parsed = JSON.parse(raw) as WeddingPipoThread[];
          if (Array.isArray(parsed) && parsed.length > 0) {
            setThreads(parsed);
            setActiveThreadId(parsed[0].id);
            return;
          }
        }
      } catch {}
      setThreads([fallback]);
      setActiveThreadId(fallback.id);
    });
  }, [storageKey, liveWeddingId]);

  const activeThread = threads.find((t) => t.id === activeThreadId) || threads[0];

  const persistThreads = (nextThreads: WeddingPipoThread[]) => {
    setThreads(nextThreads);
    try {
      localStorage.setItem(storageKey, JSON.stringify(nextThreads.slice(0, 20)));
    } catch {}
  };

  useEffect(() => {
    if (isOpen) feedEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [activeThread?.messages.length, isOpen]);

  const isBusy = isSubmitting || confirmingMsgId !== null;
  useEffect(() => {
    if (!isBusy) return;
    setWorkingVerbIndex(0);
    const timer = window.setInterval(() => {
      setWorkingVerbIndex((prev) => (prev + 1) % PIPO_WORKING_VERBS.length);
    }, 1500);
    return () => window.clearInterval(timer);
  }, [isBusy]);

  const appendMessagesToThread = (userMsg: WeddingPipoMessage, assistantMsg: WeddingPipoMessage) => {
    const updatedThreads = threads.map((t) => {
      if (t.id !== activeThread.id) return t;
      const isFirst = t.messages.length === 0;
      const derivedTitle = isFirst
        ? userMsg.text.slice(0, 36) + (userMsg.text.length > 36 ? '…' : '')
        : t.title;
      return {
        ...t,
        title: derivedTitle,
        messages: [...t.messages, userMsg, assistantMsg],
        updatedAt: new Date().toISOString(),
      };
    });
    persistThreads(updatedThreads);
  };

  const dispatchTextCommand = async (rawText: string) => {
    const trimmed = rawText.trim();
    if (!trimmed || isSubmitting) return;

    setInputText('');
    setShowPresetsMenu(false);
    setIsSubmitting(true);

    const userMsg: WeddingPipoMessage = {
      id: nextMsgId('usr'),
      role: 'user',
      text: trimmed,
      createdAt: new Date().toISOString(),
    };

    try {
      let targetWedId =
        liveWeddingId ||
        (typeof window !== 'undefined'
          ? (window.localStorage.getItem('tharo_wedding_active_id') || '').trim()
          : '');
      if (!targetWedId) {
        const wedList = await weddingApiFetch<{ weddings?: Array<{ _id: string }> }>(
          '/planner/weddings'
        ).catch(() => ({ weddings: [] }));
        targetWedId = String(wedList?.weddings?.[0]?._id || '').trim();
        if (targetWedId && typeof window !== 'undefined') {
          window.localStorage.setItem('tharo_wedding_active_id', targetWedId);
          setLiveWeddingId(targetWedId);
        }
      }
      if (!targetWedId) {
        appendMessagesToThread(userMsg, {
          id: nextMsgId('ast'),
          role: 'assistant',
          text: 'Select or create a wedding first so Pipo can inspect live RSVPs, catering counts, arrivals, or rooms.',
          suggestedActions: [{ label: 'Open All Weddings', subTab: 'weddings' }],
          createdAt: new Date().toISOString(),
        });
        return;
      }

      const history = activeThread.messages.slice(-8).map((m) => ({
        role: m.role === 'assistant' ? 'assistant' : 'user',
        text: m.text,
      }));
      const data = await weddingApiFetch<any>(
        `/planner/weddings/${encodeURIComponent(targetWedId)}/pipo/chat`,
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
          ? { weddingId: targetWedId, ...data.stagedAction }
          : undefined,
        suggestedActions: Array.isArray(data?.suggestedActions) ? data.suggestedActions : [],
        createdAt: new Date().toISOString(),
      });
    } catch (err: any) {
      const status = Number(err?.status || 0);
      const code = String(err?.code || '');
      const message =
        status === 503 || code === 'GEMINI_API_KEY_MISSING'
          ? 'Pipo AI is temporarily unavailable because the AI provider key is not configured on this server. You can retry shortly or check Settings.'
          : err?.message || 'Unable to reach Wedding Pipo Copilot right now.';
      appendMessagesToThread(userMsg, {
        id: nextMsgId('err'),
        role: 'assistant',
        text: message,
        isError: true,
        suggestedActions: [{ label: 'Retry Prompt', prompt: trimmed }],
        createdAt: new Date().toISOString(),
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleConfirmStaged = async (msg: WeddingPipoMessage) => {
    if (!msg.stagedPayload?.confirmToken || confirmingMsgId) return;
    setConfirmingMsgId(msg.id);
    try {
      const targetWedId =
        String(msg.stagedPayload.weddingId || '').trim() ||
        liveWeddingId ||
        (typeof window !== 'undefined'
          ? (window.localStorage.getItem('tharo_wedding_active_id') || '').trim()
          : '');
      const res = await weddingApiFetch<any>(
        `/planner/weddings/${encodeURIComponent(targetWedId)}/pipo/confirm-action`,
        {
          method: 'POST',
          body: JSON.stringify({ confirmToken: msg.stagedPayload.confirmToken }),
        }
      );
      const nextThreads = threads.map((t) => {
        if (t.id !== activeThread.id) return t;
        const updatedMsgs = t.messages.map((m) =>
          m.id === msg.id ? { ...m, confirmed: true, requiresConfirmation: false } : m
        );
        if (res?.message) {
          updatedMsgs.push({
            id: nextMsgId('ast'),
            role: 'assistant',
            text: String(res.message),
            createdAt: new Date().toISOString(),
          });
        }
        return { ...t, messages: updatedMsgs };
      });
      persistThreads(nextThreads);
      // Parent onActionComplete dispatches tharo:wedding-session-updated once
      if (onActionComplete) {
        onActionComplete();
      } else if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('tharo:wedding-session-updated'));
      }
    } catch (err: any) {
      const nextThreads = threads.map((t) =>
        t.id !== activeThread.id
          ? t
          : {
              ...t,
              messages: [
                ...t.messages,
                {
                  id: nextMsgId('err'),
                  role: 'assistant' as const,
                  text: err?.message || 'Confirmation failed or token expired.',
                  isError: true,
                  createdAt: new Date().toISOString(),
                },
              ],
            }
      );
      persistThreads(nextThreads);
    } finally {
      setConfirmingMsgId(null);
    }
  };

  const handleDismissStaged = (msgId: string) => {
    const nextThreads = threads.map((t) =>
      t.id !== activeThread.id
        ? t
        : {
            ...t,
            messages: t.messages.map((m) =>
              m.id === msgId ? { ...m, requiresConfirmation: false, dismissed: true } : m
            ),
          }
    );
    persistThreads(nextThreads);
  };

  const handleFeedback = (msgId: string, vote: 'up' | 'down') => {
    const nextThreads = threads.map((t) =>
      t.id !== activeThread.id
        ? t
        : {
            ...t,
            messages: t.messages.map((m) =>
              m.id === msgId ? { ...m, feedback: m.feedback === vote ? null : vote } : m
            ),
          }
    );
    persistThreads(nextThreads);
  };

  const handleCreateNewThread = () => {
    const fresh = makeInitialThread(liveWeddingId);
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
    <MotionConfig reducedMotion="user">
      <AnimatePresence initial={false}>
        {isOpen && (
          <motion.aside
            key="wedding-pipo-ai-drawer"
            aria-label="Wedding Pipo AI Copilot"
            data-testid="pipo-ai-drawer"
            data-tahoe-tooltip-scope="true"
            data-open="true"
            initial={drawerMotion.initial}
            animate={drawerMotion.animate}
            exit={drawerMotion.exit}
            transition={drawerMotion.transition}
            className={`${drawerMotion.asideClass} z-[115] ${
              isDarkMode ? styles.pipoDrawerDark : styles.pipoDrawerLight
            }`}
          >
            <div className={`${WEDDING_COMPANION_INNER_WIDTH_CLASS} h-full flex flex-col shrink-0 overflow-hidden`}>
      <div className="h-11 px-2.5 flex items-center justify-between gap-2 border-b border-slate-200/70 dark:border-white/[0.08] shrink-0">
        <div className="flex items-center gap-1 min-w-0">
          <button
            type="button"
            onClick={() => setShowHistory((prev) => !prev)}
            data-tahoe-tooltip="Conversation History"
            aria-label="Toggle Conversation History"
            aria-expanded={showHistory}
            className={`relative w-7 h-7 rounded-lg flex items-center justify-center transition-colors cursor-pointer shrink-0 ${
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
            className={`relative w-7 h-7 rounded-lg flex items-center justify-center transition-colors cursor-pointer shrink-0 ${
              showThreadSearch
                ? 'bg-slate-900/8 dark:bg-white/12 text-slate-950 dark:text-white'
                : 'text-slate-500 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-900/5 dark:hover:bg-white/8'
            }`}
          >
            <Search className="w-4 h-4" />
          </button>

          <span className="ml-1 text-[13px] font-semibold text-slate-900 dark:text-zinc-100 whitespace-normal break-words line-clamp-1">
            {activeThread.messages.length === 0
              ? weddingTitle
                ? `Pipo · ${weddingTitle}`
                : 'Pipo Wedding Copilot'
              : activeThread.title}
          </span>
        </div>

        <div className="flex items-center gap-0.5 shrink-0">
          <button
            type="button"
            onClick={handleCreateNewThread}
            data-tahoe-tooltip="New Conversation"
            aria-label="New Conversation"
            className="relative w-7 h-7 rounded-lg flex items-center justify-center text-slate-500 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-900/5 dark:hover:bg-white/8 transition-colors cursor-pointer"
          >
            <Plus className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={onClose}
            data-tahoe-tooltip="Close Pipo AI Drawer"
            aria-label="Close Pipo AI Drawer"
            data-testid="pipo-drawer-close"
            className="relative w-7 h-7 rounded-lg flex items-center justify-center text-slate-500 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-900/5 dark:hover:bg-white/8 transition-colors cursor-pointer"
          >
            <PanelRightClose className="w-4 h-4" />
          </button>
        </div>
      </div>

      {showThreadSearch && (
        <div className="px-3 py-2 border-b border-slate-200/70 dark:border-white/[0.08] shrink-0">
          <div className="h-8 px-2.5 rounded-xl bg-white/82 dark:bg-[#17181b] border border-slate-200/80 dark:border-white/[0.10] flex items-center gap-2">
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
                aria-label="Clear conversation filter"
                className="w-4 h-4 rounded-full bg-slate-200/80 dark:bg-white/15 flex items-center justify-center text-slate-600 dark:text-zinc-300 cursor-pointer"
              >
                <X className="w-2.5 h-2.5" />
              </button>
            )}
          </div>
        </div>
      )}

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
                  Pipo Wedding Copilot
                </h3>
                <p className="text-[12px] leading-relaxed text-slate-500 dark:text-zinc-400">
                  Ask for live RSVP &amp; Jain/Veg catering counts, pending households, unassigned arrivals &amp; rooms, or stage WhatsApp reminders with preview confirmation.
                </p>
              </div>

              <div className="space-y-1.5">
                <div className="text-[11.5px] font-medium text-slate-400 dark:text-zinc-500">
                  Suggested commands
                </div>
                {(isReadOnly
                  ? WEDDING_STARTER_PROMPTS.filter((p) => !/^Draft\b/i.test(p))
                  : WEDDING_STARTER_PROMPTS
                ).map((prompt) => (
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

                        {msg.isError && (
                          <div className="pt-1 flex flex-wrap gap-1.5">
                            {WEDDING_STARTER_PROMPTS.slice(0, 2).map((example) => (
                              <button
                                key={`${msg.id}_ex_${example}`}
                                type="button"
                                onClick={() => void dispatchTextCommand(example)}
                                className="px-2.5 py-1 rounded-xl bg-slate-900/5 dark:bg-[#1c1c22] hover:bg-slate-900/10 dark:hover:bg-[#23242d] text-[11px] font-medium text-slate-700 dark:text-zinc-200 transition-colors cursor-pointer text-left whitespace-normal break-words"
                              >
                                {example}
                              </button>
                            ))}
                          </div>
                        )}

                        {msg.requiresConfirmation && msg.stagedPayload && !msg.confirmed && (
                          <div className="pt-1 space-y-1.5">
                            {isReadOnly ? (
                              <WeddingReadOnlyGuard isReadOnly>
                                <span className="text-[11px] font-medium text-amber-700 dark:text-amber-300">
                                  View-only access: Ask a Super Admin for edit permissions to execute staged actions.
                                </span>
                              </WeddingReadOnlyGuard>
                            ) : (
                              <div className="flex flex-wrap items-center gap-2">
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
                                  <span>{confirmingMsgId === msg.id ? 'Confirming' : 'Confirm & Execute'}</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDismissStaged(msg.id)}
                                  disabled={confirmingMsgId === msg.id}
                                  className="h-8 px-3 rounded-xl bg-white/82 dark:bg-[#1c1c22] border border-slate-200/80 dark:border-white/[0.12] text-slate-700 dark:text-zinc-200 text-[11.5px] font-medium transition-colors cursor-pointer disabled:opacity-50"
                                >
                                  Dismiss
                                </button>
                              </div>
                            )}
                          </div>
                        )}

                        {msg.dismissed && (
                          <div className="text-[11px] font-medium text-slate-500 dark:text-zinc-400">
                            Staged action dismissed
                          </div>
                        )}

                        {msg.confirmed && (
                          <div className="text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
                            Confirmed and executed
                          </div>
                        )}

                        {msg.suggestedActions && msg.suggestedActions.length > 0 && (
                          <div className="flex flex-wrap gap-1.5 pt-0.5">
                            {msg.suggestedActions.map((act, actIdx) => {
                              const label = typeof act === 'string' ? act : act.label;
                              const prompt = typeof act === 'string' ? act : act.prompt || '';
                              const targetSubTab = typeof act === 'string' ? undefined : act.subTab;
                              return (
                                <button
                                  key={`${msg.id}_act_${actIdx}`}
                                  type="button"
                                  onClick={() => {
                                    if (targetSubTab && onNavigateSubTab && !prompt) {
                                      const normalizedSub =
                                        targetSubTab === 'portfolio'
                                          ? 'weddings'
                                          : targetSubTab === 'live_control'
                                          ? 'ceremonies'
                                          : targetSubTab === 'automate'
                                          ? 'automation'
                                          : String(targetSubTab);
                                      onNavigateSubTab(normalizedSub);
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

                        <div className="flex items-center gap-2 pt-0.5">
                          <button
                            type="button"
                            onClick={() => handleFeedback(msg.id, 'up')}
                            aria-label="Helpful response"
                            className={`p-1 rounded-md transition-colors cursor-pointer ${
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
                            aria-label="Needs improvement"
                            className={`p-1 rounded-md transition-colors cursor-pointer ${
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

          {isBusy && (
            <div className="flex items-center gap-2.5 px-3 py-2 rounded-2xl bg-white/75 dark:bg-[#17181b] border border-slate-200/70 dark:border-white/[0.08] text-xs text-slate-600 dark:text-zinc-300 shadow-2xs w-fit">
              <PipoAIIcon isRotated={isOpen} className="w-4 h-4 animate-pulse shrink-0" />
              <span className="font-medium tracking-tight animate-pulse">
                {PIPO_WORKING_VERBS[workingVerbIndex]}
              </span>
            </div>
          )}

          <div ref={feedEndRef} />
        </div>
      )}

      <div className="p-3 shrink-0 relative space-y-1.5">
        {showPresetsMenu && (
          <div className="absolute bottom-[calc(100%-4px)] left-3 right-3 rounded-2xl bg-white dark:bg-[#14161c]/95 border border-slate-200/80 dark:border-white/[0.12] shadow-xl p-1.5 z-20 space-y-0.5">
            <div className="px-2.5 py-1 text-[11px] font-semibold text-slate-400 dark:text-zinc-500">
              Quick Command Templates
            </div>
            {(isReadOnly
              ? WEDDING_QUICK_PRESETS.filter((p) => !/^Draft\b/i.test(p))
              : WEDDING_QUICK_PRESETS
            ).map((preset) => (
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
            placeholder="Ask Pipo about RSVPs, catering counts, arrivals, or drafts"
            className="w-full resize-none bg-transparent text-base md:text-[12.5px] leading-relaxed text-slate-900 dark:text-zinc-100 placeholder:text-slate-400 dark:placeholder:text-zinc-500 focus:outline-none"
          />

          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 min-w-0">
              <button
                type="button"
                onClick={() => setShowPresetsMenu((prev) => !prev)}
                aria-label="Quick command presets"
                data-tahoe-tooltip="Quick Command Presets"
                className="relative w-7 h-7 rounded-full flex items-center justify-center text-slate-500 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-900/6 dark:hover:bg-white/10 transition-colors cursor-pointer"
              >
                <Plus className="w-4 h-4" />
              </button>
              <span className="text-[11px] font-medium text-slate-500 dark:text-zinc-400">
                Pipo Wedding Copilot
              </span>
            </div>

            <button
              type="submit"
              disabled={isSubmitting || !inputText.trim()}
              data-tahoe-tooltip="Send command"
              aria-label="Send command to Pipo AI"
              className="relative w-7 h-7 rounded-full bg-[#0f766e] hover:bg-[#0d655e] dark:bg-teal-600 dark:hover:bg-teal-500 disabled:opacity-40 text-white flex items-center justify-center transition-colors cursor-pointer"
            >
              {isSubmitting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <ArrowRight className="w-3.5 h-3.5" />}
            </button>
          </div>
        </form>

        <p className="px-1 text-[10.5px] leading-snug text-slate-400 dark:text-zinc-500">
          {isReadOnly
            ? 'Read-only access: Pipo can answer operational queries without making edits.'
            : 'Staged broadcasts or updates always preview before sending.'}
        </p>
            </div>
            </div>
          </motion.aside>
        )}
      </AnimatePresence>
    </MotionConfig>
  );
};
