'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Camera, Keyboard, ScanBarcode, X } from 'lucide-react';

interface DetectedBarcode {
  rawValue?: string;
}

interface BarcodeDetectorInstance {
  detect: (source: ImageBitmapSource) => Promise<DetectedBarcode[]>;
}

interface BarcodeDetectorConstructor {
  new (options?: { formats?: string[] }): BarcodeDetectorInstance;
  getSupportedFormats?: () => Promise<string[]>;
}

export function isCameraBarcodeScanSupported(): boolean {
  if (typeof window === 'undefined') return false;
  const hasDetector = typeof (window as unknown as { BarcodeDetector?: unknown }).BarcodeDetector === 'function';
  const hasMedia = Boolean(navigator?.mediaDevices?.getUserMedia);
  return hasDetector && hasMedia;
}

export interface SalonBarcodeScanButtonProps {
  onScan: (barcode: string) => void;
  onFallbackManual?: (reason: string) => void;
  disabled?: boolean;
  label?: string;
  compact?: boolean;
  title?: string;
  className?: string;
}

export const SalonBarcodeScanButton: React.FC<SalonBarcodeScanButtonProps> = ({
  onScan,
  onFallbackManual,
  disabled = false,
  label = 'Scan',
  compact = false,
  title = 'Scan barcode with camera',
  className = '',
}) => {
  const [scannerOpen, setScannerOpen] = useState(false);
  const [cameraSupported, setCameraSupported] = useState(true);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [manualCode, setManualCode] = useState('');
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const manualInputRef = useRef<HTMLInputElement | null>(null);

  const closeScanner = useCallback(() => {
    setScannerOpen(false);
    setCameraSupported(true);
    setCameraError(null);
    setManualCode('');
  }, []);

  const handleOpenClick = () => {
    if (disabled) return;
    const supported = isCameraBarcodeScanSupported();
    setCameraSupported(supported);
    setManualCode('');
    if (!supported) {
      setCameraError(
        'Camera barcode detection is not supported on this browser — type or use a USB scanner instead.'
      );
      setScannerOpen(true);
      window.setTimeout(() => manualInputRef.current?.focus(), 60);
      return;
    }
    setCameraError(null);
    setScannerOpen(true);
  };

  useEffect(() => {
    if (!scannerOpen || !cameraSupported) return;
    let cancelled = false;
    let stream: MediaStream | null = null;
    let timerId: number | null = null;

    const startCameraScan = async () => {
      try {
        const DetectorCtor = (
          window as unknown as { BarcodeDetector?: BarcodeDetectorConstructor }
        ).BarcodeDetector;
        if (!DetectorCtor || !navigator?.mediaDevices?.getUserMedia) {
          setCameraError('Camera barcode scanning unavailable — type barcode below.');
          return;
        }

        const preferredFormats = ['ean_13', 'ean_8', 'upc_a', 'upc_e', 'code_128', 'code_39', 'qr_code'];
        let formats = preferredFormats;
        if (typeof DetectorCtor.getSupportedFormats === 'function') {
          try {
            const supported = await DetectorCtor.getSupportedFormats();
            const matched = preferredFormats.filter((f) => supported.includes(f));
            if (matched.length > 0) formats = matched;
          } catch {
            // Fall back to default constructor
          }
        }

        const detector =
          formats.length > 0 ? new DetectorCtor({ formats }) : new DetectorCtor();

        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: 'environment' } },
          audio: false,
        });

        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }

        const videoEl = videoRef.current;
        if (!videoEl) return;
        videoEl.srcObject = stream;
        await videoEl.play().catch(() => {});

        const tick = async () => {
          if (cancelled || !videoEl) return;
          try {
            if (videoEl.readyState >= 2) {
              const found = await detector.detect(videoEl);
              const raw = found.find((b) => typeof b.rawValue === 'string' && b.rawValue.trim())?.rawValue?.trim();
              if (raw) {
                stream?.getTracks().forEach((t) => t.stop());
                setScannerOpen(false);
                onScan(raw);
                return;
              }
            }
          } catch {
            // Transient frame decode skip
          }
          if (!cancelled) {
            timerId = window.setTimeout(tick, 220);
          }
        };

        timerId = window.setTimeout(tick, 320);
      } catch (err: unknown) {
        const msg =
          err instanceof Error && err.message
            ? err.message
            : 'Camera access blocked or unavailable. Enter barcode manually below.';
        setCameraError(msg);
        window.setTimeout(() => manualInputRef.current?.focus(), 60);
      }
    };

    void startCameraScan();

    return () => {
      cancelled = true;
      if (timerId !== null) window.clearTimeout(timerId);
      if (stream) {
        stream.getTracks().forEach((t) => t.stop());
      }
    };
  }, [scannerOpen, cameraSupported, onScan]);

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = manualCode.trim();
    if (!trimmed) return;
    closeScanner();
    onScan(trimmed);
  };

  return (
    <>
      <button
        type="button"
        disabled={disabled}
        onClick={handleOpenClick}
        data-tahoe-tooltip={title}
        aria-label={title}
        className={`tahoe-touch-target relative inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200/90 dark:border-white/12 bg-white/85 hover:bg-white dark:bg-white/[0.06] dark:hover:bg-white/[0.1] text-slate-700 dark:text-zinc-200 font-semibold transition cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed shrink-0 ${
          compact ? 'min-h-[44px] sm:min-h-0 h-11 sm:h-[30px] w-11 sm:w-[30px] px-0' : 'min-h-[44px] lg:min-h-[34px] px-2.5 text-xs'
        } ${className}`}
      >
        <ScanBarcode className="w-4 h-4 sm:w-3.5 sm:h-3.5 shrink-0 text-teal-700 dark:text-teal-400" />
        {!compact && <span>{label}</span>}
      </button>

      {scannerOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Barcode Camera Scanner"
            className="fixed inset-0 z-[310] bg-black/55 flex items-center justify-center p-4 pb-[calc(1rem+env(safe-area-inset-bottom))]"
            onClick={(e) => {
              if (e.target === e.currentTarget) closeScanner();
            }}
          >
            <div className="w-full max-w-md rounded-2xl bg-[#eef1f6] dark:bg-[#14161c] border border-slate-200/90 dark:border-white/12 shadow-2xl overflow-hidden flex flex-col">
              <div className="px-4 py-3 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <div className="w-7 h-7 rounded-lg bg-teal-600/15 text-teal-700 dark:text-teal-300 flex items-center justify-center shrink-0">
                    <Camera className="w-3.5 h-3.5" />
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-white leading-tight">
                      Scan Product Barcode
                    </h3>
                    <p className="text-[11px] text-slate-500 dark:text-zinc-400 leading-tight">
                      Align EAN, UPC, or Code-128 label inside frame
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={closeScanner}
                  aria-label="Close scanner"
                  className="tahoe-touch-target w-8 h-8 rounded-xl flex items-center justify-center text-slate-500 hover:text-slate-900 dark:text-zinc-400 dark:hover:text-white hover:bg-white/70 dark:hover:bg-white/10 transition cursor-pointer shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="px-4 pb-3 space-y-3">
                {cameraError ? (
                  <div className="px-3 py-2.5 rounded-xl bg-white/85 dark:bg-white/[0.06] border border-amber-300/70 dark:border-amber-500/30 text-amber-900 dark:text-amber-200 text-xs leading-snug">
                    {cameraError}
                  </div>
                ) : (
                  <div className="relative rounded-xl overflow-hidden bg-slate-950 aspect-[16/10] border border-slate-200/80 dark:border-white/10">
                    <video
                      ref={videoRef}
                      playsInline
                      muted
                      autoPlay
                      className="w-full h-full object-cover"
                    />
                    <div className="pointer-events-none absolute inset-6 border-2 border-dashed border-teal-400/80 rounded-xl" />
                  </div>
                )}

                <form onSubmit={handleManualSubmit} className="flex items-center gap-2">
                  <div className="relative flex-1 min-w-0">
                    <Keyboard className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      ref={manualInputRef}
                      type="text"
                      value={manualCode}
                      onChange={(e) => setManualCode(e.target.value)}
                      placeholder="Manual fallback: type EAN / barcode"
                      className="w-full min-h-[44px] sm:min-h-[36px] pl-8 pr-3 rounded-xl bg-white/90 dark:bg-white/[0.08] border border-slate-200/90 dark:border-white/12 text-base sm:text-xs font-mono text-slate-900 dark:text-white placeholder:font-sans placeholder:text-slate-400 focus:outline-none focus:border-teal-600"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={!manualCode.trim()}
                    className="tahoe-touch-target min-h-[44px] sm:min-h-[36px] px-3.5 rounded-xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 text-white text-xs font-semibold disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer shrink-0"
                  >
                    Apply Code
                  </button>
                </form>
              </div>
            </div>
          </div>,
          document.body
        )}
    </>
  );
};
