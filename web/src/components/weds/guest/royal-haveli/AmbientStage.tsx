'use client';

import React, { useEffect, useRef, useSyncExternalStore } from 'react';

interface AmbientStageProps {
  videoSrc: string;
  mobilePosterSrc: string;
  desktopBackdropSrc: string;
  alt: string;
  darkMood?: boolean;
  children?: React.ReactNode;
}

function subscribeReducedMotion(callback: () => void) {
  if (typeof window === 'undefined') return () => {};
  const mql = window.matchMedia('(prefers-reduced-motion: reduce)');
  mql.addEventListener('change', callback);
  return () => mql.removeEventListener('change', callback);
}

function getReducedMotionSnapshot(): boolean {
  if (typeof window === 'undefined') return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function getReducedMotionServerSnapshot(): boolean {
  return false;
}

/**
 * Framed Storybook Stage:
 * - Mobile (< 768px): edge-to-edge 9:16 portrait ambient loop (`autoPlay loop muted playsInline`).
 * - Desktop (>= 768px): centered luxury portrait storybook theater (`max-w-[540px]`) flanked by
 *   softly blurred ambient 16:9 wings of `desktopBackdropSrc`.
 * - Respects `prefers-reduced-motion`: renders crisp static poster automatically without video loop.
 */
export function AmbientStage({
  videoSrc,
  mobilePosterSrc,
  desktopBackdropSrc,
  alt,
  darkMood = false,
  children,
}: AmbientStageProps) {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const reducedMotion = useSyncExternalStore(
    subscribeReducedMotion,
    getReducedMotionSnapshot,
    getReducedMotionServerSnapshot
  );

  // Only decode/play the video currently near or inside the viewport so phones don't run 4 HW decoders at once
  useEffect(() => {
    const vid = videoRef.current;
    const hostEl = stageRef.current;
    if (!vid || !hostEl || reducedMotion) return;
    vid.muted = true;

    const tryPlay = () => {
      if (document.hidden) return;
      const p = vid.play();
      if (p && typeof p.catch === 'function') {
        p.catch(() => {
          // Ignore WebView autoplay deferral; poster renders cleanly
        });
      }
    };

    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (!entry) return;
        if (entry.isIntersecting) {
          tryPlay();
        } else {
          vid.pause();
        }
      },
      { rootMargin: '420px 0px' }
    );
    observer.observe(hostEl);

    const onVisibility = () => {
      if (document.hidden) vid.pause();
    };
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      observer.disconnect();
      document.removeEventListener('visibilitychange', onVisibility);
      vid.pause();
    };
  }, [reducedMotion, videoSrc]);

  return (
    <div
      ref={stageRef}
      className="relative w-full h-[100lvh] overflow-hidden flex items-center justify-center"
      style={{ backgroundColor: darkMood ? '#131D35' : '#F5EFE2' }}
    >
      {/* Desktop (>= 768px) blurred 16:9 scenic wings */}
      <div aria-hidden="true" className="hidden md:block absolute inset-0 overflow-hidden">
        <img
          src={desktopBackdropSrc}
          alt=""
          className="w-full h-full object-cover scale-110 blur-xl opacity-65 saturate-[1.08]"
        />
        <div
          className="absolute inset-0"
          style={{
            background: darkMood
              ? 'radial-gradient(circle at center, transparent 22%, rgba(12, 16, 30, 0.72) 100%)'
              : 'radial-gradient(circle at center, transparent 22%, rgba(60, 47, 47, 0.42) 100%)',
          }}
        />
      </div>

      {/* Centered Portrait Theater (100vw on phone, up to 540px gold-bordered stage on desktop) */}
      <div className="relative z-10 w-full h-[100lvh] md:max-w-[540px] md:border-x md:border-[#C69749]/45 md:shadow-[0_0_90px_rgba(18,12,8,0.45)] overflow-hidden">
        {reducedMotion ? (
          <img
            src={mobilePosterSrc}
            alt={alt}
            className="absolute inset-0 z-0 w-full h-full object-cover object-center"
          />
        ) : (
          <video
            ref={videoRef}
            src={videoSrc}
            poster={mobilePosterSrc}
            autoPlay
            loop
            muted
            playsInline
            preload="metadata"
            aria-label={alt}
            className="absolute inset-0 z-0 w-full h-full object-cover object-center"
          />
        )}

        {children}
      </div>
    </div>
  );
}
