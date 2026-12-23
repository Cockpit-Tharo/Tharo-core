'use client';

import React, { useState } from 'react';
import { ROYAL_HAVELI_ASSETS } from './assets';

interface SafeHeritageImageProps {
  src?: string | null;
  fallbackSrc?: string;
  alt: string;
  className?: string;
  captionBadge?: string;
  loading?: 'lazy' | 'eager';
  onErrorFallback?: () => void;
}

/**
 * Heirloom-safe image slot that validates URLs and gracefully swaps to a
 * curated watercolor backdrop on load failure so broken-image icons never appear.
 */
export function SafeHeritageImage({
  src,
  fallbackSrc = ROYAL_HAVELI_ASSETS.posters.aanganDesktop,
  alt,
  className = 'w-full h-full object-cover',
  captionBadge,
  loading = 'lazy',
  onErrorFallback,
}: SafeHeritageImageProps) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const cleanedSrc = typeof src === 'string' && src.trim().length > 0 ? src.trim() : '';
  const usingFallback = !cleanedSrc || failedSrc === cleanedSrc;
  const effectiveSrc = usingFallback ? fallbackSrc : cleanedSrc;

  return (
    <div className="relative w-full h-full overflow-hidden bg-[#F5EFE2]">
      <img
        src={effectiveSrc}
        alt={alt}
        loading={loading}
        decoding="async"
        onError={() => {
          if (!usingFallback && cleanedSrc) {
            setFailedSrc(cleanedSrc);
            onErrorFallback?.();
          }
        }}
        className={className}
      />
      {usingFallback && captionBadge && (
        <div className="pointer-events-none absolute inset-x-2 bottom-2 flex justify-center">
          <span className="px-2.5 py-0.5 rounded-full bg-[#F9F7F2]/92 border border-[#C69749]/45 text-[10px] font-medium text-[#3C2F2F] shadow-xs line-clamp-1">
            {captionBadge}
          </span>
        </div>
      )}
    </div>
  );
}
