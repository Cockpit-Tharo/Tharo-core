'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Archive,
  Camera,
  CheckCircle2,
  Clock,
  Download,
  ExternalLink,
  Printer,
  QrCode,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';
import { weddingApiFetch } from '@/weds/lib/apiClient';
import { buildWeddingAbsoluteUrl } from '@/weds/lib/routing';
import { WeddingQrCode } from '@/weds/lib/qrSvg';
import { buildWeddingThemeCssVars, resolveThemeTokens } from '@/weds/lib/themeEngine';
import { SalonKpiCard, SalonKpiStrip } from '@/components/salon/shared/SalonKpiStrip';
import { TahoeConfirmPopover } from '@/components/shared/TahoeConfirmPopover';
import { WEDDING_SLATE_INPUT_CLASS, WeddingTahoeToggle, pluralize } from './WeddingFormControls';

interface WeddingRetentionArchiveViewProps {
  wedding: any;
  ceremonies: any[];
  showKpiWidgets: boolean;
  isReadOnly?: boolean;
  onRefresh: () => Promise<void> | void;
}

export function WeddingRetentionArchiveView({
  wedding,
  ceremonies,
  showKpiWidgets,
  isReadOnly = false,
  onRefresh,
}: WeddingRetentionArchiveViewProps) {
  const [idDaysInput, setIdDaysInput] = useState<string>(String(wedding.idRetentionDays || 10));
  const [galleryDaysInput, setGalleryDaysInput] = useState<string>(String(wedding.galleryRetentionDays || 45));
  const idDays = Math.min(365, Math.max(1, Number(idDaysInput) || 10));
  const galleryDays = Math.min(365, Math.max(1, Number(galleryDaysInput) || 45));
  const [officialAlbumLabel, setOfficialAlbumLabel] = useState<string>(
    wedding.officialAlbumLabel || 'Official Photographer Gallery'
  );
  const [officialAlbumUrl, setOfficialAlbumUrl] = useState<string>(wedding.officialAlbumUrl || '');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const tableQrRef = useRef<HTMLDivElement | null>(null);
  const [masterConsent, setMasterConsent] = useState<boolean>(
    Boolean(wedding?.masterArchive?.consentAcceptedAt)
  );
  const [masterArchiveState, setMasterArchiveState] = useState<any>(
    () => wedding?.masterArchive || null
  );
  const [ceremonyZipState, setCeremonyZipState] = useState<Record<string, any>>({});
  const [keepsakeAnchorEl, setKeepsakeAnchorEl] = useState<HTMLElement | null>(null);
  const pollTimerRef = useRef<Record<string, number>>({});

  useEffect(() => {
    setMasterArchiveState(wedding?.masterArchive || null);
    setMasterConsent(Boolean(wedding?.masterArchive?.consentAcceptedAt));
  }, [wedding?._id, wedding?.masterArchive]);

  useEffect(() => {
    const timers = pollTimerRef.current;
    return () => {
      Object.values(timers).forEach((id) => window.clearTimeout(id));
    };
  }, []);

  useEffect(() => {
    Object.values(pollTimerRef.current).forEach((id) => window.clearTimeout(id));
    pollTimerRef.current = {};
    setCeremonyZipState({});
    setKeepsakeAnchorEl(null);
    setMasterConsent(Boolean(wedding?.masterArchive?.consentAcceptedAt));
    setIdDaysInput(String(wedding.idRetentionDays || 10));
    setGalleryDaysInput(String(wedding.galleryRetentionDays || 45));
    setOfficialAlbumLabel(wedding.officialAlbumLabel || 'Official Photographer Gallery');
    setOfficialAlbumUrl(wedding.officialAlbumUrl || '');
    setNotice(null);
  }, [
    wedding?._id,
    wedding?.idRetentionDays,
    wedding?.galleryRetentionDays,
    wedding?.officialAlbumUrl,
    wedding?.officialAlbumLabel,
  ]);

  const themeTokens = useMemo(
    () =>
      resolveThemeTokens(
        {
          ...(wedding?.baseThemeTokens || {}),
          ...(wedding?.customPaletteOverrides || {}),
        },
        wedding?.themePresetKey
      ),
    [wedding?.baseThemeTokens, wedding?.customPaletteOverrides, wedding?.themePresetKey]
  );

  const themeVars = useMemo(() => buildWeddingThemeCssVars(themeTokens), [themeTokens]);

  const countdownMeta = useMemo(() => {
    const retentionWindow = Number(wedding?.galleryRetentionDays || 45);
    const explicitPurge = wedding?.retentionState?.galleryPurgeScheduledFor
      ? new Date(wedding.retentionState.galleryPurgeScheduledFor)
      : null;
    const endDt = wedding?.endDate ? new Date(wedding.endDate) : null;
    const purgeDate =
      explicitPurge && !Number.isNaN(explicitPurge.getTime())
        ? explicitPurge
        : endDt && !Number.isNaN(endDt.getTime())
          ? new Date(endDt.getTime() + retentionWindow * 86400000)
          : null;

    if (!purgeDate) {
      return {
        headline: `${retentionWindow} Days`,
        subtext: 'Post-wedding gallery & ZIP download window',
        purgeDateLabel: 'Scheduled after final ceremony',
      };
    }

    const nowMs = Date.now();
    const endedAlready = Boolean(endDt && !Number.isNaN(endDt.getTime()) && nowMs >= endDt.getTime());
    const daysLeft = Math.max(0, Math.ceil((purgeDate.getTime() - nowMs) / 86400000));
    const purgeDateLabel = purgeDate.toLocaleDateString('en-IN', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    });

    if (endedAlready) {
      return {
        headline: `${daysLeft}d Left`,
        subtext: `Archive closes ${purgeDateLabel}`,
        purgeDateLabel,
      };
    }
    return {
      headline: `${retentionWindow}d Window`,
      subtext: `Downloads open until ${purgeDateLabel}`,
      purgeDateLabel,
    };
  }, [wedding?.endDate, wedding?.galleryRetentionDays, wedding?.retentionState?.galleryPurgeScheduledFor]);

  const [tableQrBusy, setTableQrBusy] = useState(false);

  const momentsUploadUrl = useMemo(() => {
    const slug = String(wedding?.subdomainSlug || '');
    const host = typeof window !== 'undefined' ? window.location.host : undefined;
    const token = String(wedding?.tableQrToken || '').trim();
    if (token) {
      return buildWeddingAbsoluteUrl(slug, `upload?t=${encodeURIComponent(token)}`, host);
    }
    return buildWeddingAbsoluteUrl(slug, 'moments', host);
  }, [wedding?.subdomainSlug, wedding?.tableQrToken]);

  const handleToggleTableQr = async () => {
    if (!wedding?._id) return;
    setTableQrBusy(true);
    setNotice(null);
    try {
      const nextEnabled = wedding?.tableQrEnabled === false ? true : !wedding?.tableQrToken ? true : false;
      await weddingApiFetch(`/planner/weddings/${encodeURIComponent(wedding._id)}/table-qr`, {
        method: 'PATCH',
        body: JSON.stringify({ enabled: nextEnabled }),
      });
      setNotice(
        nextEnabled
          ? 'Zero-OTP Dining Table QR is active — guests can scan and upload directly into the review queue.'
          : 'Dining Table QR uploads paused.'
      );
      await onRefresh();
    } catch (err: any) {
      setNotice(err?.message || 'Unable to update Table QR setting');
    } finally {
      setTableQrBusy(false);
    }
  };

  const pollMasterArchiveUntilReady = (attempt = 0) => {
    if (attempt >= 30) {
      setNotice('Master keepsake ZIP is still building in the background. Check back shortly.');
      return;
    }
    pollTimerRef.current.master = window.setTimeout(async () => {
      try {
        const res = await weddingApiFetch(
          `/planner/weddings/${encodeURIComponent(wedding._id)}/archive/download?statusOnly=1`
        );
        setMasterArchiveState(res);
        if (res?.status === 'building') {
          pollMasterArchiveUntilReady(attempt + 1);
          return;
        }
        if (res?.status === 'ready') {
          const downloadRes = await weddingApiFetch(
            `/planner/weddings/${encodeURIComponent(wedding._id)}/archive/download`
          );
          setMasterArchiveState(downloadRes);
          if (downloadRes?.signedDownloadUrl) {
            window.open(downloadRes.signedDownloadUrl, '_blank', 'noopener,noreferrer');
          }
          setNotice(
            `Master keepsake ZIP ready (${downloadRes?.fileCount ?? res?.fileCount ?? 0} files) — download started.`
          );
          await onRefresh();
          return;
        }
        if (res?.status === 'failed') {
          setNotice(res?.error || 'Master keepsake ZIP build failed. Tap Retry to build again.');
        }
      } catch (err: any) {
        setNotice(err?.message || 'Unable to check Master ZIP status');
      }
    }, 2500);
  };

  const handleDownloadMasterArchive = async (forceRebuild = false) => {
    const alreadyReady = !forceRebuild && masterArchiveState?.status === 'ready';
    if (!alreadyReady && !masterConsent) {
      setNotice('Please confirm guest privacy consent before generating the Master Keepsake ZIP.');
      return;
    }
    setBusy(true);
    setNotice(null);
    try {
      const out = await weddingApiFetch(
        `/planner/weddings/${encodeURIComponent(wedding._id)}/archive/build`,
        {
          method: 'POST',
          body: JSON.stringify({ consentAccepted: masterConsent, rebuild: forceRebuild }),
        }
      );
      setMasterArchiveState(out);
      if (out?.status === 'ready' && out?.signedDownloadUrl) {
        window.open(out.signedDownloadUrl, '_blank', 'noopener,noreferrer');
        setNotice(`Master keepsake ZIP ready (${out?.fileCount ?? 0} files) — download started.`);
        await onRefresh();
      } else if (out?.status === 'building') {
        setNotice('Building Master Keepsake ZIP in background — download will start automatically...');
        pollMasterArchiveUntilReady(0);
      } else if (out?.status === 'failed') {
        setNotice(out?.error || 'Master keepsake ZIP build failed.');
      }
    } catch (err: any) {
      setNotice(err?.message || 'Unable to generate master keepsake archive');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveRetention = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setNotice(null);
    try {
      await weddingApiFetch(`/planner/weddings/${encodeURIComponent(wedding._id)}/retention`, {
        method: 'PATCH',
        body: JSON.stringify({
          idRetentionDays: idDays,
          galleryRetentionDays: galleryDays,
          officialAlbumUrl: officialAlbumUrl.trim(),
          officialAlbumLabel: officialAlbumLabel.trim() || 'Official Photographer Gallery',
        }),
      });
      setNotice(
        `Saved retention policy (IDs: ${idDays}d, Gallery: ${galleryDays}d)${officialAlbumUrl.trim() ? ' & Official Photographer Album link live.' : '.'
        }`
      );
      await onRefresh();
    } catch (err: any) {
      setNotice(err?.message || 'Unable to update retention & album settings');
    } finally {
      setBusy(false);
    }
  };

  const handleDownloadTableQrSvg = () => {
    try {
      const svgEl = tableQrRef.current?.querySelector('svg');
      if (!svgEl) return;
      const serializer = new XMLSerializer();
      const svgMarkup = serializer.serializeToString(svgEl);
      const blob = new Blob([svgMarkup], { type: 'image/svg+xml;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${wedding?.subdomainSlug || 'wedding'}-table-moments-qr.svg`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      setNotice('Downloaded crisp vector SVG for table standees & print cards.');
    } catch {
      setNotice('Unable to export QR SVG right now.');
    }
  };

  const escapePrintHtml = (raw: unknown): string =>
    String(raw ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');

  const sanitizePrintColor = (raw: unknown, fallback: string): string => {
    const val = String(raw ?? '').trim();
    if (/^(#[0-9a-f]{3,8}|(rgb|hsl)a?\([0-9.,%\s+-]+\))$/i.test(val)) {
      return val;
    }
    return fallback;
  };

  const handlePrintTableCard = () => {
    try {
      const svgEl = tableQrRef.current?.querySelector('svg');
      if (!svgEl || typeof window === 'undefined') return;
      const svgHtml = new XMLSerializer().serializeToString(svgEl);
      const coupleTitleRaw =
        wedding?.coupleNames?.partner1 && wedding?.coupleNames?.partner2
          ? `${wedding.coupleNames.partner1} & ${wedding.coupleNames.partner2}`
          : wedding?.title || 'Wedding Moments';
      const safeCoupleTitle = escapePrintHtml(coupleTitleRaw);
      const safeCrest = escapePrintHtml(wedding?.sacredCrest || 'Capture & Share Our Celebration');
      const safeVenue = escapePrintHtml(wedding?.venueName || wedding?.venueCity || '');
      const win = window.open('', '_blank', 'width=640,height=840');
      if (!win) {
        setNotice('Please allow pop-ups to open the print preview.');
        return;
      }
      win.opener = null;
      win.document.write(`<!doctype html>
<html>
<head>
<meta charset="utf-8" />
<title>Table QR Card — ${safeCoupleTitle}</title>
<style>
  :root {
    --wed-bg: ${sanitizePrintColor(themeTokens.background, '#faf6f0')};
    --wed-surface: ${sanitizePrintColor(themeTokens.surface, '#ffffff')};
    --wed-primary: ${sanitizePrintColor(themeTokens.primary, '#9f1239')};
    --wed-accent: ${sanitizePrintColor(themeTokens.accent, '#b45309')};
    --wed-ink: ${sanitizePrintColor(themeTokens.ink, '#1e293b')};
    --wed-muted-ink: ${sanitizePrintColor(themeTokens.mutedInk, '#64748b')};
  }
  * { box-sizing: border-box; }
  body {
    margin: 0;
    min-height: 100vh;
    display: flex;
    align-items: center;
    justify-content: center;
    background: #f3f4f6;
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
  }
  .card {
    width: 4.5in;
    padding: 0.45in;
    border-radius: 24px;
    background: var(--wed-bg);
    color: var(--wed-ink);
    border: 2px solid var(--wed-accent);
    text-align: center;
  }
  .crest { font-size: 11px; letter-spacing: 0.14em; text-transform: uppercase; color: var(--wed-primary); font-weight: 700; }
  .title { font-size: 26px; font-weight: 700; margin: 10px 0 4px; color: var(--wed-ink); }
  .sub { font-size: 13px; color: var(--wed-muted-ink); margin: 0 0 20px; }
  .qrWrap {
    display: inline-flex;
    padding: 16px;
    border-radius: 18px;
    background: #ffffff;
    border: 1.5px solid var(--wed-accent);
  }
  .cta { font-size: 14px; font-weight: 700; color: var(--wed-primary); margin: 18px 0 6px; }
  .foot { font-size: 11px; color: var(--wed-muted-ink); margin: 0; }
  @media print { body { background: #ffffff; } .card { box-shadow: none; } }
</style>
</head>
<body>
  <div class="card">
    <div class="crest">${safeCrest}</div>
    <h1 class="title">${safeCoupleTitle}</h1>
    <p class="sub">Scan to share candid photos, videos &amp; blessings straight to our live Moments Wall</p>
    <div class="qrWrap">${svgHtml}</div>
    <p class="cta">No app install required · Instant Guest Upload</p>
    <p class="foot">${safeVenue}</p>
  </div>
  <script>window.onload = () => { setTimeout(() => window.print(), 250); };</script>
</body>
</html>`);
      win.document.close();
    } catch {
      setNotice('Unable to launch print view.');
    }
  };

  const handlePublishDraftInvite = async () => {
    setBusy(true);
    setNotice(null);
    try {
      await weddingApiFetch(`/planner/weddings/${encodeURIComponent(wedding._id)}/invite-media/publish`, {
        method: 'POST',
        body: JSON.stringify({}),
      });
      setNotice('Host custom invite draft published live to public invitation cover');
      await onRefresh();
    } catch (err: any) {
      setNotice(err?.message || 'Failed to publish draft invite');
    } finally {
      setBusy(false);
    }
  };

  const pollCeremonyZipUntilReady = (ceremonyId: string, ceremonyTitle: string, attempt = 0) => {
    if (attempt >= 30) {
      setNotice(`"${ceremonyTitle}" ZIP is still building in the background.`);
      return;
    }
    pollTimerRef.current[ceremonyId] = window.setTimeout(async () => {
      try {
        const res = await weddingApiFetch(
          `/planner/weddings/${encodeURIComponent(wedding._id)}/memories/zip/${encodeURIComponent(ceremonyId)}?statusOnly=1`
        );
        setCeremonyZipState((prev) => ({ ...prev, [ceremonyId]: res }));
        if (res?.status === 'building') {
          pollCeremonyZipUntilReady(ceremonyId, ceremonyTitle, attempt + 1);
          return;
        }
        if (res?.status === 'ready') {
          const downloadRes = await weddingApiFetch(
            `/planner/weddings/${encodeURIComponent(wedding._id)}/memories/zip/${encodeURIComponent(ceremonyId)}`
          );
          setCeremonyZipState((prev) => ({ ...prev, [ceremonyId]: downloadRes }));
          if (downloadRes?.signedDownloadUrl) {
            window.open(downloadRes.signedDownloadUrl, '_blank', 'noopener,noreferrer');
          }
          setNotice(`Built ZIP archive for "${ceremonyTitle}" (${downloadRes?.fileCount ?? res?.fileCount ?? 0} files)`);
          await onRefresh();
          return;
        }
        if (res?.status === 'failed') {
          setNotice(res?.error || `Failed to build "${ceremonyTitle}" ZIP.`);
        }
      } catch (err: any) {
        setNotice(err?.message || 'Unable to check ceremony archive status');
      }
    }, 2500);
  };

  const handleBuildZip = async (ceremonyId: string, ceremonyTitle: string, forceRebuild = false) => {
    setBusy(true);
    setNotice(null);
    try {
      const out = await weddingApiFetch(
        `/planner/weddings/${encodeURIComponent(wedding._id)}/memories/zip/${encodeURIComponent(ceremonyId)}`,
        {
          method: 'POST',
          body: JSON.stringify({ rebuild: forceRebuild }),
        }
      );
      setCeremonyZipState((prev) => ({ ...prev, [ceremonyId]: out }));
      if (out?.status === 'ready' && out?.signedDownloadUrl) {
        window.open(out.signedDownloadUrl, '_blank', 'noopener,noreferrer');
        setNotice(`Built ZIP archive for "${ceremonyTitle}" (${out.fileCount ?? 0} files)`);
        await onRefresh();
      } else if (out?.status === 'building') {
        setNotice(`Building ZIP archive for "${ceremonyTitle}" in background...`);
        pollCeremonyZipUntilReady(ceremonyId, ceremonyTitle, 0);
      } else if (out?.status === 'failed') {
        setNotice(out?.error || `Failed to build "${ceremonyTitle}" ZIP.`);
      }
    } catch (err: any) {
      setNotice(err?.message || 'Unable to build ceremony archive');
    } finally {
      setBusy(false);
    }
  };

  const handlePublishMemories = async () => {
    setBusy(true);
    setNotice(null);
    try {
      await weddingApiFetch(`/planner/weddings/${encodeURIComponent(wedding._id)}/memories/publish`, {
        method: 'POST',
        body: JSON.stringify({ openHighlightsToAll: true, sendWhatsAppBroadcast: false }),
      });
      setNotice('Post-Wedding Memories Mode published live');
      await onRefresh();
    } catch (err: any) {
      setNotice(err?.message || 'Unable to switch to Post-Wedding Memories mode');
    } finally {
      setBusy(false);
    }
  };

  const coupleTitle =
    wedding?.coupleNames?.partner1 && wedding?.coupleNames?.partner2
      ? `${wedding.coupleNames.partner1} & ${wedding.coupleNames.partner2}`
      : wedding?.title || 'Wedding Celebration';

  return (
    <div className="flex-1 min-h-0 flex flex-col gap-3 overflow-y-auto scrollbar-none pb-24 lg:pb-6">
      <SalonKpiStrip visible={showKpiWidgets} columns={4}>
        <SalonKpiCard
          label="ID & Ticket Purge"
          value={`${wedding.idRetentionDays || 10} ${pluralize(wedding.idRetentionDays || 10, 'Day')}`}
          subtext="Post-wedding Guest ID Proof auto-purge"
          tone="coral"
        />
        <SalonKpiCard
          label={`${wedding.galleryRetentionDays || 45}-Day Archive Countdown`}
          value={countdownMeta.headline}
          subtext={countdownMeta.subtext}
          tone="teal"
        />
        <SalonKpiCard
          label="Official Pro Album"
          value={wedding.officialAlbumUrl ? 'Linked' : 'Not Linked'}
          subtext={wedding.officialAlbumLabel || 'Google Drive / Pixieset / Kwikpic'}
          tone={wedding.officialAlbumUrl ? 'mint' : 'amber'}
        />
        <SalonKpiCard
          label="Portal Phase"
          value={wedding.status === 'post_wedding' ? 'Memories' : 'Celebration'}
          subtext={`Host Proof: ${wedding.eSignApproval?.approved ? 'Approved' : 'Pending'}`}
          tone="purple"
        />
      </SalonKpiStrip>

      {notice && (
        <div className="rounded-xl bg-amber-500/[0.08] dark:bg-amber-500/[0.11] border border-amber-500/25 px-3.5 py-2 text-xs font-medium text-amber-950 dark:text-amber-200 flex items-center justify-between gap-2 shrink-0">
          <span>{notice}</span>
          <button
            type="button"
            aria-label="Dismiss notice"
            data-tahoe-tooltip="Dismiss"
            onClick={() => setNotice(null)}
            className="tahoe-touch-target relative cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-3 items-start">
        {/* Left: Retention Timers + Official Photographer Album Link */}
        <form
          onSubmit={handleSaveRetention}
          className="salon-tahoe-grid-card rounded-2xl p-4 space-y-4"
        >
          <div>
            <h3 className="text-sm font-semibold text-slate-950 dark:text-white flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-teal-600 dark:text-teal-400" />
              Retention Countdown &amp; Official Photographer Album
            </h3>
            <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">
              Guest IDs purge quickly while Moments &amp; ceremony ZIPs stay downloadable for 45 days. Link external DSLR albums at zero storage cost.
            </p>
          </div>

          {/* 45-Day Post-Wedding Archive Countdown Pill */}
          <div className="salon-tahoe-inset-well rounded-xl p-3 flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex items-center gap-2">
              <Clock className="w-4 h-4 text-teal-600 dark:text-teal-400 shrink-0" />
              <div>
                <p className="text-xs font-semibold text-slate-900 dark:text-white">
                  Memories Download Countdown
                </p>
                <p className="text-[11px] text-slate-500 dark:text-zinc-400 tabular-nums">
                  {countdownMeta.subtext}
                </p>
              </div>
            </div>
            <span className="px-2.5 py-1 rounded-lg bg-teal-50 dark:bg-teal-950/40 text-teal-700 dark:text-teal-300 text-xs font-bold tabular-nums">
              {countdownMeta.headline}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="flex flex-col gap-1">
              <span className="text-xs font-semibold text-slate-700 dark:text-zinc-300">
                ID Docs &amp; Tickets Purge (Days)
              </span>
              <input
                type="number"
                min={1}
                max={365}
                value={idDaysInput}
                onChange={(e) => setIdDaysInput(e.target.value)}
                onBlur={() => setIdDaysInput(String(idDays))}
                className={`${WEDDING_SLATE_INPUT_CLASS} tabular-nums`}
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-xs font-semibold text-slate-700 dark:text-zinc-300">
                Gallery &amp; ZIP Window (Default 45d)
              </span>
              <input
                type="number"
                min={1}
                max={365}
                value={galleryDaysInput}
                onChange={(e) => setGalleryDaysInput(e.target.value)}
                onBlur={() => setGalleryDaysInput(String(galleryDays))}
                className={`${WEDDING_SLATE_INPUT_CLASS} tabular-nums`}
              />
            </label>
          </div>

          {/* Official Photographer Album Link (Google Drive / Pixieset / Kwikpic) */}
          <div className="pt-2 border-t border-slate-200/70 dark:border-white/[0.08] space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-900 dark:text-white inline-flex items-center gap-1.5">
                <Camera className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                Official Photographer Album Link (Optional)
              </span>
              {officialAlbumUrl.trim() && /^https:\/\//i.test(officialAlbumUrl.trim()) && (
                <a
                  href={officialAlbumUrl.trim()}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-[11px] font-semibold text-teal-700 dark:text-teal-300 inline-flex items-center gap-1 hover:underline"
                >
                  <span>Open Google Photos / Drive Album</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              )}
            </div>
            <label className="flex flex-col gap-1">
              <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">
                Album Card Title (Shown inside Guest Moments)
              </span>
              <input
                type="text"
                value={officialAlbumLabel}
                onChange={(e) => setOfficialAlbumLabel(e.target.value)}
                placeholder="Official Photographer Gallery"
                className={WEDDING_SLATE_INPUT_CLASS}
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">
                External Album URL (Google Drive, Pixieset, Kwikpic — https://)
              </span>
              <input
                type="url"
                value={officialAlbumUrl}
                onChange={(e) => setOfficialAlbumUrl(e.target.value)}
                placeholder="https://gallery.pixieset.com/ananya-kabir"
                className={WEDDING_SLATE_INPUT_CLASS}
              />
            </label>
          </div>

          {!isReadOnly && (
            <div className="flex justify-end">
              <button
                type="submit"
                data-wedding-mutating="true"
                disabled={busy}
                className="h-9 px-4 rounded-xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-700 text-white text-xs font-semibold cursor-pointer transition disabled:opacity-50"
              >
                {busy ? 'Saving' : 'Save Retention & Album Link'}
              </button>
            </div>
          )}
        </form>

        {/* Right: Printable Table QR Card (100% Theme-Token Driven via themeEngine.ts) */}
        <section className="salon-tahoe-grid-card rounded-2xl p-4 space-y-3.5">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-slate-950 dark:text-white flex items-center gap-1.5">
                <QrCode className="w-4 h-4 text-teal-600 dark:text-teal-400" />
                Printable Table QR Card (Guest Photo Uploads)
              </h3>
              <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">
                Auto-styled from your active wedding theme tokens — print for dining tables &amp; cocktail bars
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              {!isReadOnly && (
                <button
                  type="button"
                  disabled={tableQrBusy}
                  onClick={() => void handleToggleTableQr()}
                  className={`h-8 px-3 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 ${
                    wedding?.tableQrEnabled === false
                      ? 'bg-amber-100 dark:bg-amber-950/50 text-amber-900 dark:text-amber-200 border border-amber-300/60'
                      : 'salon-tahoe-control-pill text-slate-700 dark:text-zinc-200'
                  }`}
                >
                  <span>
                    {tableQrBusy
                      ? 'Updating...'
                      : !wedding?.tableQrToken
                      ? 'Activate Zero-OTP QR'
                      : wedding?.tableQrEnabled === false
                      ? 'Resume Table QR'
                      : 'Pause Table QR'}
                  </span>
                </button>
              )}
              <button
                type="button"
                onClick={handleDownloadTableQrSvg}
                className="h-8 px-3 rounded-xl salon-tahoe-control-pill text-xs font-semibold text-slate-700 dark:text-zinc-200 inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>SVG</span>
              </button>
              <button
                type="button"
                onClick={handlePrintTableCard}
                className="h-8 px-3 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Print Card</span>
              </button>
            </div>
          </div>

          {/* Live Theme-Token Preview (zero hardcoded colors) */}
          <div
            style={themeVars}
            className="rounded-2xl p-5 border-2 text-center space-y-3 transition-colors"
            data-theme-preview="table-qr"
          >
            <div
              className="rounded-2xl p-5 border space-y-3"
              style={{
                backgroundColor: 'var(--wed-bg)',
                borderColor: 'var(--wed-accent)',
                color: 'var(--wed-ink)',
              }}
            >
              <p
                className="text-[10.5px] font-bold uppercase tracking-[0.16em]"
                style={{ color: 'var(--wed-primary)' }}
              >
                {wedding?.sacredCrest || 'Capture & Share Our Celebration'}
              </p>
              <div>
                <h4 className="text-lg font-bold leading-tight" style={{ color: 'var(--wed-ink)' }}>
                  {coupleTitle}
                </h4>
                <p className="text-[11.5px] mt-1" style={{ color: 'var(--wed-muted-ink)' }}>
                  Scan to share candid photos, videos &amp; blessings straight to our live Moments Wall
                </p>
              </div>
              <div
                ref={tableQrRef}
                className="inline-flex p-3 rounded-2xl bg-white border shadow-2xs"
                style={{ borderColor: 'var(--wed-accent)' }}
              >
                <WeddingQrCode
                  value={momentsUploadUrl}
                  size={132}
                  fgColor={themeTokens.ink}
                  ariaLabel={`Table upload QR for ${coupleTitle}`}
                />
              </div>
              <p className="text-[11px] font-semibold" style={{ color: 'var(--wed-primary)' }}>
                No app download · Opens Moments Upload instantly
              </p>
            </div>
          </div>
        </section>
      </div>

      {/* Post-Wedding Memories Mode & Ceremony Streaming ZIP Builders */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
        <section className="salon-tahoe-grid-card rounded-2xl p-4 space-y-3">
          <div>
            <h3 className="text-sm font-semibold text-slate-950 dark:text-white flex items-center gap-1.5">
              <Sparkles className="w-4 h-4 text-teal-600 dark:text-teal-400" />
              Memories &amp; Draft Approvals
            </h3>
            <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">
              Publish custom drafts or switch guest portals to Keepsake Mode
            </p>
          </div>
          <div className="space-y-2 text-xs">
            <div className="salon-tahoe-inset-well rounded-xl p-3 flex items-center justify-between gap-2">
              <div>
                <p className="font-semibold text-slate-900 dark:text-white">Custom Invite Status</p>
                <p className="text-[11px] text-slate-500 dark:text-zinc-400 capitalize">
                  {wedding.customInviteMedia?.status || 'none'}
                </p>
              </div>
              {wedding.customInviteMedia?.status === 'host_draft' && !isReadOnly && (
                <button
                  type="button"
                  data-wedding-mutating="true"
                  disabled={busy}
                  onClick={handlePublishDraftInvite}
                  className="h-8 px-3 rounded-xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-700 text-white text-xs font-semibold cursor-pointer"
                >
                  Publish Draft
                </button>
              )}
            </div>
            <div className="salon-tahoe-inset-well rounded-xl p-3 flex items-center justify-between gap-2">
              <div>
                <p className="font-semibold text-slate-900 dark:text-white">Keepsake Mode</p>
                <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                  Opens highlights &amp; ZIP downloads
                </p>
              </div>
              <button
                type="button"
                data-wedding-mutating="true"
                disabled={busy || isReadOnly || wedding.status === 'post_wedding'}
                onClick={(e) => setKeepsakeAnchorEl(e.currentTarget)}
                className="h-8 px-3 rounded-xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-55 disabled:cursor-not-allowed"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>{wedding.status === 'post_wedding' ? 'Published' : 'Activate'}</span>
              </button>
            </div>
          </div>
        </section>

        <section className="lg:col-span-2 salon-tahoe-grid-card rounded-2xl p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-slate-950 dark:text-white flex items-center gap-1.5">
                <Archive className="w-4 h-4 text-teal-600 dark:text-teal-400" />
                Ceremony &amp; Master Keepsake ZIP Archives
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-zinc-400 mt-0.5 tabular-nums">
                {masterArchiveState?.status === 'building'
                  ? 'Building Master Keepsake ZIP in the background'
                  : masterArchiveState?.status === 'failed'
                    ? `Build failed: ${masterArchiveState?.error || 'Try again'}`
                    : masterArchiveState?.status === 'ready'
                      ? `Master ZIP ready (${masterArchiveState?.fileCount ?? 0} ${pluralize(masterArchiveState?.fileCount ?? 0, 'file')})`
                      : 'Async R2 archive generation — guests download individual photos cleanly from Moments.'}
              </p>
            </div>
            {!isReadOnly && (
              <div className="flex flex-wrap items-center gap-2">
                {masterArchiveState?.status === 'ready' && (
                  <button
                    type="button"
                    data-wedding-mutating="true"
                    disabled={busy}
                    onClick={() => handleDownloadMasterArchive(true)}
                    className="h-8 px-3 rounded-xl salon-tahoe-control-pill text-xs font-semibold text-slate-700 dark:text-zinc-200 inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>Rebuild</span>
                  </button>
                )}
                <button
                  type="button"
                  data-wedding-mutating="true"
                  disabled={
                    busy ||
                    masterArchiveState?.status === 'building' ||
                    (masterArchiveState?.status !== 'ready' && !masterConsent)
                  }
                  onClick={() => handleDownloadMasterArchive(false)}
                  className="h-8 px-3 rounded-xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>
                    {masterArchiveState?.status === 'building'
                      ? 'Preparing ZIP'
                      : masterArchiveState?.status === 'failed'
                        ? 'Retry Master ZIP'
                        : 'Download Master ZIP'}
                  </span>
                </button>
              </div>
            )}
          </div>

          <WeddingTahoeToggle
            checked={masterConsent}
            onChange={setMasterConsent}
            disabled={isReadOnly}
            compact
            label="Guest Privacy Consent Confirmed"
            description="Required before compiling guest Moments photos/videos into a bulk Master Keepsake ZIP for the host family."
          />

          {ceremonies.length === 0 ? (
            <div className="salon-tahoe-inset-well rounded-xl p-5 text-center text-xs text-slate-500 dark:text-zinc-400">
              No ceremonies added yet — ceremony keepsake ZIP builders will appear here automatically.
            </div>
          ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {ceremonies.map((c) => {
              const cid = String(c._id);
              const zipMeta = ceremonyZipState[cid] || c.zipArchive || { status: 'idle' };
              const zipStatus = zipMeta?.status || 'idle';
              const fCount = zipMeta?.fileCount ?? 0;
              return (
                <div
                  key={cid}
                  className="salon-tahoe-inset-well rounded-xl p-3 flex flex-col justify-between gap-2.5"
                >
                  <div>
                    <p className="text-xs font-semibold text-slate-900 dark:text-white">{c.title}</p>
                    <p className="text-[11px] text-slate-500 dark:text-zinc-400 capitalize tabular-nums">
                      {zipStatus === 'building'
                        ? 'Building ZIP'
                        : zipStatus === 'ready'
                          ? `Ready · ${fCount} ${pluralize(fCount, 'file')}`
                          : zipStatus === 'failed'
                            ? 'Build failed'
                            : c.phaseKey}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      data-wedding-mutating="true"
                      disabled={busy || isReadOnly || zipStatus === 'building'}
                      onClick={() => handleBuildZip(cid, c.title, false)}
                      className="flex-1 h-8 rounded-xl salon-tahoe-control-pill text-xs font-semibold text-slate-800 dark:text-zinc-100 cursor-pointer disabled:opacity-50"
                    >
                      {zipStatus === 'building'
                        ? 'Preparing'
                        : zipStatus === 'ready'
                          ? 'Download ZIP'
                          : zipStatus === 'failed'
                            ? 'Retry ZIP'
                            : 'Build Ceremony ZIP'}
                    </button>
                    {zipStatus === 'ready' && !isReadOnly && (
                      <button
                        type="button"
                        data-wedding-mutating="true"
                        disabled={busy}
                        onClick={() => handleBuildZip(cid, c.title, true)}
                        aria-label={`Rebuild ${c.title} ZIP`}
                        data-tahoe-tooltip="Rebuild ZIP"
                        className="h-8 w-8 rounded-xl salon-tahoe-control-pill text-slate-700 dark:text-zinc-200 inline-flex items-center justify-center cursor-pointer"
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
          )}
        </section>
      </div>

      <TahoeConfirmPopover
        open={Boolean(keepsakeAnchorEl)}
        anchorEl={keepsakeAnchorEl}
        title="Activate Post-Wedding Keepsake Mode?"
        description="This switches guest & host portals permanently to post-wedding Highlights and ZIP archive mode and cannot be undone from this toggle."
        confirmLabel="Activate Keepsake Mode"
        tone="warning"
        isBusy={busy}
        onCancel={() => setKeepsakeAnchorEl(null)}
        onConfirm={() => {
          setKeepsakeAnchorEl(null);
          void handlePublishMemories();
        }}
      />
    </div>
  );
}
