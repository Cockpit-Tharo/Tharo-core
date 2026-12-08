'use client';

import React from 'react';
import type { WeddingCoverThemeProps } from './types';
import { DestinationHorizonAccent } from './DestinationHorizonAccent';

/**
 * Theme 5: Sikh Anand Karaj — Ik Onkar floral medallion crest, royal sapphire, saffron & antique gold.
 */
export default function AnandKarajCover({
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
          'radial-gradient(circle at 50% 6%, color-mix(in srgb, var(--wed-primary) 13%, transparent), transparent 48%), radial-gradient(circle at 80% 92%, color-mix(in srgb, var(--wed-accent) 16%, transparent), transparent 45%)',
      }}
    >
      <div className="w-full max-w-xl flex flex-col gap-5">
        {topBarSlot}

        <article className="relative overflow-hidden rounded-[28px] bg-[color:var(--wed-surface)] border-2 border-[color:var(--wed-accent)]/55 shadow-xl px-5 py-8 sm:px-10 sm:py-11 text-center">
          {/* Royal Sikh Dome & Floral Medallion Crest (< 2.5 KB) */}
          <svg
            aria-hidden="true"
            viewBox="0 0 320 66"
            className="mx-auto w-60 sm:w-72 h-auto mb-3 text-[color:var(--wed-accent)]"
            fill="none"
          >
            <path
              d="M24 56 C70 54, 108 30, 160 10 C212 30, 250 54, 296 56"
              stroke="var(--wed-primary)"
              strokeWidth="1.5"
            />
            <circle cx="160" cy="36" r="16" stroke="currentColor" strokeWidth="1.4" />
            <circle cx="160" cy="36" r="11" stroke="var(--wed-primary)" strokeWidth="0.9" strokeDasharray="2 2" />
            <text
              x="160"
              y="41"
              textAnchor="middle"
              fill="var(--wed-primary)"
              fontSize="14"
              fontWeight="700"
            >
              ੴ
            </text>
          </svg>

          {crest && (
            <p className="text-xs sm:text-sm font-semibold tracking-[0.18em] uppercase text-[color:var(--wed-primary)] mb-2">
              {crest}
            </p>
          )}

          <p className="text-sm sm:text-base font-medium text-[color:var(--wed-muted-ink)] mb-4">
            {resolvedGreeting}
          </p>

          <div className="my-5 space-y-1">
            <h1 className="weds-editorial-heading text-4xl sm:text-5xl font-semibold tracking-tight leading-[1.1] text-[color:var(--wed-ink)]">
              {cover.coupleNames.partner1}
            </h1>
            <p className="weds-editorial-heading text-xl sm:text-2xl italic text-[color:var(--wed-accent)]">
              &amp;
            </p>
            <h1 className="weds-editorial-heading text-4xl sm:text-5xl font-semibold tracking-tight leading-[1.1] text-[color:var(--wed-ink)]">
              {cover.coupleNames.partner2}
            </h1>
          </div>

          {cover.coverMedia?.url && cover.coverMedia.mediaType === 'image' && (
            <div className="my-5 overflow-hidden rounded-2xl border border-[color:var(--wed-accent)]/40">
              <img src={cover.coverMedia.url} alt={cover.title} className="w-full max-h-72 object-cover" />
            </div>
          )}

          <p className="max-w-md mx-auto text-sm sm:text-base leading-relaxed text-[color:var(--wed-ink)]/85 mt-4">
            {resolvedWelcome}
          </p>

          <div className="my-6">
            <DestinationHorizonAccent venueCity={cover.venueCity} venueSetting={cover.venueSetting} />
          </div>

          <div className="inline-flex flex-wrap items-center justify-center gap-x-4 gap-y-2 rounded-2xl bg-[color:var(--wed-bg)] border border-[color:var(--wed-primary)]/25 px-5 py-3 text-sm font-medium">
            <span className="weds-tabular font-semibold text-[color:var(--wed-primary)]">{dateRangeLabel}</span>
            {daysToGo !== null && daysToGo >= 0 && (
              <>
                <span aria-hidden="true" className="opacity-40">•</span>
                <span className="weds-tabular text-[color:var(--wed-accent)] font-semibold">
                  {daysToGo === 0 ? 'Anand Karaj Today' : `${daysToGo} days to go`}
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
