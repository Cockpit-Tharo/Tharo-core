'use client';

import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  CalendarDays,
  Check,
  Copy,
  Download,
  ExternalLink,
  KeyRound,
  Link2,
  MessageCircle,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Users,
  X,
} from 'lucide-react';
import { weddingApiFetch } from '@/weds/lib/apiClient';
import { buildWeddingAbsoluteUrl, buildWeddingHref } from '@/weds/lib/routing';
import { WeddingQrCode } from '@/weds/lib/qrSvg';

interface WeddingShareLinksDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  wedding: any;
  host?: string;
  crewPasses: any[];
  onRefresh: () => void;
}

export const WeddingShareLinksDrawer: React.FC<WeddingShareLinksDrawerProps> = ({
  isOpen,
  onClose,
  wedding,
  host,
  crewPasses,
  onRefresh,
}) => {
  const [mounted, setMounted] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [resettingPassId, setResettingPassId] = useState<string | null>(null);
  const [revealedPins, setRevealedPins] = useState<Record<string, string>>({});
  const [notice, setNotice] = useState<string | null>(null);
  const qrContainerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!wedding || !mounted) return null;

  const slug = String(wedding.subdomainSlug || '');
  const guestAbsoluteUrl = buildWeddingAbsoluteUrl(slug, '', host);
  const hostAbsoluteUrl = buildWeddingAbsoluteUrl(slug, 'host', host);
  const calendarAbsoluteUrl = buildWeddingAbsoluteUrl(slug, 'calendar.ics', host);
  const isLocalHostUrl = /localhost|127\.0\.0\.1/i.test(guestAbsoluteUrl);

  const guestHref = buildWeddingHref(host, slug, '');
  const hostHref = buildWeddingHref(host, slug, 'host');
  const calendarHref = `/api/wedding/${encodeURIComponent(slug)}/calendar.ics`;

  const copyText = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey((prev) => (prev === key ? null : prev)), 2000);
    } catch {
      setNotice('Could not access clipboard. Please copy the link manually.');
    }
  };

  const handleDownloadQrSvg = () => {
    try {
      const svgEl = qrContainerRef.current?.querySelector('svg');
      if (!svgEl) return;
      const serializer = new XMLSerializer();
      const svgMarkup = serializer.serializeToString(svgEl);
      const blob = new Blob([svgMarkup], { type: 'image/svg+xml;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${slug || 'wedding'}-guest-invite-qr.svg`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch {
      setNotice('Unable to download QR right now.');
    }
  };

  const handleResetCrewPin = async (passId: string, label: string) => {
    setResettingPassId(passId);
    setNotice(null);
    try {
      const res = await weddingApiFetch(
        `/planner/weddings/${wedding._id}/crew-passes/${passId}/reset-pin`,
        {
          method: 'POST',
          body: JSON.stringify({}),
        }
      );
      if (res.plainPin) {
        setRevealedPins((prev) => ({ ...prev, [passId]: String(res.plainPin) }));
        setNotice(`New 4-digit PIN issued for "${label}": ${res.plainPin}`);
      }
      onRefresh();
    } catch (err: any) {
      setNotice(err?.message || 'Unable to reset crew pass PIN.');
    } finally {
      setResettingPassId(null);
    }
  };

  const nowMs = Date.now();
  const activePasses = (crewPasses || []).filter(
    (p) => !p.revokedAt && (!p.expiresAt || new Date(p.expiresAt).getTime() > nowMs)
  );

  const shareWhatsAppUrl = (text: string) =>
    `https://wa.me/?text=${encodeURIComponent(text)}`;

  return createPortal(
    <AnimatePresence>
      {isOpen && (
        <div
          className="fixed inset-0 z-[190] pointer-events-none"
          data-tahoe-tooltip-scope="true"
        >
          {/* Unblurred subtle click-outside scrim (preserves crisp Tahoe backdrop rule) */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
            onClick={onClose}
            aria-hidden="true"
            className="fixed inset-0 bg-black/[0.10] dark:bg-black/[0.34] pointer-events-auto"
          />

          {/* Floating Right-Side macOS 26 Tahoe Slate Overlay Drawer */}
          <motion.aside
            role="dialog"
            aria-modal="true"
            aria-label="Share Wedding Links"
            initial={{ x: '104%', opacity: 0.92 }}
            animate={{ x: 0, opacity: 1 }}
            exit={{ x: '104%', opacity: 0.92 }}
            transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
            className="pointer-events-auto fixed top-3 sm:top-[56px] right-3 bottom-3 w-[min(420px,calc(100vw-24px))] rounded-[24px] bg-[#eef1f6]/96 dark:bg-[#14161c]/96 border border-slate-200/90 dark:border-white/[0.12] shadow-[0_24px_64px_-20px_rgba(15,23,42,0.34)] dark:shadow-[0_28px_72px_-20px_rgba(0,0,0,0.72)] flex flex-col overflow-hidden"
          >
            {/* Borderless Tahoe Slate Header */}
            <div className="px-4 pt-4 pb-3 flex items-start justify-between gap-2 shrink-0">
              <div className="min-w-0">
                <h2 className="text-sm font-semibold text-slate-950 dark:text-white leading-tight">
                  Share Wedding Links
                </h2>
                <p className="text-[11px] text-slate-500 dark:text-zinc-400 mt-0.5 whitespace-normal break-words">
                  {wedding.title}
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close Share Wedding Links"
                data-tahoe-tooltip="Close (Esc)"
                className="w-8 h-8 rounded-xl hover:bg-slate-900/5 dark:hover:bg-white/10 flex items-center justify-center text-slate-500 dark:text-zinc-400 cursor-pointer shrink-0 transition"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-4 pb-6 space-y-3.5 scrollbar-none">
              {notice && (
                <div className="rounded-xl border border-amber-200/80 dark:border-amber-500/30 bg-amber-50/95 dark:bg-amber-950/40 px-3 py-2 text-xs text-amber-950 dark:text-amber-100">
                  {notice}
                </div>
              )}

              {/* 1. Public Guest Invite + Printable QR (Desktop Print Ready) */}
              <section className="rounded-2xl border border-slate-200/85 dark:border-white/[0.08] bg-white/85 dark:bg-white/[0.04] p-3.5 space-y-3">
                <div className="flex items-start gap-2 min-w-0">
                  <Sparkles className="w-4 h-4 text-teal-600 dark:text-teal-400 shrink-0 mt-0.5" />
                  <div className="min-w-0">
                    <h3 className="text-xs font-semibold text-slate-900 dark:text-white">
                      Guest Invitation Cover
                    </h3>
                    <p className="text-[11px] text-slate-500 dark:text-zinc-400 leading-snug">
                      Public cover link — guests verify phone/OTP to unlock private venues
                    </p>
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row items-center gap-3">
                  <div
                    ref={qrContainerRef}
                    className="hidden sm:flex p-2 rounded-xl bg-white border border-slate-200/80 shadow-2xs shrink-0"
                  >
                    <WeddingQrCode
                      value={guestAbsoluteUrl}
                      size={118}
                      ariaLabel={`QR code for ${wedding.title} guest invitation`}
                    />
                  </div>
                  <div className="flex-1 min-w-0 w-full space-y-2">
                    <div className="flex flex-wrap gap-1.5">
                      <button
                        type="button"
                        onClick={() => copyText('guest', guestAbsoluteUrl)}
                        className="h-8 px-3 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        {copiedKey === 'guest' ? (
                          <Check className="w-3.5 h-3.5" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                        <span>{copiedKey === 'guest' ? 'Copied' : 'Copy Link'}</span>
                      </button>
                      <a
                        href={guestHref}
                        target="_blank"
                        rel="noreferrer"
                        className="h-8 px-3 rounded-xl border border-slate-200/90 dark:border-white/10 bg-white dark:bg-white/[0.06] text-slate-700 dark:text-zinc-200 text-xs font-semibold inline-flex items-center gap-1"
                      >
                        <span>Open</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                      <a
                        href={shareWhatsAppUrl(
                          `You are warmly invited to ${wedding.title}! View your invitation and RSVP here: ${guestAbsoluteUrl}`
                        )}
                        target="_blank"
                        rel="noreferrer"
                        className="h-8 px-3 rounded-xl border border-emerald-200 dark:border-emerald-500/30 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-200 text-xs font-semibold inline-flex items-center gap-1"
                      >
                        <MessageCircle className="w-3.5 h-3.5" />
                        <span>WhatsApp</span>
                      </a>
                      <button
                        type="button"
                        onClick={handleDownloadQrSvg}
                        className="hidden sm:inline-flex h-8 px-2.5 rounded-xl border border-slate-200/90 dark:border-white/10 bg-white dark:bg-white/[0.06] text-slate-700 dark:text-zinc-200 text-xs font-semibold items-center gap-1 cursor-pointer"
                      >
                        <Download className="w-3 h-3" />
                        <span>Download QR</span>
                      </button>
                    </div>
                    {(isLocalHostUrl || wedding.isDemo) && (
                      <p className="text-[11px] text-amber-800 dark:text-amber-300 leading-snug">
                        {isLocalHostUrl
                          ? 'Localhost URLs open only on this computer. Use your live domain once deployed for phone QR scans.'
                          : 'Demo weddings stay inside your Planner session; create a Live Wedding for public guest scans.'}
                      </p>
                    )}
                  </div>
                </div>
              </section>

              {/* 2. Family Host Portal Link */}
              <section className="rounded-2xl border border-slate-200/85 dark:border-white/[0.08] bg-white/85 dark:bg-white/[0.04] p-3.5 space-y-2.5">
                <div className="flex items-start gap-2">
                  <Users className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                  <div>
                    <h3 className="text-xs font-semibold text-slate-900 dark:text-white">
                      Family Host Lounge
                    </h3>
                    <p className="text-[11px] text-slate-500 dark:text-zinc-400 leading-snug">
                      For Bride &amp; Groom parents — RSVP tracker, room notes, E-Sign &amp; theme approval
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => copyText('host', hostAbsoluteUrl)}
                    className="h-8 px-3 rounded-xl border border-slate-200/90 dark:border-white/10 bg-white dark:bg-white/[0.06] text-slate-800 dark:text-zinc-100 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    {copiedKey === 'host' ? (
                      <Check className="w-3.5 h-3.5 text-emerald-600" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                    <span>{copiedKey === 'host' ? 'Copied' : 'Copy Host Link'}</span>
                  </button>
                  <a
                    href={hostHref}
                    target="_blank"
                    rel="noreferrer"
                    className="h-8 px-3 rounded-xl border border-slate-200/90 dark:border-white/10 bg-white dark:bg-white/[0.06] text-slate-700 dark:text-zinc-200 text-xs font-semibold inline-flex items-center gap-1"
                  >
                    <span>Open Host View</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                </div>
              </section>

              {/* 3. Live Calendar Feed (.ics) */}
              <section className="rounded-2xl border border-slate-200/85 dark:border-white/[0.08] bg-white/85 dark:bg-white/[0.04] p-3.5 space-y-2.5">
                <div className="flex items-start gap-2">
                  <CalendarDays className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0 mt-0.5" />
                  <div>
                    <h3 className="text-xs font-semibold text-slate-900 dark:text-white">
                      Live Calendar Feed (.ics)
                    </h3>
                    <p className="text-[11px] text-slate-500 dark:text-zinc-400 leading-snug">
                      Subscribable Apple &amp; Google Calendar schedule (public ceremonies only)
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => copyText('ics', calendarAbsoluteUrl)}
                    className="h-8 px-3 rounded-xl border border-slate-200/90 dark:border-white/10 bg-white dark:bg-white/[0.06] text-slate-800 dark:text-zinc-100 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    {copiedKey === 'ics' ? (
                      <Check className="w-3.5 h-3.5 text-emerald-600" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                    <span>{copiedKey === 'ics' ? 'Copied' : 'Copy Feed URL'}</span>
                  </button>
                  <a
                    href={calendarHref}
                    target="_blank"
                    rel="noreferrer"
                    className="h-8 px-3 rounded-xl border border-slate-200/90 dark:border-white/10 bg-white dark:bg-white/[0.06] text-slate-700 dark:text-zinc-200 text-xs font-semibold inline-flex items-center gap-1"
                  >
                    <span>Download .ics</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                </div>
              </section>

              {/* 4. Active 72h Ground Crew Passes */}
              <section className="rounded-2xl border border-slate-200/85 dark:border-white/[0.08] bg-white/85 dark:bg-white/[0.04] p-3.5 space-y-2.5">
                <div className="flex items-start gap-2">
                  <ShieldCheck className="w-4 h-4 text-sky-600 dark:text-sky-400 shrink-0 mt-0.5" />
                  <div>
                    <h3 className="text-xs font-semibold text-slate-900 dark:text-white">
                      72h Ground Crew Passes ({activePasses.length})
                    </h3>
                    <p className="text-[11px] text-slate-500 dark:text-zinc-400 leading-snug">
                      Offline desk links for airport greeters, drivers &amp; hotel runners
                    </p>
                  </div>
                </div>

                {activePasses.length === 0 ? (
                  <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                    No active crew passes yet. Issue one inside Pickups &amp; Crew PWA.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {activePasses.slice(0, 6).map((pass: any) => {
                      const passId = String(pass._id);
                      const passUrl = buildWeddingAbsoluteUrl(slug, `crew/${pass.passToken}`, host);
                      const freshPin = revealedPins[passId];
                      return (
                        <div
                          key={passId}
                          className="rounded-xl border border-slate-200/80 dark:border-white/10 bg-slate-50/80 dark:bg-white/[0.03] p-2.5 space-y-1.5"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="min-w-0">
                              <div className="text-xs font-semibold text-slate-900 dark:text-white">
                                {pass.label}
                              </div>
                              <div className="text-[10.5px] text-slate-500 dark:text-zinc-400 capitalize tabular-nums">
                                {String(pass.role || 'crew').replace(/_/g, ' ')}
                                {pass.expiresAt
                                  ? ` · Expires ${new Date(pass.expiresAt).toLocaleDateString('en-IN', {
                                      day: 'numeric',
                                      month: 'short',
                                    })}`
                                  : ''}
                              </div>
                            </div>
                            {freshPin && (
                              <span className="px-2 py-0.5 rounded-lg bg-amber-100 dark:bg-amber-900/50 text-amber-900 dark:text-amber-100 text-[11px] font-mono font-bold tabular-nums shrink-0">
                                PIN: {freshPin}
                              </span>
                            )}
                          </div>
                          <div className="flex flex-wrap gap-1.5">
                            <button
                              type="button"
                              onClick={() =>
                                copyText(
                                  `crew_${passId}`,
                                  freshPin ? `${passUrl} (PIN: ${freshPin})` : passUrl
                                )
                              }
                              className="h-7 px-2.5 rounded-lg border border-slate-200/90 dark:border-white/10 bg-white dark:bg-white/[0.06] text-[11px] font-semibold text-slate-700 dark:text-zinc-200 inline-flex items-center gap-1 cursor-pointer"
                            >
                              {copiedKey === `crew_${passId}` ? (
                                <Check className="w-3 h-3 text-emerald-600" />
                              ) : (
                                <Link2 className="w-3 h-3" />
                              )}
                              <span>{copiedKey === `crew_${passId}` ? 'Copied' : 'Copy Link'}</span>
                            </button>
                            <button
                              type="button"
                              disabled={resettingPassId === passId}
                              onClick={() => handleResetCrewPin(passId, pass.label)}
                              className="h-7 px-2.5 rounded-lg border border-slate-200/90 dark:border-white/10 bg-white dark:bg-white/[0.06] text-[11px] font-semibold text-slate-700 dark:text-zinc-200 inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                            >
                              {resettingPassId === passId ? (
                                <RefreshCw className="w-3 h-3 animate-spin" />
                              ) : (
                                <KeyRound className="w-3 h-3" />
                              )}
                              <span>Reset PIN</span>
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>

              {/* 5. Virtual Moments Info */}
              <section className="rounded-2xl border border-slate-200/85 dark:border-white/[0.08] bg-white/85 dark:bg-white/[0.04] p-3.5 space-y-1">
                <h3 className="text-xs font-semibold text-slate-900 dark:text-white">
                  Virtual Moments Passes
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-zinc-400 leading-relaxed">
                  {wedding.rsvpConfig?.allowMomentsViewerSharing
                    ? 'Enabled — confirmed families can share their private BTS pass code so distant relatives can view highlights and post blessings without seeing private venues.'
                    : 'Currently paused. Enable Virtual Moments sharing anytime inside Wedding Setup.'}
                </p>
              </section>
            </div>
          </motion.aside>
        </div>
      )}
    </AnimatePresence>,
    document.body
  );
};
