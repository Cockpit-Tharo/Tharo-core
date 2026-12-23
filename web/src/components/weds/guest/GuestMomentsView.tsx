'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Download,
  ExternalLink,
  Heart,
  HeartHandshake,
  MessageSquareHeart,
  Sparkles,
  X,
} from 'lucide-react';
import { GuestBottomNavShell } from './GuestBottomNavShell';
import { useGuestPortalData } from './useGuestPortalData';
import { useWeddingLocale } from '../WeddingLocaleProvider';
import { weddingApiFetch } from '@/weds/lib/apiClient';
import { GuestBottomSheet } from './GuestBottomSheet';
import { GuestMomentsGamesPanel } from './GuestMomentsGamesPanel';
import {
  formatBytesCompact,
  prepareMediaForUpload,
  putFileWithProgress,
} from '@/weds/lib/mediaUploadHelpers';
import { formatShortVenueTime } from '../shared/consumerHelpers';

interface GuestMomentsViewProps {
  slug: string;
  host: string;
  weddingId: string;
  coupleLabel: string;
}

function computeArchiveDaysRemaining(wedding: any): number | null {
  if (!wedding) return null;
  const retentionDays = Number(wedding.galleryRetentionDays ?? 45);
  let purgeMs: number | null = null;
  if (wedding.galleryPurgeScheduledFor) {
    const dt = new Date(wedding.galleryPurgeScheduledFor).getTime();
    if (!Number.isNaN(dt)) purgeMs = dt;
  } else if (wedding.endDate) {
    const endMs = new Date(wedding.endDate).getTime();
    if (!Number.isNaN(endMs)) {
      purgeMs = endMs + retentionDays * 24 * 3600 * 1000;
    }
  }
  if (!purgeMs) return retentionDays;
  const diffDays = Math.ceil((purgeMs - Date.now()) / (24 * 3600 * 1000));
  return Math.max(0, diffDays);
}

/**
 * Phase 3B Luxury Guest Moments (`Feed | Games | Blessings`):
 * - 100% `--wed-*` theme-token driven (zero hardcoded theme colors)
 * - Official Photographer Album banner + live 45-day archive countdown pill
 * - Client-side image compression (<= 2048px) & video guardrails (<= 50MB, <= 60s + poster thumbnail)
 * - Instant optimistic `:heart` toggles hydrated from backend `viewerHasLiked` (`${householdId}:heart`)
 * - Tap-to-advance BTS Stories Viewer, Interactive Games + Unified Leaderboard, and Blessings Wall
 */
