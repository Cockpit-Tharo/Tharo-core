'use client';

import React, { useEffect, useState } from 'react';
import { Archive, CheckCircle2, Download, ShieldCheck, Sparkles, X } from 'lucide-react';
import { weddingApiFetch } from '@/weds/lib/apiClient';
import { SalonKpiCard, SalonKpiStrip } from '@/components/salon/shared/SalonKpiStrip';

interface WeddingRetentionArchiveViewProps {
  wedding: any;
  ceremonies: any[];
  showKpiWidgets: boolean;
  onRefresh: () => Promise<void> | void;
}

export function WeddingRetentionArchiveView({
  wedding,
  ceremonies,
  showKpiWidgets,
  onRefresh,
}: WeddingRetentionArchiveViewProps) {
  const [idDays, setIdDays] = useState<number>(wedding.idRetentionDays || 10);
  const [galleryDays, setGalleryDays] = useState<number>(wedding.galleryRetentionDays || 45);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    setIdDays(wedding.idRetentionDays || 10);
    setGalleryDays(wedding.galleryRetentionDays || 45);
    setNotice(null);
  }, [wedding?._id, wedding?.idRetentionDays, wedding?.galleryRetentionDays]);

  const handleDownloadMasterArchive = async () => {
    setBusy(true);
    setNotice(null);
    try {
      const out = await weddingApiFetch(
        `/planner/weddings/${encodeURIComponent(wedding._id)}/archive/download`
      );
      if (out?.signedDownloadUrl) {
        window.open(out.signedDownloadUrl, '_blank', 'noopener,noreferrer');
      }
      setNotice(`Master keepsake ZIP ready (${out?.fileCount ?? 0} files) — download started.`);
      await onRefresh();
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
        }),
      });
      setNotice(`Retention schedule updated — ID docs: ${idDays}d, Gallery & ZIPs: ${galleryDays}d`);
      await onRefresh();
    } catch (err: any) {
      setNotice(err?.message || 'Unable to update retention policy');
    } finally {
      setBusy(false);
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

  const handleBuildZip = async (ceremonyId: string, ceremonyTitle: string) => {
    setBusy(true);
    setNotice(null);
    try {
      const out = await weddingApiFetch(
        `/planner/weddings/${encodeURIComponent(wedding._id)}/memories/zip/${encodeURIComponent(ceremonyId)}`,
        { method: 'POST' }
      );
      if (out?.signedDownloadUrl) {
        window.open(out.signedDownloadUrl, '_blank', 'noopener,noreferrer');
      }
      setNotice(`Built ZIP archive for "${ceremonyTitle}" (${out.fileCount ?? 0} files)`);
      await onRefresh();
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

  return (
    <div className="flex-1 min-h-0 flex flex-col gap-3 overflow-y-auto scrollbar-none pb-2">
      <SalonKpiStrip visible={showKpiWidgets} columns={4}>
        <SalonKpiCard
          label="ID & Ticket Purge"
          value={`${wedding.idRetentionDays || 10} Days`}
          subtext="Post-wedding DPDP auto-purge"
          tone="coral"
        />
        <SalonKpiCard
          label="Gallery & ZIP Vault"
          value={`${wedding.galleryRetentionDays || 45} Days`}
          subtext="Independent keepsake window"
          tone="teal"
        />
        <SalonKpiCard
          label="Host E-Sign Proof"
          value={wedding.eSignApproval?.approved ? 'Approved' : 'Pending'}
          subtext={wedding.eSignApproval?.approvedByName || 'Awaiting Host sign-off'}
          tone={wedding.eSignApproval?.approved ? 'mint' : 'amber'}
        />
        <SalonKpiCard
          label="Portal Phase"
          value={wedding.status === 'post_wedding' ? 'Memories' : 'Celebration'}
          subtext={`Invite media: ${wedding.customInviteMedia?.status || 'none'}`}
          tone="purple"
        />
      </SalonKpiStrip>

      {notice && (
        <div className="rounded-xl bg-amber-50/90 dark:bg-amber-950/35 border border-amber-200/80 dark:border-amber-500/25 px-3.5 py-2 text-xs font-medium text-amber-950 dark:text-amber-200 flex items-center justify-between gap-2 shrink-0">
          <span>{notice}</span>
          <button type="button" aria-label="Dismiss notice" onClick={() => setNotice(null)} className="cursor-pointer">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
        <form
          onSubmit={handleSaveRetention}
          className="salon-tahoe-grid-card rounded-2xl p-4 space-y-4"
        >
          <div>
            <h3 className="text-sm font-semibold text-slate-950 dark:text-white flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-teal-600 dark:text-teal-400" />
              Split Data Retention Policy
            </h3>
            <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">
              Sensitive guest IDs &amp; travel tickets purge quickly while BTS albums and ceremony ZIPs remain downloadable longer.
            </p>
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
                value={idDays}
                onChange={(e) => setIdDays(Number(e.target.value))}
                className="h-9 rounded-xl bg-white/82 dark:bg-white/[0.05] border border-slate-200/85 dark:border-white/10 px-3 text-xs tabular-nums text-slate-900 dark:text-white"
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-xs font-semibold text-slate-700 dark:text-zinc-300">
                BTS &amp; Gallery ZIP Purge (Days)
              </span>
              <input
                type="number"
                min={1}
                max={365}
                value={galleryDays}
                onChange={(e) => setGalleryDays(Number(e.target.value))}
                className="h-9 rounded-xl bg-white/82 dark:bg-white/[0.05] border border-slate-200/85 dark:border-white/10 px-3 text-xs tabular-nums text-slate-900 dark:text-white"
              />
            </label>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={busy}
              className="h-9 px-4 rounded-xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 text-white text-xs font-semibold cursor-pointer transition"
            >
              Save Retention Timers
            </button>
          </div>
        </form>

        <section className="salon-tahoe-grid-card rounded-2xl p-4 space-y-4">
          <div>
            <h3 className="text-sm font-semibold text-slate-950 dark:text-white flex items-center gap-1.5">
              <Sparkles className="w-4 h-4 text-teal-600 dark:text-teal-400" />
              Post-Wedding Memories &amp; Draft Approvals
            </h3>
            <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">
              Publish Host custom invite drafts or transition the entire guest portal into Post-Wedding Keepsake Mode.
            </p>
          </div>

          <div className="space-y-2.5 text-xs">
            <div className="salon-tahoe-inset-well rounded-xl p-3 flex items-center justify-between gap-2">
              <div>
                <p className="font-semibold text-slate-900 dark:text-white">Custom Invite Card Status</p>
                <p className="text-[11px] text-slate-500 dark:text-zinc-400 capitalize">
                  {wedding.customInviteMedia?.status || 'none'}
                </p>
              </div>
              {wedding.customInviteMedia?.status === 'host_draft' && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={handlePublishDraftInvite}
                  className="h-8 px-3 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold cursor-pointer"
                >
                  Publish Host Draft
                </button>
              )}
            </div>

            <div className="salon-tahoe-inset-well rounded-xl p-3 flex items-center justify-between gap-2">
              <div>
                <p className="font-semibold text-slate-900 dark:text-white">Post-Wedding Keepsake Mode</p>
                <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                  Opens highlights &amp; ceremony ZIP downloads for guests
                </p>
              </div>
              <button
                type="button"
                disabled={busy}
                onClick={handlePublishMemories}
                className="h-8 px-3 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>{wedding.status === 'post_wedding' ? 'Published' : 'Switch to Memories'}</span>
              </button>
            </div>
          </div>
        </section>
      </div>

      {/* Ceremony Streaming ZIP Builders + Master Keepsake Download */}
      <section className="salon-tahoe-grid-card rounded-2xl p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-semibold text-slate-950 dark:text-white flex items-center gap-1.5">
            <Archive className="w-4 h-4 text-teal-600 dark:text-teal-400" />
            Ceremony &amp; Master Keepsake ZIP Archives
          </h3>
          <button
            type="button"
            disabled={busy}
            onClick={handleDownloadMasterArchive}
            className="h-8 px-3 rounded-xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Download Master Keepsake ZIP</span>
          </button>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
          {ceremonies.map((c) => (
            <div
              key={String(c._id)}
              className="salon-tahoe-inset-well rounded-xl p-3 flex flex-col justify-between gap-2.5"
            >
              <div>
                <p className="text-xs font-semibold text-slate-900 dark:text-white">{c.title}</p>
                <p className="text-[11px] text-slate-500 dark:text-zinc-400 capitalize">{c.phaseKey}</p>
              </div>
              <button
                type="button"
                disabled={busy}
                onClick={() => handleBuildZip(String(c._id), c.title)}
                className="h-8 rounded-xl border border-slate-200/85 dark:border-white/10 bg-white dark:bg-white/[0.06] text-xs font-semibold text-slate-800 dark:text-zinc-100 hover:bg-slate-100 dark:hover:bg-white/10 cursor-pointer"
              >
                Build ZIP
              </button>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
