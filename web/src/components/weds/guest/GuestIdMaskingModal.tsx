'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Check, Eraser, RotateCcw, ShieldCheck, Sparkles, Undo2, X } from 'lucide-react';
import { useWeddingLocale } from '../WeddingLocaleProvider';

interface MaskRect {
  /** Normalized coordinates (0..1) relative to canvas logical width/height */
  x: number;
  y: number;
  w: number;
  h: number;
}

interface GuestIdMaskingModalProps {
  file: File;
  memberName: string;
  documentTypeLabel: string;
  onCancel: () => void;
  onConfirmMasked: (maskedFile: File) => void;
}

const MAX_LONGEST_EDGE_PX = 1600;
const MAX_PDF_BYTES = 8 * 1024 * 1024;

/**
 * Low-RAM & WhatsApp-WebView-Safe Client-Side ID Masking Modal (DPDP Rules 2025):
 * - Accepts Images (JPEG/PNG/WebP) AND PDFs (<= 8 MB) using local same-origin `/pdf.worker.min.mjs`.
 * - Downscales 12MP-50MP camera photos & PDF Page 1 to <= 1600px longest edge (DPR capped at 2)
 *   before drawing onto `<canvas>` so 2GB-4GB RAM Android WebViews never OOM-crash.
 * - Provides 1-tap "Auto-Mask Sensitive Zone" (for senior citizens) + finger/mouse blackout bars.
 * - Uses `100dvh` + `env(safe-area-inset-bottom)` sticky footer so mobile keyboards never clip actions.
 */