export function GuestMomentsView({ slug, host, weddingId, coupleLabel }: GuestMomentsViewProps) {
  const { activeLocale, t } = useWeddingLocale();
  const { data, loading, error, isOffline, reload } = useGuestPortalData(slug, weddingId);

  const [momentsTab, setMomentsTab] = useState<'feed' | 'games' | 'blessings'>('feed');
  const [caption, setCaption] = useState('');
  const [uploadingCam, setUploadingCam] = useState(false);
  const [uploadStage, setUploadStage] = useState<string>('');
  const [uploadProgress, setUploadProgress] = useState<number>(0);
  const [notice, setNotice] = useState<string | null>(null);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [zipLoadingId, setZipLoadingId] = useState<string | null>(null);
  const [selectMode, setSelectMode] = useState(false);
  const [selectedPostIds, setSelectedPostIds] = useState<Record<string, boolean>>({});
  const [downloadingBatch, setDownloadingBatch] = useState(false);
  const zipPollTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (zipPollTimerRef.current) window.clearTimeout(zipPollTimerRef.current);
    };
  }, []);

  // Optimistic `:heart` state keyed by postId
  const [optimisticHearts, setOptimisticHearts] = useState<
    Record<string, { liked: boolean; count: number }>
  >({});

  // Full-screen BTS Story Viewer state
  const [activeStoryIndex, setActiveStoryIndex] = useState<number | null>(null);

  // Write a Blessing bottom sheet state
  const [blessingSheetOpen, setBlessingSheetOpen] = useState(false);
  const [blessingAuthor, setBlessingAuthor] = useState('');
  const [blessingRelation, setBlessingRelation] = useState('');
  const [blessingMessage, setBlessingMessage] = useState('');
  const [submittingBlessing, setSubmittingBlessing] = useState(false);
  const [blessingError, setBlessingError] = useState<string | null>(null);

  const wedding = data?.wedding;
  const household = data?.household;
  const venueTz = wedding?.venueTimezone || 'Asia/Kolkata';
  const isMomentsViewer = data?.role === 'MOMENTS_VIEWER' || Boolean(data?.isMomentsViewer);
  const isReadOnlyPreview = Boolean(
    data?.isPlannerDemoPreview || data?.role === 'HOST' || data?.role === 'PLANNER' || isMomentsViewer
  );
  const baseBtsFeed: any[] = data?.unlockedDetails?.btsFeed || [];
  const baseBlessingsFeed: any[] = data?.unlockedDetails?.blessingsFeed || [];
  const [extraMedia, setExtraMedia] = useState<any[]>([]);
  const [mediaPage, setMediaPage] = useState(1);
  const [hasMoreMedia, setHasMoreMedia] = useState(true);
  const [loadingMoreMedia, setLoadingMoreMedia] = useState(false);

  const [extraBlessings, setExtraBlessings] = useState<any[]>([]);
  const [blessingsPage, setBlessingsPage] = useState(1);
  const [hasMoreBlessings, setHasMoreBlessings] = useState(true);
  const [loadingMoreBlessings, setLoadingMoreBlessings] = useState(false);

  const btsFeed = useMemo(() => {
    const seen = new Set<string>();
    const out: any[] = [];
    for (const p of [...baseBtsFeed, ...extraMedia]) {
      const id = String(p._id);
      if (seen.has(id)) continue;
      seen.add(id);
      out.push(p);
    }
    return out;
  }, [baseBtsFeed, extraMedia]);

  const blessingsFeed = useMemo(() => {
    const seen = new Set<string>();
    const out: any[] = [];
    for (const b of [...baseBlessingsFeed, ...extraBlessings]) {
      const id = String(b.blessingId || `${b.authorName}-${b.createdAt}`);
      if (seen.has(id)) continue;
      seen.add(id);
      out.push(b);
    }
    return out;
  }, [baseBlessingsFeed, extraBlessings]);

  const handleLoadMoreMedia = async () => {
    setLoadingMoreMedia(true);
    try {
      const nextPage = mediaPage + 1;
      const res = await weddingApiFetch<{ items?: any[]; hasMore?: boolean }>(
        `/guest/portal/${encodeURIComponent(slug)}/me/media?page=${nextPage}&limit=24`
      );
      if (Array.isArray(res?.items) && res.items.length > 0) {
        setExtraMedia((prev) => [...prev, ...res.items!]);
        setMediaPage(nextPage);
      }
      setHasMoreMedia(Boolean(res?.hasMore));
    } catch {
      setHasMoreMedia(false);
    } finally {
      setLoadingMoreMedia(false);
    }
  };

  const handleLoadMoreBlessings = async () => {
    setLoadingMoreBlessings(true);
    try {
      const nextPage = blessingsPage + 1;
      const res = await weddingApiFetch<{ items?: any[]; hasMore?: boolean }>(
        `/guest/portal/${encodeURIComponent(slug)}/me/blessings?page=${nextPage}&limit=24`
      );
      if (Array.isArray(res?.items) && res.items.length > 0) {
        setExtraBlessings((prev) => [...prev, ...res.items!]);
        setBlessingsPage(nextPage);
      }
      setHasMoreBlessings(Boolean(res?.hasMore));
    } catch {
      setHasMoreBlessings(false);
    } finally {
      setLoadingMoreBlessings(false);
    }
  };
  const games: any[] = isMomentsViewer ? [] : (data?.unlockedDetails?.games || []);
  const visibleCeremonies: any[] = isMomentsViewer ? [] : (data?.ceremonyView?.visibleCeremonies || []);
  const isPostWedding = wedding?.status === 'post_wedding' || wedding?.status === 'archived';

  const ceremonyTitleById = useMemo(() => {
    const map = new Map<string, string>();
    for (const c of visibleCeremonies) {
      map.set(String(c._id), c.title);
    }
    return map;
  }, [visibleCeremonies]);

  const stories = useMemo(
    () => btsFeed.filter((p) => p.authorType === 'content_creator' || p.mediaType === 'story_video'),
    [btsFeed]
  );

  // Clear stale optimistic heart overrides once fresh portal data arrives
  useEffect(() => {
    setOptimisticHearts({});
  }, [btsFeed]);

  // Escape & arrow keys for Story Viewer
  useEffect(() => {
    if (activeStoryIndex === null) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setActiveStoryIndex(null);
      if (e.key === 'ArrowRight') {
        setActiveStoryIndex((idx) =>
          idx === null ? null : idx + 1 < stories.length ? idx + 1 : null
        );
      }
      if (e.key === 'ArrowLeft') {
        setActiveStoryIndex((idx) => (idx === null ? null : Math.max(0, idx - 1)));
      }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKey);
    };
  }, [activeStoryIndex, stories.length]);

  const handleToggleHeart = async (post: any) => {
    if (isReadOnlyPreview) return;
    const postId = String(post._id);
    const current = optimisticHearts[postId] || {
      liked: Boolean(post.viewerHasLiked),
      count: Number(post.reactions?.heart || 0),
    };
    const nextLiked = !current.liked;
    const nextCount = Math.max(0, current.count + (nextLiked ? 1 : -1));

    setOptimisticHearts((prev) => ({
      ...prev,
      [postId]: { liked: nextLiked, count: nextCount },
    }));

    try {
      const res = await weddingApiFetch<{ reactions?: { heart?: number }; viewerHasLiked?: boolean }>(
        `/guest/portal/${encodeURIComponent(slug)}/me/media/${encodeURIComponent(postId)}/react`,
        { method: 'POST', body: JSON.stringify({ reaction: 'heart' }) }
      );
      if (res && typeof res.viewerHasLiked === 'boolean') {
        setOptimisticHearts((prev) => ({
          ...prev,
          [postId]: {
            liked: res.viewerHasLiked!,
            count: Number(res.reactions?.heart ?? nextCount),
          },
        }));
      }
    } catch {
      // Roll back optimistic state on error
      setOptimisticHearts((prev) => ({
        ...prev,
        [postId]: current,
      }));
    }
  };

  const handleGuestCamUpload = async (rawFile: File | undefined) => {
    if (!rawFile || isReadOnlyPreview) return;
    setUploadingCam(true);
    setUploadProgress(5);
    setUploadStage('Optimizing on your device...');
    setNotice(null);
    setErrorBanner(null);

    try {
      const prepared = await prepareMediaForUpload(rawFile);
      setUploadProgress(20);

      let thumbnailKey: string | undefined;
      if (prepared.thumbnailFile) {
        setUploadStage('Uploading video cover...');
        const thumbSigned = await weddingApiFetch<{ storageKey: string; uploadUrl: string }>(
          `/guest/portal/${encodeURIComponent(slug)}/me/upload-url`,
          {
            method: 'POST',
            body: JSON.stringify({
              category: 'guest_cam',
              fileName: prepared.thumbnailFile.name,
              mimeType: 'image/jpeg',
              fileSizeBytes: prepared.thumbnailFile.size,
            }),
          }
        );
        await putFileWithProgress(thumbSigned.uploadUrl, prepared.thumbnailFile, 'image/jpeg');
        thumbnailKey = thumbSigned.storageKey;
      }

      setUploadStage(
        prepared.mediaType === 'reel'
          ? `Uploading video (${formatBytesCompact(prepared.finalBytes)})...`
          : `Uploading photo (${formatBytesCompact(prepared.finalBytes)})...`
      );
      const signed = await weddingApiFetch<{ storageKey: string; uploadUrl: string }>(
        `/guest/portal/${encodeURIComponent(slug)}/me/upload-url`,
        {
          method: 'POST',
          body: JSON.stringify({
            category: 'guest_cam',
            fileName: prepared.file.name,
            mimeType: prepared.mimeType,
            fileSizeBytes: prepared.file.size,
          }),
        }
      );

      await putFileWithProgress(signed.uploadUrl, prepared.file, prepared.mimeType, (pct) => {
        setUploadProgress(25 + Math.round(pct * 0.65));
      });

      setUploadStage('Publishing moment...');
      setUploadProgress(95);

      const created = await weddingApiFetch<{ post: { moderationStatus: string } }>(
        `/guest/portal/${encodeURIComponent(slug)}/me/media`,
        {
          method: 'POST',
          body: JSON.stringify({
            storageKey: signed.storageKey,
            ...(thumbnailKey ? { thumbnailKey } : {}),
            mimeType: prepared.mimeType,
            mediaType: prepared.mediaType,
            caption: caption.trim() || undefined,
          }),
        }
      );

      setUploadProgress(100);
      setCaption('');
      setNotice(
        created.post.moderationStatus === 'published'
          ? 'Your moment is now live in the wedding feed!'
          : 'Moment uploaded! It will appear once approved by the host or planner.'
      );
      await reload();
    } catch (err: any) {
      setErrorBanner(err?.message || 'Could not upload moment right now.');
    } finally {
      setUploadingCam(false);
      setUploadStage('');
      setUploadProgress(0);
    }
  };

  const handleSubmitBlessing = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!blessingMessage.trim()) {
      setBlessingError('Please write a short blessing message first.');
      return;
    }
    setSubmittingBlessing(true);
    setBlessingError(null);
    try {
      await weddingApiFetch(`/guest/portal/${encodeURIComponent(slug)}/me/blessings`, {
        method: 'POST',
        body: JSON.stringify({
          authorName: blessingAuthor.trim() || undefined,
          relationshipTag: blessingRelation.trim() || undefined,
          message: blessingMessage.trim(),
        }),
      });
      setBlessingMessage('');
      setBlessingRelation('');
      setBlessingSheetOpen(false);
      setNotice('Your warm blessing has been added to the Couple Guestbook.');
      await reload();
    } catch (err: any) {
      setBlessingError(err?.message || 'Unable to post blessing right now.');
    } finally {
      setSubmittingBlessing(false);
    }
  };

  const pollCeremonyZipStatus = (ceremonyId: string, attempt = 0) => {
    if (attempt >= 30) {
      setZipLoadingId(null);
      setNotice('Ceremony ZIP is still preparing — please tap again in a moment.');
      return;
    }
    zipPollTimerRef.current = window.setTimeout(async () => {
      try {
        const res = await weddingApiFetch<{ status?: string; signedDownloadUrl?: string; error?: string }>(
          `/guest/portal/${encodeURIComponent(slug)}/me/ceremony-zip/${encodeURIComponent(ceremonyId)}?statusOnly=1`
        );
        if (res.status === 'building') {
          pollCeremonyZipStatus(ceremonyId, attempt + 1);
          return;
        }
        if (res.status === 'ready') {
          const downloadRes = await weddingApiFetch<{ signedDownloadUrl?: string }>(
            `/guest/portal/${encodeURIComponent(slug)}/me/ceremony-zip/${encodeURIComponent(ceremonyId)}`
          );
          if (downloadRes.signedDownloadUrl) {
            window.open(downloadRes.signedDownloadUrl, '_blank', 'noopener,noreferrer');
          }
          setZipLoadingId(null);
          return;
        }
        setZipLoadingId(null);
        setErrorBanner(res.error || 'Ceremony ZIP could not be prepared.');
      } catch (err: any) {
        setZipLoadingId(null);
        setErrorBanner(err?.message || 'Ceremony ZIP is not ready yet.');
      }
    }, 2500);
  };

  const handleDownloadCeremonyZip = async (ceremonyId: string) => {
    setZipLoadingId(ceremonyId);
    setErrorBanner(null);
    try {
      const res = await weddingApiFetch<{ status?: string; signedDownloadUrl?: string; error?: string }>(
        `/guest/portal/${encodeURIComponent(slug)}/me/ceremony-zip/${encodeURIComponent(ceremonyId)}`
      );
      if (res.status === 'building') {
        pollCeremonyZipStatus(ceremonyId, 0);
        return;
      }
      if (res.signedDownloadUrl) {
        window.open(res.signedDownloadUrl, '_blank', 'noopener,noreferrer');
      } else if (res.status === 'failed') {
        setErrorBanner(res.error || 'Ceremony ZIP failed to prepare.');
      }
      setZipLoadingId(null);
    } catch (err: any) {
      setErrorBanner(err?.message || 'Ceremony ZIP is not ready yet.');
      setZipLoadingId(null);
    }
  };

  const triggerSingleMediaDownload = async (post: any) => {
    const url = post?.signedUrl;
    if (!url) return;
    const ext = post.mimeType?.includes('mp4') ? 'mp4' : post.mimeType?.includes('png') ? 'png' : 'jpg';
    const fileName = `${String(post.authorName || 'moment').replace(/[^a-zA-Z0-9_-]/g, '_')}-${String(post._id).slice(-5)}.${ext}`;
    try {
      const resp = await fetch(url);
      if (!resp.ok) throw new Error('download failed');
      const blob = await resp.blob();
      const objUrl = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = objUrl;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(objUrl), 2500);
    } catch {
      window.open(url, '_blank', 'noopener,noreferrer');
    }
  };

  const handleBatchDownloadSelected = async () => {
    const selected = btsFeed.filter(
      (p) => selectedPostIds[String(p._id)] && p.signedUrl && p.mimeType?.startsWith('image/')
    );
    if (selected.length === 0) return;
    setDownloadingBatch(true);
    try {
      for (let i = 0; i < selected.length; i++) {
        await triggerSingleMediaDownload(selected[i]);
        if (i < selected.length - 1) {
          await new Promise((r) => setTimeout(r, 300));
        }
      }
      setNotice(`${selected.length} ${t('label_guest_photos_videos')}`);
      setSelectMode(false);
      setSelectedPostIds({});
    } finally {
      setDownloadingBatch(false);
    }
  };

  const familyTitle = household?.householdName
    ? `${household.salutation ? `${household.salutation} ` : ''}${household.householdName}`.trim()
    : '';
  const archiveDaysLeft = computeArchiveDaysRemaining(wedding);
  const activeStory =
    activeStoryIndex !== null && stories[activeStoryIndex] ? stories[activeStoryIndex] : null;

  return (
    <GuestBottomNavShell
      slug={slug}
      host={host}
      activeTab="moments"
      coupleLabel={coupleLabel}
      householdName={familyTitle}
      isOffline={isOffline}
      role={data?.role}
      weddingId={weddingId}
      data={data}
      reload={reload}
    >
      {loading && !data ? (
        <div className="space-y-4 animate-pulse">
          <div className="h-24 rounded-3xl bg-[color:var(--wed-surface)]" />
          <div className="h-64 rounded-3xl bg-[color:var(--wed-surface)]" />
        </div>
      ) : error && !data ? (
        <div className="weds-ornamental-card rounded-3xl p-6 text-center text-sm text-[color:var(--wed-badge-danger-ink)]">
          {error}
        </div>
      ) : (
        <div className="space-y-5">
          {/* Calm Moments Header + Editorial Underline Switcher (Feed | Games | Blessings) */}
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 pb-2 border-b border-[color:var(--wed-accent)]/25">
            <div className="space-y-0.5">
              <p className="weds-eyebrow">Shared Album</p>
              <h1 className="weds-editorial-heading text-3xl sm:text-4xl font-semibold leading-tight">{t('title_moments')}</h1>
              <p className="text-xs sm:text-sm text-[color:var(--wed-muted-ink)]">
                {t('msg_moments_subtitle')}
              </p>
            </div>
            <div className="inline-flex self-start items-center gap-5">
              {(
                [
                  { key: 'feed', label: t('pill_feed') },
                  ...(!isMomentsViewer ? [{ key: 'games', label: t('pill_games') }] : []),
                  { key: 'blessings', label: t('pill_blessings') },
                ] as Array<{ key: 'feed' | 'games' | 'blessings'; label: string }>
              ).map((pill) => {
                const active = momentsTab === pill.key;
                return (
                  <button
                    key={pill.key}
                    type="button"
                    onClick={() => setMomentsTab(pill.key)}
                    className={`min-h-[40px] pb-1.5 text-xs tracking-[0.14em] uppercase font-semibold border-b-2 transition-colors cursor-pointer ${
                      active
                        ? 'border-[color:var(--wed-primary)] text-[color:var(--wed-primary)]'
                        : 'border-transparent text-[color:var(--wed-muted-ink)] hover:text-[color:var(--wed-ink)]'
                    }`}
                  >
                    {pill.label}
                  </button>
                );
              })}
            </div>
          </div>

          {notice && (
            <div className="rounded-2xl px-4 py-3 bg-[color:var(--wed-badge-ok-bg)] text-[color:var(--wed-badge-ok-ink)] text-xs sm:text-sm font-semibold">
              {notice}
            </div>
          )}

          {errorBanner && (
            <div className="rounded-2xl px-4 py-3 bg-[color:var(--wed-badge-danger-bg)] text-[color:var(--wed-badge-danger-ink)] text-xs sm:text-sm font-semibold">
              {errorBanner}
            </div>
          )}

          {/* ==================================================================
           * PILL 1: FEED & STORIES
           * ================================================================ */}
          {momentsTab === 'feed' && (
            <div className="space-y-5">
              {/* Official Photographer Album Banner OR Compact 45-Day Archive Countdown */}
              {wedding?.officialAlbumUrl ? (
                <section className="weds-ornamental-card rounded-[20px] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="space-y-1.5">
                    {archiveDaysLeft !== null && (
                      <p className="weds-eyebrow !text-[color:var(--wed-muted-ink)] inline-flex items-center gap-1.5 weds-tabular">
                        <Clock strokeWidth={1.6} className="w-3.5 h-3.5 text-[color:var(--wed-primary)] shrink-0" />
                        <span>
                          {archiveDaysLeft > 0
                            ? `${archiveDaysLeft} ${t('label_days_left_memories')}`
                            : t('label_memories_closing_soon')}
                        </span>
                      </p>
                    )}
                    <h2 className="weds-editorial-heading text-xl font-semibold">
                      {wedding.officialAlbumLabel || t('label_official_album')}
                    </h2>
                    <p className="text-xs text-[color:var(--wed-muted-ink)]">
                      {t('msg_official_album_desc')}
                    </p>
                  </div>

                  {/^https:\/\//i.test(String(wedding.officialAlbumUrl).trim()) && (
                    <a
                      href={String(wedding.officialAlbumUrl).trim()}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="min-h-[44px] px-5 rounded-full bg-[color:var(--wed-primary)] text-[color:var(--wed-primary-ink)] text-sm font-semibold inline-flex items-center justify-center gap-2 shrink-0"
                    >
                      <span>{t('cta_open_album')}</span>
                      <ExternalLink className="w-4 h-4 shrink-0" />
                    </a>
                  )}
                </section>
              ) : archiveDaysLeft !== null ? (
                <div className="px-1">
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[color:var(--wed-muted-ink)] weds-tabular">
                    <Clock strokeWidth={1.6} className="w-3.5 h-3.5 text-[color:var(--wed-accent)] shrink-0" />
                    <span>
                      {archiveDaysLeft > 0
                        ? `${archiveDaysLeft} ${t('label_days_left_memories')}`
                        : t('label_memories_closing_soon')}
                    </span>
                  </span>
                </div>
              ) : null}

              {/* Post-Wedding Ceremony ZIP Downloads */}
              {isPostWedding && !isMomentsViewer && visibleCeremonies.length > 0 && (
                <section className="weds-ornamental-card rounded-[24px] p-4 sm:p-5 space-y-3">
                  <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[color:var(--wed-accent)]">
                    {t('label_download_ceremony_archives')}
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {visibleCeremonies.map((c) => (
                      <button
                        key={String(c._id)}
                        type="button"
                        disabled={zipLoadingId === String(c._id)}
                        onClick={() => handleDownloadCeremonyZip(String(c._id))}
                        className="min-h-[44px] px-4 rounded-full bg-[color:var(--wed-primary)] text-[color:var(--wed-primary-ink)] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                      >
                        <Download className="w-3.5 h-3.5 shrink-0" />
                        <span>
                          {zipLoadingId === String(c._id)
                            ? t('label_preparing_zip')
                            : `${c.localizedTitle?.[activeLocale] || c.title} ZIP`}
                        </span>
                      </button>
                    ))}
                  </div>
                </section>
              )}

              {/* Horizontal Snap-Scrolling BTS Stories Strip — Instagram Luxury Rings */}
              {stories.length > 0 && (
                <section className="space-y-2.5">
                  <p className="weds-eyebrow !text-[color:var(--wed-muted-ink)] px-1">
                    {t('label_bts_stories')}
                  </p>
                  <div className="flex gap-3.5 overflow-x-auto snap-x snap-mandatory pb-2 px-1">
                    {stories.map((s, idx) => {
                      const storyFallbacks = [
                        '/themes/royal-haveli/bg-aangan-mobile.webp',
                        '/themes/royal-haveli/bg-haldi-mobile.webp',
                        '/themes/royal-haveli/bg-sangeet-mobile.webp',
                        '/themes/royal-haveli/bg-mandap-mobile.webp',
                      ];
                      const fallbackImg = storyFallbacks[idx % storyFallbacks.length];
                      const previewImg =
                        s.thumbnailSignedUrl ||
                        (s.mimeType?.startsWith('image/') ? s.signedUrl : null) ||
                        fallbackImg;
                      return (
                        <button
                          key={String(s._id)}
                          type="button"
                          onClick={() => setActiveStoryIndex(idx)}
                          className="w-[74px] shrink-0 snap-start text-center space-y-1.5 cursor-pointer group"
                        >
                          <div className="w-[68px] h-[68px] mx-auto rounded-full p-[2.5px] weds-story-ring group-hover:scale-[1.03] transition-transform">
                            <div className="w-full h-full rounded-full overflow-hidden bg-[#FAF5EB] p-[2px]">
                              <img
                                src={previewImg}
                                alt=""
                                onError={(e) => {
                                  const el = e.currentTarget;
                                  if (el.dataset.fb !== '1') {
                                    el.dataset.fb = '1';
                                    el.src = fallbackImg;
                                  }
                                }}
                                className="w-full h-full object-cover rounded-full"
                              />
                            </div>
                          </div>
                          <p className="text-[11px] font-medium text-[color:var(--wed-ink)] leading-tight truncate">
                            {s.storyTitle || s.authorName}
                          </p>
                        </button>
                      );
                    })}
                  </div>
                </section>
              )}

              {/* Photo / Short Video Uploader with Client-Side Compression & Progress */}
              {!isReadOnlyPreview && (
                <section className="weds-ornamental-card rounded-[26px] p-4 sm:p-5 space-y-3">
                  <div className="flex flex-col sm:flex-row gap-2.5">
                    <input
                      type="text"
                      value={caption}
                      onChange={(e) => setCaption(e.target.value)}
                      placeholder={t('ph_caption_moment')}
                      className="flex-1 min-h-[44px] px-4 rounded-full bg-[color:var(--wed-bg)] border border-[color:var(--wed-accent)]/30 text-base text-[color:var(--wed-ink)]"
                    />
                    <label className="min-h-[44px] px-5 rounded-full bg-[color:var(--wed-primary)] text-[color:var(--wed-primary-ink)] text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer shrink-0">
                      <Camera className="w-4 h-4 shrink-0" />
                      <span>{uploadingCam ? t('label_uploading') : t('cta_share_moment')}</span>
                      <input
                        type="file"
                        accept="image/*,video/mp4,video/quicktime,video/webm"
                        disabled={uploadingCam}
                        className="hidden"
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          e.target.value = '';
                          handleGuestCamUpload(f);
                        }}
                      />
                    </label>
                  </div>

                  {uploadingCam ? (
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs text-[color:var(--wed-muted-ink)] weds-tabular">
                        <span>{uploadStage || t('label_uploading')}</span>
                        <span>{uploadProgress}%</span>
                      </div>
                      <div className="h-2 rounded-full bg-[color:var(--wed-bg)] overflow-hidden">
                        <div
                          className="h-full rounded-full bg-[color:var(--wed-primary)] transition-all duration-200"
                          style={{ width: `${uploadProgress}%` }}
                        />
                      </div>
                    </div>
                  ) : (
                    <p className="text-[11px] text-[color:var(--wed-muted-ink)] px-1">
                      {t('msg_moments_upload_hint')}
                    </p>
                  )}
                </section>
              )}

              {btsFeed.some((p) => p.signedUrl && p.mimeType?.startsWith('image/')) && (
                <div className="flex flex-wrap items-center justify-between gap-2 px-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setSelectMode((v) => !v);
                        setSelectedPostIds({});
                      }}
                      className="min-h-[44px] px-3.5 rounded-full border border-[color:var(--wed-accent)]/35 bg-[color:var(--wed-surface)] text-xs font-semibold text-[color:var(--wed-ink)] cursor-pointer"
                    >
                      {selectMode ? t('cta_cancel_selection') : t('cta_select_photos_save')}
                    </button>
                    {selectMode &&
                      Object.values(selectedPostIds).filter(Boolean).length > 0 && (
                        <button
                          type="button"
                          disabled={downloadingBatch}
                          onClick={handleBatchDownloadSelected}
                          className="min-h-[44px] px-4 rounded-full bg-[color:var(--wed-primary)] text-[color:var(--wed-primary-ink)] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                        >
                          <Download className="w-3.5 h-3.5 shrink-0" />
                          <span>
                            {downloadingBatch
                              ? t('label_saving')
                              : `${t('cta_download_selected')} (${
                                  Object.values(selectedPostIds).filter(Boolean).length
                                })`}
                          </span>
                        </button>
                      )}
                  </div>
                  {selectMode && (
                    <p className="w-full text-[11px] text-[color:var(--wed-muted-ink)]">
                      {t('msg_wa_browser_save_tip')}
                    </p>
                  )}
                </div>
              )}

              {/* Editorial Guest Feed with Optimistic `:heart` Reactions */}
              {btsFeed.length === 0 ? (
                <div className="weds-ornamental-card rounded-[26px] p-10 text-center space-y-2">
                  <Camera className="w-8 h-8 mx-auto text-[color:var(--wed-accent)]" />
                  <p className="weds-editorial-heading text-xl font-semibold">
                    {t('label_gallery_ready')}
                  </p>
                  <p className="text-sm text-[color:var(--wed-muted-ink)]">
                    {t('msg_gallery_ready')}
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {btsFeed.map((post) => {
                    const postId = String(post._id);
                    const heartState = optimisticHearts[postId] || {
                      liked: Boolean(post.viewerHasLiked),
                      count: Number(post.reactions?.heart || 0),
                    };
                    const cerName = post.ceremonyId
                      ? ceremonyTitleById.get(String(post.ceremonyId))
                      : null;
                    const initial = String(post.authorName || 'G').trim().charAt(0).toUpperCase();
                    const isDownloadablePhoto = Boolean(
                      post.signedUrl && post.mimeType?.startsWith('image/')
                    );
                    const isSelected = Boolean(selectedPostIds[postId]);

                    return (
                      <article
                        key={postId}
                        className={`weds-ornamental-card rounded-[18px] overflow-hidden flex flex-col transition ${
                          selectMode && isSelected ? 'ring-2 ring-[color:var(--wed-primary)]' : ''
                        }`}
                      >
                        {/* Author Header — ceremony tag cleanly on its own sub-line so names never truncate */}
                        <div className="px-4 py-3 space-y-1">
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2.5 min-w-0">
                              <span className="w-8 h-8 rounded-full bg-[color:var(--wed-primary)]/12 text-[color:var(--wed-primary)] text-xs font-semibold inline-flex items-center justify-center shrink-0">
                                {initial}
                              </span>
                              <div className="min-w-0">
                                <p className="text-sm font-semibold text-[color:var(--wed-ink)] truncate">
                                  {post.authorName}
                                </p>
                                <p className="text-[11px] text-[color:var(--wed-muted-ink)] weds-tabular">
                                  {formatShortVenueTime(post.createdAt, venueTz)}
                                </p>
                              </div>
                            </div>
                            {selectMode && isDownloadablePhoto && (
                              <button
                                type="button"
                                onClick={() =>
                                  setSelectedPostIds((prev) => ({
                                    ...prev,
                                    [postId]: !prev[postId],
                                  }))
                                }
                                aria-pressed={isSelected}
                                aria-label={isSelected ? 'Deselect photo' : 'Select photo'}
                                className={`w-10 h-10 rounded-full border inline-flex items-center justify-center cursor-pointer transition shrink-0 ${
                                  isSelected
                                    ? 'bg-[color:var(--wed-primary)] text-[color:var(--wed-primary-ink)] border-transparent'
                                    : 'bg-[color:var(--wed-bg)] text-[color:var(--wed-muted-ink)] border-[color:var(--wed-accent)]/40'
                                }`}
                              >
                                <Check className="w-4 h-4" />
                              </button>
                            )}
                          </div>
                          {cerName && (
                            <p className="weds-eyebrow !text-[9px] !tracking-[0.14em] !text-[color:var(--wed-accent)] pl-[42px] truncate">
                              {cerName}
                            </p>
                          )}
                        </div>

                        {/* Media Surface (Poster-Backed Video with preload="none" + clean heritage fallback on 404 demo assets) */}
                        <div className="aspect-[4/3] bg-[#EFE5D1] flex items-center justify-center overflow-hidden">
                          {post.signedUrl && post.mimeType?.startsWith('image/') ? (
                            <img
                              src={post.signedUrl}
                              alt={post.caption || post.authorName}
                              loading="lazy"
                              onError={(e) => {
                                const el = e.currentTarget;
                                if (el.dataset.fb !== '1') {
                                  el.dataset.fb = '1';
                                  el.src = '/themes/royal-haveli/bg-haldi.webp';
                                }
                              }}
                              className="w-full h-full object-cover"
                            />
                          ) : post.signedUrl && post.mimeType?.startsWith('video/') ? (
                            <video
                              src={post.signedUrl}
                              poster={post.thumbnailSignedUrl || '/themes/royal-haveli/bg-sangeet.webp'}
                              controls
                              playsInline
                              preload="none"
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <img
                              src="/themes/royal-haveli/bg-aangan.webp"
                              alt=""
                              className="w-full h-full object-cover opacity-80"
                            />
                          )}
                        </div>

                        {/* Caption + Optimistic Heart Reaction */}
                        <div className="p-4 space-y-2.5 flex-1 flex flex-col">
                          {post.caption && (
                            <p className="text-sm text-[color:var(--wed-ink)] leading-relaxed whitespace-normal break-words">
                              {post.caption}
                            </p>
                          )}
                          <div className="mt-auto pt-1 flex items-center justify-between gap-2">
                            <button
                              type="button"
                              disabled={isReadOnlyPreview}
                              onClick={() => handleToggleHeart(post)}
                              aria-pressed={heartState.liked}
                              className={`min-h-[44px] px-4 rounded-full border text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 weds-tabular transition cursor-pointer disabled:opacity-65 ${
                                heartState.liked
                                  ? 'bg-[color:var(--wed-primary)] text-[color:var(--wed-primary-ink)] border-transparent'
                                  : 'bg-[color:var(--wed-bg)] text-[color:var(--wed-ink)] border-[color:var(--wed-accent)]/30'
                              }`}
                            >
                              <Heart
                                className="w-4 h-4 shrink-0"
                                fill={heartState.liked ? 'currentColor' : 'none'}
                              />
                              <span>{heartState.count}</span>
                            </button>
                            {isDownloadablePhoto && (
                              <button
                                type="button"
                                onClick={() => triggerSingleMediaDownload(post)}
                                aria-label={t('cta_save')}
                                className="min-h-[44px] px-3.5 rounded-full border border-[color:var(--wed-accent)]/30 bg-[color:var(--wed-bg)] text-xs font-semibold text-[color:var(--wed-ink)] inline-flex items-center gap-1.5 cursor-pointer"
                              >
                                <Download className="w-3.5 h-3.5 shrink-0" />
                                <span>{t('cta_save')}</span>
                              </button>
                            )}
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
              {hasMoreMedia && btsFeed.length >= 24 && (
                <div className="text-center pt-2">
                  <button
                    type="button"
                    disabled={loadingMoreMedia}
                    onClick={() => void handleLoadMoreMedia()}
                    className="min-h-[44px] px-5 rounded-full border border-[color:var(--wed-accent)]/35 bg-[color:var(--wed-surface)] text-xs sm:text-sm font-semibold text-[color:var(--wed-ink)] cursor-pointer disabled:opacity-50"
                  >
                    {loadingMoreMedia ? t('msg_loading_more_photos') : t('cta_load_more_photos')}
                  </button>
                </div>
              )}
            </div>
          )}

          {/* ==================================================================
           * PILL 2: INTERACTIVE GAMES & UNIFIED FAMILY LEADERBOARD
           * ================================================================ */}
          {momentsTab === 'games' && !isMomentsViewer && (
            <GuestMomentsGamesPanel
              slug={slug}
              games={games}
              householdId={household?.id}
              householdName={familyTitle || household?.householdName}
              isReadOnlyPreview={isReadOnlyPreview}
              reload={reload}
            />
          )}

          {/* ==================================================================
           * PILL 3: BLESSINGS WALL
           * ================================================================ */}
          {momentsTab === 'blessings' && (
            <section className="weds-ornamental-card rounded-[26px] p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="space-y-0.5">
                  <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.14em] text-[color:var(--wed-accent)]">
                    <HeartHandshake className="w-4 h-4 text-[color:var(--wed-primary)]" />
                    <span>{t('label_couple_guestbook')}</span>
                  </div>
                  <h2 className="weds-editorial-heading text-xl font-semibold">
                    {t('title_warm_wishes')}
                  </h2>
                </div>
                {!data?.isPlannerDemoPreview && (
                  <button
                    type="button"
                    onClick={() => {
                      if (!blessingAuthor && familyTitle) {
                        setBlessingAuthor(familyTitle);
                      }
                      setBlessingError(null);
                      setBlessingSheetOpen(true);
                    }}
                    className="min-h-[44px] px-5 rounded-full bg-[color:var(--wed-primary)] text-[color:var(--wed-primary-ink)] text-sm font-semibold inline-flex items-center gap-2 cursor-pointer"
                  >
                    <MessageSquareHeart className="w-4 h-4 shrink-0" />
                    <span>{t('cta_write_blessing')}</span>
                  </button>
                )}
              </div>

              {blessingsFeed.length === 0 ? (
                <p className="text-sm text-[color:var(--wed-muted-ink)]">
                  {t('msg_first_blessing')}
                </p>
              ) : (
                <div className="space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {blessingsFeed.map((b: any) => (
                      <article
                        key={b.blessingId || `${b.authorName}-${b.createdAt}`}
                        className="rounded-2xl p-4 bg-[color:var(--wed-bg)] border border-[color:var(--wed-accent)]/25 space-y-2.5 flex flex-col"
                      >
                        <p className="text-sm text-[color:var(--wed-ink)] leading-relaxed whitespace-normal break-words">
                          &ldquo;{b.message}&rdquo;
                        </p>
                        <div className="mt-auto flex flex-wrap items-center justify-between gap-2 text-xs text-[color:var(--wed-muted-ink)] pt-1">
                          <span className="font-semibold text-[color:var(--wed-primary)]">
                            — {b.authorName}
                          </span>
                          {b.relationshipTag && (
                            <span className="rounded-full px-2.5 py-0.5 bg-[color:var(--wed-surface)] border border-[color:var(--wed-accent)]/25">
                              {b.relationshipTag}
                            </span>
                          )}
                        </div>
                      </article>
                    ))}
                  </div>
                  {hasMoreBlessings && blessingsFeed.length >= 20 && (
                    <div className="text-center pt-1">
                      <button
                        type="button"
                        disabled={loadingMoreBlessings}
                        onClick={() => void handleLoadMoreBlessings()}
                        className="min-h-[44px] px-5 rounded-full border border-[color:var(--wed-accent)]/35 bg-[color:var(--wed-bg)] text-xs sm:text-sm font-semibold text-[color:var(--wed-ink)] cursor-pointer disabled:opacity-50"
                      >
                        {loadingMoreBlessings ? t('msg_loading_more_blessings') : t('cta_load_more_blessings')}
                      </button>
                    </div>
                  )}
                </div>
              )}
            </section>
          )}
        </div>
      )}

      {/* Full-Screen Tap-to-Advance BTS Story Viewer */}
      {activeStory && activeStoryIndex !== null && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="BTS Story Viewer"
          className="fixed inset-0 z-50 bg-black/95 text-white flex flex-col items-center justify-center p-3 sm:p-6"
        >
          {/* Top Progress Bars + Close */}
          <div className="w-full max-w-md space-y-3 mb-3">
            <div className="flex gap-1.5">
              {stories.map((_, i) => (
                <span
                  key={i}
                  className={`h-1 flex-1 rounded-full ${
                    i <= activeStoryIndex ? 'bg-white' : 'bg-white/30'
                  }`}
                />
              ))}
            </div>
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="text-sm font-semibold truncate">
                  {activeStory.storyTitle || activeStory.authorName}
                </p>
                <p className="text-xs text-white/70">
                  {formatShortVenueTime(activeStory.createdAt, venueTz)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveStoryIndex(null)}
                aria-label="Close story"
                className="min-w-[44px] min-h-[44px] rounded-full bg-white/15 inline-flex items-center justify-center cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          {/* Story Canvas + Tap-to-Advance Controls */}
          <div className="relative w-full max-w-md flex-1 max-h-[72dvh] rounded-3xl overflow-hidden bg-black flex items-center justify-center border border-white/15">
            {activeStory.signedUrl && activeStory.mimeType?.startsWith('video/') ? (
              <video
                key={String(activeStory._id)}
                src={activeStory.signedUrl}
                poster={activeStory.thumbnailSignedUrl || undefined}
                controls
                autoPlay
                playsInline
                className="w-full h-full object-contain"
              />
            ) : activeStory.signedUrl ? (
              <img
                src={activeStory.signedUrl}
                alt={activeStory.caption || activeStory.authorName}
                className="w-full h-full object-contain"
              />
            ) : (
              <Camera className="w-10 h-10 text-white/50" />
            )}

            {/* Left/Right Navigation Pills */}
            {activeStoryIndex > 0 && (
              <button
                type="button"
                aria-label="Previous story"
                onClick={() => setActiveStoryIndex((idx) => (idx ? idx - 1 : 0))}
                className="absolute left-2 top-1/2 -translate-y-1/2 min-w-[44px] min-h-[44px] rounded-full bg-black/55 text-white inline-flex items-center justify-center cursor-pointer"
              >
                <ChevronLeft className="w-5 h-5" />
              </button>
            )}
            <button
              type="button"
              aria-label={activeStoryIndex + 1 < stories.length ? 'Next story' : 'Close story'}
              onClick={() =>
                setActiveStoryIndex((idx) =>
                  idx !== null && idx + 1 < stories.length ? idx + 1 : null
                )
              }
              className="absolute right-2 top-1/2 -translate-y-1/2 min-w-[44px] min-h-[44px] rounded-full bg-black/55 text-white inline-flex items-center justify-center cursor-pointer"
            >
              <ChevronRight className="w-5 h-5" />
            </button>
          </div>

          {activeStory.caption && (
            <p className="mt-3 max-w-md text-center text-sm text-white/90 leading-snug">
              {activeStory.caption}
            </p>
          )}
        </div>
      )}

      {/* Write a Blessing Bottom Sheet */}
      <GuestBottomSheet
        open={blessingSheetOpen}
        onClose={() => setBlessingSheetOpen(false)}
        title={t('cta_write_blessing')}
        subtitle={t('msg_blessing_sheet_sub')}
        hasUnsavedChanges={Boolean(blessingMessage.trim())}
        footer={
          <div className="flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={() => setBlessingSheetOpen(false)}
              className="min-h-[44px] px-4 rounded-full border border-[color:var(--wed-accent)]/40 bg-[color:var(--wed-bg)] text-sm font-semibold cursor-pointer"
            >
              {t('cta_cancel')}
            </button>
            <button
              type="submit"
              form="guest-blessing-form"
              disabled={submittingBlessing}
              className="flex-1 sm:flex-none min-h-[44px] px-6 rounded-full bg-[color:var(--wed-primary)] text-[color:var(--wed-primary-ink)] text-sm font-semibold cursor-pointer disabled:opacity-50"
            >
              {submittingBlessing ? t('label_sending') : t('cta_send_blessing')}
            </button>
          </div>
        }
      >
        <form id="guest-blessing-form" onSubmit={handleSubmitBlessing} className="space-y-4">
          <label className="block space-y-1.5">
            <span className="text-xs font-semibold text-[color:var(--wed-muted-ink)]">
              {t('label_your_name_family')}
            </span>
            <input
              type="text"
              value={blessingAuthor}
              onChange={(e) => setBlessingAuthor(e.target.value)}
              placeholder={t('ph_your_name_family')}
              className="w-full min-h-[44px] px-3.5 rounded-xl bg-[color:var(--wed-surface)] border border-[color:var(--wed-accent)]/35 text-base text-[color:var(--wed-ink)]"
            />
          </label>
          <label className="block space-y-1.5">
            <span className="text-xs font-semibold text-[color:var(--wed-muted-ink)]">
              {t('label_relation_city_opt')}
            </span>
            <input
              type="text"
              value={blessingRelation}
              onChange={(e) => setBlessingRelation(e.target.value)}
              placeholder={t('ph_relation_city')}
              className="w-full min-h-[44px] px-3.5 rounded-xl bg-[color:var(--wed-surface)] border border-[color:var(--wed-accent)]/35 text-base text-[color:var(--wed-ink)]"
            />
          </label>
          <label className="block space-y-1.5">
            <span className="text-xs font-semibold text-[color:var(--wed-muted-ink)]">
              {t('label_blessing_msg_couple')}
            </span>
            <textarea
              rows={3}
              maxLength={500}
              value={blessingMessage}
              onChange={(e) => setBlessingMessage(e.target.value)}
              placeholder={t('ph_blessing_msg')}
              className="w-full p-3.5 rounded-xl bg-[color:var(--wed-surface)] border border-[color:var(--wed-accent)]/35 text-base text-[color:var(--wed-ink)]"
            />
          </label>
          {blessingError && (
            <p className="rounded-xl px-3 py-2 text-xs font-semibold bg-[color:var(--wed-badge-danger-bg)] text-[color:var(--wed-badge-danger-ink)]">
              {blessingError}
            </p>
          )}
        </form>
      </GuestBottomSheet>
    </GuestBottomNavShell>
  );
}
