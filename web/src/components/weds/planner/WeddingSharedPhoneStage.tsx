'use client';

import React, { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { IPhone18ProFrame } from '../themes/IPhone18ProFrame';
import previewGlassStyles from './WeddingPreviewCanvasGlass.module.css';

const useIsomorphicLayoutEffect = typeof window !== 'undefined' ? useLayoutEffect : useEffect;

export interface SharedPhoneChrome {
  statusTone: 'auto' | 'light' | 'dark';
  statusBarClassName?: string;
  screenClassName?: string;
  screenStyle?: React.CSSProperties;
}

export interface SharedPhoneStageSlots {
  headerLeadingSlot: HTMLDivElement | null;
  headerControlsSlot: HTMLDivElement | null;
  bannerSlot: HTMLDivElement | null;
  screenSlot: HTMLDivElement | null;
  setChrome: (chrome: SharedPhoneChrome) => void;
}

const DEFAULT_CHROME: SharedPhoneChrome = {
  statusTone: 'dark',
  statusBarClassName: '',
  screenClassName: 'h-[600px] bg-[#FAF6EE] text-[#2E1402]',
};

/**
 * Smooth GPU-only fade-in wrapper for swapped content inside the permanently mounted
 * phone screen or header control slot (respects `prefers-reduced-motion`).
 */
export function SmoothPreviewSwap({
  fadeKey,
  className = '',
  children,
}: {
  fadeKey: string;
  className?: string;
  children: React.ReactNode;
}) {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    setVisible(false);
    const raf = window.requestAnimationFrame(() => setVisible(true));
    return () => window.cancelAnimationFrame(raf);
  }, [fadeKey]);

  return (
    <div
      className={`transition-opacity duration-200 ease-out motion-reduce:transition-none ${
        visible ? 'opacity-100' : 'opacity-0'
      } ${className}`}
    >
      {children}
    </div>
  );
}

/**
 * Apple iOS/macOS Photos–style `Live` toggle pill (`livephoto` / `livephoto.slash` + `Live`).
 * When ON, editor section clicks sync with the phone preview; when OFF, both scroll independently.
 */
export function WeddingLiveSyncPill({
  enabled,
  onToggle,
}: {
  enabled: boolean;
  onToggle: () => void;
}) {
  const maskId = useId().replace(/:/g, '');

  return (
    <button
      type="button"
      data-testid="live-preview-sync-pill"
      aria-pressed={enabled}
      aria-label={
        enabled
          ? 'Live sync is on. Click to turn off.'
          : 'Live sync is off. Click to turn on.'
      }
      data-tahoe-tooltip={
        enabled
          ? 'Live Sync On — click to pause section sync'
          : 'Live Sync Off — click to resume section sync'
      }
      onClick={onToggle}
      className={`tahoe-touch-target relative h-7 px-2.5 rounded-[9px] inline-flex items-center gap-1.5 text-[11.5px] font-semibold tracking-[-0.01em] whitespace-nowrap shrink-0 cursor-pointer select-none transition-all duration-150 ease-out motion-reduce:transition-none motion-safe:active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500/45 ${previewGlassStyles.liveSyncPill} ${
        enabled ? previewGlassStyles.liveSyncPillOn : previewGlassStyles.liveSyncPillOff
      }`}
    >
      <svg
        width="15"
        height="15"
        viewBox="0 0 20 20"
        fill="none"
        aria-hidden="true"
        className="w-[15px] h-[15px] shrink-0"
      >
        {!enabled && (
          <defs>
            <mask id={`live-slash-${maskId}`}>
              <rect x="0" y="0" width="20" height="20" fill="#ffffff" />
              <line
                x1="2.8"
                y1="2.8"
                x2="17.2"
                y2="17.2"
                stroke="#000000"
                strokeWidth="3.4"
                strokeLinecap="round"
              />
            </mask>
          </defs>
        )}
        <g mask={!enabled ? `url(#live-slash-${maskId})` : undefined}>
          <circle
            cx="10"
            cy="10"
            r="8"
            stroke="currentColor"
            strokeWidth="1.55"
            strokeDasharray="1.45 2.15"
            strokeLinecap="round"
          />
          <circle cx="10" cy="10" r="5" stroke="currentColor" strokeWidth="1.55" />
          <circle cx="10" cy="10" r="2.2" stroke="currentColor" strokeWidth="1.5" />
        </g>
        {!enabled && (
          <line
            x1="3.4"
            y1="3.4"
            x2="16.6"
            y2="16.6"
            stroke="currentColor"
            strokeWidth="1.6"
            strokeLinecap="round"
          />
        )}
      </svg>
      <span>Live</span>
    </button>
  );
}

interface WeddingSharedPhoneStageProps {
  maxScale?: number;
  liveSyncEnabled?: boolean;
  onToggleLiveSync?: () => void;
  onSlotsChange: (slots: SharedPhoneStageSlots | null) => void;
}

/**
 * Permanently mounted frosted squared-pixel glass canvas + iPhone 18 Pro hardware chassis
 * shared across `Design & Preview` and `Host Portal` so switching tabs NEVER unmounts,
 * rescales, shifts, or flashes the hardware frame or studio glass slab.
 */
