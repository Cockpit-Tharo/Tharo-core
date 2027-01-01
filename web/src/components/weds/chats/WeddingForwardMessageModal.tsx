'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion, MotionConfig } from 'framer-motion';
import { Forward, Search, Send, X } from 'lucide-react';
import styles from '@/components/chats/ChatsView.module.css';
import type { WeddingChatThread } from './useWeddingChats';

interface WeddingForwardMessageModalProps {
  open: boolean;
  sourceText: string;
  threads: WeddingChatThread[];
  sourceThreadKey?: string;
  isDarkMode?: boolean;
  isReadOnly?: boolean;
  onClose: () => void;
  onForward: (target: WeddingChatThread, text: string) => Promise<void>;
}

export function WeddingForwardMessageModal({
  open,
  sourceText,
  threads,
  sourceThreadKey,
  isDarkMode = false,
  isReadOnly = false,
  onClose,
  onForward,
}: WeddingForwardMessageModalProps) {
  const [query, setQuery] = useState('');
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setQuery('');
    setError(null);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const candidates = useMemo(() => {
    const q = query.trim().toLowerCase();
    return threads
      .filter((t) => t.key !== sourceThreadKey && Boolean(t.phone))
      .filter((t) => {
        if (!q) return true;
        return (
          t.title.toLowerCase().includes(q) ||
          t.phone.toLowerCase().includes(q) ||
          t.inviteCode.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        if (a.is24hOpen !== b.is24hOpen) return a.is24hOpen ? -1 : 1;
        return a.title.localeCompare(b.title);
      });
  }, [threads, sourceThreadKey, query]);

  return (
    <MotionConfig reducedMotion="user">
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            className="fixed inset-0 z-[275] flex items-center justify-center p-4 bg-black/[0.14] dark:bg-black/[0.36] backdrop-blur-xs"
            onClick={onClose}
            role="dialog"
            aria-modal="true"
            aria-label="Forward message to wedding family"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 10 }}
              transition={{ type: 'spring', stiffness: 420, damping: 32, mass: 0.8 }}
              onClick={(e) => e.stopPropagation()}
              className={`w-full max-w-md rounded-[24px] overflow-hidden flex flex-col max-h-[82vh] ${
                isDarkMode ? styles.modalGlassDark : styles.modalGlassLight
              }`}
            >
              <div className="px-4 py-3 border-b border-slate-200/70 dark:border-white/[0.08] flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <span className="w-7 h-7 rounded-xl bg-[#008069] text-white flex items-center justify-center shadow-2xs">
                    <Forward className="w-3.5 h-3.5" />
                  </span>
                  <div>
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                      Forward Message
                    </h3>
                    <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                      Free-text forward requires an open 24h WhatsApp window
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close forward dialog"
                  className={`w-7 h-7 rounded-full inline-flex items-center justify-center text-slate-500 dark:text-zinc-300 cursor-pointer ${
                    isDarkMode ? styles.specularPillDark : styles.specularPillLight
                  }`}
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="p-3.5 space-y-2.5 border-b border-slate-200/70 dark:border-white/[0.06]">
                <div className="rounded-xl bg-black/[0.04] dark:bg-white/[0.05] px-3 py-2 text-xs text-slate-700 dark:text-zinc-200 line-clamp-3">
                  {sourceText}
                </div>

                <div className="salon-tahoe-search-well h-9 rounded-xl px-2.5 flex items-center gap-2">
                  <Search className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  <input
                    type="text"
                    autoFocus
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Search destination family or phone"
                    className="flex-1 min-w-0 bg-transparent text-base md:text-xs text-slate-900 dark:text-white outline-none focus:outline-none focus-visible:outline-none"
                  />
                </div>
                {error && (
                  <p className="text-[11px] font-medium text-rose-600 dark:text-rose-400">{error}</p>
                )}
              </div>

              <div className="flex-1 min-h-0 overflow-y-auto p-2 space-y-1 scrollbar-none">
                {candidates.length === 0 ? (
                  <p className="p-6 text-center text-xs text-slate-500 dark:text-zinc-400">
                    No matching families found.
                  </p>
                ) : (
                  candidates.map((t) => {
                    const disabled = isReadOnly || !t.is24hOpen || Boolean(busyKey);
                    return (
                      <div
                        key={t.key}
                        className="px-3 py-2 rounded-2xl hover:bg-black/[0.04] dark:hover:bg-white/[0.06] flex items-center justify-between gap-2 transition"
                      >
                        <div className="min-w-0 flex-1">
                          <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                            {t.title}
                          </p>
                          <div className="flex items-center gap-1.5 mt-0.5 text-[10.5px]">
                            <span className="text-slate-500 dark:text-zinc-400 tabular-nums">{t.phone}</span>
                            {t.is24hOpen ? (
                              <span className="px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 font-semibold">
                                24h Open
                              </span>
                            ) : (
                              <span className="px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-800 dark:text-amber-300 font-semibold">
                                Window Closed · Use Template
                              </span>
                            )}
                          </div>
                        </div>
                        <button
                          type="button"
                          disabled={disabled}
                          data-wedding-mutating="true"
                          onClick={async () => {
                            if (disabled) return;
                            setBusyKey(t.key);
                            setError(null);
                            try {
                              await onForward(t, sourceText);
                              onClose();
                            } catch (err: any) {
                              setError(err?.message || 'Could not forward message');
                            } finally {
                              setBusyKey(null);
                            }
                          }}
                          className="h-8 px-3 rounded-xl bg-[#008069] hover:bg-[#006b57] text-white text-xs font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed shrink-0 transition"
                        >
                          <Send className="w-3 h-3" />
                          <span>{busyKey === t.key ? 'Sending' : 'Forward'}</span>
                        </button>
                      </div>
                    );
                  })
                )}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </MotionConfig>
  );
}
