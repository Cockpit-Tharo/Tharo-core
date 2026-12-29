'use client';

import React, { useCallback, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  FileText,
  GripVertical,
  Loader2,
  Plus,
  Trash2,
  Upload,
} from 'lucide-react';
import { weddingApiFetch } from '@/weds/lib/apiClient';
import { putFileWithProgress } from '@/weds/lib/mediaUploadHelpers';
import {
  prepareImageSlideForUpload,
  rasterizePdfToInviteSlides,
} from '@/weds/lib/pdfDeckRasterizer';
import { SalonSelect } from '@/components/salon/shared/SalonSelect';

export interface InviteHeroSlideDraft {
  id: string;
  order: number;
  storageKey: string;
  mimeType: string;
  width?: number;
  height?: number;
  sizeBytes?: number;
  scope: 'all' | 'cover' | 'ceremony' | 'closing';
  ceremonyId?: string | null;
  altText?: string;
  previewUrl?: string;
}

interface InviteHeroDeckUploaderProps {
  weddingId: string;
  slides: InviteHeroSlideDraft[];
  ceremonies: Array<{ _id: string; title: string }>;
  onChange: (next: InviteHeroSlideDraft[]) => void;
  disabled?: boolean;
  maxSlides?: number;
  compact?: boolean;
}

