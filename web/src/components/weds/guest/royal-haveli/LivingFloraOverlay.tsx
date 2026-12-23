'use client';

import React from 'react';
import { ROYAL_HAVELI_ASSETS } from './assets';

interface LivingFloraOverlayProps {
  nightMode: boolean;
  visible: boolean;
}

/**
 * Persistent living corner foliage with asymmetric CSS sway (`@keyframes`)
 * and smooth crossfade into cascading night Mogra jasmine during Sangeet.
 */
export function LivingFloraOverlay({ nightMode, visible }: LivingFloraOverlayProps) {
  if (!visible) return null;

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-30 overflow-hidden"
    >
      {/* Daytime / Golden-Hour Top Corners (`flora-top-left.webp` + mirrored) */}
      <div
        className={`transition-opacity duration-700 ease-out ${
          nightMode ? 'opacity-0' : 'opacity-95'
        }`}
      >
        <img
          src={ROYAL_HAVELI_ASSETS.flora.topLeft}
          alt=""
          className="rh-flora-tl absolute -top-3 -left-3 w-[132px] sm:w-[175px] md:w-[215px] h-auto select-none md:drop-shadow-sm"
        />
        <img
          src={ROYAL_HAVELI_ASSETS.flora.topLeft}
          alt=""
          className="rh-flora-tr absolute -top-3 -right-3 w-[132px] sm:w-[175px] md:w-[215px] h-auto select-none md:drop-shadow-sm"
        />
      </div>

      {/* Nighttime Sangeet Top Corners (`flora-mogra-vine.webp` + mirrored) */}
      <div
        className={`transition-opacity duration-700 ease-out ${
          nightMode ? 'opacity-95' : 'opacity-0'
        }`}
      >
        <img
          src={ROYAL_HAVELI_ASSETS.flora.mograVine}
          alt=""
          className="rh-flora-tl absolute -top-2 -left-2 w-[124px] sm:w-[165px] md:w-[205px] h-auto select-none md:drop-shadow-md"
        />
        <img
          src={ROYAL_HAVELI_ASSETS.flora.mograVine}
          alt=""
          className="rh-flora-tr absolute -top-2 -right-2 w-[124px] sm:w-[165px] md:w-[205px] h-auto select-none md:drop-shadow-md"
        />
      </div>

      {/* Bottom Corners (`flora-bottom-left.webp` + mirrored) */}
      <img
        src={ROYAL_HAVELI_ASSETS.flora.bottomLeft}
        alt=""
        className={`rh-flora-bl absolute -bottom-3 -left-3 w-[126px] sm:w-[168px] md:w-[210px] h-auto select-none transition-opacity duration-700 ${
          nightMode ? 'opacity-45' : 'opacity-90'
        }`}
      />
      <img
        src={ROYAL_HAVELI_ASSETS.flora.bottomLeft}
        alt=""
        className={`rh-flora-br absolute -bottom-3 -right-3 w-[126px] sm:w-[168px] md:w-[210px] h-auto select-none transition-opacity duration-700 ${
          nightMode ? 'opacity-45' : 'opacity-90'
        }`}
      />
    </div>
  );
}
