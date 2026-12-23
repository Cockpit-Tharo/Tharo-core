'use client';

import React from 'react';
import {
  JAROKHA_BOX_HEIGHT_DVH,
  JAROKHA_OPENING_BOX,
  JAROKHA_SAFE_RECT,
  ROYAL_HAVELI_ASSETS,
} from './assets';

interface ArchFrameProps {
  /**
   * When true, renders the scalloped ivory cutout fill (`jarokha-void.png`) behind Stage A
   * so plain & gallery chapters show a crisp `#FAF6EE` interior with zero bleed.
   * Video portals omit the opaque void so the living `<video>` plays directly through the cutout.
   */
  useIvoryVoid?: boolean;
  /** Compact Stage A content placed strictly inside the safe interior rectangle (`23.5%..76.5%`, `40dvh..88dvh`). */
  stageAContent?: React.ReactNode;
  /** Optional class override for outer 107.5dvh arch wrapper */
  frameLayerZClass?: string;
}

/**
 * Shared Jarokha Portal Frame anchored to `top: 0` at `107.5dvh` height so the baked
 * 6.7% beige floor strip inside `jarokha.webp` stays cleanly clipped below the
 * `100dvh overflow-hidden` theater stage — eliminating bottom strips across viewports.
 */
export function ArchFrame({
  useIvoryVoid = true,
  stageAContent,
  frameLayerZClass = 'z-30',
}: ArchFrameProps) {
  return (
    <div
      className="pointer-events-none absolute inset-x-0 top-0"
      style={{ height: `${JAROKHA_BOX_HEIGHT_DVH}lvh` }}
    >
      {/* Layer 1: Exact scalloped `#FAF6EE` interior mask tucked 4px under pillars */}
      {useIvoryVoid && (
        <img
          data-rh-arch-void
          src={ROYAL_HAVELI_ASSETS.doors.jarokhaVoid}
          alt=""
          aria-hidden="true"
          style={{
            transformOrigin: `${JAROKHA_OPENING_BOX.originX}% ${JAROKHA_OPENING_BOX.originY}%`,
          }}
          className="absolute inset-0 w-full h-full object-fill z-10 select-none"
        />
      )}

      {/* Layer 2: Compact Stage A Preview strictly inside clear safe interior bounds */}
      {stageAContent && (
        <div
          data-rh-arch-stage-a
          className="pointer-events-none absolute z-20 flex flex-col items-center justify-center text-center overflow-hidden px-1.5"
          style={{
            left: `${JAROKHA_SAFE_RECT.leftPct}%`,
            width: `${JAROKHA_SAFE_RECT.widthPct}%`,
            top: `${JAROKHA_SAFE_RECT.topDvh}svh`,
            height: `${JAROKHA_SAFE_RECT.heightDvh}svh`,
          }}
        >
          {stageAContent}
        </div>
      )}

      {/* Layer 3: Carved Sandstone Pillars & Lotus Scallop Arch Frame */}
      <img
        data-rh-arch-frame
        src={ROYAL_HAVELI_ASSETS.doors.jarokha}
        alt=""
        aria-hidden="true"
        style={{
          transformOrigin: `${JAROKHA_OPENING_BOX.originX}% ${JAROKHA_OPENING_BOX.originY}%`,
        }}
        className={`absolute inset-0 w-full h-full object-fill ${frameLayerZClass} select-none`}
      />
    </div>
  );
}
