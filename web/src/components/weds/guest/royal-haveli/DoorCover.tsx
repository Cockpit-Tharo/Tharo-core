'use client';

import React, { useEffect, useState } from 'react';
import { MAIN_DOORWAY_BOX, ROYAL_HAVELI_ASSETS } from './assets';

interface DoorCoverProps {
  partner1: string;
  partner2: string;
  dateRangeLabel: string;
  venueCity: string;
  sacredCrest: string;
  invocationLines?: string[];
  showGaneshaEmblem?: boolean;
  isHindi?: boolean;
  onTapStart?: () => void;
  onOpen: () => void;
}

/**
 * Beat 0: Grand Haveli Entrance Door (`z-50`, `100dvh`, scroll-locked until opened).
 * Renders `maindoor-frame.webp` (1600x900) and its measured transparent doorway cutout
 * (`29.13%, 20.11%, 41.88%, 75.89%`) inside a shared `aspect-[16/9]` centered wrapper
 * so the carved pillars and hanging toran align pixel-for-pixel across 390x844 and 1440x900.
 */
export function DoorCover({
  partner1,
  partner2,
  dateRangeLabel,
  venueCity,
  sacredCrest,
  invocationLines,
  showGaneshaEmblem = true,
  isHindi = false,
  onTapStart,
  onOpen,
}: DoorCoverProps) {
  const [swinging, setSwinging] = useState(false);
  const [zooming, setZooming] = useState(false);
  const [unmounted, setUnmounted] = useState(false);

  // Lock page scroll cleanly while entrance doors cover the viewport
  useEffect(() => {
    if (unmounted) return;
    const prevBodyOverflow = document.body.style.overflow;
    const prevHtmlOverflow = document.documentElement.style.overflow;
    document.body.style.overflow = 'hidden';
    document.documentElement.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevBodyOverflow;
      document.documentElement.style.overflow = prevHtmlOverflow;
    };
  }, [unmounted]);

  if (unmounted) return null;

  const monogram = `${partner1.charAt(0).toUpperCase()} & ${partner2.charAt(0).toUpperCase()}`;

  const handleOpenClick = () => {
    if (swinging) return;
    onTapStart?.();
    setSwinging(true);
    window.setTimeout(() => {
      setZooming(true);
    }, 650);
    window.setTimeout(() => {
      onOpen();
    }, 1150);
    window.setTimeout(() => {
      setUnmounted(true);
    }, 1450);
  };

  return (
    <section
      aria-label="Haveli wedding entrance"
      data-rh-doors-locked="true"
      className={`fixed inset-0 z-50 h-[100lvh] w-full overflow-hidden flex items-center justify-center bg-transparent ${
        swinging ? 'pointer-events-none' : ''
      }`}
    >
      {/* Phase 1 (`swinging`): 3D doors swing open revealing live Aangan inside cutout; Phase 2 (`zooming`): gateway zooms past camera */}
      <div
        className={`absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 aspect-[16/9] transition-all duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] ${
          zooming ? 'scale-[2.2] opacity-0' : 'scale-100 opacity-100'
        }`}
        style={{
          transformOrigin: '50% 58%',
          width: 'max(100vw, calc(100lvh * 16 / 9))',
          height: 'max(100lvh, calc(100vw * 9 / 16))',
        }}
      >
        {/* Dark wood seam guard covering only door area while shut; fades gently as doors swing */}
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute inset-0 z-[1] bg-[#24130B] transition-opacity duration-300 ${
            swinging ? 'opacity-0' : 'opacity-100'
          }`}
        />

        {/* Exact Measured Transparent Opening Box (`29.13%, 20.11%, 41.88%, 75.89%`) Behind Pillars */}
        <div
          className="rh-door-perspective absolute z-[5]"
          style={{
            left: `${MAIN_DOORWAY_BOX.leftPct}%`,
            top: `${MAIN_DOORWAY_BOX.topPct}%`,
            width: `${MAIN_DOORWAY_BOX.widthPct}%`,
            height: `${MAIN_DOORWAY_BOX.heightPct}%`,
          }}
        >
          <img
            src={ROYAL_HAVELI_ASSETS.doors.left}
            alt=""
            aria-hidden="true"
            data-open={swinging ? 'true' : 'false'}
            className="rh-door-leaf-left absolute top-0 left-0 w-1/2 h-full object-cover object-right select-none"
          />
          <img
            src={ROYAL_HAVELI_ASSETS.doors.right}
            alt=""
            aria-hidden="true"
            data-open={swinging ? 'true' : 'false'}
            className="rh-door-leaf-right absolute top-0 left-1/2 w-1/2 h-full object-cover object-left select-none"
          />
        </div>

        {/* Carved Sandstone Frame & Marigold Toran Overlapping the Door Leaves */}
        <img
          src={ROYAL_HAVELI_ASSETS.doors.frame}
          alt=""
          aria-hidden="true"
          className="pointer-events-none relative z-10 w-full h-full object-fill select-none"
        />
      </div>

      {/* Viewport-Centered Editorial Invitation Seal & Action */}
      <div
        className={`relative z-20 w-full max-w-[340px] sm:max-w-[400px] px-6 py-7 mx-4 text-center flex flex-col items-center gap-3.5 rounded-3xl border border-[#C69749]/45 bg-[#24130B]/74 backdrop-blur-md shadow-[0_24px_70px_rgba(12,6,4,0.65)] transition-all duration-350 ease-out ${
          swinging ? 'opacity-0 scale-90' : 'opacity-100 scale-100'
        }`}
      >
        {showGaneshaEmblem && (
          <img
            src={ROYAL_HAVELI_ASSETS.props.bappa}
            alt="Shree Ganeshay Namah"
            className="w-16 h-16 sm:w-20 sm:h-20 object-contain drop-shadow-[0_4px_12px_rgba(198,151,73,0.45)]"
          />
        )}

        {(invocationLines && invocationLines.length > 0 ? invocationLines : sacredCrest ? [sacredCrest] : []).length > 0 && (
          <div className="space-y-0.5">
            {(invocationLines && invocationLines.length > 0
              ? invocationLines
              : [sacredCrest]
            ).map((line, i) => (
              <p key={i} className="rh-font-serif text-xs sm:text-sm italic text-[#F3D999] tracking-wide">
                {line}
              </p>
            ))}
          </div>
        )}

        <div className="w-20 h-[1px] bg-gradient-to-r from-transparent via-[#C69749] to-transparent" />

        <div className="space-y-1">
          <p className="rh-font-display text-xs tracking-[0.28em] uppercase text-[#D8B46A]">
            {monogram}
          </p>
          <h1 className="rh-font-display capitalize text-3xl sm:text-4xl font-semibold tracking-wide text-[#FFFDF7] leading-tight">
            {partner1} <span className="rh-font-serif italic text-[#C69749] font-normal">&amp;</span> {partner2}
          </h1>
        </div>

        <p className="text-xs sm:text-sm text-[#EFE3CE] tracking-wide">
          {dateRangeLabel} · {venueCity}
        </p>

        <button
          type="button"
          onClick={handleOpenClick}
          className="mt-1 min-h-[48px] px-8 rounded-full bg-gradient-to-r from-[#C69749] via-[#DFB468] to-[#B88332] text-[#24130B] font-semibold text-sm tracking-wider uppercase shadow-[0_10px_28px_rgba(198,151,73,0.45)] border border-[#FFFDF7]/40 hover:scale-[1.03] active:scale-[0.97] transition-transform cursor-pointer"
        >
          {isHindi ? 'निमंत्रण खोलें' : 'Open Invitation'}
        </button>
      </div>
    </section>
  );
}
