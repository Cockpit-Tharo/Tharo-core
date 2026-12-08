'use client';

import React from 'react';
import type { WeddingCoverThemeProps } from './types';
import { DestinationHorizonAccent } from './DestinationHorizonAccent';

/**
 * Theme 3: Heritage Courtyard (Hindu Marathi / Bengali / Gujarati)
 * Paithani silk crimson borders, Alpana lotus medallion & paisley courtyard corners.
 */
export default function HeritageCourtyardCover({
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
          'radial-gradient(circle at 12% 14%, color-mix(in srgb, var(--wed-primary) 11%, transparent), transparent 44%), radial-gradient(circle at 88% 82%, color-mix(in srgb, var(--wed-accent) 16%, transparent), transparent 46%)',
      }}
    >
      <div className="w-full max-w-xl flex flex-col gap-5">
        {topBarSlot}

        <article className="relative overflow-hidden rounded-[26px] bg-[color:var(--wed-surface)] border border-[color:var(--wed-primary)]/30 shadow-xl p-2 sm:p-3">
          <div className="relative rounded-[20px] border-2 border-double border-[color:var(--wed-accent)]/60 px-5 py-7 sm:px-9 sm:py-10 text-center bg-[color:var(--wed-bg)]/55">
            {/* Alpana Lotus & Paisley Courtyard Crown (< 2.5 KB) */}
            <svg
              aria-hidden="true"
              viewBox="0 0 280 58"
              className="mx-auto w-56 sm:w-72 h-auto mb-3 text-[color:var(--wed-primary)]"
              fill="none"
            >
              <path
                d="M140 8 C149 20, 154 31, 140 44 C126 31, 131 20, 140 8 Z"
                stroke="currentColor"
                strokeWidth="1.4"
              />
              <path
                d="M140 16 C158 20, 168 30, 158 42 C148 40, 144 32, 140 24 C136 32, 132 40, 122 42 C112 30, 122 20, 140 16 Z"
                stroke="currentColor"
                strokeWidth="1.15"
                opacity="0.85"
              />
              <path
                d="M20 44 Q64 26 106 44 M174 44 Q216 26 260 44"
                stroke="var(--wed-accent)"
                strokeWidth="1.3"
                strokeLinecap="round"
              />
              <circle cx="72" cy="36" r="2.6" fill="var(--wed-accent)" />
              <circle cx="208" cy="36" r="2.6" fill="var(--wed-accent)" />
              <circle cx="140" cy="49" r="3" fill="currentColor" />
            </svg>

            {crest && (
              <p className="text-xs sm:text-sm font-semibold tracking-[0.18em] uppercase text-[color:var(--wed-primary)] mb-2">
                {crest}
              </p>
            )}

            <p className="text-sm sm:text-base font-medium text-[color:var(--wed-muted-ink)] mb-4">
              {resolvedGreeting}
            </p>

            <div className="my-5 flex flex-col items-center gap-1">
              <h1 className="weds-editorial-heading text-4xl sm:text-5xl font-semibold tracking-tight leading-[1.08] text-[color:var(--wed-ink)]">
                {cover.coupleNames.partner1}
              </h1>
              <span className="inline-flex items-center gap-3 text-[color:var(--wed-accent)] my-1">
                <span className="w-8 h-px bg-[color:var(--wed-accent)]/60" />
                <span className="weds-editorial-heading text-xl italic">&amp;</span>
                <span className="w-8 h-px bg-[color:var(--wed-accent)]/60" />
              </span>
              <h1 className="weds-editorial-heading text-4xl sm:text-5xl font-semibold tracking-tight leading-[1.08] text-[color:var(--wed-ink)]">
                {cover.coupleNames.partner2}
              </h1>
            </div>

            {cover.coverMedia?.url && cover.coverMedia.mediaType === 'image' && (
              <div className="my-5 overflow-hidden rounded-2xl border border-[color:var(--wed-accent)]/40">
                <img src={cover.coverMedia.url} alt={cover.title} className="w-full max-h-72 object-cover" />
              </div>
            )}

            <p className="max-w-md mx-auto text-sm sm:text-base leading-relaxed text-[color:var(--wed-ink)]/85 mt-3">
              {resolvedWelcome}
            </p>

            <div className="my-6">
              <DestinationHorizonAccent venueCity={cover.venueCity} venueSetting={cover.venueSetting} />
            </div>

            <div className="inline-flex flex-wrap items-center justify-center gap-x-4 gap-y-2 rounded-2xl bg-[color:var(--wed-surface)] border border-[color:var(--wed-accent)]/35 px-5 py-3 text-sm font-medium">
              <span className="weds-tabular font-semibold text-[color:var(--wed-primary)]">{dateRangeLabel}</span>
              {daysToGo !== null && daysToGo >= 0 && (
                <>
                  <span aria-hidden="true" className="opacity-40">•</span>
                  <span className="weds-tabular text-[color:var(--wed-accent)] font-semibold">
                    {daysToGo === 0 ? 'Celebrations Begin Today' : `${daysToGo} days to go`}
                  </span>
                </>
              )}
            </div>

            {personalizedSlot && <div className="mt-6">{personalizedSlot}</div>}
          </div>
        </article>

        {footerActionSlot}
      </div>
    </div>
  );
}
