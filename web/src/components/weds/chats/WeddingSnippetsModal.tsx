'use client';

import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion, MotionConfig } from 'framer-motion';
import { Plus, Slash, Trash2, X } from 'lucide-react';
import styles from '@/components/chats/ChatsView.module.css';

export interface WeddingCustomSnippetItem {
  _id: string;
  title: string;
  shortcut: string;
  body: string;
  category?: string;
}

interface WeddingSnippetsModalProps {
  open: boolean;
  snippets: WeddingCustomSnippetItem[];
  isDarkMode?: boolean;
  isReadOnly?: boolean;
  onClose: () => void;
  onCreate: (payload: { title: string; shortcut: string; body: string }) => Promise<void>;
  onDelete: (snippetId: string) => Promise<void>;
}

export function WeddingSnippetsModal({
  open,
  snippets,
  isDarkMode = false,
  isReadOnly = false,
  onClose,
  onCreate,
  onDelete,
}: WeddingSnippetsModalProps) {
  const [title, setTitle] = useState('');
  const [shortcut, setShortcut] = useState('');
  const [body, setBody] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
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

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isReadOnly || saving) return;
    if (!title.trim() || !shortcut.trim() || !body.trim()) {
      setError('Title, shortcut keyword, and message text are required.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await onCreate({ title: title.trim(), shortcut: shortcut.trim(), body: body.trim() });
      setTitle('');
      setShortcut('');
      setBody('');
    } catch (err: any) {
      setError(err?.message || 'Could not save snippet');
    } finally {
      setSaving(false);
    }
  };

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
            aria-label="Manage quick reply snippets"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 10 }}
              transition={{ type: 'spring', stiffness: 420, damping: 32, mass: 0.8 }}
              onClick={(e) => e.stopPropagation()}
              className={`w-full max-w-lg rounded-[24px] overflow-hidden flex flex-col max-h-[84vh] ${
                isDarkMode ? styles.modalGlassDark : styles.modalGlassLight
              }`}
            >
              <div className="px-4 py-3 border-b border-slate-200/70 dark:border-white/[0.08] flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <span className="w-7 h-7 rounded-xl bg-[#008069] text-white flex items-center justify-center shadow-2xs">
                    <Slash className="w-3.5 h-3.5" />
                  </span>
                  <div>
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                      Quick Reply Snippets
                    </h3>
                    <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                      Type <span className="font-semibold">/shortcut</span> inside any chat composer
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close snippets modal"
                  className={`w-7 h-7 rounded-full inline-flex items-center justify-center text-slate-500 dark:text-zinc-300 cursor-pointer ${
                    isDarkMode ? styles.specularPillDark : styles.specularPillLight
                  }`}
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>

              <form
                onSubmit={handleSubmit}
                className="p-3.5 space-y-2.5 border-b border-slate-200/70 dark:border-white/[0.06]"
              >
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <input
                    type="text"
                    disabled={isReadOnly}
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="Title (e.g. Airport Cab Info)"
                    maxLength={80}
                    className="h-9 rounded-xl bg-white/85 dark:bg-white/[0.06] border border-slate-200/85 dark:border-white/12 px-3 text-base md:text-xs text-slate-900 dark:text-white outline-none focus:outline-none focus-visible:outline-none"
                  />
                  <div className="h-9 rounded-xl bg-white/85 dark:bg-white/[0.06] border border-slate-200/85 dark:border-white/12 px-3 flex items-center gap-1">
                    <span className="text-xs font-semibold text-teal-700 dark:text-teal-300">/</span>
                    <input
                      type="text"
                      disabled={isReadOnly}
                      value={shortcut}
                      onChange={(e) =>
                        setShortcut(e.target.value.replace(/[^a-zA-Z0-9_-]/g, '').toLowerCase())
                      }
                      placeholder="shortcut"
                      maxLength={32}
                      className="flex-1 min-w-0 bg-transparent text-base md:text-xs text-slate-900 dark:text-white outline-none focus:outline-none focus-visible:outline-none"
                    />
                  </div>
                </div>
                <textarea
                  rows={2}
                  disabled={isReadOnly}
                  value={body}
                  onChange={(e) => setBody(e.target.value)}
                  placeholder="Message body (supports {{salutation}}, {{household_name}}, {{portal_link}})"
                  maxLength={2000}
                  className="w-full rounded-xl bg-white/85 dark:bg-white/[0.06] border border-slate-200/85 dark:border-white/12 p-2.5 text-base md:text-xs text-slate-900 dark:text-white outline-none focus:outline-none focus-visible:outline-none resize-none"
                />
                {error && (
                  <p className="text-[11px] font-medium text-rose-600 dark:text-rose-400">{error}</p>
                )}
                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={isReadOnly || saving}
                    data-wedding-mutating="true"
                    className="h-8 px-3 rounded-xl bg-[#008069] hover:bg-[#006b57] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-45 transition"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>{saving ? 'Saving' : 'Save Snippet'}</span>
                  </button>
                </div>
              </form>

              <div className="flex-1 min-h-0 overflow-y-auto p-2.5 space-y-1.5 scrollbar-none">
                {snippets.length === 0 ? (
                  <p className="p-6 text-center text-xs text-slate-500 dark:text-zinc-400">
                    No custom agency snippets saved yet. Built-in /invite, /venue, and /pickup remain available.
                  </p>
                ) : (
                  snippets.map((s) => (
                    <div
                      key={s._id}
                      className="rounded-2xl border border-slate-200/75 dark:border-white/10 bg-white/75 dark:bg-white/[0.04] px-3 py-2 flex items-start justify-between gap-2"
                    >
                      <div className="min-w-0 flex-1 space-y-0.5">
                        <div className="flex items-center gap-1.5">
                          <span className="px-1.5 py-0.5 rounded-md bg-[#008069]/12 text-[#008069] dark:text-emerald-300 text-[10.5px] font-semibold">
                            /{s.shortcut}
                          </span>
                          <span className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                            {s.title}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-600 dark:text-zinc-300 whitespace-pre-wrap break-words">
                          {s.body}
                        </p>
                      </div>
                      <button
                        type="button"
                        disabled={isReadOnly}
                        data-wedding-mutating="true"
                        onClick={() => void onDelete(s._id)}
                        aria-label={`Delete snippet /${s.shortcut}`}
                        className="w-7 h-7 rounded-lg hover:bg-rose-500/12 text-slate-400 hover:text-rose-600 inline-flex items-center justify-center cursor-pointer disabled:opacity-40 shrink-0 transition"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))
                )}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </MotionConfig>
  );
}
