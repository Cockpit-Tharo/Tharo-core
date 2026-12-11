'use client';

import React, { useState } from 'react';
import { Mic, Square, Loader2, Sparkles, Send, Volume2 } from 'lucide-react';
import { usePipoVoiceRecorder } from './usePipoVoiceRecorder';
import { PipoActionToast, PipoToastData } from './PipoActionToast';
import { getAuthToken } from '@/lib/api';

interface PipoFloatingMicProps {
  tenantId?: string;
  onActionComplete?: () => void;
  isMobileChat?: boolean;
}

export const PipoFloatingMic: React.FC<PipoFloatingMicProps> = ({
  tenantId,
  onActionComplete,
  isMobileChat = false,
}) => {
  const [activeToast, setActiveToast] = useState<PipoToastData | null>(null);
  const [showTextInput, setShowTextInput] = useState(false);
  const [textCommand, setTextCommand] = useState('');
  const [isTextSubmitting, setIsTextSubmitting] = useState(false);

  const handleAudioComplete = async (audioBlob: Blob) => {
    try {
      const token = await getAuthToken();
      const formData = new FormData();
      formData.append('audio', audioBlob, 'command.webm');

      const response = await fetch('/api/pipo/command', {
        method: 'POST',
        credentials: 'include',
        headers: {
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
          ...(tenantId ? { 'x-tenant-id': tenantId } : {}),
        },
        body: formData,
      });

      const data = await response.json();

      if (data.success) {
        setActiveToast({
          id: String(Date.now()),
          action: data.action,
          summary: data.summary,
          undoToken: data.undoToken,
          affectedModel: data.affectedModel,
          latencyMs: data.latencyMs,
        });

        if (onActionComplete) onActionComplete();
      }
    } catch (err) {
      console.error('Failed to dispatch voice command to Pipo:', err);
    }
  };

  const {
    isRecording,
    isProcessing,
    audioLevel,
    startRecording,
    stopRecording,
    toggleRecording,
  } = usePipoVoiceRecorder({
    onRecordingComplete: handleAudioComplete,
    keyboardShortcut: 'v',
  });

  const handleTextSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!textCommand.trim() || isTextSubmitting) return;

    setIsTextSubmitting(true);
    try {
      const token = await getAuthToken();
      const response = await fetch('/api/pipo/command', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
          ...(tenantId ? { 'x-tenant-id': tenantId } : {}),
        },
        body: JSON.stringify({ transcript: textCommand }),
      });

      const data = await response.json();

      if (data.success) {
        setActiveToast({
          id: String(Date.now()),
          action: data.action,
          summary: data.summary,
          undoToken: data.undoToken,
          affectedModel: data.affectedModel,
          latencyMs: data.latencyMs,
        });
        setTextCommand('');
        setShowTextInput(false);
        if (onActionComplete) onActionComplete();
      }
    } catch (err) {
      console.error('Failed to execute text command:', err);
    } finally {
      setIsTextSubmitting(false);
    }
  };

  return (
    <>
      {/* ── 1. FLOATING PIPO VOICE COPILOT DOCK ─────────────────────────────── */}
      <div className={`fixed bottom-20 right-4 sm:bottom-22 sm:right-6 xl:bottom-6 xl:right-6 z-40 items-center gap-2 select-none ${
        isMobileChat ? 'hidden xl:flex' : 'flex'
      }`}>
        {/* Optional Fast Typing Box for quiet environments */}
        {showTextInput && (
          <form
            onSubmit={handleTextSubmit}
            className="flex items-center gap-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xl px-3 py-1.5 animate-in fade-in slide-in-from-right-3 duration-200 max-w-[calc(100vw-80px)] w-72 sm:w-80"
          >
            <input
              type="text"
              value={textCommand}
              onChange={(e) => setTextCommand(e.target.value)}
              placeholder='e.g., "Book Mrs. Gupta tomorrow 4 PM"'
              className="w-full bg-transparent text-xs text-slate-800 dark:text-slate-100 placeholder-slate-400 focus:outline-none"
              autoFocus
            />
            <button
              type="submit"
              disabled={isTextSubmitting || !textCommand.trim()}
              aria-label="Send command"
              className="p-1.5 rounded-xl bg-[#008069] text-white hover:bg-[#00725c] transition disabled:opacity-40 cursor-pointer"
            >
              {isTextSubmitting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
            </button>
          </form>
        )}

        {/* Floating Voice Mic Capsule */}
        <div className="relative flex items-center justify-center">
          {/* Audio Wave Sound Pulsation Rings */}
          {isRecording && (
            <>
              <span
                className="absolute w-full h-full rounded-full bg-emerald-500/30 animate-ping pointer-events-none"
                style={{ transform: `scale(${1 + audioLevel * 0.8})` }}
              />
              <span
                className="absolute -inset-2 rounded-full bg-emerald-500/20 animate-pulse pointer-events-none"
              />
            </>
          )}

          <button
            type="button"
            onClick={toggleRecording}
            onContextMenu={(e) => {
              e.preventDefault();
              setShowTextInput(!showTextInput);
            }}
            className={`relative flex items-center justify-center w-12 h-12 rounded-2xl shadow-2xl transition-all duration-200 cursor-pointer group ${
              isRecording
                ? 'bg-red-500 text-white scale-110 shadow-red-500/40'
                : isProcessing
                ? 'bg-amber-500 text-white animate-pulse'
                : 'bg-gradient-to-br from-[#008069] to-[#005c4b] text-white hover:scale-105 hover:shadow-[#008069]/30 active:scale-95'
            }`}
            title="Pipo AI: Tap or press Alt+V to speak. Right-click to type."
          >
            {isProcessing ? (
              <Loader2 className="w-5 h-5 animate-spin" />
            ) : isRecording ? (
              <Square className="w-4 h-4 fill-current" />
            ) : (
              <Mic className="w-5 h-5" />
            )}

            {/* Micro Badge for Voice AI */}
            {!isRecording && !isProcessing && (
              <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-amber-400 text-amber-950 font-bold text-[8px] flex items-center justify-center ring-2 ring-white dark:ring-slate-900 shadow-2xs">
                <Sparkles className="w-2.5 h-2.5 text-amber-950" />
              </span>
            )}

            {/* Hover Tooltip */}
            <div className="opacity-0 group-hover:opacity-100 pointer-events-none absolute bottom-[calc(100%+8px)] right-0 bg-[#111b21] dark:bg-slate-800 text-white text-[11px] py-1.5 px-3 rounded-xl whitespace-nowrap shadow-xl border border-white/10 transition duration-150 flex items-center gap-1.5">
              <Sparkles className="w-3 h-3 text-amber-400" />
              <span className="font-semibold">Pipo AI Copilot</span>
              <kbd className="text-[9px] bg-white/20 px-1 py-0.2 rounded font-mono">Alt+V</kbd>
            </div>
          </button>
        </div>
      </div>

      {/* ── 2. NON-INTRUSIVE SILENT UNDOABLE TOAST ───────────────────────────── */}
      <PipoActionToast
        toast={activeToast}
        onDismiss={() => setActiveToast(null)}
        onUndoSuccess={() => {
          if (onActionComplete) onActionComplete();
        }}
      />
    </>
  );
};