function makeSlideId(): string {
  return `slide_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

export const InviteHeroDeckUploader: React.FC<InviteHeroDeckUploaderProps> = ({
  weddingId,
  slides,
  ceremonies,
  onChange,
  disabled = false,
  maxSlides = 12,
  compact = false,
}) => {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [dragging, setDragging] = useState(false);
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const uploadSlide = useCallback(
    async (file: File, mimeType: string): Promise<string> => {
      const presign = await weddingApiFetch(
        `/planner/weddings/${encodeURIComponent(weddingId)}/invite-hero/upload-url`,
        {
          method: 'POST',
          body: JSON.stringify({
            kind: 'invite_hero_slide',
            fileName: file.name,
            mimeType,
            fileSizeBytes: file.size,
          }),
        }
      );
      if (!presign?.uploadUrl || !presign?.storageKey) {
        throw new Error('Could not prepare slide upload slot.');
      }
      await putFileWithProgress(presign.uploadUrl, file, mimeType);
      return String(presign.storageKey);
    },
    [weddingId]
  );

  const handleFiles = useCallback(
    async (fileList: FileList | File[] | null | undefined) => {
      if (!fileList || disabled) return;
      const files = Array.from(fileList);
      if (files.length === 0) return;

      setBusy(true);
      setError(null);
      setStatusMessage(null);

      try {
        const remaining = maxSlides - slides.length;
        if (remaining <= 0) {
          throw new Error(`Maximum ${maxSlides} slides reached. Remove a slide before adding more.`);
        }

        const pdfFile = files.find(
          (f) => f.type === 'application/pdf' || f.name.toLowerCase().endsWith('.pdf')
        );
        const prepared: Array<{
          file: File;
          mimeType: string;
          width: number;
          height: number;
          sizeBytes: number;
        }> = [];

        if (pdfFile) {
          const rasterized = await rasterizePdfToInviteSlides(pdfFile, {
            maxSlides: remaining,
            onProgress: (info) => setStatusMessage(info.message),
          });
          prepared.push(...rasterized);
        } else {
          const imageFiles = files.slice(0, remaining);
          for (let i = 0; i < imageFiles.length; i += 1) {
            setStatusMessage(`Preparing image ${i + 1} of ${imageFiles.length}...`);
            prepared.push(await prepareImageSlideForUpload(imageFiles[i]));
          }
        }

        const uploaded: InviteHeroSlideDraft[] = [];
        for (let i = 0; i < prepared.length; i += 1) {
          const item = prepared[i];
          setStatusMessage(`Uploading slide ${i + 1} of ${prepared.length}...`);
          const storageKey = await uploadSlide(item.file, item.mimeType);
          const previewUrl = URL.createObjectURL(item.file);
          uploaded.push({
            id: makeSlideId(),
            order: slides.length + i,
            storageKey,
            mimeType: item.mimeType,
            width: item.width,
            height: item.height,
            sizeBytes: item.sizeBytes,
            scope: slides.length === 0 && i === 0 ? 'cover' : 'all',
            ceremonyId: null,
            altText: `Invitation slide ${slides.length + i + 1}`,
            previewUrl,
          });
        }

        const merged = [...slides, ...uploaded].map((s, idx) => ({ ...s, order: idx }));
        onChange(merged);
        setStatusMessage(null);
      } catch (err: any) {
        setError(err?.message || 'Unable to process PDF or image slides.');
        setStatusMessage(null);
      } finally {
        setBusy(false);
      }
    },
    [disabled, maxSlides, onChange, slides, uploadSlide]
  );

  const moveSlide = (from: number, to: number) => {
    if (to < 0 || to >= slides.length || from === to) return;
    const copy = [...slides];
    const [moved] = copy.splice(from, 1);
    copy.splice(to, 0, moved);
    onChange(copy.map((s, idx) => ({ ...s, order: idx })));
  };

  const removeSlide = (idx: number) => {
    const next = slides.filter((_, i) => i !== idx).map((s, i) => ({ ...s, order: i }));
    onChange(next);
  };

  const updateSlide = (idx: number, patch: Partial<InviteHeroSlideDraft>) => {
    onChange(slides.map((s, i) => (i === idx ? { ...s, ...patch } : s)));
  };

  return (
    <div className="space-y-3">
      <input
        ref={inputRef}
        type="file"
        accept="application/pdf,image/png,image/jpeg,image/webp"
        multiple
        disabled={disabled || busy}
        className="hidden"
        onChange={(e) => {
          void handleFiles(e.target.files);
          e.target.value = '';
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
          void handleFiles(e.dataTransfer.files);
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
              {busy ? <Loader2 className="w-5 h-5 animate-spin" /> : <FileText className="w-5 h-5" />}
            </div>
            <div className="min-w-0">
              <p className="text-xs font-semibold text-slate-900 dark:text-white">
                Drop Canva PDF (up to {maxSlides} pages) or Portrait Images
              </p>
              <p className="text-[11px] text-slate-500 dark:text-zinc-400 mt-0.5 leading-snug">
                {statusMessage ||
                  `Multi-page PDFs split into swipeable slides right in your browser (${slides.length}/${maxSlides} used).`}
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={disabled || busy || slides.length >= maxSlides}
            data-wedding-mutating="true"
            onClick={() => inputRef.current?.click()}
            className="tahoe-touch-target relative h-9 px-3.5 rounded-xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 shrink-0 cursor-pointer disabled:opacity-50"
          >
            {slides.length > 0 ? <Plus className="w-3.5 h-3.5" /> : <Upload className="w-3.5 h-3.5" />}
            <span>{slides.length > 0 ? 'Add Slides / PDF' : 'Upload PDF / Images'}</span>
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-500/30 px-3 py-2 text-xs text-rose-800 dark:text-rose-200">
          {error}
        </div>
      )}

      {slides.length > 0 && (
        <div className="space-y-2">
          {slides.map((slide, idx) => (
            <div
              key={slide.id}
              draggable={!disabled && !busy}
              onDragStart={() => setDragIndex(idx)}
              onDragOver={(e) => e.preventDefault()}
              onDrop={() => {
                if (dragIndex !== null && dragIndex !== idx) {
                  moveSlide(dragIndex, idx);
                }
                setDragIndex(null);
              }}
              onDragEnd={() => setDragIndex(null)}
              className={`rounded-xl border bg-white dark:bg-[#17181b] p-2.5 flex flex-col sm:flex-row sm:items-center gap-2.5 transition-colors ${
                dragIndex === idx
                  ? 'border-teal-500'
                  : 'border-slate-200/85 dark:border-white/10'
              }`}
            >
              <div className="flex items-center gap-2 shrink-0">
                <GripVertical className="w-4 h-4 text-slate-400 dark:text-zinc-500 cursor-grab hidden sm:block" />
                <div className="w-12 aspect-[9/16] rounded-lg overflow-hidden bg-[#131316] border border-slate-200/60 dark:border-white/10 shrink-0">
                  {slide.previewUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={slide.previewUrl}
                      alt={slide.altText || `Slide ${idx + 1}`}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-[10px] font-bold text-zinc-400">
                      {idx + 1}
                    </div>
                  )}
                </div>
              </div>

              <div className="flex-1 min-w-0 grid grid-cols-1 sm:grid-cols-2 gap-2">
                <div className="flex flex-col gap-1 min-w-0">
                  <span className="text-[10.5px] font-semibold text-slate-600 dark:text-zinc-400">
                    Slide {idx + 1} Visibility
                  </span>
                  <SalonSelect
                    aria-label={`Slide ${idx + 1} visibility scope`}
                    value={slide.scope}
                    disabled={disabled || busy}
                    onChange={(e) => {
                      const nextScope = e.target.value as InviteHeroSlideDraft['scope'];
                      updateSlide(idx, {
                        scope: nextScope,
                        ceremonyId: nextScope === 'ceremony' ? slide.ceremonyId || ceremonies[0]?._id || null : null,
                      });
                    }}
                    className="h-8 w-full rounded-lg bg-slate-50 dark:bg-[#14151a] border border-slate-200/85 dark:border-white/12 px-2 text-base md:text-xs"
                  >
                    <option value="all">All Guests</option>
                    <option value="cover">Cover Slide</option>
                    <option value="ceremony">Specific Ceremony</option>
                    <option value="closing">Closing Slide</option>
                  </SalonSelect>
                </div>

                {slide.scope === 'ceremony' && (
                  <div className="flex flex-col gap-1 min-w-0">
                    <span className="text-[10.5px] font-semibold text-slate-600 dark:text-zinc-400">
                      Show Only If Invited To
                    </span>
                    <SalonSelect
                      aria-label={`Slide ${idx + 1} ceremony`}
                      value={slide.ceremonyId || ''}
                      disabled={disabled || busy}
                      onChange={(e) => updateSlide(idx, { ceremonyId: e.target.value || null })}
                      className="h-8 w-full rounded-lg bg-slate-50 dark:bg-[#14151a] border border-slate-200/85 dark:border-white/12 px-2 text-base md:text-xs"
                    >
                      <option value="">Select Ceremony</option>
                      {ceremonies.map((c) => (
                        <option key={String(c._id)} value={String(c._id)}>
                          {c.title}
                        </option>
                      ))}
                    </SalonSelect>
                  </div>
                )}
              </div>

              <div className="flex items-center gap-1 shrink-0 self-end sm:self-center">
                <button
                  type="button"
                  disabled={disabled || busy || idx === 0}
                  data-wedding-mutating="true"
                  aria-label={`Move slide ${idx + 1} up`}
                  onClick={() => moveSlide(idx, idx - 1)}
                  className="tahoe-touch-target relative w-8 h-8 rounded-lg border border-slate-200/80 dark:border-white/10 bg-slate-50 dark:bg-[#14151a] text-slate-600 dark:text-zinc-300 flex items-center justify-center cursor-pointer disabled:opacity-30"
                >
                  <ArrowUp className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  disabled={disabled || busy || idx === slides.length - 1}
                  data-wedding-mutating="true"
                  aria-label={`Move slide ${idx + 1} down`}
                  onClick={() => moveSlide(idx, idx + 1)}
                  className="tahoe-touch-target relative w-8 h-8 rounded-lg border border-slate-200/80 dark:border-white/10 bg-slate-50 dark:bg-[#14151a] text-slate-600 dark:text-zinc-300 flex items-center justify-center cursor-pointer disabled:opacity-30"
                >
                  <ArrowDown className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  disabled={disabled || busy}
                  data-wedding-mutating="true"
                  aria-label={`Delete slide ${idx + 1}`}
                  onClick={() => removeSlide(idx)}
                  className="tahoe-touch-target relative w-8 h-8 rounded-lg hover:bg-rose-500/10 text-rose-600 dark:text-rose-400 flex items-center justify-center cursor-pointer disabled:opacity-30"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
