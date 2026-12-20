'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Camera, CheckCircle2, Clock, PauseCircle, Sparkles, Upload } from 'lucide-react';
import { weddingApiFetch } from '@/weds/lib/apiClient';
import { useWeddingTheme } from '../WeddingThemeProvider';
import { useWeddingLocale } from '../WeddingLocaleProvider';
import { LocalePillSwitcher } from '../LocalePillSwitcher';

interface TableQrUploadViewProps {
  slug: string;
  token: string;
}

async function compressPhotoIfNeeded(file: File): Promise<File> {
  if (!file.type.startsWith('image/') || file.size <= 1.2 * 1024 * 1024) return file;
  try {
    const bitmap = await createImageBitmap(file);
    const maxDim = 1920;
    const scale = Math.min(1, maxDim / Math.max(bitmap.width, bitmap.height));
    const width = Math.max(1, Math.round(bitmap.width * scale));
    const height = Math.max(1, Math.round(bitmap.height * scale));
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return file;
    ctx.drawImage(bitmap, 0, 0, width, height);
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob((b) => resolve(b), 'image/jpeg', 0.84)
    );
    if (!blob) return file;
    return new File([blob], file.name.replace(/\.\w+$/, '.jpg'), { type: 'image/jpeg' });
  } catch {
    return file;
  }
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
  const [uploadCount, setUploadCount] = useState(0);
  const [successNote, setSuccessNote] = useState<string | null>(null);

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
    setErrorMsg(null);
    setSuccessNote(null);
    try {
      const preparedFile = await compressPhotoIfNeeded(selectedFile);
      if (preparedFile.type.startsWith('video/') && preparedFile.size > 50 * 1024 * 1024) {
        throw new Error('Please keep short videos under 50 MB.');
      }

      const signed = await weddingApiFetch<{ uploadUrl: string; storageKey: string }>(
        `/${encodeURIComponent(slug)}/table-qr/upload-url`,
        {
          method: 'POST',
          body: JSON.stringify({
            token,
            mimeType: preparedFile.type || 'image/jpeg',
            fileName: preparedFile.name,
            fileSizeBytes: preparedFile.size,
          }),
        }
      );

      const putRes = await fetch(signed.uploadUrl, {
        method: 'PUT',
        headers: { 'Content-Type': preparedFile.type || 'image/jpeg' },
        body: preparedFile,
      });
      if (!putRes.ok) {
        throw new Error('Could not upload your file right now. Please try again.');
      }

      await weddingApiFetch(`/${encodeURIComponent(slug)}/table-qr/media`, {
        method: 'POST',
        body: JSON.stringify({
          token,
          guestName: guestName.trim(),
          caption: caption.trim() || undefined,
          ceremonyId: ceremonyId || undefined,
          storageKey: signed.storageKey,
          mimeType: preparedFile.type || 'image/jpeg',
          fileSizeBytes: preparedFile.size,
        }),
      });

      setUploadCount((c) => c + 1);
      setSelectedFile(null);
      setCaption('');
      if (fileInputRef.current) fileInputRef.current.value = '';
      setSuccessNote('Shared with the Hosts! Your moment will appear in the Wedding Gallery once approved.');
    } catch (err: any) {
      setErrorMsg(err?.message || 'Upload failed. Please try again.');
    } finally {
      setUploading(false);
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
                    <p className="mt-1 opacity-85">
                      Uploaded {uploadCount} moment{uploadCount === 1 ? '' : 's'} from this device.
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
              <label className="block space-y-1.5">
                <span className="text-xs font-semibold text-[color:var(--wed-ink)]">
                  {t('label_celebration_opt')}
                </span>
                <select
                  value={ceremonyId}
                  onChange={(e) => setCeremonyId(e.target.value)}
                  className="w-full min-h-[46px] px-3.5 rounded-2xl bg-[color:var(--wed-bg)] border border-[color:var(--wed-accent)]/30 text-sm text-[color:var(--wed-ink)] focus:outline-none focus:border-[color:var(--wed-primary)]"
                >
                  <option value="">{t('label_general_moment')}</option>
                  {statusData.ceremonies.map((c: any) => (
                    <option key={c._id} value={c._id}>
                      {c.title}
                    </option>
                  ))}
                </select>
              </label>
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

            <button
              type="submit"
              disabled={uploading || !selectedFile || !guestName.trim()}
              className="w-full min-h-[48px] rounded-full bg-[color:var(--wed-primary)] text-[color:var(--wed-primary-ink)] text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
            >
              {uploading ? (
                <>
                  <Clock className="w-4 h-4 animate-spin" />
                  <span>{t('label_uploading_moment')}</span>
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
      </div>
    </div>
  );
}
