'use client';

import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Check,
  Eraser,
  Maximize2,
  PenTool,
  RotateCcw,
  RotateCw,
  ShieldCheck,
  Smartphone,
  X,
} from 'lucide-react';

interface NormalizedPoint {
  /** Normalized horizontal coordinate [0..1] along the landscape canvas */
  x: number;
  /** Normalized vertical coordinate [0..1] along the landscape canvas */
  y: number;
}

type Stroke = NormalizedPoint[];

export interface SalonLandscapeSignaturePadProps {
  /** Current signature data URL (data:image/png;base64,...) or empty string */
  value: string;
  /** Called when the user saves or clears the signature */
  onChange: (dataUrl: string) => void;
  /** Client / signer display name shown beneath the signature baseline */
  signerName?: string;
  /** Form title displayed in the full-screen signing studio header */
  formTitle?: string;
  /** Optional subtitle/helper text */
  helperText?: string;
  /** Whether a signature is required */
  required?: boolean;
  /** Compact trigger style for narrow drawers */
  compact?: boolean;
  /** Disable interaction */
  disabled?: boolean;
}

const INK_COLOR = '#0f172a';
const INK_WIDTH_BASE = 2.6;

/**
 * Draws smooth quadratic-curve strokes onto a 2D canvas context from normalized [0..1] coordinates.
 */
function renderStrokes(
  ctx: CanvasRenderingContext2D,
  strokes: Stroke[],
  logicalWidth: number,
  logicalHeight: number,
  strokeWidth = INK_WIDTH_BASE
) {
  ctx.clearRect(0, 0, logicalWidth, logicalHeight);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = INK_COLOR;
  ctx.fillStyle = INK_COLOR;
  ctx.lineWidth = strokeWidth;

  for (const stroke of strokes) {
    if (stroke.length === 0) continue;
    if (stroke.length === 1) {
      const p = stroke[0];
      ctx.beginPath();
      ctx.arc(p.x * logicalWidth, p.y * logicalHeight, strokeWidth * 0.65, 0, Math.PI * 2);
      ctx.fill();
      continue;
    }

    ctx.beginPath();
    ctx.moveTo(stroke[0].x * logicalWidth, stroke[0].y * logicalHeight);

    for (let i = 1; i < stroke.length - 1; i++) {
      const currX = stroke[i].x * logicalWidth;
      const currY = stroke[i].y * logicalHeight;
      const nextX = stroke[i + 1].x * logicalWidth;
      const nextY = stroke[i + 1].y * logicalHeight;
      const midX = (currX + nextX) / 2;
      const midY = (currY + nextY) / 2;
      ctx.quadraticCurveTo(currX, currY, midX, midY);
    }

    const last = stroke[stroke.length - 1];
    ctx.lineTo(last.x * logicalWidth, last.y * logicalHeight);
    ctx.stroke();
  }
}

/**
 * Exports strokes to a crisp upright horizontal PNG (white/transparent clean ink)
 * with consistent 900x340 high-DPI resolution regardless of device screen size.
 */
function exportSignaturePng(strokes: Stroke[]): string {
  const exportW = 900;
  const exportH = 340;
  const offscreen = document.createElement('canvas');
  offscreen.width = exportW;
  offscreen.height = exportH;
  const ctx = offscreen.getContext('2d');
  if (!ctx) return '';

  renderStrokes(ctx, strokes, exportW, exportH, 4.2);
  return offscreen.toDataURL('image/png');
}

