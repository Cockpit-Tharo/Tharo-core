'use client';

import React from 'react';
import type { WeddingThemeFrameProps } from '../contract';
import { TactilePaperFrame } from '../sharedPrimitives';

/**
 * Starter ThemeFrame:
 * Swap `texture` ("cotton" | "silk" | "velvet") or `cornerVariant`,
 * or replace entirely with your own custom inline SVG frame (< 5 KB).
 */
export function StarterThemeFrame({
  children,
  className,
  texture = 'cotton',
  roundedClassName = 'rounded-[28px]',
}: WeddingThemeFrameProps) {
  return (
    <TactilePaperFrame
      className={className}
      texture={texture}
      roundedClassName={roundedClassName}
      cornerVariant="lotus"
    >
      {children}
    </TactilePaperFrame>
  );
}