export function GuestIdMaskingModal({
  file,
  memberName,
  documentTypeLabel,
  onCancel,
  onConfirmMasked,
}: GuestIdMaskingModalProps) {
  const { t } = useWeddingLocale();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const sourceBitmapRef = useRef<HTMLCanvasElement | null>(null);
  const [sourceDims, setSourceDims] = useState<{ w: number; h: number } | null>(null);
  const [rects, setRects] = useState<MaskRect[]>([]);
  const [draftRect, setDraftRect] = useState<MaskRect | null>(null);
  const dragStartRef = useRef<{ x: number; y: number } | null>(null);

  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [isPdfSource, setIsPdfSource] = useState(false);

  // Decode Image or PDF Page 1 into an offscreen capped-resolution canvas (<= 1600px longest edge)
  useEffect(() => {
    let cancelled = false;
    let objectUrl: string | null = null;

    async function loadSource() {
      setLoading(true);
      setLoadError(null);
      try {
        if (file.size > MAX_PDF_BYTES) {
          throw new Error('File is larger than 8 MB. Please choose a smaller photo or PDF.');
        }

        const isPdf =
          file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
        setIsPdfSource(isPdf);

        const offscreen = document.createElement('canvas');

        if (isPdf) {
          const pdfjs: any = await import('pdfjs-dist');
          if (pdfjs?.GlobalWorkerOptions) {
            pdfjs.GlobalWorkerOptions.workerSrc = '/pdf.worker.min.mjs';
          }
          const arrayBuffer = await file.arrayBuffer();
          const loadingTask = pdfjs.getDocument({ data: arrayBuffer });
          const pdfDoc = await loadingTask.promise;
          const page = await pdfDoc.getPage(1);
          const unscaledViewport = page.getViewport({ scale: 1 });
          const longest = Math.max(unscaledViewport.width, unscaledViewport.height, 1);
          const dprCap = Math.min(window.devicePixelRatio || 1, 2);
          const targetEdge = Math.min(MAX_LONGEST_EDGE_PX, Math.round(longest * dprCap * 1.35));
          const scale = Math.min(2.5, Math.max(0.5, targetEdge / longest));
          const viewport = page.getViewport({ scale });

          const finalW = Math.min(MAX_LONGEST_EDGE_PX, Math.max(1, Math.round(viewport.width)));
          const finalH = Math.min(MAX_LONGEST_EDGE_PX, Math.max(1, Math.round(viewport.height)));
          offscreen.width = finalW;
          offscreen.height = finalH;
          const ctx = offscreen.getContext('2d', { alpha: false });
          if (!ctx) throw new Error('Could not initialize canvas renderer.');
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, finalW, finalH);
          await page.render({ canvasContext: ctx, viewport }).promise;
          await pdfDoc.destroy?.();
        } else {
          objectUrl = URL.createObjectURL(file);
          const img = await new Promise<HTMLImageElement>((resolve, reject) => {
            const el = new Image();
            el.onload = () => resolve(el);
            el.onerror = () => reject(new Error('Could not read image file. Please try JPEG or PNG.'));
            el.src = objectUrl!;
          });
          const natW = img.naturalWidth || img.width || 1;
          const natH = img.naturalHeight || img.height || 1;
          const scale = Math.min(1, MAX_LONGEST_EDGE_PX / Math.max(natW, natH));
          const finalW = Math.max(1, Math.round(natW * scale));
          const finalH = Math.max(1, Math.round(natH * scale));
          offscreen.width = finalW;
          offscreen.height = finalH;
          const ctx = offscreen.getContext('2d', { alpha: false });
          if (!ctx) throw new Error('Could not initialize image canvas.');
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, finalW, finalH);
          ctx.drawImage(img, 0, 0, finalW, finalH);
        }

        if (cancelled) return;
        sourceBitmapRef.current = offscreen;
        setSourceDims({ w: offscreen.width, h: offscreen.height });
      } catch (err: any) {
        if (!cancelled) {
          setLoadError(err?.message || 'Unable to preview document.');
        }
      } finally {
        if (objectUrl) URL.revokeObjectURL(objectUrl);
        if (!cancelled) setLoading(false);
      }
    }

    loadSource();
    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [file]);

  // Redraw visible canvas whenever source or blackout rectangles change
  const redraw = useCallback(() => {
    const canvas = canvasRef.current;
    const src = sourceBitmapRef.current;
    if (!canvas || !src || !sourceDims) return;
    if (canvas.width !== sourceDims.w || canvas.height !== sourceDims.h) {
      canvas.width = sourceDims.w;
      canvas.height = sourceDims.h;
    }
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) return;

    ctx.drawImage(src, 0, 0, sourceDims.w, sourceDims.h);

    const drawMaskBox = (r: MaskRect, isPreview: boolean) => {
      const rx = Math.round(r.x * sourceDims.w);
      const ry = Math.round(r.y * sourceDims.h);
      const rw = Math.round(r.w * sourceDims.w);
      const rh = Math.round(r.h * sourceDims.h);
      ctx.fillStyle = isPreview ? 'rgba(15, 23, 42, 0.72)' : '#09090b';
      ctx.fillRect(rx, ry, rw, rh);
      if (isPreview) {
        ctx.strokeStyle = '#f59e0b';
        ctx.lineWidth = Math.max(2, Math.round(sourceDims.w / 320));
        ctx.strokeRect(rx, ry, rw, rh);
      }
    };

    for (const r of rects) drawMaskBox(r, false);
    if (draftRect) drawMaskBox(draftRect, true);
  }, [rects, draftRect, sourceDims]);

  useEffect(() => {
    redraw();
  }, [redraw]);

  useEffect(() => {
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCancel();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKey);
    };
  }, [onCancel]);

  const getNormalizedPoint = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const box = canvas.getBoundingClientRect();
    const x = Math.max(0, Math.min(1, (e.clientX - box.left) / Math.max(1, box.width)));
    const y = Math.max(0, Math.min(1, (e.clientY - box.top) / Math.max(1, box.height)));
    return { x, y };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!sourceDims) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const pt = getNormalizedPoint(e);
    dragStartRef.current = pt;
    setDraftRect({ x: pt.x, y: pt.y, w: 0, h: 0 });
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!dragStartRef.current) return;
    const pt = getNormalizedPoint(e);
    const start = dragStartRef.current;
    setDraftRect({
      x: Math.min(start.x, pt.x),
      y: Math.min(start.y, pt.y),
      w: Math.abs(pt.x - start.x),
      h: Math.abs(pt.y - start.y),
    });
  };

  const handlePointerUp = () => {
    if (!dragStartRef.current) return;
    dragStartRef.current = null;
    if (draftRect && draftRect.w > 0.015 && draftRect.h > 0.015) {
      setRects((prev) => [...prev, draftRect]);
    }
    setDraftRect(null);
  };

  /**
   * 1-Tap Senior-Friendly Preset: masks the standard first-8-digits zone on Indian Aadhaar cards
   * (horizontal card layout or e-Aadhaar bottom panel) cleanly while keeping Name & Photo visible.
   */
  const handleAutoMaskPreset = () => {
    if (!sourceDims) return;
    const isPortrait = sourceDims.h > sourceDims.w * 1.15;
    if (isPortrait) {
      // Portrait / e-Aadhaar letter page: cover lower Aadhaar number band & top VID strip
      setRects((prev) => [
        ...prev,
        { x: 0.24, y: 0.72, w: 0.34, h: 0.055 },
        { x: 0.24, y: 0.33, w: 0.34, h: 0.045 },
      ]);
    } else {
      // Standard landscape ID card: cover first 8 digits at bottom-center while leaving last 4 digits visible
      setRects((prev) => [
        ...prev,
        { x: 0.25, y: 0.75, w: 0.36, h: 0.12 },
      ]);
    }
  };

  const handleConfirmUpload = async () => {
    const canvas = canvasRef.current;
    if (!canvas || !sourceDims) return;
    setExporting(true);
    try {
      // Render final clean frame (without preview border)
      redraw();
      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob((b) => resolve(b), 'image/jpeg', 0.88)
      );
      if (!blob) throw new Error('Could not export masked image.');
      const baseName = file.name.replace(/\.[^.]+$/, '').replace(/[^a-zA-Z0-9_-]/g, '_');
      const maskedFile = new File([blob], `${baseName || 'guest_id'}_masked.jpg`, {
        type: 'image/jpeg',
      });
      onConfirmMasked(maskedFile);
    } catch (err: any) {
      setLoadError(err?.message || 'Failed to prepare masked image.');
    } finally {
      setExporting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Mask sensitive ID digits before upload"
      className="fixed inset-0 z-[120] bg-black/55 flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={onCancel}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-2xl h-[100dvh] sm:h-auto sm:max-h-[92dvh] flex flex-col rounded-none sm:rounded-[26px] bg-[color:var(--wed-surface,#ffffff)] text-[color:var(--wed-ink,#18181b)] border-0 sm:border border-[color:var(--wed-accent)]/35 shadow-2xl overflow-hidden"
      >
        {/* Header */}
        <div className="shrink-0 flex items-start justify-between gap-3 px-4 sm:px-5 pt-4 pb-3 border-b border-[color:var(--wed-accent)]/20">
          <div className="min-w-0 space-y-0.5">
            <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-[color:var(--wed-badge-ok-ink)]">
              <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
              <span>{t('label_mask_digits_local')}</span>
            </div>
            <h3 className="text-base sm:text-lg font-semibold leading-snug">
              {memberName} · {documentTypeLabel}
            </h3>
            <p className="text-xs text-[color:var(--wed-muted-ink)] leading-snug">
              {t('msg_mask_digits_hint')}
            </p>
          </div>
          <button
            type="button"
            onClick={onCancel}
            aria-label="Close ID masking dialog"
            className="min-w-[44px] min-h-[44px] rounded-full border border-[color:var(--wed-accent)]/30 bg-[color:var(--wed-bg)] inline-flex items-center justify-center shrink-0 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Quick Mask Controls Bar */}
        <div className="shrink-0 flex flex-wrap items-center gap-2 px-4 sm:px-5 py-2.5 bg-[color:var(--wed-bg)]/80 border-b border-[color:var(--wed-accent)]/15">
          <button
            type="button"
            disabled={loading || Boolean(loadError)}
            onClick={handleAutoMaskPreset}
            className="min-h-[44px] px-3.5 rounded-xl bg-[color:var(--wed-primary)] text-[color:var(--wed-primary-ink)] text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-45"
          >
            <Sparkles className="w-4 h-4 shrink-0" />
            <span>{t('cta_auto_mask')}</span>
          </button>

          <button
            type="button"
            disabled={rects.length === 0}
            onClick={() => setRects((prev) => prev.slice(0, -1))}
            className="min-h-[44px] px-3 rounded-xl border border-[color:var(--wed-accent)]/35 bg-[color:var(--wed-surface)] text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-40"
          >
            <Undo2 className="w-4 h-4 shrink-0" />
            <span>{t('cta_undo')}</span>
          </button>

          <button
            type="button"
            disabled={rects.length === 0}
            onClick={() => setRects([])}
            className="min-h-[44px] px-3 rounded-xl border border-[color:var(--wed-accent)]/35 bg-[color:var(--wed-surface)] text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-40"
          >
            <RotateCcw className="w-4 h-4 shrink-0" />
            <span>{t('cta_reset')}</span>
          </button>

          {isPdfSource && (
            <span className="text-[11px] font-medium text-[color:var(--wed-muted-ink)] ml-auto">
              {t('label_pdf_page1_local')}
            </span>
          )}
        </div>

        {/* Canvas Workspace */}
        <div className="flex-1 min-h-0 overflow-y-auto p-3 sm:p-4 flex items-center justify-center bg-neutral-900/90">
          {loading ? (
            <div className="text-center text-sm text-neutral-200 py-10 space-y-2">
              <p className="font-medium">{t('msg_preparing_safe_preview')}</p>
              <p className="text-xs text-neutral-400">{t('msg_optimizing_resolution')}</p>
            </div>
          ) : loadError ? (
            <div className="max-w-sm rounded-2xl bg-[color:var(--wed-badge-danger-bg)] border border-[color:var(--wed-badge-danger-ink)]/35 p-4 text-center text-sm text-[color:var(--wed-badge-danger-ink)]">
              {loadError}
            </div>
          ) : (
            <div className="relative max-w-full flex flex-col items-center gap-2">
              <canvas
                ref={canvasRef}
                onPointerDown={handlePointerDown}
                onPointerMove={handlePointerMove}
                onPointerUp={handlePointerUp}
                onPointerCancel={handlePointerUp}
                style={{ touchAction: 'none' }}
                className="max-w-full max-h-[54dvh] w-auto h-auto rounded-xl border border-white/20 shadow-lg cursor-crosshair select-none"
              />
              <p className="text-[11px] text-neutral-300 inline-flex items-center gap-1.5">
                <Eraser className="w-3.5 h-3.5" />
                <span>
                  {rects.length === 0
                    ? t('msg_draw_mask_hint')
                    : `${rects.length} ${t('label_blackout_bars_applied')}`}
                </span>
              </p>
            </div>
          )}
        </div>

        {/* Sticky Safe-Area Footer */}
        <div className="shrink-0 flex flex-wrap items-center justify-between gap-2.5 px-4 sm:px-5 pt-3 pb-[max(0.875rem,env(safe-area-inset-bottom))] border-t border-[color:var(--wed-accent)]/20 bg-[color:var(--wed-surface)]">
          <button
            type="button"
            onClick={onCancel}
            className="min-h-[44px] px-4 rounded-full border border-[color:var(--wed-accent)]/35 text-xs sm:text-sm font-semibold cursor-pointer"
          >
            {t('cta_cancel')}
          </button>
          <button
            type="button"
            disabled={loading || exporting || Boolean(loadError)}
            onClick={handleConfirmUpload}
            className="flex-1 sm:flex-initial min-h-[46px] px-6 rounded-full bg-[color:var(--wed-primary)] text-[color:var(--wed-primary-ink)] text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-45"
          >
            <Check className="w-4 h-4 shrink-0" />
            <span>{exporting ? t('label_saving_masked') : t('cta_upload_masked_id')}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
