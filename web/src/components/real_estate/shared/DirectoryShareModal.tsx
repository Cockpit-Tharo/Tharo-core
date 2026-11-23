'use client';

import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, MotionConfig, motion } from 'framer-motion';
import { Check, Copy, ExternalLink, RefreshCw, Share2, X } from 'lucide-react';
import { apiClient } from '@/lib/api';
import { DirectorySharePolicy, RealEstateDirectory } from '@/types/realEstate';

interface DirectoryShareModalProps {
  open: boolean;
  directory: RealEstateDirectory | null;
  onClose: () => void;
  onUpdated: (directory: RealEstateDirectory) => void;
}

const INPUT_CLASS =
  'w-full px-3 py-2 rounded-xl border border-slate-200/90 dark:border-white/12 bg-slate-50/90 dark:bg-[#1C1C22] text-xs text-slate-900 dark:text-zinc-100 placeholder:text-slate-400 dark:placeholder:text-zinc-500 focus:outline-none focus:border-slate-400 dark:focus:border-white/30 transition-colors';

export const DirectoryShareModal: React.FC<DirectoryShareModalProps> = ({
  open,
  directory,
  onClose,
  onUpdated
}) => {
  const [isDark, setIsDark] = useState(false);
  const [saving, setSaving] = useState(false);
  const [copied, setCopied] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [draft, setDraft] = useState<DirectorySharePolicy | null>(null);
  const [expiryDateInput, setExpiryDateInput] = useState('');

  useEffect(() => {
    if (!open || !directory) return;
    let active = true;
    void Promise.resolve().then(() => {
      if (!active) return;
      setIsDark(
        Boolean(
          typeof document !== 'undefined' &&
            (document.querySelector('#tharo-bento-viewport.dark') ||
              document.documentElement.classList.contains('dark') ||
              document.body.querySelector('.dark'))
        )
      );
      setErrorMsg('');
      setDraft({ ...directory.sharePolicy });
      setExpiryDateInput(
        directory.sharePolicy.expiresAt
          ? new Date(directory.sharePolicy.expiresAt).toISOString().slice(0, 10)
          : ''
      );
    });
    return () => {
      active = false;
    };
  }, [open, directory]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (typeof document === 'undefined' || !directory || !draft) return null;

  const publicUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}/p/folder/${encodeURIComponent(draft.shareSlug || directory.slug)}`
      : `/p/folder/${encodeURIComponent(draft.shareSlug || directory.slug)}`;

  const handleCopy = () => {
    navigator.clipboard.writeText(publicUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleWhatsAppShare = () => {
    const title = draft.customTitle?.trim() || directory.name;
    const message = `${title}\nBrowse available properties and book a visit:\n${publicUrl}`;
    window.open(`https://wa.me/?text=${encodeURIComponent(message)}`, '_blank', 'noopener,noreferrer');
  };

  const handleSave = async (extraPatch?: Partial<DirectorySharePolicy> & { regenerateSlug?: boolean; revoke?: boolean }) => {
    try {
      setSaving(true);
      setErrorMsg('');
      const payloadPolicy = {
        ...draft,
        ...extraPatch,
        expiresAt: expiryDateInput ? new Date(`${expiryDateInput}T23:59:59`).toISOString() : null
      };
      const res = await apiClient<{ success: boolean; directory: RealEstateDirectory }>(
        `/api/real-estate/directories/${directory._id}`,
        {
          method: 'PATCH',
          body: JSON.stringify({ sharePolicy: payloadPolicy })
        }
      );
      if (res?.directory) {
        setDraft({ ...res.directory.sharePolicy });
        onUpdated(res.directory);
        if (!extraPatch) {
          onClose();
        }
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to save share settings');
    } finally {
      setSaving(false);
    }
  };

  return createPortal(
    <MotionConfig reducedMotion="user">
      <AnimatePresence>
        {open && (
          <div className={isDark ? 'dark' : ''}>
            <div className="fixed inset-0 z-[155] flex items-center justify-center p-4 bg-black/30 backdrop-blur-[2px]">
              <div className="fixed inset-0" onClick={onClose} aria-hidden="true" />
              <motion.div
                initial={{ opacity: 0, scale: 0.97, y: 8 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.97, y: 6 }}
                transition={{ type: 'spring', stiffness: 360, damping: 30 }}
                className="relative w-full max-w-lg rounded-2xl bg-white/98 dark:bg-[#16161B]/98 backdrop-blur-2xl border border-slate-200/90 dark:border-white/12 shadow-[0_20px_54px_rgba(15,23,42,0.2)] dark:shadow-[0_24px_56px_rgba(0,0,0,0.65)] overflow-hidden text-slate-900 dark:text-zinc-100 font-sans"
              >
                <div className="px-5 py-4 border-b border-slate-200/80 dark:border-white/10 flex items-center justify-between gap-3">
                  <div>
                    <h2 className="text-base font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                      <Share2 className="w-4 h-4 text-slate-600 dark:text-zinc-300" />
                      <span>Share Directory in Gallery View</span>
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">
                      {directory.name} ({directory.category})
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={onClose}
                    aria-label="Close share dialog"
                    className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-900/5 dark:hover:bg-white/10 cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="p-5 space-y-4 max-h-[75vh] overflow-y-auto text-xs">
                  {errorMsg && (
                    <div className="p-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/35 border border-rose-200 dark:border-rose-800/50 text-rose-700 dark:text-rose-200">
                      {errorMsg}
                    </div>
                  )}

                  {/* Copyable Public URL */}
                  <div className="space-y-2 p-3.5 rounded-xl bg-slate-50 dark:bg-[#121216] border border-slate-200/80 dark:border-white/10">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-medium text-slate-700 dark:text-zinc-200">
                        Public Gallery Link
                      </span>
                      <span className="text-[11px] text-slate-500 dark:text-zinc-400">
                        {draft.revokedAt ? 'Link revoked' : draft.isEnabled ? 'Sharing active' : 'Sharing paused'}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <input type="text" readOnly value={publicUrl} className={`${INPUT_CLASS} flex-1`} />
                      <button
                        type="button"
                        onClick={handleCopy}
                        className="px-3 py-2 rounded-xl border border-slate-200 dark:border-white/12 bg-white dark:bg-[#1C1C22] hover:bg-slate-100 dark:hover:bg-[#24242B] font-medium flex items-center gap-1.5 shrink-0 cursor-pointer"
                      >
                        {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                        <span>{copied ? 'Copied' : 'Copy'}</span>
                      </button>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <a
                        href={publicUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-white/12 bg-white dark:bg-[#1C1C22] hover:bg-slate-100 dark:hover:bg-[#24242B] text-[11px] font-medium inline-flex items-center gap-1.5"
                      >
                        <ExternalLink className="w-3 h-3" />
                        <span>Open Preview</span>
                      </a>
                      <button
                        type="button"
                        onClick={handleWhatsAppShare}
                        className="px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-[11px] font-semibold cursor-pointer"
                      >
                        Send via WhatsApp
                      </button>
                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => void handleSave({ regenerateSlug: true, isEnabled: true, revoke: false })}
                        className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-white/12 text-[11px] font-medium inline-flex items-center gap-1 text-slate-600 dark:text-zinc-300 hover:bg-slate-100 dark:hover:bg-white/5 cursor-pointer"
                      >
                        <RefreshCw className="w-3 h-3" />
                        <span>New Link</span>
                      </button>
                    </div>
                  </div>

                  {/* Custom Title & Expiry */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block font-medium text-slate-700 dark:text-zinc-300 mb-1">
                        Public Title Override
                      </label>
                      <input
                        type="text"
                        placeholder={directory.name}
                        value={draft.customTitle || ''}
                        onChange={(e) => setDraft({ ...draft, customTitle: e.target.value })}
                        className={INPUT_CLASS}
                      />
                    </div>
                    <div>
                      <label className="block font-medium text-slate-700 dark:text-zinc-300 mb-1">
                        Expiry Date (Optional)
                      </label>
                      <input
                        type="date"
                        value={expiryDateInput}
                        onChange={(e) => setExpiryDateInput(e.target.value)}
                        className={INPUT_CLASS}
                      />
                    </div>
                  </div>

                  {/* Granular Hide Controls */}
                  <div className="space-y-2">
                    <h3 className="font-semibold text-slate-900 dark:text-white">
                      What to Hide on This Shared Link
                    </h3>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {(
                        [
                          { key: 'hideSoldUnits', label: 'Hide sold or rented listings' },
                          { key: 'hideHeldUnits', label: 'Hide held or booked units' },
                          { key: 'hideExactPrice', label: 'Show Price on Request' },
                          { key: 'hideCostSheet', label: 'Hide cost sheet and rates' },
                          { key: 'hideLegalDocs', label: 'Hide legal papers and RERA ID' },
                          { key: 'hideContactOwner', label: 'Hide owner or builder contact' }
                        ] as const
                      ).map((opt) => (
                        <label
                          key={opt.key}
                          className="flex items-center justify-between gap-2 p-2.5 rounded-xl border border-slate-200/80 dark:border-white/10 bg-slate-50/70 dark:bg-[#1C1C22]/70 cursor-pointer"
                        >
                          <span className="font-medium text-slate-700 dark:text-zinc-200">{opt.label}</span>
                          <input
                            type="checkbox"
                            checked={Boolean(draft[opt.key])}
                            onChange={(e) => setDraft({ ...draft, [opt.key]: e.target.checked })}
                            className="w-4 h-4 rounded accent-slate-900 dark:accent-zinc-100"
                          />
                        </label>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="px-5 py-3.5 border-t border-slate-200/80 dark:border-white/10 flex items-center justify-between gap-2 bg-slate-50/70 dark:bg-[#121216]/80">
                  {draft.isEnabled && !draft.revokedAt ? (
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => void handleSave({ revoke: true, isEnabled: false })}
                      className="px-3 py-2 rounded-xl text-xs font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 cursor-pointer"
                    >
                      Disable Link
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => void handleSave({ revoke: false, isEnabled: true })}
                      className="px-3 py-2 rounded-xl text-xs font-medium text-slate-700 dark:text-zinc-200 hover:bg-slate-200/60 dark:hover:bg-white/10 cursor-pointer"
                    >
                      Re-enable Link
                    </button>
                  )}

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={onClose}
                      className="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-white/12 bg-white dark:bg-[#1C1C22] text-xs font-medium text-slate-700 dark:text-zinc-200 cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => void handleSave()}
                      className="px-4 py-2 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-semibold cursor-pointer disabled:opacity-50"
                    >
                      {saving ? 'Saving' : 'Save Share Rules'}
                    </button>
                  </div>
                </div>
              </motion.div>
            </div>
          </div>
        )}
      </AnimatePresence>
    </MotionConfig>,
    document.body
  );
};
