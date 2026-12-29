'use client';

import React, { useCallback, useRef, useState } from 'react';
import {
  AlertTriangle,
  Film,
  ImagePlus,
  Loader2,
  Trash2,
  Upload,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { weddingApiFetch } from '@/weds/lib/apiClient';
import { putFileWithProgress } from '@/weds/lib/mediaUploadHelpers';
import { inspectInviteHeroVideo } from '@/weds/lib/videoHeroInspector';
import { prepareImageSlideForUpload } from '@/weds/lib/pdfDeckRasterizer';
import { WeddingTahoeToggle } from './WeddingFormControls';

export interface InviteHeroVideoDraft {
  storageKey: string;
  posterStorageKey: string;
  mimeType: 'video/mp4';
  sizeBytes: number;
  durationSec?: number;
  width?: number;
  height?: number;
  aspectRatio: '9:16' | '4:5' | '16:9';
  hasAudio: boolean;
  deliveryMode?: 'progressive_mp4' | 'hls_r2';
  posterPreviewUrl?: string;
}

interface InviteHeroVideoUploaderProps {
  weddingId: string;
  value: InviteHeroVideoDraft | null;
  onChange: (next: InviteHeroVideoDraft | null) => void;
  disabled?: boolean;
  compact?: boolean;
}

export const InviteHeroVideoUploader: React.FC<InviteHeroVideoUploaderProps> = ({
  weddingId,
  value,
  onChange,
  disabled = false,
  compact = false,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const posterInputRef = useRef<HTMLInputElement | null>(null);
  const [dragging, setDragging] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [progress, setProgress] = useState<number>(0);
  const [error, setError] = useState<string | null>(null);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);

  const uploadSingleAsset = useCallback(
    async (
      kind: 'invite_hero_video' | 'invite_hero_poster',
      file: File,
      onPct?: (pct: number) => void
    ): Promise<string> => {
      const presign = await weddingApiFetch(
        `/planner/weddings/${encodeURIComponent(weddingId)}/invite-hero/upload-url`,
        {
          method: 'POST',
          body: JSON.stringify({
            kind,
            fileName: file.name,
            mimeType: file.type,
            fileSizeBytes: file.size,
          }),
        }
      );
      if (!presign?.uploadUrl || !presign?.storageKey) {
        throw new Error('Could not prepare upload slot. Please try again.');
      }
      await putFileWithProgress(presign.uploadUrl, file, file.type, onPct);
      return String(presign.storageKey);
    },
    [weddingId]
  );

  const handleVideoFile = useCallback(
    async (file: File | undefined) => {
      if (!file || disabled) return;
      setBusy(true);
      setError(null);
      setWarnings([]);
      setProgress(0);
      setStatusMessage('Checking MP4 dimensions, duration & audio...');
      try {
        const inspected = await inspectInviteHeroVideo(file);
        setWarnings(inspected.warnings);
        setStatusMessage('Uploading invitation video...');
        const videoKey = await uploadSingleAsset('invite_hero_video', inspected.file, (pct) => {
          setProgress(Math.round(pct * 0.85));
        });
        setStatusMessage('Uploading poster frame...');
        const posterKey = await uploadSingleAsset('invite_hero_poster', inspected.posterFile, (pct) => {
          setProgress(85 + Math.round(pct * 0.15));
        });
        setProgress(100);
        onChange({
          storageKey: videoKey,
          posterStorageKey: posterKey,
          mimeType: 'video/mp4',
          sizeBytes: inspected.sizeBytes,
          durationSec: inspected.durationSec,
          width: inspected.width,
          height: inspected.height,
          aspectRatio: inspected.aspectRatio,
          hasAudio: inspected.hasAudio,
          deliveryMode: 'progressive_mp4',
          posterPreviewUrl: inspected.posterPreviewUrl,
        });
        setStatusMessage(null);
      } catch (err: any) {
        setError(err?.message || 'Could not process video invitation.');
        setStatusMessage(null);
      } finally {
        setBusy(false);
      }
    },
    [disabled, onChange, uploadSingleAsset]
  );

  const handleCustomPoster = useCallback(
    async (file: File | undefined) => {
      if (!file || !value || disabled) return;
      setBusy(true);
      setError(null);
      setStatusMessage('Preparing custom poster image...');
      try {
        const prepared = await prepareImageSlideForUpload(file);
        setStatusMessage('Uploading custom poster...');
        const posterKey = await uploadSingleAsset('invite_hero_poster', prepared.file);
        const previewUrl = URL.createObjectURL(prepared.file);
        onChange({
          ...value,
          posterStorageKey: posterKey,
          posterPreviewUrl: previewUrl,
        });
        setStatusMessage(null);
      } catch (err: any) {
        setError(err?.message || 'Could not upload custom poster.');
        setStatusMessage(null);
      } finally {
        setBusy(false);
      }
    },
    [disabled, onChange, uploadSingleAsset, value]
  );

  return (
    <div className="space-y-3">
      <input
        ref={fileInputRef}
        type="file"
        accept="video/mp4,.mp4"
        disabled={disabled || busy}
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          void handleVideoFile(f);
        }}
      />
      <input
        ref={posterInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        disabled={disabled || busy}
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          void handleCustomPoster(f);
        }}
      />

      <div
        onDragOver={(e) => {
          e.preventDefault();
          if (!disabled && !busy) setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          const f = e.dataTransfer.files?.[0];
          void handleVideoFile(f);
        }}
        className={`rounded-2xl border-2 border-dashed transition-colors ${
          compact ? 'p-3' : 'p-5'
        } ${
          dragging
            ? 'border-teal-500 bg-teal-500/[0.08]'
            : 'border-slate-300/90 dark:border-white/15 bg-slate-50/70 dark:bg-[#17181b]'
        }`}
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-teal-500/12 text-teal-700 dark:text-teal-300 flex items-center justify-center shrink-0">
              {busy ? <Loader2 className="w-5 h-5 animate-spin" /> : <Film className="w-5 h-5" />}
            </div>
            <div className="min-w-0">
              <p className="text-xs font-semibold text-slate-900 dark:text-white">
                {value ? 'Replace MP4 Video Invitation' : 'Drop MP4 Video Invitation (max 20 MB)'}
              </p>
              <p className="text-[11px] text-slate-500 dark:text-zinc-400 mt-0.5 leading-snug">
                {statusMessage ||
                  'Export 720p MP4 from Canva (9:16 portrait recommended). Poster frame extracts automatically.'}
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={disabled || busy}
            data-wedding-mutating="true"
            onClick={() => fileInputRef.current?.click()}
            className="tahoe-touch-target relative h-9 px-3.5 rounded-xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 shrink-0 cursor-pointer disabled:opacity-50"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>{value ? 'Replace MP4' : 'Choose MP4'}</span>
          </button>
        </div>

        {busy && progress > 0 && (
          <div className="mt-3 space-y-1">
            <div className="h-1.5 w-full rounded-full bg-slate-200 dark:bg-[#23252c] overflow-hidden">
              <div
                className="h-full bg-teal-600 dark:bg-teal-400 transition-[width] duration-200"
                style={{ width: `${Math.min(100, progress)}%` }}
              />
            </div>
            <p className="text-[10.5px] text-slate-500 dark:text-zinc-400 tabular-nums">
              {progress}% uploaded
            </p>
          </div>
        )}
      </div>

      {error && (
        <div className="rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-500/30 px-3 py-2 text-xs text-rose-800 dark:text-rose-200">
          {error}
        </div>
      )}

      {warnings.map((w) => (
        <div
          key={w}
          className="rounded-xl bg-amber-50 dark:bg-amber-950/35 border border-amber-200 dark:border-amber-500/30 px-3 py-2 text-[11.5px] text-amber-900 dark:text-amber-200 flex items-start gap-2"
        >
          <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
          <span>{w}</span>
        </div>
      ))}

      {value && (
        <div className="rounded-2xl border border-slate-200/85 dark:border-white/10 bg-white dark:bg-[#17181b] p-3 flex flex-col sm:flex-row gap-3">
          <div className="w-24 aspect-[9/16] rounded-xl overflow-hidden bg-[#0d0e12] border border-slate-200/60 dark:border-white/10 shrink-0 flex items-center justify-center">
            {value.posterPreviewUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={value.posterPreviewUrl}
                alt="Video poster preview"
                className="w-full h-full object-cover"
              />
            ) : (
              <Film className="w-5 h-5 text-zinc-500" />
            )}
          </div>

          <div className="flex-1 min-w-0 space-y-2.5">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="text-xs font-semibold text-slate-900 dark:text-white">
                  MP4 Ready · {value.aspectRatio}
                </p>
                <p className="text-[11px] text-slate-500 dark:text-zinc-400 tabular-nums">
                  {(value.sizeBytes / (1024 * 1024)).toFixed(1)} MB
                  {value.durationSec ? ` · ${Math.round(value.durationSec)}s` : ''}
                  {value.width && value.height ? ` · ${value.width}×${value.height}` : ''}
                </p>
              </div>
              <button
                type="button"
                disabled={disabled || busy}
                data-wedding-mutating="true"
                aria-label="Remove video invitation"
                onClick={() => onChange(null)}
                className="tahoe-touch-target relative w-8 h-8 rounded-lg hover:bg-rose-500/10 text-rose-600 dark:text-rose-400 flex items-center justify-center cursor-pointer disabled:opacity-40"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={disabled || busy}
                data-wedding-mutating="true"
                onClick={() => posterInputRef.current?.click()}
                className="tahoe-touch-target relative h-8 px-2.5 rounded-lg border border-slate-200/85 dark:border-white/12 bg-slate-50 dark:bg-[#14151a] hover:bg-slate-100 dark:hover:bg-[#1e2026] text-[11px] font-semibold text-slate-700 dark:text-zinc-200 inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <ImagePlus className="w-3.5 h-3.5" />
                <span>Swap Poster Image</span>
              </button>
              <span className="inline-flex items-center gap-1 text-[11px] text-slate-500 dark:text-zinc-400">
                {value.hasAudio ? (
                  <>
                    <Volume2 className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                    <span>Music pill shown</span>
                  </>
                ) : (
                  <>
                    <VolumeX className="w-3.5 h-3.5" />
                    <span>Silent video</span>
                  </>
                )}
              </span>
            </div>

            <WeddingTahoeToggle
              compact
              checked={value.hasAudio}
              onChange={(checked) => onChange({ ...value, hasAudio: checked })}
              label="Video has background music"
              description="Displays a Tap for Music / Mute button on the guest invitation."
            />
          </div>
        </div>
      )}
    </div>
  );
};
