'use client';

import React from 'react';
import type { WeddingCoverThemeProps } from './types';
import { DestinationHorizonAccent } from './DestinationHorizonAccent';

/**
 * Theme 4: Jain Sangam — Ashtamangala 8-petal lotus emblem, serene pearl-ivory parchment, saffron & antique gold.
 */
export default function JainSangamCover({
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
  const crest = cover.sacredCrest || resolvedBlessing;
  return (
    <div
      className="min-h-[100dvh] w-full flex flex-col items-center px-3 py-5 sm:px-6 sm:py-8"
      style={{
        backgroundImage:
          'radial-gradient(circle at 50% 0%, color-mix(in srgb, var(--wed-accent) 14%, transparent), transparent 52%)',
      }}
    >
      <div className="w-full max-w-xl flex flex-col gap-5">
        {topBarSlot}

        <article className="relative overflow-hidden rounded-[30px] bg-[color:var(--wed-surface)] border border-[color:var(--wed-accent)]/45 shadow-lg px-6 py-8 sm:px-11 sm:py-11 text-center">
          {/* Ashtamangala 8-Petal Serene Lotus Medallion (< 2.2 KB) */}
          <svg
            aria-hidden="true"
            viewBox="0 0 120 72"
            className="mx-auto w-28 sm:w-32 h-auto mb-3 text-[color:var(--wed-accent)]"
            fill="none"
          >
            <circle cx="60" cy="36" r="24" stroke="currentColor" strokeWidth="1" strokeDasharray="3 3" opacity="0.65" />
            <path
              d="M60 12 C67 22, 67 30, 60 36 C53 30, 53 22, 60 12 Z M60 60 C67 50, 67 42, 60 36 C53 42, 53 50, 60 60 Z M36 36 C46 29, 54 29, 60 36 C54 43, 46 43, 36 36 Z M84 36 C74 29, 66 29, 60 36 C66 43, 74 43, 84 36 Z"
              stroke="var(--wed-primary)"
              strokeWidth="1.25"
            />
            <circle cx="60" cy="36" r="4.5" fill="currentColor" />
            <circle cx="22" cy="36" r="2" fill="currentColor" opacity="0.7" />
            <circle cx="98" cy="36" r="2" fill="currentColor" opacity="0.7" />
          </svg>

          {crest && (
            <p className="text-xs sm:text-sm font-semibold tracking-[0.22em] uppercase text-[color:var(--wed-primary)] mb-2">
              {crest}
            </p>
          )}

          <p className="text-sm sm:text-base font-medium text-[color:var(--wed-muted-ink)] mb-5">
            {resolvedGreeting}
          </p>

          <div className="rounded-2xl bg-[color:var(--wed-bg)]/80 border border-[color:var(--wed-accent)]/30 py-6 px-4 my-4">
            <h1 className="weds-editorial-heading text-4xl sm:text-5xl font-semibold tracking-tight leading-[1.1] text-[color:var(--wed-ink)]">
              {cover.coupleNames.partner1}
            </h1>
            <p className="weds-editorial-heading text-lg sm:text-xl italic text-[color:var(--wed-accent)] my-1.5">
              with
            </p>
            <h1 className="weds-editorial-heading text-4xl sm:text-5xl font-semibold tracking-tight leading-[1.1] text-[color:var(--wed-ink)]">
              {cover.coupleNames.partner2}
            </h1>
          </div>

          {cover.coverMedia?.url && cover.coverMedia.mediaType === 'image' && (
            <div className="my-5 overflow-hidden rounded-2xl border border-[color:var(--wed-accent)]/35">
              <img src={cover.coverMedia.url} alt={cover.title} className="w-full max-h-72 object-cover" />
            </div>
          )}

          <p className="max-w-md mx-auto text-sm sm:text-base leading-relaxed text-[color:var(--wed-ink)]/85 mt-4">
            {resolvedWelcome}
          </p>

          <div className="my-6">
            <DestinationHorizonAccent venueCity={cover.venueCity} venueSetting={cover.venueSetting} />
          </div>

          <div className="inline-flex flex-wrap items-center justify-center gap-x-4 gap-y-2 rounded-full bg-[color:var(--wed-bg)] border border-[color:var(--wed-accent)]/35 px-6 py-2.5 text-sm font-medium">
            <span className="weds-tabular font-semibold text-[color:var(--wed-primary)]">{dateRangeLabel}</span>
            {daysToGo !== null && daysToGo >= 0 && (
              <>
                <span aria-hidden="true" className="opacity-40">•</span>
                <span className="weds-tabular text-[color:var(--wed-accent)] font-semibold">
                  {daysToGo === 0 ? 'Auspicious Day Today' : `${daysToGo} days to go`}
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
