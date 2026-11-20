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
  Sparkles,
  Clock,
  X
} from 'lucide-react';
import { apiClient } from '@/lib/api';
import { usePipoVoiceRecorder } from './usePipoVoiceRecorder';
import styles from '../layout/TahoeShell.module.css';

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
  createdAt: string;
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
  onActionComplete?: () => void;
  isDarkMode?: boolean;
}

const STARTER_PROMPTS = [
  'Book appointment tomorrow 4 PM',
  'Tag latest lead as VIP',
  'Summarize open follow-ups'
];

const SALON_STARTER_PROMPTS = [
  'Hold haircut slot tomorrow 4 PM',
  'Add salon client Priya +91 9876543210',
  'Mark appointment completed for Vikram',
  'Send WhatsApp booking reminder to Kavita'
];

const QUICK_PRESETS = [
  'Schedule site visit for tomorrow 11 AM',
  'Move lead to Qualified stage',
  'Draft WhatsApp follow-up reminder'
];

const SALON_QUICK_PRESETS = [
  'Hold keratin slot with Meera tomorrow 3 PM',
  'Add VIP client Ananya +91 9820111223',
  'Add styling note for hair color 7.1 + 20 Vol',
  'Send WhatsApp appointment reminder'
];

const STORAGE_KEY = 'tharo_pipo_threads';

const INITIAL_THREAD: PipoThread = {
  id: 'thread_default',
  title: 'New Conversation',
  messages: [],
  updatedAt: ''
};

