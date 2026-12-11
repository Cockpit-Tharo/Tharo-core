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

/**
 * Strictly detects mobile phones and tablets (including iPadOS Safari, which reports MacIntel).
 * Desktop browsers (macOS, Windows, Linux) return false so e-sign never opens on desktops.
 */
export function isPhoneOrTabletDevice(): boolean {
  if (typeof window === 'undefined') return false;
  const ua = navigator.userAgent || '';
  const isMobileOrTabletUa =
    /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini|Mobile|Tablet/i.test(ua) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const hasCoarsePointer = window.matchMedia?.('(pointer: coarse)').matches ?? false;
  const isTouchViewport = window.innerWidth <= 1366 && hasCoarsePointer;
  return isMobileOrTabletUa || isTouchViewport;
}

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
  /** Optional desktop fallback UI (e.g. Send WhatsApp Link / QR button) */
  desktopFallbackAction?: React.ReactNode;
}

const INK_COLOR = '#0f172a';
const INK_WIDTH_BASE = 2.6;

/**
 * Draws a single stroke onto a 2D canvas context from normalized [0..1] coordinates.
 */
function renderSingleStroke(
  ctx: CanvasRenderingContext2D,
  stroke: Stroke,
  logicalWidth: number,
  logicalHeight: number,
  strokeWidth = INK_WIDTH_BASE
) {
  if (stroke.length === 0) return;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = INK_COLOR;
  ctx.fillStyle = INK_COLOR;
  ctx.lineWidth = strokeWidth;

  if (stroke.length === 1) {
    const p = stroke[0];
    ctx.beginPath();
    ctx.arc(p.x * logicalWidth, p.y * logicalHeight, strokeWidth * 0.65, 0, Math.PI * 2);
    ctx.fill();
    return;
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
  for (const stroke of strokes) {
    renderSingleStroke(ctx, stroke, logicalWidth, logicalHeight, strokeWidth);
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

function renderCompletedStrokeBuffer(
  strokes: Stroke[],
  logicalW: number,
  logicalH: number,
  dpr: number
): HTMLCanvasElement | null {
  const buf = document.createElement('canvas');
  buf.width = Math.floor(logicalW * dpr);
  buf.height = Math.floor(logicalH * dpr);
  const bCtx = buf.getContext('2d');
  if (!bCtx) return null;
  bCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
  renderStrokes(bCtx, strokes, logicalW, logicalH);
  return buf;
}

export const SalonLandscapeSignaturePad: React.FC<SalonLandscapeSignaturePadProps> = ({
  value,
  onChange,
  signerName,
  formTitle = 'Digital Consent Signature',
  helperText = 'Opens in landscape mode on your phone or tablet for a full-width signature',
  required = true,
  compact = false,
  disabled = false,
  desktopFallbackAction,
}) => {
  const [canSignOnDevice, setCanSignOnDevice] = useState<boolean>(() => isPhoneOrTabletDevice());
  const [isStudioOpen, setIsStudioOpen] = useState(false);
  const [strokes, setStrokes] = useState<Stroke[]>([]);
  const [viewport, setViewport] = useState<{ w: number; h: number; offsetTop: number; offsetLeft: number }>({
    w: 1024,
    h: 768,
    offsetTop: 0,
    offsetLeft: 0,
  });

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const canvasWrapRef = useRef<HTMLDivElement | null>(null);
  const bufferCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const bufferMetaRef = useRef<{ w: number; h: number; dpr: number }>({ w: 0, h: 0, dpr: 1 });
  const drawRafRef = useRef<number | null>(null);
  const activePointerIdRef = useRef<number | null>(null);
  const currentStrokeRef = useRef<Stroke>([]);
  const strokesRef = useRef<Stroke[]>([]);
  const logicalSizeRef = useRef<{ w: number; h: number }>({ w: 640, h: 240 });

  useEffect(() => {
    const syncDeviceEligibility = () => {
      const eligible = isPhoneOrTabletDevice();
      setCanSignOnDevice(eligible);
      if (!eligible) setIsStudioOpen(false);
    };
    syncDeviceEligibility();
    window.addEventListener('resize', syncDeviceEligibility);
    return () => window.removeEventListener('resize', syncDeviceEligibility);
  }, []);

  // Sync ref with state
  useEffect(() => {
    strokesRef.current = strokes;
  }, [strokes]);

  // Measure live viewport whenever studio is open
  useEffect(() => {
    if (!isStudioOpen || !canSignOnDevice) return;

    const updateViewport = () => {
      const vv = window.visualViewport;
      const w = Math.round(vv?.width || window.innerWidth);
      const h = Math.round(vv?.height || window.innerHeight);
      const offsetTop = Math.round(vv?.offsetTop || 0);
      const offsetLeft = Math.round(vv?.offsetLeft || 0);
      setViewport((prev) =>
        prev.w === w && prev.h === h && prev.offsetTop === offsetTop && prev.offsetLeft === offsetLeft
          ? prev
          : { w, h, offsetTop, offsetLeft }
      );
    };

    updateViewport();
    window.addEventListener('resize', updateViewport);
    window.addEventListener('orientationchange', updateViewport);
    window.visualViewport?.addEventListener('resize', updateViewport);
    window.visualViewport?.addEventListener('scroll', updateViewport);

    // Lock body scroll while signing
    const prevOverflow = document.body.style.overflow;
    const prevOverscroll = document.documentElement.style.overscrollBehavior;
    document.body.style.overflow = 'hidden';
    document.documentElement.style.overscrollBehavior = 'none';

    // Best-effort native landscape lock (silently ignored on iOS Safari)
    const orientationApi = window.screen?.orientation as
      | (ScreenOrientation & { lock?: (orientation: string) => Promise<void>; unlock?: () => void })
      | undefined;
    if (orientationApi?.lock) {
      orientationApi.lock('landscape').catch(() => {
        // Fallback 90° rotated landscape canvas handles portrait-locked phones/tablets automatically
      });
    }

    return () => {
      window.removeEventListener('resize', updateViewport);
      window.removeEventListener('orientationchange', updateViewport);
      window.visualViewport?.removeEventListener('resize', updateViewport);
      window.visualViewport?.removeEventListener('scroll', updateViewport);
      document.body.style.overflow = prevOverflow;
      document.documentElement.style.overscrollBehavior = prevOverscroll;
      try {
        orientationApi?.unlock?.();
      } catch {
        // Ignore unlock errors on unsupported browsers
      }
    };
  }, [isStudioOpen, canSignOnDevice]);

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

  // Any portrait phone/tablet rotates 90° CW so signing is strictly landscape-only
  const isRotated90 = viewport.h > viewport.w;

  const paintVisibleFrame = useCallback(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;

    const { w, h } = logicalSizeRef.current;
    ctx.clearRect(0, 0, w, h);

    if (bufferCanvasRef.current && strokesRef.current.length > 0) {
      ctx.drawImage(bufferCanvasRef.current, 0, 0, w, h);
    }
    if (currentStrokeRef.current.length > 0) {
      renderSingleStroke(ctx, currentStrokeRef.current, w, h);
    }
  }, []);

  const rebuildCompletedBuffer = useCallback((completedStrokes: Stroke[]) => {
    const { w, h, dpr } = bufferMetaRef.current;
    if (w <= 0 || h <= 0) return;

    const nextBuf = renderCompletedStrokeBuffer(completedStrokes, w, h, dpr);
    if (nextBuf) {
      bufferCanvasRef.current = nextBuf;
    }
  }, []);

  const scheduleFramePaint = useCallback(() => {
    if (drawRafRef.current !== null) return;
    drawRafRef.current = window.requestAnimationFrame(() => {
      drawRafRef.current = null;
      paintVisibleFrame();
    });
  }, [paintVisibleFrame]);

  // Resize canvas to crisp high-DPI buffer and redraw all strokes cleanly without wiping active draw
  const syncCanvasBuffer = useCallback(() => {
    const canvas = canvasRef.current;
    const wrap = canvasWrapRef.current;
    if (!canvas || !wrap) return;

    const cssW = Math.max(200, Math.floor(wrap.clientWidth));
    const cssH = Math.max(120, Math.floor(wrap.clientHeight));
    const dpr = Math.min(window.devicePixelRatio || 1, 3);
    const physW = Math.floor(cssW * dpr);
    const physH = Math.floor(cssH * dpr);

    if (
      canvas.width === physW &&
      canvas.height === physH &&
      bufferMetaRef.current.dpr === dpr &&
      logicalSizeRef.current.w === cssW &&
      logicalSizeRef.current.h === cssH
    ) {
      return;
    }

    logicalSizeRef.current = { w: cssW, h: cssH };
    bufferMetaRef.current = { w: cssW, h: cssH, dpr };
    canvas.width = physW;
    canvas.height = physH;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    rebuildCompletedBuffer(strokesRef.current);
    paintVisibleFrame();
  }, [paintVisibleFrame, rebuildCompletedBuffer]);

  useLayoutEffect(() => {
    if (!isStudioOpen || !canSignOnDevice) return;
    const wrap = canvasWrapRef.current;
    const rafId = requestAnimationFrame(() => {
      syncCanvasBuffer();
    });
    let observer: ResizeObserver | null = null;
    if (wrap && typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver(() => {
        syncCanvasBuffer();
      });
      observer.observe(wrap);
    }
    return () => {
      cancelAnimationFrame(rafId);
      observer?.disconnect();
    };
  }, [isStudioOpen, canSignOnDevice, viewport, isRotated90, syncCanvasBuffer]);

  // Cancel any pending rAF on unmount or studio close
  useEffect(() => {
    return () => {
      if (drawRafRef.current !== null) {
        cancelAnimationFrame(drawRafRef.current);
        drawRafRef.current = null;
      }
    };
  }, [isStudioOpen]);

  // Redraw whenever strokes state changes (complete / undo / clear)
  useEffect(() => {
    if (!isStudioOpen || !canSignOnDevice) return;
    rebuildCompletedBuffer(strokes);
    paintVisibleFrame();
  }, [strokes, isStudioOpen, canSignOnDevice, rebuildCompletedBuffer, paintVisibleFrame]);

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
    scheduleFramePaint();
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (activePointerIdRef.current !== e.pointerId) return;
    e.preventDefault();

    const nativeEvt = e.nativeEvent as PointerEvent & { getCoalescedEvents?: () => PointerEvent[] };
    const samples = nativeEvt.getCoalescedEvents?.();
    const events = samples && samples.length > 0 ? samples : [e.nativeEvent];

    const stroke = currentStrokeRef.current;
    let added = false;
    for (const ev of events) {
      const pt = getNormalizedPoint(ev.clientX, ev.clientY);
      if (!pt) continue;
      const prev = stroke[stroke.length - 1];
      if (prev && Math.hypot(pt.x - prev.x, pt.y - prev.y) < 0.0018) continue;
      stroke.push(pt);
      added = true;
    }

    if (added) {
      scheduleFramePaint();
    }
  };

  const finishStroke = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (activePointerIdRef.current !== e.pointerId) return;
    e.preventDefault();
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    activePointerIdRef.current = null;
    if (drawRafRef.current !== null) {
      cancelAnimationFrame(drawRafRef.current);
      drawRafRef.current = null;
    }

    if (currentStrokeRef.current.length > 0) {
      const completed = [...currentStrokeRef.current];
      currentStrokeRef.current = [];
      setStrokes((prev) => [...prev, completed]);
    }
  };

  const handleOpenStudio = () => {
    if (disabled || !canSignOnDevice) return;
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

  // Never render e-sign studio on desktops
  const studioPortal =
    isStudioOpen && canSignOnDevice && typeof document !== 'undefined'
      ? createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Horizontal Digital Signature Studio"
            style={{ touchAction: 'none', overscrollBehavior: 'contain' }}
            className="fixed inset-0 z-[9999] bg-slate-950/92 select-none touch-none overscroll-contain"
          >
            <div
              style={
                isRotated90
                  ? {
                      position: 'fixed',
                      top: `${viewport.offsetTop + viewport.h / 2}px`,
                      left: `${viewport.offsetLeft + viewport.w / 2}px`,
                      width: `${viewport.h}px`,
                      height: `${viewport.w}px`,
                      transform: 'translate(-50%, -50%) rotate(90deg)',
                      transformOrigin: 'center center',
                      paddingTop: 'env(safe-area-inset-right, 0px)',
                      paddingRight: 'env(safe-area-inset-bottom, 0px)',
                      paddingBottom: 'env(safe-area-inset-left, 0px)',
                      paddingLeft: 'env(safe-area-inset-top, 0px)',
                    }
                  : {
                      position: 'fixed',
                      top: `${viewport.offsetTop}px`,
                      left: `${viewport.offsetLeft}px`,
                      width: `${viewport.w}px`,
                      height: `${viewport.h}px`,
                      display: 'flex',
                      alignItems: 'stretch',
                      justifyContent: 'stretch',
                      paddingTop: 'env(safe-area-inset-top, 0px)',
                      paddingRight: 'env(safe-area-inset-right, 0px)',
                      paddingBottom: 'env(safe-area-inset-bottom, 0px)',
                      paddingLeft: 'env(safe-area-inset-left, 0px)',
                    }
              }
              className="flex flex-col box-border"
            >
              <div className="flex flex-col w-full h-full bg-[#f8fafc] dark:bg-[#111216] text-slate-900 dark:text-zinc-100 overflow-hidden">
                {/* Studio Top Bar */}
                <div className="px-4 py-2 bg-white dark:bg-[#181920] border-b border-slate-200/85 dark:border-white/10 flex items-center justify-between gap-3 shrink-0">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-8 h-8 rounded-xl bg-teal-50 dark:bg-teal-950/60 border border-teal-200/80 dark:border-teal-800/70 text-teal-700 dark:text-teal-300 flex items-center justify-center shrink-0">
                      <PenTool className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white truncate">
                          {formTitle}
                        </h3>
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-teal-50 dark:bg-teal-950/60 border border-teal-200/80 dark:border-teal-800/70 text-[10px] font-semibold text-teal-700 dark:text-teal-300 shrink-0">
                          <RotateCw className="w-2.5 h-2.5" />
                          <span>Landscape Mode Only</span>
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-500 dark:text-zinc-400 truncate">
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
                    className="tahoe-touch-target relative w-11 h-11 rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-white/[0.06] hover:bg-slate-100 dark:hover:bg-white/12 text-slate-700 dark:text-zinc-200 flex items-center justify-center transition cursor-pointer shrink-0"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                {/* Full-Width Horizontal Signing Surface */}
                <div className="flex-1 min-h-0 p-3 sm:p-4 flex flex-col">
                  <div
                    ref={canvasWrapRef}
                    style={{ touchAction: 'none', overscrollBehavior: 'contain' }}
                    className="relative flex-1 min-h-0 w-full rounded-2xl bg-white border-2 border-slate-200/90 shadow-inner overflow-hidden touch-none overscroll-contain"
                  >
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
                      style={{ touchAction: 'none' }}
                      className="block w-full h-full cursor-crosshair touch-none"
                    />
                  </div>
                </div>

                {/* Studio Bottom Action Bar */}
                <div className="px-4 py-2.5 bg-white dark:bg-[#181920] border-t border-slate-200/85 dark:border-white/10 flex flex-wrap items-center justify-between gap-2 shrink-0">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleUndo}
                      disabled={strokes.length === 0}
                      className="tahoe-touch-target relative min-h-[44px] min-w-[44px] h-11 px-3.5 rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-white/[0.06] hover:bg-slate-100 dark:hover:bg-white/12 text-slate-700 dark:text-zinc-200 text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Undo</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleClearCanvas}
                      disabled={strokes.length === 0}
                      className="tahoe-touch-target relative min-h-[44px] min-w-[44px] h-11 px-3.5 rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-white/[0.06] hover:bg-rose-50 dark:hover:bg-rose-950/50 hover:border-rose-200 dark:hover:border-rose-500/40 hover:text-rose-700 dark:hover:text-rose-300 text-slate-700 dark:text-zinc-200 text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                    >
                      <Eraser className="w-3.5 h-3.5" />
                      <span>Clear</span>
                    </button>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setIsStudioOpen(false)}
                      className="tahoe-touch-target relative min-h-[44px] min-w-[44px] h-11 px-4 rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-white/[0.06] hover:bg-slate-50 dark:hover:bg-white/12 text-slate-700 dark:text-zinc-200 text-xs font-semibold inline-flex items-center justify-center transition cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={handleConfirmSignature}
                      disabled={strokes.length === 0}
                      className="tahoe-touch-target relative min-h-[44px] min-w-[44px] h-11 px-4 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 shadow-xs transition cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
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

        {hasSavedImage && !disabled && canSignOnDevice && (
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={handleOpenStudio}
              className="tahoe-touch-target relative min-h-[36px] sm:min-h-0 px-1.5 py-1 text-[11px] font-semibold text-teal-700 dark:text-teal-400 hover:underline inline-flex items-center gap-1 cursor-pointer"
            >
              <Maximize2 className="w-3 h-3" />
              <span>Re-sign</span>
            </button>
            <span className="text-slate-300 dark:text-slate-700">·</span>
            <button
              type="button"
              onClick={() => onChange('')}
              className="tahoe-touch-target relative min-h-[36px] sm:min-h-0 px-1.5 py-1 text-[11px] font-semibold text-slate-500 dark:text-slate-300 hover:text-rose-600 inline-flex items-center gap-1 cursor-pointer"
            >
              <Eraser className="w-3 h-3" />
              <span>Clear</span>
            </button>
          </div>
        )}
      </div>

      {/* Preview / Launch Card / Desktop Phone-Only Gate */}
      {hasSavedImage ? (
        <div className="rounded-xl border border-emerald-200/90 dark:border-emerald-800/70 bg-white dark:bg-[#0e0f14] p-3 space-y-2">
          <div className="flex items-center justify-center min-h-[76px] py-1 bg-white rounded-lg border border-slate-100">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={value}
              alt="Captured Client Signature"
              className="max-h-20 max-w-full object-contain"
            />
          </div>
          <div className="flex items-center justify-between gap-2 text-[10.5px] text-slate-500 dark:text-slate-300 pt-0.5">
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
      ) : !canSignOnDevice ? (
        <div className="w-full rounded-xl border border-amber-200/90 dark:border-amber-700/60 bg-amber-50/70 dark:bg-amber-950/30 p-3.5 space-y-2.5 text-center">
          <div className="w-9 h-9 rounded-xl bg-white dark:bg-amber-900/50 border border-amber-200 dark:border-amber-700 text-amber-700 dark:text-amber-300 flex items-center justify-center mx-auto">
            <Smartphone className="w-4 h-4 -rotate-90" />
          </div>
          <div className="space-y-1">
            <div className="text-xs font-bold text-slate-900 dark:text-white">
              Phone or Tablet Required for E-Sign
            </div>
            <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
              E-signature is disabled on desktop computers. Open the form link on a phone or tablet to sign in landscape mode only.
            </p>
          </div>
          {desktopFallbackAction && <div className="pt-0.5">{desktopFallbackAction}</div>}
        </div>
      ) : (
        <button
          type="button"
          disabled={disabled}
          onClick={handleOpenStudio}
          className="tahoe-touch-target relative min-h-[44px] w-full rounded-xl border-2 border-dashed border-teal-300/80 dark:border-teal-700/70 bg-white/90 hover:bg-teal-50/50 dark:bg-white/[0.04] dark:hover:bg-teal-950/30 px-4 py-4 transition flex flex-col items-center justify-center gap-2 text-center cursor-pointer group disabled:opacity-50 disabled:cursor-not-allowed"
        >
          <div className="w-10 h-10 rounded-xl bg-teal-50 dark:bg-teal-950/60 border border-teal-200/80 dark:border-teal-800/80 text-teal-700 dark:text-teal-300 flex items-center justify-center transition">
            <Smartphone className="w-5 h-5 -rotate-90" />
          </div>
          <div className="space-y-0.5">
            <div className="text-xs font-bold text-slate-900 dark:text-white">
              Tap to Sign in Landscape Mode
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400">
              Opens horizontal signing pad on your phone or tablet
            </div>
          </div>
        </button>
      )}

      {studioPortal}
    </div>
  );
};
