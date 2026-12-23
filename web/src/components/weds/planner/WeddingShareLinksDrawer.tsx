'use client';

import React, { useEffect, useRef, useState } from 'react';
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
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { weddingApiFetch } from '@/weds/lib/apiClient';
import { buildWeddingAbsoluteUrl, buildWeddingHref } from '@/weds/lib/routing';
import { WeddingQrCode } from '@/weds/lib/qrSvg';
import { SalonSplitInspector } from '@/components/salon/shared/SalonSplitInspector';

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
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [resettingPassId, setResettingPassId] = useState<string | null>(null);
  const [revealedPins, setRevealedPins] = useState<Record<string, string>>({});
  const [hosts, setHosts] = useState<any[]>([]);
  const [hostsLoading, setHostsLoading] = useState(false);
  const [magicBusyHostId, setMagicBusyHostId] = useState<string | null>(null);
  const [issuedMagicLinks, setIssuedMagicLinks] = useState<
    Record<string, { url: string; expiresAt: string }>
  >({});
  const [notice, setNotice] = useState<{ text: string; tone: 'success' | 'error' | 'info' } | null>(null);
  const qrContainerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!isOpen || !wedding?._id) return;
    let active = true;
    setHostsLoading(true);
    weddingApiFetch<{ hosts: any[] }>(`/planner/weddings/${encodeURIComponent(wedding._id)}/hosts`)
      .then((res) => {
        if (!active) return;
        setHosts(Array.isArray(res?.hosts) ? res.hosts : []);
      })
      .catch(() => {
        if (!active) return;
        setHosts([]);
      })
      .finally(() => {
        if (active) setHostsLoading(false);
      });
    return () => {
      active = false;
    };
  }, [isOpen, wedding?._id]);

  if (!wedding) return null;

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
      setNotice({ text: 'Could not access clipboard. Please copy the link manually.', tone: 'error' });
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
      setNotice({ text: 'Unable to download QR right now.', tone: 'error' });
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
        setNotice({ text: `New 4-digit PIN issued for "${label}": ${res.plainPin}`, tone: 'success' });
      }
      onRefresh();
    } catch (err: any) {
      setNotice({ text: err?.message || 'Unable to reset crew pass PIN.', tone: 'error' });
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

  const handleIssueMagicLink = async (hostUser: any) => {
    const uid = String(hostUser.userId || hostUser._id || '');
    if (!uid) return;
    setMagicBusyHostId(uid);
    setNotice(null);
    try {
      const res = await weddingApiFetch<{ magicToken: string; expiresAt: string }>(
        `/planner/weddings/${encodeURIComponent(wedding._id)}/hosts/${encodeURIComponent(uid)}/magic-link`,
        { method: 'POST', body: JSON.stringify({ ttlHours: 72 }) }
      );
      const url = buildWeddingAbsoluteUrl(
        slug,
        `host?magic=${encodeURIComponent(res.magicToken)}`,
        host
      );
      setIssuedMagicLinks((prev) => ({ ...prev, [uid]: { url, expiresAt: res.expiresAt } }));
      setHosts((prev) =>
        prev.map((h) =>
          String(h.userId || h._id) === uid
            ? { ...h, hasActiveMagicLink: true, magicLinkExpiresAt: res.expiresAt }
            : h
        )
      );
      await copyText(`magic_${uid}`, url);
      setNotice({
        text: `1-Tap Magic Link issued & copied for ${hostUser.name || 'Host'} (72h expiry).`,
        tone: 'success',
      });
    } catch (err: any) {
      setNotice({ text: err?.message || 'Unable to issue Host magic link.', tone: 'error' });
    } finally {
      setMagicBusyHostId(null);
    }
  };

  const handleRevokeMagicLink = async (hostUser: any) => {
    const uid = String(hostUser.userId || hostUser._id || '');
    if (!uid) return;
    setMagicBusyHostId(uid);
    setNotice(null);
    try {
      await weddingApiFetch(
        `/planner/weddings/${encodeURIComponent(wedding._id)}/hosts/${encodeURIComponent(uid)}/magic-link`,
        { method: 'DELETE' }
      );
      setIssuedMagicLinks((prev) => {
        const next = { ...prev };
        delete next[uid];
        return next;
      });
      setHosts((prev) =>
        prev.map((h) =>
          String(h.userId || h._id) === uid
            ? { ...h, hasActiveMagicLink: false, magicLinkExpiresAt: null }
            : h
        )
      );
      setNotice({ text: `Revoked 1-Tap Magic Link for ${hostUser.name || 'Host'}.`, tone: 'info' });
    } catch (err: any) {
      setNotice({ text: err?.message || 'Unable to revoke Host magic link.', tone: 'error' });
    } finally {
      setMagicBusyHostId(null);
    }
  };

  return (
    <SalonSplitInspector
      isOpen={isOpen}
      panelKey={`wedding-share-links-${String(wedding._id || slug)}`}
      onClose={onClose}
      size="standard"
      workspaceId="wedding-os-workspace"
      ariaLabel="Share Wedding Links"
    >
      <div data-wedding-surface="true" className="flex flex-col flex-1 min-h-0">
        {/* Sticky Tahoe Slate Header */}
        <div className="px-4 py-3 border-b border-slate-200/70 dark:border-white/[0.08] flex items-start justify-between gap-2 shrink-0">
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
            className="tahoe-touch-target relative w-7 h-7 rounded-lg hover:bg-slate-900/5 dark:hover:bg-white/10 flex items-center justify-center text-slate-500 dark:text-zinc-400 cursor-pointer shrink-0 transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-4 py-3.5 pb-[max(1.5rem,env(safe-area-inset-bottom))] space-y-3.5 scrollbar-none">
          {notice && (
            <div
              className={`rounded-xl border px-3 py-2 text-xs flex items-center justify-between gap-2 ${
                notice.tone === 'error'
                  ? 'border-rose-200/90 dark:border-rose-500/35 bg-rose-50/95 dark:bg-rose-950/40 text-rose-950 dark:text-rose-100'
                  : notice.tone === 'success'
                  ? 'border-teal-200/90 dark:border-teal-500/35 bg-teal-50/95 dark:bg-teal-950/40 text-teal-950 dark:text-teal-100'
                  : 'border-amber-200/80 dark:border-amber-500/30 bg-amber-50/95 dark:bg-amber-950/40 text-amber-950 dark:text-amber-100'
              }`}
            >
              <span>{notice.text}</span>
              <button type="button" onClick={() => setNotice(null)} aria-label="Dismiss notice" className="tahoe-touch-target relative cursor-pointer">
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* 1. Public Guest Invite + Printable QR (All Viewports) */}
          <section className="rounded-2xl border border-slate-200/85 dark:border-white/10 bg-white/95 dark:bg-[#17181b] p-3.5 space-y-3">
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
                className="flex p-2 rounded-xl bg-white border border-slate-200/80 shadow-2xs shrink-0"
              >
                <WeddingQrCode
                  value={guestAbsoluteUrl}
                  size={112}
                  ariaLabel={`QR code for ${wedding.title} guest invitation`}
                />
              </div>
              <div className="flex-1 min-w-0 w-full space-y-2">
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => copyText('guest', guestAbsoluteUrl)}
                    className="h-8 px-3 rounded-xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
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
                    className="h-8 px-3 rounded-xl salon-tahoe-control-pill text-slate-700 dark:text-zinc-200 text-xs font-semibold inline-flex items-center gap-1"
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
                    className="h-8 px-3 rounded-xl border border-emerald-200 dark:border-emerald-500/30 bg-emerald-50 dark:bg-emerald-950/35 text-emerald-800 dark:text-emerald-200 text-xs font-semibold inline-flex items-center gap-1"
                  >
                    <MessageCircle className="w-3.5 h-3.5" />
                    <span>WhatsApp</span>
                  </a>
                  <button
                    type="button"
                    onClick={handleDownloadQrSvg}
                    className="h-8 px-2.5 rounded-xl salon-tahoe-control-pill text-slate-700 dark:text-zinc-200 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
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
          <section className="rounded-2xl border border-slate-200/85 dark:border-white/10 bg-white/95 dark:bg-[#17181b] p-3.5 space-y-2.5">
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
                className="h-8 px-3 rounded-xl salon-tahoe-control-pill text-slate-800 dark:text-zinc-100 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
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
                className="h-8 px-3 rounded-xl salon-tahoe-control-pill text-slate-700 dark:text-zinc-200 text-xs font-semibold inline-flex items-center gap-1"
              >
                <span>Open Host View</span>
                <ExternalLink className="w-3 h-3" />
              </a>
            </div>

            {/* 1-Tap Host Magic Links (strictly Host role, no planner elevation, 1-click revoke) */}
            <div className="pt-2 border-t border-slate-200/75 dark:border-white/10 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-semibold text-slate-700 dark:text-zinc-300">
                  1-Tap Host Magic Links (No-OTP 72h Login)
                </span>
                {hostsLoading && (
                  <span className="text-[10.5px] text-slate-400">Loading hosts…</span>
                )}
              </div>
              {hosts.length === 0 && !hostsLoading ? (
                <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                  Add family hosts inside Team &amp; Hosts to issue personalized 1-tap links.
                </p>
              ) : (
                <div className="space-y-1.5">
                  {hosts.map((h: any) => {
                    const uid = String(h.userId || h._id);
                    const issued = issuedMagicLinks[uid];
                    const busyThis = magicBusyHostId === uid;
                    return (
                      <div
                        key={uid}
                        className="rounded-xl border border-slate-200/80 dark:border-white/10 bg-slate-50/85 dark:bg-[#14151a] p-2.5 flex flex-wrap items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-slate-900 dark:text-white flex items-center gap-1.5 flex-wrap">
                            <span>{h.name || 'Family Host'}</span>
                            <span className="px-1.5 py-0.5 rounded bg-slate-200/75 dark:bg-white/10 text-[10px] font-medium capitalize text-slate-600 dark:text-zinc-300">
                              {h.hostSide || 'both'}
                            </span>
                            {h.hasActiveMagicLink && (
                              <span className="px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-[10px] font-semibold">
                                Active
                              </span>
                            )}
                          </div>
                          {h.phoneE164 && (
                            <div className="text-[10.5px] text-slate-500 dark:text-zinc-400 font-mono tabular-nums">
                              {h.phoneE164}
                            </div>
                          )}
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            disabled={busyThis}
                            onClick={() => void handleIssueMagicLink(h)}
                            className="tahoe-touch-target relative h-7 px-2.5 rounded-lg salon-tahoe-control-pill text-[11px] font-semibold text-slate-800 dark:text-zinc-100 inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                          >
                            {copiedKey === `magic_${uid}` ? (
                              <Check className="w-3 h-3 text-emerald-600" />
                            ) : (
                              <KeyRound className="w-3 h-3 text-teal-600 dark:text-teal-400" />
                            )}
                            <span>{issued ? 'Re-Issue & Copy' : 'Issue Magic Link'}</span>
                          </button>
                          {issued?.url && (
                            <a
                              href={shareWhatsAppUrl(
                                `Namaste ${h.name || ''}, open ${wedding.title} Family Host Lounge directly (valid 72h): ${issued.url}`
                              )}
                              target="_blank"
                              rel="noreferrer"
                              className="tahoe-touch-target relative h-7 px-2.5 rounded-lg bg-[#008069] hover:bg-[#006b57] text-white text-[11px] font-semibold inline-flex items-center gap-1"
                            >
                              <MessageCircle className="w-3 h-3" />
                              <span>WhatsApp</span>
                            </a>
                          )}
                          {h.hasActiveMagicLink && (
                            <button
                              type="button"
                              disabled={busyThis}
                              onClick={() => void handleRevokeMagicLink(h)}
                              className="tahoe-touch-target relative h-7 px-2.5 rounded-lg border border-rose-200/80 dark:border-rose-500/30 bg-rose-50/80 dark:bg-rose-950/35 text-rose-700 dark:text-rose-300 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                            >
                              <Trash2 className="w-3 h-3" />
                              <span>Revoke</span>
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </section>

          {/* 3. Live Calendar Feed (.ics) */}
          <section className="rounded-2xl border border-slate-200/85 dark:border-white/10 bg-white/95 dark:bg-[#17181b] p-3.5 space-y-2.5">
            <div className="flex items-start gap-2">
              <CalendarDays className="w-4 h-4 text-teal-600 dark:text-teal-400 shrink-0 mt-0.5" />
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
                className="h-8 px-3 rounded-xl salon-tahoe-control-pill text-slate-800 dark:text-zinc-100 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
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
                className="h-8 px-3 rounded-xl salon-tahoe-control-pill text-slate-700 dark:text-zinc-200 text-xs font-semibold inline-flex items-center gap-1"
              >
                <span>Download .ics</span>
                <ExternalLink className="w-3 h-3" />
              </a>
            </div>
          </section>

          {/* 4. Active 72h Ground Crew Passes */}
          <section className="rounded-2xl border border-slate-200/85 dark:border-white/10 bg-white/95 dark:bg-[#17181b] p-3.5 space-y-2.5">
            <div className="flex items-start gap-2">
              <ShieldCheck className="w-4 h-4 text-teal-600 dark:text-teal-400 shrink-0 mt-0.5" />
              <div>
                <h3 className="text-xs font-semibold text-slate-900 dark:text-white tabular-nums">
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
                      className="rounded-xl border border-slate-200/80 dark:border-white/10 bg-slate-50/85 dark:bg-[#14151a] p-2.5 space-y-1.5"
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
                          className="tahoe-touch-target relative h-7 px-2.5 rounded-lg salon-tahoe-control-pill text-[11px] font-semibold text-slate-700 dark:text-zinc-200 inline-flex items-center gap-1 cursor-pointer"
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
                          data-wedding-mutating="true"
                          disabled={resettingPassId === passId}
                          onClick={() => handleResetCrewPin(passId, pass.label)}
                          className="tahoe-touch-target relative h-7 px-2.5 rounded-lg salon-tahoe-control-pill text-[11px] font-semibold text-slate-700 dark:text-zinc-200 inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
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
                {activePasses.length > 6 && (
                  <p className="text-[11px] text-slate-500 dark:text-zinc-400 tabular-nums">
                    +{activePasses.length - 6} more active crew {activePasses.length - 6 === 1 ? 'pass' : 'passes'} — manage all passes in Pickups &amp; Vehicles.
                  </p>
                )}
              </div>
            )}
          </section>

          {/* 5. Virtual Moments Info */}
          <section className="rounded-2xl border border-slate-200/85 dark:border-white/10 bg-white/95 dark:bg-[#17181b] p-3.5 space-y-1">
            <h3 className="text-xs font-semibold text-slate-900 dark:text-white">
              Virtual Moments Passes
            </h3>
            <p className="text-[11px] text-slate-500 dark:text-zinc-400 leading-relaxed">
              {wedding.rsvpConfig?.allowMomentsViewerSharing
                ? 'Enabled — confirmed families can share their private BTS pass code so distant relatives can view highlights and post blessings without seeing private venues.'
                : 'Currently paused. Enable Virtual Moments sharing anytime inside Details & Privacy.'}
            </p>
          </section>
        </div>
      </div>
    </SalonSplitInspector>
  );
};