export const SalonLandscapeSignaturePad: React.FC<SalonLandscapeSignaturePadProps> = ({
  value,
  onChange,
  signerName,
  formTitle = 'Digital Consent Signature',
  helperText = 'Opens horizontally on your phone for a natural, full-width signature',
  required = true,
  compact = false,
  disabled = false,
}) => {
  const [isStudioOpen, setIsStudioOpen] = useState(false);
  const [strokes, setStrokes] = useState<Stroke[]>([]);
  const [viewport, setViewport] = useState<{ w: number; h: number }>({ w: 1024, h: 768 });

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const canvasWrapRef = useRef<HTMLDivElement | null>(null);
  const activePointerIdRef = useRef<number | null>(null);
  const currentStrokeRef = useRef<Stroke>([]);
  const strokesRef = useRef<Stroke[]>([]);
  const logicalSizeRef = useRef<{ w: number; h: number }>({ w: 640, h: 240 });

  // Sync ref with state
  useEffect(() => {
    strokesRef.current = strokes;
  }, [strokes]);

  // Measure live viewport whenever studio is open
  useEffect(() => {
    if (!isStudioOpen) return;

    const updateViewport = () => {
      const vv = window.visualViewport;
      const w = Math.round(vv?.width || window.innerWidth);
      const h = Math.round(vv?.height || window.innerHeight);
      setViewport({ w, h });
    };

    updateViewport();
    window.addEventListener('resize', updateViewport);
    window.addEventListener('orientationchange', updateViewport);
    window.visualViewport?.addEventListener('resize', updateViewport);

    // Lock body scroll while signing
    const prevOverflow = document.body.style.overflow;
    const prevOverscroll = document.documentElement.style.overscrollBehavior;
    document.body.style.overflow = 'hidden';
    document.documentElement.style.overscrollBehavior = 'none';

    // Best-effort native landscape lock (silently ignored on iOS Safari / desktop)
    const orientationApi = window.screen?.orientation as
      | (ScreenOrientation & { lock?: (orientation: string) => Promise<void>; unlock?: () => void })
      | undefined;
    if (orientationApi?.lock && window.innerWidth < 900) {
      orientationApi.lock('landscape').catch(() => {
        // Fallback 90° rotated landscape canvas handles portrait-locked phones automatically
      });
    }

    return () => {
      window.removeEventListener('resize', updateViewport);
      window.removeEventListener('orientationchange', updateViewport);
      window.visualViewport?.removeEventListener('resize', updateViewport);
      document.body.style.overflow = prevOverflow;
      document.documentElement.style.overscrollBehavior = prevOverscroll;
      try {
        orientationApi?.unlock?.();
      } catch {
        // Ignore unlock errors on unsupported browsers
      }
    };
  }, [isStudioOpen]);

  // Close on Escape
  useEffect(() => {
    if (!isStudioOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setIsStudioOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [isStudioOpen]);

  // On portrait phones/tablets (<900px wide & taller than wide), rotate studio 90° CW so it fills horizontally
  const isRotated90 = viewport.h > viewport.w && viewport.w < 900;

  // Resize canvas to crisp high-DPI buffer and redraw all strokes cleanly
  const syncCanvasBuffer = useCallback(() => {
    const canvas = canvasRef.current;
    const wrap = canvasWrapRef.current;
    if (!canvas || !wrap) return;

    // clientWidth/clientHeight reflect unrotated CSS layout dimensions inside the flex container
    const cssW = Math.max(200, Math.floor(wrap.clientWidth));
    const cssH = Math.max(120, Math.floor(wrap.clientHeight));
    const dpr = Math.min(window.devicePixelRatio || 1, 3);

    logicalSizeRef.current = { w: cssW, h: cssH };
    canvas.width = Math.floor(cssW * dpr);
    canvas.height = Math.floor(cssH * dpr);

    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    renderStrokes(ctx, strokesRef.current, cssW, cssH);
  }, []);

  useLayoutEffect(() => {
    if (!isStudioOpen) return;
    const rafId = requestAnimationFrame(() => {
      syncCanvasBuffer();
    });
    return () => cancelAnimationFrame(rafId);
  }, [isStudioOpen, viewport, isRotated90, syncCanvasBuffer]);

  // Redraw whenever strokes state changes (undo / clear)
  useEffect(() => {
    if (!isStudioOpen) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const { w, h } = logicalSizeRef.current;
    renderStrokes(ctx, strokes, w, h);
  }, [strokes, isStudioOpen]);

  // Convert viewport pointer coordinates into normalized [0..1] upright landscape coordinates
  const getNormalizedPoint = useCallback(
    (clientX: number, clientY: number): NormalizedPoint | null => {
      const canvas = canvasRef.current;
      if (!canvas) return null;
      const rect = canvas.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return null;

      let nx: number;
      let ny: number;

      if (isRotated90) {
        // Container is rotated +90deg CW:
        // local +x (left->right) maps to viewport +Y (top->bottom)
        // local +y (top->bottom) maps to viewport -X (right->left)
        nx = (clientY - rect.top) / rect.height;
        ny = (rect.right - clientX) / rect.width;
      } else {
        nx = (clientX - rect.left) / rect.width;
        ny = (clientY - rect.top) / rect.height;
      }

      return {
        x: Math.max(0, Math.min(1, nx)),
        y: Math.max(0, Math.min(1, ny)),
      };
    },
    [isRotated90]
  );

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (activePointerIdRef.current !== null) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    activePointerIdRef.current = e.pointerId;

    const pt = getNormalizedPoint(e.clientX, e.clientY);
    if (!pt) return;

    currentStrokeRef.current = [pt];

    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (ctx) {
      const { w, h } = logicalSizeRef.current;
      renderStrokes(ctx, [...strokesRef.current, currentStrokeRef.current], w, h);
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (activePointerIdRef.current !== e.pointerId) return;
    e.preventDefault();

    const pt = getNormalizedPoint(e.clientX, e.clientY);
    if (!pt) return;

    const stroke = currentStrokeRef.current;
    const prev = stroke[stroke.length - 1];
    // Skip jittery sub-pixel duplicates
    if (prev && Math.hypot(pt.x - prev.x, pt.y - prev.y) < 0.0018) return;

    stroke.push(pt);

    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (ctx) {
      const { w, h } = logicalSizeRef.current;
      renderStrokes(ctx, [...strokesRef.current, stroke], w, h);
    }
  };

  const finishStroke = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (activePointerIdRef.current !== e.pointerId) return;
    e.preventDefault();
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    activePointerIdRef.current = null;

    if (currentStrokeRef.current.length > 0) {
      const completed = [...currentStrokeRef.current];
      currentStrokeRef.current = [];
      setStrokes((prev) => [...prev, completed]);
    }
  };

  const handleOpenStudio = () => {
    if (disabled) return;
    setStrokes([]);
    currentStrokeRef.current = [];
    setIsStudioOpen(true);
  };

  const handleUndo = () => {
    setStrokes((prev) => prev.slice(0, -1));
  };

  const handleClearCanvas = () => {
    currentStrokeRef.current = [];
    setStrokes([]);
  };

  const handleConfirmSignature = () => {
    if (strokes.length === 0) return;
    const pngDataUrl = exportSignaturePng(strokes);
    if (pngDataUrl) {
      onChange(pngDataUrl);
    }
    setIsStudioOpen(false);
  };

  const hasSavedImage = Boolean(value && value.startsWith('data:image/'));
  const todayLabel = new Date().toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });

  const studioPortal =
    isStudioOpen && typeof document !== 'undefined'
      ? createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Horizontal Digital Signature Studio"
            className="fixed inset-0 z-[9999] bg-slate-950/92 select-none touch-none"
          >
            <div
              style={
                isRotated90
                  ? {
                      position: 'fixed',
                      top: '50%',
                      left: '50%',
                      width: `${viewport.h}px`,
                      height: `${viewport.w}px`,
                      transform: 'translate(-50%, -50%) rotate(90deg)',
                      transformOrigin: 'center center',
                    }
                  : {
                      position: 'fixed',
                      inset: 0,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      padding: viewport.w >= 768 ? '24px' : '0px',
                    }
              }
              className="flex flex-col"
            >
              <div
                className={`flex flex-col bg-[#f8fafc] text-slate-900 overflow-hidden ${
                  isRotated90 || viewport.w < 768
                    ? 'w-full h-full'
                    : 'w-full max-w-4xl h-[min(520px,86vh)] rounded-3xl border border-slate-200/80 shadow-2xl'
                }`}
              >
                {/* Studio Top Bar */}
                <div className="px-4 py-2.5 bg-white border-b border-slate-200/85 flex items-center justify-between gap-3 shrink-0">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-8 h-8 rounded-xl bg-teal-50 border border-teal-200/80 text-teal-700 flex items-center justify-center shrink-0">
                      <PenTool className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <h3 className="text-xs sm:text-sm font-bold text-slate-900 truncate">
                          {formTitle}
                        </h3>
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-teal-50 border border-teal-200/80 text-[10px] font-semibold text-teal-700 shrink-0">
                          <RotateCw className="w-2.5 h-2.5" />
                          <span>Landscape Sign</span>
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-500 truncate">
                        {signerName?.trim()
                          ? `Signing as ${signerName.trim()} · ${todayLabel}`
                          : `Hold phone horizontally and sign with your finger · ${todayLabel}`}
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => setIsStudioOpen(false)}
                    aria-label="Close signature studio"
                    className="w-8 h-8 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-600 flex items-center justify-center transition cursor-pointer shrink-0"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                {/* Full-Width Horizontal Signing Surface */}
                <div className="flex-1 min-h-0 p-3 sm:p-4 flex flex-col">
                  <div
                    ref={canvasWrapRef}
                    className="relative flex-1 min-h-0 w-full rounded-2xl bg-white border-2 border-slate-200/90 shadow-inner overflow-hidden"
                  >
                    {/* Subtle signature baseline */}
                    <div className="pointer-events-none absolute inset-x-8 bottom-[24%] border-b border-dashed border-slate-300 flex items-end justify-between pb-1">
                      <span className="text-lg font-light text-slate-300 leading-none">×</span>
                      <span className="text-[10px] font-medium text-slate-400 tracking-wide">
                        {signerName?.trim() || 'Client Signature'}
                      </span>
                    </div>

                    {strokes.length === 0 && (
                      <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-1.5 text-slate-300">
                        <PenTool className="w-6 h-6 opacity-70" />
                        <span className="text-xs sm:text-sm font-semibold text-slate-400">
                          Sign horizontally across this space
                        </span>
                      </div>
                    )}

                    <canvas
                      ref={canvasRef}
                      onPointerDown={handlePointerDown}
                      onPointerMove={handlePointerMove}
                      onPointerUp={finishStroke}
                      onPointerCancel={finishStroke}
                      className="block w-full h-full cursor-crosshair touch-none"
                    />
                  </div>
                </div>

                {/* Studio Bottom Action Bar */}
                <div className="px-4 py-2.5 bg-white border-t border-slate-200/85 flex items-center justify-between gap-2 shrink-0">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleUndo}
                      disabled={strokes.length === 0}
                      className="h-9 px-3 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 text-xs font-semibold inline-flex items-center gap-1.5 transition cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Undo</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleClearCanvas}
                      disabled={strokes.length === 0}
                      className="h-9 px-3 rounded-xl border border-slate-200 bg-slate-50 hover:bg-rose-50 hover:border-rose-200 hover:text-rose-700 text-slate-700 text-xs font-semibold inline-flex items-center gap-1.5 transition cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                    >
                      <Eraser className="w-3.5 h-3.5" />
                      <span>Clear</span>
                    </button>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setIsStudioOpen(false)}
                      className="h-9 px-3.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold transition cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={handleConfirmSignature}
                      disabled={strokes.length === 0}
                      className="h-9 px-4 rounded-xl bg-[#008069] hover:bg-[#00725c] text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-xs transition cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                    >
                      <Check className="w-4 h-4" />
                      <span>Confirm Signature</span>
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>,
          document.body
        )
      : null;

  return (
    <div className="space-y-2">
      {/* Header Row */}
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
            <PenTool className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400 shrink-0" />
            <span>
              Client Digital E-Signature{required ? ' *' : ''}
            </span>
          </div>
          {!compact && helperText && (
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 leading-snug">
              {helperText}
            </p>
          )}
        </div>

        {hasSavedImage && !disabled && (
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={handleOpenStudio}
              className="text-[11px] font-semibold text-teal-700 dark:text-teal-400 hover:underline inline-flex items-center gap-1 cursor-pointer"
            >
              <Maximize2 className="w-3 h-3" />
              <span>Re-sign</span>
            </button>
            <span className="text-slate-300 dark:text-slate-700">·</span>
            <button
              type="button"
              onClick={() => onChange('')}
              className="text-[11px] font-semibold text-slate-500 hover:text-rose-600 inline-flex items-center gap-1 cursor-pointer"
            >
              <Eraser className="w-3 h-3" />
              <span>Clear</span>
            </button>
          </div>
        )}
      </div>

      {/* Preview / Launch Card */}
      {hasSavedImage ? (
        <div className="rounded-xl border border-emerald-200/90 dark:border-emerald-800/70 bg-white dark:bg-slate-950 p-3 space-y-2">
          <div className="flex items-center justify-center min-h-[76px] py-1 bg-white rounded-lg border border-slate-100">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={value}
              alt="Captured Client Signature"
              className="max-h-20 max-w-full object-contain"
            />
          </div>
          <div className="flex items-center justify-between gap-2 text-[10.5px] text-slate-500 dark:text-slate-400 pt-0.5">
            <span className="inline-flex items-center gap-1 font-semibold text-emerald-700 dark:text-emerald-400">
              <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
              <span>Signature Captured</span>
            </span>
            <span className="tabular-nums truncate">
              {signerName?.trim() ? `${signerName.trim()} · ` : ''}
              {todayLabel}
            </span>
          </div>
        </div>
      ) : (
        <button
          type="button"
          disabled={disabled}
          onClick={handleOpenStudio}
          className="w-full rounded-xl border-2 border-dashed border-teal-300/80 dark:border-teal-700/70 bg-white/90 hover:bg-teal-50/50 dark:bg-white/[0.04] dark:hover:bg-teal-950/30 px-4 py-4 transition flex flex-col items-center justify-center gap-2 text-center cursor-pointer group disabled:opacity-50 disabled:cursor-not-allowed"
        >
          <div className="w-10 h-10 rounded-xl bg-teal-50 dark:bg-teal-950/60 border border-teal-200/80 dark:border-teal-800/80 text-teal-700 dark:text-teal-300 flex items-center justify-center transition">
            <Smartphone className="w-5 h-5 -rotate-90" />
          </div>
          <div className="space-y-0.5">
            <div className="text-xs font-bold text-slate-900 dark:text-white">
              Tap to Sign Horizontally
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400">
              Opens full-screen landscape pad right on your phone
            </div>
          </div>
        </button>
      )}

      {studioPortal}
    </div>
  );
};
