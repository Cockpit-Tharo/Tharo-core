'use client';

import React from 'react';
import type { WeddingCoverThemeProps } from './types';
import { DestinationHorizonAccent } from './DestinationHorizonAccent';

/**
 * Theme 5: Modern Midnight — Obsidian velvet, art-deco champagne gold geometry & radial spotlight.
 */
export default function ModernDarkCover({
  cover,
  resolvedGreeting,
  resolvedBlessing,
  resolvedWelcome,
  dateRangeLabel,
  daysToGo,
  topBarSlot,
  personalizedSlot,
  footerActionSlot,
}: WeddingCoverThemeProps) {
  return (
    <div
      className="min-h-[100dvh] w-full flex flex-col items-center px-3 py-5 sm:px-6 sm:py-8"
      style={{
        backgroundImage:
          'radial-gradient(circle at 50% 0%, color-mix(in srgb, var(--wed-primary) 22%, transparent), transparent 55%)',
      }}
    >
      <div className="w-full max-w-xl flex flex-col gap-5">
        {topBarSlot}

        <article className="relative overflow-hidden rounded-3xl bg-[color:var(--wed-surface)] border border-[color:var(--wed-primary)]/40 shadow-2xl px-6 py-10 sm:px-11 sm:py-13 text-center">
          {/* Art-Deco Champagne Prism SVG (< 1.5 KB) */}
          <svg
            aria-hidden="true"
            viewBox="0 0 280 34"
            className="mx-auto w-60 h-9 mb-5 text-[color:var(--wed-primary)]"
            fill="none"
          >
            <path d="M12 17 L114 17 L140 4 L166 17 L268 17" stroke="currentColor" strokeWidth="1.2" />
            <path d="M84 17 L140 30 L196 17" stroke="currentColor" strokeWidth="1" opacity="0.65" />
            <polygon points="140,10 147,17 140,24 133,17" fill="currentColor" />
          </svg>

          {(cover.sacredCrest || resolvedBlessing) && (
            <p className="text-[11px] uppercase tracking-[0.3em] text-[color:var(--wed-primary)] font-semibold mb-3">
              {cover.sacredCrest || resolvedBlessing}
            </p>
          )}

          <h1 className="weds-editorial-heading text-4xl sm:text-5xl font-semibold tracking-tight leading-tight">
            {cover.coupleNames.partner1}
            <span className="mx-2 text-[color:var(--wed-primary)] font-light">+</span>
            {cover.coupleNames.partner2}
          </h1>

          <p className="mt-4 text-sm font-medium text-[color:var(--wed-accent)]">{resolvedGreeting}</p>

          {cover.coverMedia?.url && cover.coverMedia.mediaType === 'image' && (
            <div className="my-6 overflow-hidden rounded-2xl border border-[color:var(--wed-primary)]/35">
              <img
                src={cover.coverMedia.url}
                alt={cover.title}
                className="w-full max-h-80 object-cover"
              />
            </div>
          )}

          <p className="max-w-md mx-auto text-sm sm:text-base leading-relaxed text-[color:var(--wed-muted-ink)] mt-4">
            {resolvedWelcome}
          </p>

          <div className="my-5">
            <DestinationHorizonAccent venueCity={cover.venueCity} venueSetting={cover.venueSetting} />
          </div>

          <div className="mt-5 pt-5 border-t border-[color:var(--wed-primary)]/20 flex flex-wrap items-center justify-center gap-4 text-xs sm:text-sm tracking-wide">
            <span className="weds-tabular font-semibold text-[color:var(--wed-primary)]">
              {dateRangeLabel}
            </span>
            <span className="opacity-35">|</span>
            <span>{cover.venueCity}</span>
            {daysToGo !== null && daysToGo >= 0 && (
              <>
                <span className="opacity-35">|</span>
                <span className="weds-tabular font-semibold text-[color:var(--wed-accent)]">
                  {daysToGo === 0 ? 'Live Tonight' : `T-${daysToGo} Days`}
                </span>
              </>
            )}
          </div>

          {personalizedSlot && <div className="mt-6">{personalizedSlot}</div>}
        </article>

        {footerActionSlot}
      </div>
    </div>
  );
}