export function WeddingSharedPhoneStage({
  maxScale = 1.18,
  liveSyncEnabled = true,
  onToggleLiveSync,
  onSlotsChange,
}: WeddingSharedPhoneStageProps) {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const phoneMeasureRef = useRef<HTMLDivElement | null>(null);
  const [headerLeadingSlot, setHeaderLeadingSlot] = useState<HTMLDivElement | null>(null);
  const [headerControlsSlot, setHeaderControlsSlot] = useState<HTMLDivElement | null>(null);
  const [bannerSlot, setBannerSlot] = useState<HTMLDivElement | null>(null);
  const [screenSlot, setScreenSlot] = useState<HTMLDivElement | null>(null);
  const [chrome, setChromeState] = useState<SharedPhoneChrome>(DEFAULT_CHROME);
  const [fitMetrics, setFitMetrics] = useState<{
    scale: number;
    width: number;
    height: number;
  }>({
    scale: 1,
    width: 294,
    height: 628,
  });

  const setChrome = useCallback((next: SharedPhoneChrome) => {
    setChromeState((prev) => {
      if (
        prev.statusTone === next.statusTone &&
        (prev.statusBarClassName || '') === (next.statusBarClassName || '') &&
        (prev.screenClassName || '') === (next.screenClassName || '') &&
        prev.screenStyle === next.screenStyle
      ) {
        return prev;
      }
      return next;
    });
  }, []);

  useEffect(() => {
    onSlotsChange({
      headerLeadingSlot,
      headerControlsSlot,
      bannerSlot,
      screenSlot,
      setChrome,
    });
  }, [headerLeadingSlot, headerControlsSlot, bannerSlot, screenSlot, setChrome, onSlotsChange]);

  useEffect(() => {
    return () => {
      onSlotsChange(null);
    };
  }, [onSlotsChange]);

  useIsomorphicLayoutEffect(() => {
    const stageEl = stageRef.current;
    const contentEl = phoneMeasureRef.current;
    if (!stageEl || !contentEl) return;

    const recompute = () => {
      const availW = Math.max(120, stageEl.clientWidth - 28);
      const availH = Math.max(120, stageEl.clientHeight - 28);
      const natW = contentEl.offsetWidth || 294;
      const natH = contentEl.offsetHeight || 628;
      if (natW <= 0 || natH <= 0) return;

      const scaleX = availW / natW;
      const scaleY = availH / natH;
      const upperScale = Math.max(1, maxScale);
      const nextScale = Math.max(0.45, Math.min(upperScale, scaleX, scaleY));
      const nextWidth = Math.max(1, Math.floor(natW * nextScale));
      const nextHeight = Math.max(1, Math.floor(natH * nextScale));

      setFitMetrics((prev) =>
        Math.abs(prev.scale - nextScale) < 0.004 &&
        prev.width === nextWidth &&
        prev.height === nextHeight
          ? prev
          : { scale: nextScale, width: nextWidth, height: nextHeight }
      );
    };

    recompute();
    const obs = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(recompute) : null;
    obs?.observe(stageEl);
    obs?.observe(contentEl);
    return () => obs?.disconnect();
  }, [maxScale]);

  return (
    <aside
      data-testid="shared-live-preview-pane"
      className={`${previewGlassStyles.previewCanvasGlass} min-w-0 h-full min-h-0 flex flex-col rounded-2xl p-2.5 sm:p-3 gap-1.5 overflow-hidden`}
    >
      {/* Fixed 32px header row — identical vertical geometry across Design & Preview and Host Portal */}
      <div className="shrink-0 space-y-1.5">
        <div className="h-8 flex items-center justify-between gap-2 min-w-0">
          <div className="flex items-center gap-1.5 shrink-0 min-w-0">
            <WeddingLiveSyncPill
              enabled={liveSyncEnabled}
              onToggle={() => onToggleLiveSync?.()}
            />
            <div ref={setHeaderLeadingSlot} className="flex items-center gap-1 shrink-0 empty:hidden" />
          </div>
          <div
            ref={setHeaderControlsSlot}
            className="flex-1 min-w-0 flex items-center justify-end gap-2"
          />
        </div>
        <div ref={setBannerSlot} className="shrink-0 empty:hidden" />
      </div>

      {/* Persistent Phone Stage — hardware frame stays locked in place across tab switches */}
      <div
        ref={stageRef}
        data-testid="shared-preview-phone-stage"
        className="flex-1 min-h-0 w-full flex items-center justify-center overflow-visible py-3.5 px-3"
      >
        <div
          style={{
            width: `${fitMetrics.width}px`,
            height: `${fitMetrics.height}px`,
          }}
          className="relative shrink-0 overflow-visible"
        >
          <div
            ref={phoneMeasureRef}
            style={{
              width: '294px',
              transform: `scale(${fitMetrics.scale})`,
              transformOrigin: 'top left',
            }}
            className="w-[294px]"
          >
            <IPhone18ProFrame
              maxWidthClass="max-w-[294px]"
              statusTone={chrome.statusTone}
              statusBarClassName={chrome.statusBarClassName}
              screenStyle={chrome.screenStyle}
              screenClassName={chrome.screenClassName || 'h-[600px] bg-[#FAF6EE] text-[#2E1402]'}
            >
              <div
                ref={setScreenSlot}
                className="relative flex-1 min-h-0 flex flex-col overflow-hidden"
              />
            </IPhone18ProFrame>
          </div>
        </div>
      </div>
    </aside>
  );
}
