'use client';

import React, { useEffect, useRef, useState } from 'react';

interface HeritageSpriteProps {
  animatedSrc: string;
  staticSrc: string;
  reducedMotion: boolean;
  alt: string;
  className?: string;
  ariaHidden?: boolean;
}

/**
 * Non-blocking character sprite:
 * - Always renders the lightweight static WebP (~150 KB) immediately with zero flash.
 * - Preloads & decodes the animated WebP offscreen well ahead of view (`rootMargin: '900px 0px'`).
 * - Swaps ONLY once decoded so scrolling never hitches or stalls waiting on Wi-Fi/decoding.
 */
export function HeritageSprite({
  animatedSrc,
  staticSrc,
  reducedMotion,
  alt,
  className = '',
  ariaHidden = false,
}: HeritageSpriteProps) {
  const imgRef = useRef<HTMLImageElement | null>(null);
  const [decodedAnimated, setDecodedAnimated] = useState(false);

  useEffect(() => {
    const el = imgRef.current;
    if (!el || reducedMotion || decodedAnimated) return;

    let cancelled = false;
    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries[0]?.isIntersecting) return;
        observer.disconnect();
        const preloader = new Image();
        preloader.src = animatedSrc;
        const markReady = () => {
          if (!cancelled) setDecodedAnimated(true);
        };
        if (typeof preloader.decode === 'function') {
          preloader.decode().then(markReady).catch(markReady);
        } else {
          preloader.onload = markReady;
        }
      },
      { rootMargin: '900px 0px' }
    );
    observer.observe(el);

    return () => {
      cancelled = true;
      observer.disconnect();
    };
  }, [animatedSrc, reducedMotion, decodedAnimated]);

  const src = !reducedMotion && decodedAnimated ? animatedSrc : staticSrc;

  return (
    <img
      ref={imgRef}
      src={src}
      alt={alt}
      aria-hidden={ariaHidden || undefined}
      decoding="async"
      className={className}
    />
  );
}
