'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Camera, Check, CheckCircle2, ChevronDown, Clock, PauseCircle, Sparkles, Upload } from 'lucide-react';
import { weddingApiFetch } from '@/weds/lib/apiClient';
import { prepareMediaForUpload, putFileWithProgress } from '@/weds/lib/mediaUploadHelpers';
import { GuestBottomSheet } from './GuestBottomSheet';
import { useWeddingTheme } from '../WeddingThemeProvider';
import { useWeddingLocale } from '../WeddingLocaleProvider';
import { LocalePillSwitcher } from '../LocalePillSwitcher';

interface TableQrUploadViewProps {
  slug: string;
  token: string;
}

export function TableQrUploadView({ slug, token }: TableQrUploadViewProps) {
  const { setThemeTokens } = useWeddingTheme();
  const { t } = useWeddingLocale();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [loading, setLoading] = useState(true);
  const [statusData, setStatusData] = useState<any | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [guestName, setGuestName] = useState('');
  const [caption, setCaption] = useState('');
  const [ceremonyId, setCeremonyId] = useState('');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);

  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [ceremonyPickerOpen, setCeremonyPickerOpen] = useState(false);
  const [uploadCount, setUploadCount] = useState(0);
  const [successNote, setSuccessNote] = useState<string | null>(null);
  const [optInPhone, setOptInPhone] = useState('');
  const [optInSaving, setOptInSaving] = useState(false);
  const [optInSaved, setOptInSaved] = useState(false);
  const [optInDismissed, setOptInDismissed] = useState(false);
  const [optInError, setOptInError] = useState<string | null>(null);

  const handleGalleryOptIn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!optInPhone.trim()) {
      setOptInError(t('msg_gallery_opt_in_invalid'));
      return;
    }
    setOptInSaving(true);
    setOptInError(null);
    try {
      await weddingApiFetch(`/${encodeURIComponent(slug)}/table-qr/gallery-opt-in`, {
        method: 'POST',
        body: JSON.stringify({
          token,
          phone: optInPhone.trim(),
          guestName: guestName.trim() || undefined,
        }),
      });
      setOptInSaved(true);
    } catch (err: any) {
      setOptInError(err?.message || t('msg_gallery_opt_in_invalid'));
    } finally {
      setOptInSaving(false);
    }
  };

  useEffect(() => {
    let active = true;
    async function load() {
      if (!token) {
        setErrorMsg('This Table QR link is missing its security token. Please scan the card on your table again.');
        setLoading(false);
        return;
      }
      try {
        const res = await weddingApiFetch<any>(
          `/${encodeURIComponent(slug)}/table-qr/status?t=${encodeURIComponent(token)}`
        );
        if (!active) return;
        setStatusData(res);
        if (res?.wedding?.baseThemeTokens) {
          setThemeTokens(
            {
              ...res.wedding.baseThemeTokens,
              ...(res.wedding.customPaletteOverrides || {}),
            },
            res.wedding.themePresetKey
          );
        }
      } catch (err: any) {
        if (!active) return;
        setErrorMsg(err?.message || 'Unable to verify this Table QR link.');
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, [slug, token, setThemeTokens]);

  useEffect(() => {
    if (!selectedFile) {
      setPreviewUrl(null);
      return;
    }
    const url = URL.createObjectURL(selectedFile);
    setPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [selectedFile]);

  const handleUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedFile || !guestName.trim()) return;
    setUploading(true);
    setUploadProgress(0);
    setErrorMsg(null);
    setSuccessNote(null);
    try {
      const prepared = await prepareMediaForUpload(selectedFile);

      const signed = await weddingApiFetch<{ uploadUrl: string; storageKey: string }>(
        `/${encodeURIComponent(slug)}/table-qr/upload-url`,
        {
          method: 'POST',
          body: JSON.stringify({
            token,
            mimeType: prepared.mimeType,
            fileName: prepared.file.name,
            fileSizeBytes: prepared.file.size,
          }),
        }
      );

      await putFileWithProgress(
        signed.uploadUrl,
        prepared.file,
        prepared.mimeType,
        (pct) => setUploadProgress(pct)
      );

      await weddingApiFetch(`/${encodeURIComponent(slug)}/table-qr/media`, {
        method: 'POST',
        body: JSON.stringify({
          token,
          guestName: guestName.trim(),
          caption: caption.trim() || undefined,
          ceremonyId: ceremonyId || undefined,
          storageKey: signed.storageKey,
          mimeType: prepared.mimeType,
          fileSizeBytes: prepared.file.size,
        }),
      });

      setUploadCount((c) => c + 1);
      setSelectedFile(null);
      setCaption('');
      if (fileInputRef.current) fileInputRef.current.value = '';
      setSuccessNote(t('msg_table_qr_success'));
    } catch (err: any) {
      setErrorMsg(err?.message || 'Upload failed. Please try again.');
    } finally {
      setUploading(false);
      setUploadProgress(0);
    }
  };

  const coupleTitle = statusData?.wedding?.coupleNames
    ? `${statusData.wedding.coupleNames.partner1} & ${statusData.wedding.coupleNames.partner2}`
    : statusData?.wedding?.title || 'Wedding Moments';

  return (
    <div className="min-h-[100dvh] bg-[color:var(--wed-bg)] text-[color:var(--wed-ink)] px-4 py-8 flex items-center justify-center">
      <div className="w-full max-w-md rounded-[28px] bg-[color:var(--wed-surface)] border border-[color:var(--wed-accent)]/30 p-6 shadow-xl space-y-5">
        <div className="flex justify-end">
          <LocalePillSwitcher />
        </div>
        <div className="text-center space-y-1.5">
          <div className="w-12 h-12 rounded-2xl bg-[color:var(--wed-primary)] text-[color:var(--wed-primary-ink)] inline-flex items-center justify-center mx-auto shadow-sm">
            <Camera className="w-6 h-6" />
          </div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[color:var(--wed-accent)]">
            {t('label_table_moments_camera')}
          </p>
          <h1 className="weds-editorial-heading text-2xl font-semibold text-[color:var(--wed-ink)]">
            {coupleTitle}
          </h1>
          <p className="text-xs text-[color:var(--wed-muted-ink)]">
            {t('msg_table_qr_sub')}
          </p>
        </div>

        {loading ? (
          <div className="py-10 text-center text-sm text-[color:var(--wed-muted-ink)]">
            {t('msg_checking_table_qr')}
          </div>
        ) : statusData && !statusData.enabled ? (
          <div className="rounded-2xl bg-[color:var(--wed-bg)] border border-[color:var(--wed-accent)]/25 p-5 text-center space-y-2">
            <PauseCircle className="w-8 h-8 text-[color:var(--wed-primary)] mx-auto" />
            <p className="text-sm font-semibold text-[color:var(--wed-ink)]">
              {t('label_table_qr_paused')}
            </p>
            <p className="text-xs text-[color:var(--wed-muted-ink)]">
              {t('msg_table_qr_paused')}
            </p>
          </div>
        ) : errorMsg && !statusData ? (
          <div className="rounded-2xl bg-[color:var(--wed-badge-danger-bg)] text-[color:var(--wed-badge-danger-ink)] p-4 text-xs font-semibold text-center">
            {errorMsg}
          </div>
        ) : (
          <form onSubmit={handleUpload} className="space-y-4">
            {successNote && (
              <div className="rounded-2xl bg-[color:var(--wed-badge-ok-bg)] text-[color:var(--wed-badge-ok-ink)] p-3.5 text-xs font-semibold flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                <div>
                  <p>{successNote}</p>
                  {uploadCount > 0 && (
                    <p className="mt-1 opacity-85 weds-tabular">
                      {t('msg_uploaded_count_prefix')} {uploadCount} {t('msg_uploaded_count_suffix')}
                    </p>
                  )}
                </div>
              </div>
            )}

            {errorMsg && (
              <div className="rounded-2xl bg-[color:var(--wed-badge-danger-bg)] text-[color:var(--wed-badge-danger-ink)] p-3 text-xs font-semibold">
                {errorMsg}
              </div>
            )}

            <label className="block space-y-1.5">
              <span className="text-xs font-semibold text-[color:var(--wed-ink)]">{t('label_your_name_req')}</span>
              <input
                type="text"
                required
                value={guestName}
                onChange={(e) => setGuestName(e.target.value)}
                placeholder={t('ph_your_name_family')}
                className="w-full min-h-[46px] px-3.5 rounded-2xl bg-[color:var(--wed-bg)] border border-[color:var(--wed-accent)]/30 text-sm text-[color:var(--wed-ink)] focus:outline-none focus:border-[color:var(--wed-primary)]"
              />
            </label>

            {Array.isArray(statusData?.ceremonies) && statusData.ceremonies.length > 0 && (
              <div className="block space-y-1.5">
                <span className="text-xs font-semibold text-[color:var(--wed-ink)] block">
                  {t('label_celebration_opt')}
                </span>
                <button
                  type="button"
                  onClick={() => setCeremonyPickerOpen(true)}
                  className="w-full min-h-[48px] px-3.5 rounded-2xl bg-[color:var(--wed-bg)] border border-[color:var(--wed-accent)]/30 text-sm text-[color:var(--wed-ink)] flex items-center justify-between gap-2 cursor-pointer hover:border-[color:var(--wed-primary)]"
                >
                  <span className="truncate">
                    {ceremonyId
                      ? statusData.ceremonies.find((c: any) => String(c._id) === ceremonyId)?.title ||
                        t('label_general_moment')
                      : t('label_general_moment')}
                  </span>
                  <ChevronDown className="w-4 h-4 text-[color:var(--wed-muted-ink)] shrink-0" />
                </button>
              </div>
            )}

            <div className="space-y-2">
              <span className="text-xs font-semibold text-[color:var(--wed-ink)] block">
                {t('label_photo_video_req')}
              </span>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*,video/mp4,video/quicktime,video/webm"
                onChange={(e) => setSelectedFile(e.target.files?.[0] || null)}
                className="hidden"
              />
              {previewUrl && selectedFile ? (
                <div className="w-full rounded-2xl border-2 border-dashed border-[color:var(--wed-accent)]/45 bg-[color:var(--wed-bg)] p-4 flex flex-col items-center justify-center gap-3 text-center">
                  {selectedFile.type.startsWith('video/') ? (
                    <video
                      src={previewUrl}
                      controls
                      playsInline
                      className="max-h-44 rounded-xl mx-auto"
                    />
                  ) : (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={previewUrl}
                      alt="Selected preview"
                      className="max-h-44 rounded-xl object-contain mx-auto"
                    />
                  )}
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="min-h-[44px] px-4 rounded-full border border-[color:var(--wed-accent)]/40 bg-[color:var(--wed-surface)] text-xs font-semibold text-[color:var(--wed-ink)] inline-flex items-center gap-1.5 cursor-pointer hover:border-[color:var(--wed-primary)]"
                  >
                    <Upload className="w-3.5 h-3.5 text-[color:var(--wed-primary)]" />
                    <span>{t('label_replace')}</span>
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="w-full min-h-[112px] rounded-2xl border-2 border-dashed border-[color:var(--wed-accent)]/45 bg-[color:var(--wed-bg)] p-4 flex flex-col items-center justify-center gap-2 text-center cursor-pointer hover:border-[color:var(--wed-primary)] transition"
                >
                  <Upload className="w-6 h-6 text-[color:var(--wed-primary)]" />
                  <span className="text-sm font-semibold text-[color:var(--wed-ink)]">
                    {t('cta_tap_photo_gallery')}
                  </span>
                  <span className="text-[11px] text-[color:var(--wed-muted-ink)]">
                    {t('msg_table_qr_auto_compress')}
                  </span>
                </button>
              )}
            </div>

            <label className="block space-y-1.5">
              <span className="text-xs font-semibold text-[color:var(--wed-ink)]">
                {t('label_wish_caption_opt')}
              </span>
              <input
                type="text"
                maxLength={240}
                value={caption}
                onChange={(e) => setCaption(e.target.value)}
                placeholder={t('ph_best_night')}
                className="w-full min-h-[44px] px-3.5 rounded-2xl bg-[color:var(--wed-bg)] border border-[color:var(--wed-accent)]/30 text-sm text-[color:var(--wed-ink)] focus:outline-none focus:border-[color:var(--wed-primary)]"
              />
            </label>

            {uploading && (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs font-semibold text-[color:var(--wed-muted-ink)] weds-tabular">
                  <span>{t('label_uploading_moment')}</span>
                  <span>{uploadProgress}%</span>
                </div>
                <div className="w-full h-2 rounded-full bg-[color:var(--wed-bg)] overflow-hidden border border-[color:var(--wed-accent)]/20">
                  <div
                    className="h-full rounded-full bg-[color:var(--wed-primary)] transition-[width] duration-150"
                    style={{ width: `${Math.max(4, uploadProgress)}%` }}
                  />
                </div>
              </div>
            )}

            <button
              type="submit"
              disabled={uploading || !selectedFile || !guestName.trim()}
              className="w-full min-h-[48px] rounded-full bg-[color:var(--wed-primary)] text-[color:var(--wed-primary-ink)] text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
            >
              {uploading ? (
                <>
                  <Clock className="w-4 h-4 animate-spin" />
                  <span>{t('label_uploading_moment')} ({uploadProgress}%)</span>
                </>
              ) : (
                <>
                  <Sparkles className="w-4 h-4" />
                  <span>{t('cta_share_wedding_album')}</span>
                </>
              )}
            </button>
          </form>
        )}

        {uploadCount > 0 && !optInDismissed && (
          <div className="rounded-2xl bg-[color:var(--wed-bg)] border border-[color:var(--wed-accent)]/30 p-4 space-y-3">
            {optInSaved ? (
              <div className="flex items-start gap-2 text-xs font-semibold text-[color:var(--wed-badge-ok-ink)]">
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{t('msg_gallery_opt_in_saved')}</span>
              </div>
            ) : (
              <form onSubmit={handleGalleryOptIn} className="space-y-2.5">
                <div className="space-y-0.5">
                  <p className="text-xs font-semibold text-[color:var(--wed-ink)]">
                    {t('title_table_gallery_opt_in')}
                  </p>
                  <p className="text-[11px] text-[color:var(--wed-muted-ink)] leading-snug">
                    {t('subtitle_table_gallery_opt_in')}
                  </p>
                </div>
                {optInError && (
                  <p className="text-[11px] font-semibold text-[color:var(--wed-badge-danger-ink)]">
                    {optInError}
                  </p>
                )}
                <input
                  type="tel"
                  inputMode="tel"
                  value={optInPhone}
                  onChange={(e) => setOptInPhone(e.target.value)}
                  placeholder={t('placeholder_whatsapp_phone')}
                  className="w-full min-h-[48px] px-3.5 rounded-2xl bg-[color:var(--wed-surface)] border border-[color:var(--wed-accent)]/35 text-base text-[color:var(--wed-ink)] focus:outline-none focus:border-[color:var(--wed-primary)]"
                />
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="submit"
                    disabled={optInSaving || !optInPhone.trim()}
                    className="flex-1 min-h-[44px] px-4 rounded-full bg-[color:var(--wed-primary)] text-[color:var(--wed-primary-ink)] text-xs font-semibold cursor-pointer disabled:opacity-50"
                  >
                    {t('cta_notify_me_gallery')}
                  </button>
                  <button
                    type="button"
                    onClick={() => setOptInDismissed(true)}
                    className="min-h-[44px] px-3.5 rounded-full border border-[color:var(--wed-accent)]/30 text-xs font-semibold text-[color:var(--wed-muted-ink)] cursor-pointer"
                  >
                    {t('cta_skip_for_now')}
                  </button>
                </div>
              </form>
            )}
          </div>
        )}
      </div>

      <GuestBottomSheet
        open={ceremonyPickerOpen}
        onClose={() => setCeremonyPickerOpen(false)}
        title={t('label_choose_celebration')}
      >
        <div className="space-y-2 pb-2">
          <button
            type="button"
            onClick={() => {
              setCeremonyId('');
              setCeremonyPickerOpen(false);
            }}
            className={`w-full min-h-[48px] px-4 rounded-2xl border text-left text-sm font-semibold flex items-center justify-between gap-2 cursor-pointer ${
              !ceremonyId
                ? 'border-[color:var(--wed-primary)] bg-[color:var(--wed-primary)]/10 text-[color:var(--wed-ink)]'
                : 'border-[color:var(--wed-accent)]/25 bg-[color:var(--wed-surface)] text-[color:var(--wed-ink)]'
            }`}
          >
            <span>{t('label_general_moment')}</span>
            {!ceremonyId && <Check className="w-4 h-4 text-[color:var(--wed-primary)] shrink-0" />}
          </button>
          {(statusData?.ceremonies || []).map((c: any) => {
            const active = ceremonyId === String(c._id);
            return (
              <button
                key={String(c._id)}
                type="button"
                onClick={() => {
                  setCeremonyId(String(c._id));
                  setCeremonyPickerOpen(false);
                }}
                className={`w-full min-h-[48px] px-4 rounded-2xl border text-left text-sm font-semibold flex items-center justify-between gap-2 cursor-pointer ${
                  active
                    ? 'border-[color:var(--wed-primary)] bg-[color:var(--wed-primary)]/10 text-[color:var(--wed-ink)]'
                    : 'border-[color:var(--wed-accent)]/25 bg-[color:var(--wed-surface)] text-[color:var(--wed-ink)]'
                }`}
              >
                <span className="truncate">{c.title}</span>
                {active && <Check className="w-4 h-4 text-[color:var(--wed-primary)] shrink-0" />}
              </button>
            );
          })}
        </div>
      </GuestBottomSheet>
    </div>
  );
}
