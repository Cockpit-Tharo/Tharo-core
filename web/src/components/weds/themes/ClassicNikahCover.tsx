'use client';

import React from 'react';
import type { WeddingCoverThemeProps } from './types';
import { DestinationHorizonAccent } from './DestinationHorizonAccent';

/**
 * Theme 6: Classic Crescent & Heritage (Nikah / Anand Karaj) — Mughal pointed arch & emerald pearl medallion.
 */
export default function ClassicNikahCover({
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
          'radial-gradient(circle at 50% 12%, color-mix(in srgb, var(--wed-primary) 12%, transparent), transparent 52%)',
      }}
    >
      <div className="w-full max-w-xl flex flex-col gap-5">
        {topBarSlot}

        <article className="relative overflow-hidden rounded-[30px] bg-[color:var(--wed-surface)] border border-[color:var(--wed-primary)]/30 shadow-xl px-6 py-9 sm:px-11 sm:py-12 text-center">
          {/* Mughal Pointed-Arch & Star Medallion SVG (< 2 KB) */}
          <svg
            aria-hidden="true"
            viewBox="0 0 280 54"
            className="mx-auto w-60 h-12 mb-4 text-[color:var(--wed-primary)]"
            fill="none"
          >
            <path
              d="M16 48 Q78 46 140 6 Q202 46 264 48"
              stroke="currentColor"
              strokeWidth="1.5"
            />
            <path
              d="M42 48 Q92 44 140 16 Q188 44 238 48"
              stroke="var(--wed-accent)"
              strokeWidth="1"
              opacity="0.75"
            />
            <polygon
              points="140,22 144,30 152,30 146,35 148,43 140,38 132,43 134,35 128,30 136,30"
              fill="var(--wed-accent)"
            />
          </svg>

          {(cover.sacredCrest || resolvedBlessing) && (
            <p className="weds-editorial-heading italic text-sm sm:text-base text-[color:var(--wed-primary)] mb-3">
              {cover.sacredCrest || resolvedBlessing}
            </p>
          )}

          <p className="text-sm text-[color:var(--wed-muted-ink)] mb-4">{resolvedGreeting}</p>

          <div className="space-y-1 my-4">
            <h1 className="weds-editorial-heading text-4xl sm:text-5xl font-semibold">
              {cover.coupleNames.partner1}
            </h1>
            <p className="text-xs uppercase tracking-[0.28em] text-[color:var(--wed-accent)] font-semibold py-1">
              with
            </p>
            <h1 className="weds-editorial-heading text-4xl sm:text-5xl font-semibold">
              {cover.coupleNames.partner2}
            </h1>
          </div>

          {cover.coverMedia?.url && cover.coverMedia.mediaType === 'image' && (
            <div className="my-6 overflow-hidden rounded-2xl border border-[color:var(--wed-accent)]/35">
              <img
                src={cover.coverMedia.url}
                alt={cover.title}
                className="w-full max-h-80 object-cover"
              />
            </div>
          )}

          <p className="max-w-md mx-auto text-sm sm:text-base leading-relaxed text-[color:var(--wed-ink)]/85 mt-4">
            {resolvedWelcome}
          </p>

          <div className="my-5">
            <DestinationHorizonAccent venueCity={cover.venueCity} venueSetting={cover.venueSetting} />
          </div>

          <div className="mt-4 inline-flex flex-wrap items-center justify-center gap-3 rounded-full bg-[color:var(--wed-bg)] border border-[color:var(--wed-primary)]/25 px-5 py-2.5 text-sm">
            <span className="weds-tabular font-semibold text-[color:var(--wed-primary)]">
              {dateRangeLabel}
            </span>
            <span className="text-[color:var(--wed-accent)]">✦</span>
            <span>{cover.venueCity}</span>
            {daysToGo !== null && daysToGo >= 0 && (
              <>
                <span className="text-[color:var(--wed-accent)]">✦</span>
                <span className="weds-tabular font-semibold text-[color:var(--wed-accent)]">
                  {daysToGo === 0 ? 'Today' : `${daysToGo} days`}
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
