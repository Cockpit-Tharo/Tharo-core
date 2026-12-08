'use client';

import React, { useState } from 'react';
import { Camera, Download, Flame, Gamepad2, Heart, HeartHandshake, Lock, MessageSquareHeart, Sparkles } from 'lucide-react';
import { GuestBottomNavShell } from './GuestBottomNavShell';
import { useGuestPortalData } from './useGuestPortalData';
import { useWeddingLocale } from '../WeddingLocaleProvider';
import { weddingApiFetch } from '@/weds/lib/apiClient';
import { GuestBottomSheet } from './GuestBottomSheet';

interface GuestMomentsViewProps {
  slug: string;
  host: string;
  weddingId: string;
  coupleLabel: string;
}

export function GuestMomentsView({ slug, host, weddingId, coupleLabel }: GuestMomentsViewProps) {
  const { t } = useWeddingLocale();
  const { data, loading, error, isOffline, reload } = useGuestPortalData(slug, weddingId);

  const [caption, setCaption] = useState('');
  const [uploadingCam, setUploadingCam] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [gameAnswers, setGameAnswers] = useState<Record<string, Record<string, number>>>({});
  const [gameResult, setGameResult] = useState<Record<string, string>>({});
  const [zipLoadingId, setZipLoadingId] = useState<string | null>(null);

  const [blessingSheetOpen, setBlessingSheetOpen] = useState(false);
  const [blessingAuthor, setBlessingAuthor] = useState('');
  const [blessingRelation, setBlessingRelation] = useState('');
  const [blessingMessage, setBlessingMessage] = useState('');
  const [submittingBlessing, setSubmittingBlessing] = useState(false);
  const [blessingError, setBlessingError] = useState<string | null>(null);

  const isMomentsViewer = data?.role === 'MOMENTS_VIEWER' || Boolean(data?.isMomentsViewer);
  const btsFeed: any[] = data?.unlockedDetails?.btsFeed || [];
  const blessingsFeed: any[] = data?.unlockedDetails?.blessingsFeed || [];
  const games: any[] = isMomentsViewer ? [] : (data?.unlockedDetails?.games || []);
  const visibleCeremonies: any[] = isMomentsViewer ? [] : (data?.ceremonyView?.visibleCeremonies || []);
  const isPostWedding =
    data?.wedding?.status === 'post_wedding' || data?.wedding?.status === 'archived';

  const stories = btsFeed.filter((p) => p.authorType === 'content_creator' || p.mediaType === 'story_video');

  const handleReact = async (postId: string, reaction: 'heart' | 'fire' | 'pray') => {
    try {
      await weddingApiFetch(
        `/guest/portal/${encodeURIComponent(slug)}/me/media/${encodeURIComponent(postId)}/react`,
        { method: 'POST', body: JSON.stringify({ reaction }) }
      );
      await reload();
    } catch {
      // ignore offline
    }
  };

  const handleGuestCamUpload = async (file: File | undefined) => {
    if (!file) return;
    setUploadingCam(true);
    setNotice(null);
    try {
      const signed = await weddingApiFetch<{ storageKey: string; uploadUrl: string }>(
        `/guest/portal/${encodeURIComponent(slug)}/me/upload-url`,
        {
          method: 'POST',
          body: JSON.stringify({
            category: 'guest_cam',
            fileName: file.name,
            mimeType: file.type || 'image/jpeg',
          }),
        }
      );

      const putRes = await fetch(signed.uploadUrl, {
        method: 'PUT',
        headers: { 'Content-Type': file.type || 'image/jpeg' },
        body: file,
      });
      if (!putRes.ok) {
        throw new Error('Could not upload photo to storage. Please check your connection and try again.');
      }

      const created = await weddingApiFetch<{ post: { moderationStatus: string } }>(
        `/guest/portal/${encodeURIComponent(slug)}/me/media`,
        {
          method: 'POST',
          body: JSON.stringify({
            storageKey: signed.storageKey,
            mimeType: file.type || 'image/jpeg',
            mediaType: file.type.startsWith('video/') ? 'reel' : 'photo',
            caption: caption.trim() || undefined,
          }),
        }
      );

      setCaption('');
      setNotice(
        created.post.moderationStatus === 'published'
          ? 'Your moment is now live in the wedding feed!'
          : 'Moment uploaded! It will appear once approved by the host/planner.'
      );
      await reload();
    } catch (err: any) {
      setNotice(err?.message || 'Could not upload moment.');
    } finally {
      setUploadingCam(false);
    }
  };

  const handleSubmitGame = async (gameId: string) => {
    try {
      const res = await weddingApiFetch<{ score: number }>(
        `/guest/portal/${encodeURIComponent(slug)}/me/games/${encodeURIComponent(gameId)}/submit`,
        {
          method: 'POST',
          body: JSON.stringify({
            memberName: data?.household?.householdName || 'Guest',
            answers: gameAnswers[gameId] || {},
          }),
        }
      );
      setGameResult((prev) => ({ ...prev, [gameId]: `Submitted! Score: ${res.score}` }));
    } catch (err: any) {
      setGameResult((prev) => ({ ...prev, [gameId]: err?.message || 'Could not submit.' }));
    }
  };

  const handleSubmitBlessing = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanMsg = blessingMessage.trim();
    if (cleanMsg.length < 2) {
      setBlessingError('Please write a short blessing before sending.');
      return;
    }
    setSubmittingBlessing(true);
    setBlessingError(null);
    try {
      await weddingApiFetch(`/guest/portal/${encodeURIComponent(slug)}/me/blessings`, {
        method: 'POST',
        body: JSON.stringify({
          authorName:
            blessingAuthor.trim() ||
            `${data?.household?.salutation ? `${data.household.salutation} ` : ''}${data?.household?.householdName || 'Well-Wisher'}`.trim(),
          relationshipTag: blessingRelation.trim() || undefined,
          message: cleanMsg,
        }),
      });
      setBlessingMessage('');
      setBlessingRelation('');
      setBlessingSheetOpen(false);
      setNotice('Your blessing is now live in the Couple Guestbook.');
      await reload();
    } catch (err: any) {
      setBlessingError(err?.message || 'Unable to post blessing right now.');
    } finally {
      setSubmittingBlessing(false);
    }
  };

  const handleDownloadCeremonyZip = async (ceremonyId: string) => {
    setZipLoadingId(ceremonyId);
    try {
      const res = await weddingApiFetch<{ signedDownloadUrl?: string }>(
        `/guest/portal/${encodeURIComponent(slug)}/me/ceremony-zip/${encodeURIComponent(ceremonyId)}`
      );
      if (res.signedDownloadUrl) {
        window.open(res.signedDownloadUrl, '_blank', 'noopener,noreferrer');
      }
    } catch (err: any) {
      setNotice(err?.message || 'Album ZIP not ready yet.');
    } finally {
      setZipLoadingId(null);
    }
  };

  return (
    <GuestBottomNavShell
      slug={slug}
      host={host}
      activeTab="moments"
      coupleLabel={data?.wedding?.title || coupleLabel}
      isOffline={isOffline}
      isPlannerDemoPreview={data?.isPlannerDemoPreview}
      role={data?.role}
      weddingId={weddingId}
    >
      {loading ? (
        <div className="space-y-4 animate-pulse">
          <div className="h-24 rounded-3xl bg-[color:var(--wed-surface)]" />
          <div className="h-64 rounded-3xl bg-[color:var(--wed-surface)]" />
        </div>
      ) : error ? (
        <div className="weds-ornamental-card rounded-3xl p-6 text-center text-sm text-red-700">
          {error}
        </div>
      ) : (
        <div className="space-y-6">
          {/* Virtual Moments Viewer Read-Only Banner */}
          {isMomentsViewer && (
            <section className="weds-ornamental-card rounded-[24px] px-4 py-3.5 border border-[color:var(--wed-accent)]/35 flex items-center justify-between gap-3">
              <div className="space-y-0.5">
                <p className="text-[11px] uppercase tracking-[0.16em] font-semibold text-[color:var(--wed-primary)]">
                  Moments Viewer Pass
                </p>
                <p className="text-xs text-[color:var(--wed-muted-ink)]">
                  You have read-only access to public celebration Moments &amp; BTS stories.
                </p>
              </div>
            </section>
          )}

          {/* Post-Wedding Memories Banner & Cached Ceremony ZIP Downloads */}
          {isPostWedding && !isMomentsViewer && (
            <section className="weds-ornamental-card rounded-[26px] p-5 sm:p-6 space-y-4">
              <div className="space-y-1">
                <p className="text-xs uppercase tracking-[0.2em] font-semibold text-[color:var(--wed-accent)]">
                  {t('label_post_wedding')}
                </p>
                <h1 className="weds-editorial-heading text-2xl sm:text-3xl font-semibold">
                  {data?.toneCopy?.thankYou || 'Thank you for celebrating with us!'}
                </h1>
              </div>

              <div className="flex flex-wrap gap-2.5">
                {visibleCeremonies.map((c) => (
                  <button
                    key={String(c._id)}
                    type="button"
                    disabled={zipLoadingId === String(c._id)}
                    onClick={() => handleDownloadCeremonyZip(String(c._id))}
                    className="min-h-[42px] px-4 rounded-full bg-[color:var(--wed-primary)] text-[color:var(--wed-bg)] text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    <Download className="w-4 h-4" />
                    <span>
                      {zipLoadingId === String(c._id) ? 'Preparing ZIP...' : `${c.title} (ZIP)`}
                    </span>
                  </button>
                ))}
              </div>
            </section>
          )}

          {/* BTS Stories Horizontal Strip */}
          {stories.length > 0 && (
            <section className="space-y-2.5">
              <div className="flex items-center gap-2 text-xs uppercase tracking-[0.18em] font-semibold text-[color:var(--wed-accent)]">
                <Sparkles className="w-3.5 h-3.5" />
                <span>{t('label_bts_stories')}</span>
              </div>
              <div className="flex gap-3 overflow-x-auto snap-x snap-mandatory pb-2 scrollbar-none">
                {stories.map((s) => (
                  <div
                    key={String(s._id)}
                    className="w-24 shrink-0 snap-start text-center space-y-1.5"
                  >
                    <div className="w-20 h-20 mx-auto rounded-full p-0.5 border-2 border-[color:var(--wed-primary)] overflow-hidden bg-[color:var(--wed-surface)] flex items-center justify-center">
                      {s.signedUrl && s.mimeType?.startsWith('image/') ? (
                        <img src={s.signedUrl} alt={s.authorName} className="w-full h-full object-cover rounded-full" />
                      ) : (
                        <Camera className="w-6 h-6 text-[color:var(--wed-primary)]" />
                      )}
                    </div>
                    <p className="text-xs font-medium leading-tight whitespace-normal break-words">{s.authorName}</p>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Guest Cam Uploader (Hidden for virtual Moments Viewer pass) */}
          {!isMomentsViewer && (
            <section className="weds-ornamental-card rounded-3xl p-4 sm:p-5 space-y-3">
              <div className="flex flex-col sm:flex-row gap-3">
                <input
                  type="text"
                  value={caption}
                  onChange={(e) => setCaption(e.target.value)}
                  placeholder="Write a warm caption for your candid photo..."
                  className="flex-1 min-h-[44px] px-4 rounded-full bg-[color:var(--wed-bg)] border border-[color:var(--wed-accent)]/35 text-base"
                />
                <label className="min-h-[44px] px-5 rounded-full bg-[color:var(--wed-primary)] text-[color:var(--wed-bg)] text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer shrink-0">
                  <Camera className="w-4 h-4" />
                  <span>{uploadingCam ? 'Uploading…' : t('cta_share_moment')}</span>
                  <input
                    type="file"
                    accept="image/*,video/*"
                    className="hidden"
                    onChange={(e) => handleGuestCamUpload(e.target.files?.[0])}
                  />
                </label>
              </div>
              {notice && (
                <p className="text-sm rounded-xl px-3.5 py-2.5 bg-[color:var(--wed-bg)] border border-[color:var(--wed-accent)]/30">
                  {notice}
                </p>
              )}
            </section>
          )}

          {/* Couple Guestbook & Blessings Wall (Open to Attending Guests & MOMENTS_VIEWER) */}
          <section className="weds-ornamental-card rounded-[26px] p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="space-y-0.5">
                <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.14em] text-[color:var(--wed-accent)]">
                  <HeartHandshake className="w-4 h-4 text-[color:var(--wed-primary)]" />
                  <span>Couple Guestbook</span>
                </div>
                <h2 className="weds-editorial-heading text-xl font-semibold">
                  Warm Wishes &amp; Blessings
                </h2>
              </div>
              {!data?.isPlannerDemoPreview && (
                <button
                  type="button"
                  onClick={() => {
                    if (!blessingAuthor && data?.household?.householdName) {
                      setBlessingAuthor(
                        `${data.household.salutation ? `${data.household.salutation} ` : ''}${data.household.householdName}`.trim()
                      );
                    }
                    setBlessingError(null);
                    setBlessingSheetOpen(true);
                  }}
                  className="min-h-[44px] px-5 rounded-full bg-[color:var(--wed-primary)] text-[color:var(--wed-bg)] text-sm font-semibold inline-flex items-center gap-2 cursor-pointer"
                >
                  <MessageSquareHeart className="w-4 h-4" />
                  <span>Write a Blessing</span>
                </button>
              )}
            </div>

            {blessingsFeed.length === 0 ? (
              <p className="text-sm text-[color:var(--wed-muted-ink)]">
                Be the first family to leave a blessing for the couple.
              </p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {blessingsFeed.slice(0, 12).map((b: any) => (
                  <article
                    key={b.blessingId || `${b.authorName}-${b.createdAt}`}
                    className="rounded-2xl p-4 bg-[color:var(--wed-bg)]/85 border border-[color:var(--wed-accent)]/25 space-y-2"
                  >
                    <p className="text-sm text-[color:var(--wed-ink)] leading-relaxed whitespace-normal break-words">
                      &ldquo;{b.message}&rdquo;
                    </p>
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[color:var(--wed-muted-ink)] pt-1">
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
            )}
          </section>

          {/* Toggleable Zero-Download Browser Games (Solemn Ritual Lock Aware) */}
          {games.length > 0 && (
            <section className="space-y-3">
              <div className="flex items-center gap-2">
                <Gamepad2 className="w-4 h-4 text-[color:var(--wed-primary)]" />
                <h2 className="weds-editorial-heading text-xl font-semibold">
                  {t('label_play_games')}
                </h2>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {games.map((g) => (
                  <article key={String(g._id)} className="weds-ornamental-card rounded-3xl p-5 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="weds-editorial-heading text-lg font-semibold">{g.title}</h3>
                      {g.isPaused && (
                        <span className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold bg-amber-500/15 text-amber-800">
                          <Lock className="w-3 h-3" />
                          Paused
                        </span>
                      )}
                    </div>

                    {g.isPaused ? (
                      <p className="text-xs sm:text-sm text-[color:var(--wed-muted-ink)]">
                        {t('label_games_paused')}
                      </p>
                    ) : (
                      <div className="space-y-3">
                        {(g.questions || []).map((q: any) => (
                          <div key={q.questionId} className="space-y-1.5">
                            <p className="text-xs sm:text-sm font-medium">{q.prompt}</p>
                            <div className="flex flex-wrap gap-1.5">
                              {(q.options || []).map((opt: string, idx: number) => {
                                const selected = gameAnswers[String(g._id)]?.[q.questionId] === idx;
                                return (
                                  <button
                                    key={idx}
                                    type="button"
                                    onClick={() =>
                                      setGameAnswers((prev) => ({
                                        ...prev,
                                        [String(g._id)]: {
                                          ...(prev[String(g._id)] || {}),
                                          [q.questionId]: idx,
                                        },
                                      }))
                                    }
                                    className={`px-3 py-1.5 rounded-full text-xs font-semibold border cursor-pointer ${
                                      selected
                                        ? 'bg-[color:var(--wed-primary)] text-[color:var(--wed-bg)] border-transparent'
                                        : 'bg-[color:var(--wed-bg)] border-[color:var(--wed-accent)]/35'
                                    }`}
                                  >
                                    {opt}
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        ))}

                        <button
                          type="button"
                          onClick={() => handleSubmitGame(String(g._id))}
                          className="min-h-[40px] px-5 rounded-full bg-[color:var(--wed-primary)] text-[color:var(--wed-bg)] text-xs font-semibold cursor-pointer"
                        >
                          Submit Answers
                        </button>
                        {gameResult[String(g._id)] && (
                          <p className="text-xs font-semibold text-[color:var(--wed-primary)]">
                            {gameResult[String(g._id)]}
                          </p>
                        )}
                      </div>
                    )}
                  </article>
                ))}
              </div>
            </section>
          )}

          {/* Ceremony-Filtered Moments Feed */}
          <section className="space-y-3">
            <h2 className="weds-editorial-heading text-xl font-semibold">Celebration Feed</h2>
            {btsFeed.length === 0 ? (
              <div className="weds-ornamental-card rounded-3xl p-8 text-center text-sm text-[color:var(--wed-muted-ink)]">
                Photos &amp; BTS reels from your invited ceremonies will appear here live.
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {btsFeed.map((post) => (
                  <article key={String(post._id)} className="weds-ornamental-card rounded-3xl overflow-hidden flex flex-col">
                    <div className="aspect-[4/3] bg-[color:var(--wed-bg)] flex items-center justify-center overflow-hidden">
                      {post.signedUrl && post.mimeType?.startsWith('image/') ? (
                        <img
                          src={post.signedUrl}
                          alt={post.caption || post.authorName}
                          className="w-full h-full object-cover"
                        />
                      ) : post.signedUrl && post.mimeType?.startsWith('video/') ? (
                        <video
                          src={post.signedUrl}
                          controls
                          preload="none"
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <Camera className="w-8 h-8 text-[color:var(--wed-muted-ink)]" />
                      )}
                    </div>

                    <div className="p-4 space-y-2.5">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold">{post.authorName}</span>
                        <span className="text-[color:var(--wed-muted-ink)] uppercase tracking-wider text-[10px]">
                          {post.authorType.replace('_', ' ')}
                        </span>
                      </div>
                      {post.caption && (
                        <p className="text-xs sm:text-sm text-[color:var(--wed-ink)]/85">{post.caption}</p>
                      )}
                      <div className="flex flex-wrap items-center gap-3 pt-1">
                        <button
                          type="button"
                          onClick={() => handleReact(String(post._id), 'heart')}
                          className="min-h-[44px] inline-flex items-center gap-1.5 px-4 rounded-full bg-[color:var(--wed-bg)] border border-[color:var(--wed-accent)]/25 text-xs sm:text-sm font-semibold weds-tabular cursor-pointer"
                        >
                          <Heart className="w-4 h-4 text-rose-600" />
                          <span>{post.reactions?.heart || 0}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleReact(String(post._id), 'fire')}
                          className="min-h-[44px] inline-flex items-center gap-1.5 px-4 rounded-full bg-[color:var(--wed-bg)] border border-[color:var(--wed-accent)]/25 text-xs sm:text-sm font-semibold weds-tabular cursor-pointer"
                        >
                          <Flame className="w-4 h-4 text-amber-600" />
                          <span>{post.reactions?.fire || 0}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleReact(String(post._id), 'pray')}
                          className="min-h-[44px] inline-flex items-center gap-1.5 px-4 rounded-full bg-[color:var(--wed-bg)] border border-[color:var(--wed-accent)]/25 text-xs sm:text-sm font-semibold weds-tabular cursor-pointer"
                        >
                          <span>🙏</span>
                          <span>{post.reactions?.pray || 0}</span>
                        </button>
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      <GuestBottomSheet
        open={blessingSheetOpen}
        onClose={() => setBlessingSheetOpen(false)}
        title="Write a Blessing"
        subtitle="Your note appears right away in the Couple Guestbook."
        hasUnsavedChanges={Boolean(blessingMessage.trim())}
        footer={
          <div className="flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={() => setBlessingSheetOpen(false)}
              className="min-h-[44px] px-4 rounded-full border border-[color:var(--wed-accent)]/40 bg-[color:var(--wed-bg)] text-sm font-semibold cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              form="guest-blessing-form"
              disabled={submittingBlessing}
              className="flex-1 sm:flex-none min-h-[44px] px-6 rounded-full bg-[color:var(--wed-primary)] text-[color:var(--wed-bg)] text-sm font-semibold cursor-pointer disabled:opacity-50"
            >
              {submittingBlessing ? 'Sending…' : 'Send Blessing'}
            </button>
          </div>
        }
      >
        <form id="guest-blessing-form" onSubmit={handleSubmitBlessing} className="space-y-4">
          <label className="block space-y-1.5">
            <span className="text-xs font-semibold text-[color:var(--wed-muted-ink)]">
              Your Name / Family
            </span>
            <input
              type="text"
              value={blessingAuthor}
              onChange={(e) => setBlessingAuthor(e.target.value)}
              placeholder="e.g. Sharma Family"
              className="w-full min-h-[44px] px-3.5 rounded-xl bg-[color:var(--wed-surface)] border border-[color:var(--wed-accent)]/35 text-base"
            />
          </label>
          <label className="block space-y-1.5">
            <span className="text-xs font-semibold text-[color:var(--wed-muted-ink)]">
              Relationship or City (Optional)
            </span>
            <input
              type="text"
              value={blessingRelation}
              onChange={(e) => setBlessingRelation(e.target.value)}
              placeholder="e.g. Bride's Mausi · Jaipur"
              className="w-full min-h-[44px] px-3.5 rounded-xl bg-[color:var(--wed-surface)] border border-[color:var(--wed-accent)]/35 text-base"
            />
          </label>
          <label className="block space-y-1.5">
            <span className="text-xs font-semibold text-[color:var(--wed-muted-ink)]">
              Message for the Couple (max 500 characters)
            </span>
            <textarea
              rows={3}
              maxLength={500}
              value={blessingMessage}
              onChange={(e) => setBlessingMessage(e.target.value)}
              placeholder="Wishing you a lifetime of joy, warmth, and togetherness..."
              className="w-full p-3.5 rounded-xl bg-[color:var(--wed-surface)] border border-[color:var(--wed-accent)]/35 text-base"
            />
          </label>
          {blessingError && (
            <p className="text-sm text-red-700 font-medium">{blessingError}</p>
          )}
        </form>
      </GuestBottomSheet>
    </GuestBottomNavShell>
  );
}