export const PipoAIDrawer: React.FC<PipoAIDrawerProps> = ({
  isOpen,
  onClose,
  onOpen,
  tenantId,
  vertical,
  onActionComplete,
  isDarkMode = false
}) => {
  const [threads, setThreads] = useState<PipoThread[]>([INITIAL_THREAD]);
  const [activeThreadId, setActiveThreadId] = useState<string>(INITIAL_THREAD.id);
  const [inputText, setInputText] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const [showThreadSearch, setShowThreadSearch] = useState(false);
  const [threadSearchQuery, setThreadSearchQuery] = useState('');
  const [showPresetsMenu, setShowPresetsMenu] = useState(false);
  const [undoingMsgId, setUndoingMsgId] = useState<string | null>(null);

  const feedEndRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const seqRef = useRef(0);

  const nextMsgId = (prefix: string) => {
    seqRef.current += 1;
    return `${prefix}_${seqRef.current}`;
  };

  // Hydrate conversation threads post-mount (zero SSR mismatch)
  useEffect(() => {
    queueMicrotask(() => {
      try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw) as PipoThread[];
          if (Array.isArray(parsed) && parsed.length > 0) {
            setThreads(parsed);
            setActiveThreadId(parsed[0].id);
          }
        }
      } catch {}
    });
  }, []);

  const persistThreads = (nextThreads: PipoThread[]) => {
    setThreads(nextThreads);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(nextThreads.slice(0, 20)));
    } catch {}
  };

  const activeThread =
    threads.find((t) => t.id === activeThreadId) || threads[0] || INITIAL_THREAD;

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
        localStorage.setItem(STORAGE_KEY, JSON.stringify(next.slice(0, 20)));
      } catch {}
      return next;
    });
  };

  const handleAudioComplete = async (audioBlob: Blob) => {
    const userMsg: PipoMessage = {
      id: nextMsgId('usr'),
      role: 'user',
      text: 'Voice command recorded',
      isVoice: true,
      createdAt: new Date().toISOString()
    };

    try {
      const formData = new FormData();
      formData.append('audio', audioBlob, 'command.webm');
      if (vertical) formData.append('vertical', vertical);

      const response = await fetch('/api/pipo/command', {
        method: 'POST',
        headers: {
          ...(tenantId ? { 'x-tenant-id': tenantId } : {}),
          ...(vertical ? { 'x-vertical': vertical } : {})
        },
        body: formData
      });
      const data = await response.json();

      if (data.success) {
        const transcriptText = data.transcript || userMsg.text;
        appendMessagesToThread(
          { ...userMsg, text: transcriptText },
          {
            id: nextMsgId('ast'),
            role: 'assistant',
            text: data.summary || 'Action completed.',
            action: data.action,
            affectedModel: data.affectedModel,
            latencyMs: data.latencyMs,
            undoToken: data.undoToken,
            createdAt: new Date().toISOString()
          }
        );
        window.dispatchEvent(new CustomEvent('salon-data-updated'));
        onActionComplete?.();
      } else {
        appendMessagesToThread(userMsg, {
          id: nextMsgId('err'),
          role: 'assistant',
          text: data.message || 'Could not process voice command. Try rephrasing clearly.',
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
    error: recorderError,
    toggleRecording
  } = usePipoVoiceRecorder({
    onRecordingComplete: handleAudioComplete,
    keyboardShortcut: 'v'
  });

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

    try {
      const response = await fetch('/api/pipo/command', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(tenantId ? { 'x-tenant-id': tenantId } : {}),
          ...(vertical ? { 'x-vertical': vertical } : {})
        },
        body: JSON.stringify({ transcript: trimmed, ...(vertical ? { vertical } : {}) })
      });
      const data = await response.json();

      if (data.success) {
        appendMessagesToThread(userMsg, {
          id: nextMsgId('ast'),
          role: 'assistant',
          text: data.summary || 'Action completed successfully.',
          action: data.action,
          affectedModel: data.affectedModel,
          latencyMs: data.latencyMs,
          undoToken: data.undoToken,
          createdAt: new Date().toISOString()
        });
        window.dispatchEvent(new CustomEvent('salon-data-updated'));
        onActionComplete?.();
      } else {
        appendMessagesToThread(userMsg, {
          id: nextMsgId('err'),
          role: 'assistant',
          text: data.message || 'Pipo could not match an action for that instruction.',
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

  const handleUndoMessage = async (msg: PipoMessage) => {
    if (!msg.undoToken || undoingMsgId) return;
    setUndoingMsgId(msg.id);
    try {
      const res = await apiClient('/api/pipo/undo', {
        method: 'POST',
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
        window.dispatchEvent(new CustomEvent('salon-data-updated'));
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

  const handleCreateNewThread = () => {
    const fresh: PipoThread = {
      id: nextMsgId('thread'),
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
      data-open={isOpen ? 'true' : 'false'}
      className={`fixed top-[46px] right-0 bottom-0 lg:static flex flex-col shrink-0 h-[calc(100dvh-46px)] lg:h-full select-none z-40 lg:z-20 transition-[width] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] ${
        isOpen
          ? 'w-full sm:w-[348px] xl:w-[368px] opacity-100 pointer-events-auto'
          : 'w-0 opacity-0 border-l-0 overflow-hidden pointer-events-none'
      } ${isDarkMode ? styles.pipoDrawerDark : styles.pipoDrawerLight}`}
    >
      {/* Antigravity-Style Drawer Header */}
      <div className="h-11 px-2.5 flex items-center justify-between gap-2 border-b border-slate-200/70 dark:border-white/8 shrink-0">
        <div className="flex items-center gap-1 min-w-0">
          <button
            type="button"
            onClick={() => setShowHistory((prev) => !prev)}
            title="Conversation History"
            aria-label="Toggle Conversation History"
            aria-expanded={showHistory}
            className={`w-7 h-7 rounded-lg flex items-center justify-center transition-colors cursor-pointer shrink-0 ${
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
            title="Search Messages"
            aria-label="Search Conversation"
            aria-expanded={showThreadSearch}
            className={`w-7 h-7 rounded-lg flex items-center justify-center transition-colors cursor-pointer shrink-0 ${
              showThreadSearch
                ? 'bg-slate-900/8 dark:bg-white/12 text-slate-950 dark:text-white'
                : 'text-slate-500 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-900/5 dark:hover:bg-white/8'
            }`}
          >
            <Search className="w-4 h-4" />
          </button>

          <span className="ml-1 text-[13px] font-semibold text-slate-900 dark:text-zinc-100 truncate">
            {activeThread.messages.length === 0 ? 'Pipo Assistant' : activeThread.title}
          </span>
        </div>

        <div className="flex items-center gap-0.5 shrink-0">
          <button
            type="button"
            onClick={handleCreateNewThread}
            title="New Conversation"
            aria-label="New Conversation"
            className="w-7 h-7 rounded-lg flex items-center justify-center text-slate-500 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-900/5 dark:hover:bg-white/8 transition-colors cursor-pointer"
          >
            <Plus className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={onClose}
            title="Close Pipo AI Drawer"
            aria-label="Close Pipo AI Drawer"
            data-testid="pipo-drawer-close"
            className="w-7 h-7 rounded-lg flex items-center justify-center text-slate-500 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-900/5 dark:hover:bg-white/8 transition-colors cursor-pointer"
          >
            <PanelRightClose className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Inline Search Strip */}
      {showThreadSearch && (
        <div className="px-3 py-2 border-b border-slate-200/70 dark:border-white/8 flex items-center gap-2 shrink-0">
          <Search className="w-3.5 h-3.5 text-slate-400 dark:text-zinc-500 shrink-0" />
          <input
            type="text"
            value={threadSearchQuery}
            onChange={(e) => setThreadSearchQuery(e.target.value)}
            placeholder="Filter conversation..."
            className="flex-1 bg-transparent text-xs text-slate-900 dark:text-zinc-100 placeholder:text-slate-400 focus:outline-none"
          />
          {threadSearchQuery && (
            <button
              type="button"
              onClick={() => setThreadSearchQuery('')}
              className="text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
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
                  <div className="text-[12.5px] truncate">{t.title}</div>
                  <div className="text-[11px] text-slate-400 dark:text-zinc-500 mt-0.5">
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
                <div className="w-8 h-8 rounded-xl bg-emerald-500/12 text-[#008069] dark:text-emerald-400 flex items-center justify-center">
                  <Sparkles className="w-4 h-4" />
                </div>
                <h3 className="text-[14px] font-semibold text-slate-900 dark:text-zinc-100">
                  Pipo Voice & Action Copilot
                </h3>
                <p className="text-[12px] leading-relaxed text-slate-500 dark:text-zinc-400">
                  Issue natural instructions by text or voice (Alt+V) to update leads, schedule bookings, or tag records. Automated AI actions include an instant Undo option.
                </p>
              </div>

              <div className="space-y-1.5">
                <div className="text-[11.5px] font-medium text-slate-400 dark:text-zinc-500">
                  Suggested commands
                </div>
                {(vertical === 'salon' ? SALON_STARTER_PROMPTS : STARTER_PROMPTS).map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    onClick={() => void dispatchTextCommand(prompt)}
                    className="w-full text-left px-3 py-2 rounded-xl bg-slate-900/4 dark:bg-white/5 hover:bg-slate-900/8 dark:hover:bg-white/9 text-[12px] text-slate-700 dark:text-zinc-200 transition-colors cursor-pointer flex items-center justify-between gap-2"
                  >
                    <span className="truncate">{prompt}</span>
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
                        <p className="text-[12.5px] leading-relaxed text-slate-800 dark:text-zinc-200 break-words">
                          {msg.text}
                        </p>

                        {(msg.action || msg.latencyMs) && (
                          <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-400 dark:text-zinc-500">
                            {msg.affectedModel && <span>{msg.affectedModel}</span>}
                            {msg.latencyMs ? <span>· {msg.latencyMs}ms</span> : null}
                            {msg.isUndone && (
                              <span className="text-amber-600 dark:text-amber-400 font-medium">
                                · Action reverted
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
                              <span>{undoingMsgId === msg.id ? 'Undoing...' : 'Undo'}</span>
                            </button>
                          )}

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

          {(isSubmitting || isProcessing) && (
            <div className="flex items-center gap-2 px-2 text-xs text-slate-500 dark:text-zinc-400">
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              <span>Running command...</span>
            </div>
          )}

          {recorderError && (
            <div className="px-3 py-2 rounded-xl bg-rose-500/10 text-rose-600 dark:text-rose-400 text-[11.5px]">
              {recorderError}
            </div>
          )}

          <div ref={feedEndRef} />
        </div>
      )}

      {/* Bottom Pinned Antigravity-Style Composer */}
      <div className="p-3 shrink-0 relative">
        {showPresetsMenu && (
          <div className="absolute bottom-[calc(100%-4px)] left-3 right-3 rounded-2xl bg-white dark:bg-[#1c1c21] border border-slate-200/80 dark:border-white/12 shadow-xl p-1.5 z-20 space-y-0.5">
            <div className="px-2.5 py-1 text-[11px] font-semibold text-slate-400 dark:text-zinc-500">
              Quick Command Templates
            </div>
            {(vertical === 'salon' ? SALON_QUICK_PRESETS : QUICK_PRESETS).map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => {
                  setInputText(preset);
                  setShowPresetsMenu(false);
                  textareaRef.current?.focus();
                }}
                className="w-full text-left px-2.5 py-1.5 rounded-xl text-xs text-slate-700 dark:text-zinc-200 hover:bg-slate-900/5 dark:hover:bg-white/8 transition-colors cursor-pointer"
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
          className="rounded-2xl bg-slate-100/90 dark:bg-[#19191f] border border-slate-200/80 dark:border-white/10 p-2.5 flex flex-col gap-2"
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
            placeholder="Ask anything, or command Pipo AI... (Alt+V)"
            className="w-full resize-none bg-transparent text-[12.5px] leading-relaxed text-slate-900 dark:text-zinc-100 placeholder:text-slate-400 dark:placeholder:text-zinc-500 focus:outline-none"
          />

          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 min-w-0">
              <button
                type="button"
                onClick={() => setShowPresetsMenu((prev) => !prev)}
                aria-label="Quick command presets"
                title="Quick Command Presets"
                className="w-7 h-7 rounded-full flex items-center justify-center text-slate-500 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-900/6 dark:hover:bg-white/10 transition-colors cursor-pointer"
              >
                <Plus className="w-4 h-4" />
              </button>
              <span className="text-[11.5px] font-medium text-slate-500 dark:text-zinc-400 truncate">
                Pipo Copilot
              </span>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={toggleRecording}
                aria-label={isRecording ? 'Stop voice recording' : 'Start voice command (Alt+V)'}
                title={isRecording ? 'Stop recording' : 'Voice command (Alt+V)'}
                className={`relative w-7 h-7 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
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
                aria-label="Send command to Pipo AI"
                className="w-7 h-7 rounded-full bg-blue-600 hover:bg-blue-700 disabled:opacity-40 text-white flex items-center justify-center transition-colors cursor-pointer"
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
      </div>
    </aside>
  );
};
