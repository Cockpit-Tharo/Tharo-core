'use client';

import React from 'react';
import type { WeddingCoverThemeProps } from './types';
import { DestinationHorizonAccent } from './DestinationHorizonAccent';

/**
 * Theme 1: Royal Rajasthani — Palace Jharokha arch frame, marigold brass filigree, warm sandstone grain.
 */
export default function RoyalRajasthaniCover({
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
          'radial-gradient(circle at 20% 10%, color-mix(in srgb, var(--wed-accent) 16%, transparent), transparent 45%), radial-gradient(circle at 80% 90%, color-mix(in srgb, var(--wed-primary) 12%, transparent), transparent 48%)',
      }}
    >
      <div className="w-full max-w-xl flex flex-col gap-5">
        {topBarSlot}

        <article className="relative overflow-hidden rounded-[28px] bg-[color:var(--wed-surface)] border-2 border-[color:var(--wed-accent)]/50 shadow-xl px-5 py-8 sm:px-10 sm:py-12 text-center">
          {/* Ornate Palace Jharokha SVG Arch Crown (< 2 KB) */}
          <svg
            aria-hidden="true"
            viewBox="0 0 360 56"
            className="mx-auto w-64 sm:w-80 h-auto mb-4 text-[color:var(--wed-accent)]"
            fill="none"
          >
            <path
              d="M10 48 C48 48, 66 24, 108 24 C138 24, 152 12, 180 4 C208 12, 222 24, 252 24 C294 24, 312 48, 350 48"
              stroke="currentColor"
              strokeWidth="1.6"
            />
            <path
              d="M36 48 C70 46, 86 30, 120 30 C144 30, 158 20, 180 12 C202 20, 216 30, 240 30 C274 30, 290 46, 324 48"
              stroke="currentColor"
              strokeWidth="0.9"
              opacity="0.65"
            />
            <circle cx="180" cy="28" r="4" fill="currentColor" />
            <circle cx="132" cy="37" r="2.2" fill="currentColor" opacity="0.7" />
            <circle cx="228" cy="37" r="2.2" fill="currentColor" opacity="0.7" />
          </svg>

          {(cover.sacredCrest || resolvedBlessing) && (
            <p className="text-xs sm:text-sm font-semibold tracking-[0.18em] uppercase text-[color:var(--wed-primary)] mb-3">
              {cover.sacredCrest || resolvedBlessing}
            </p>
          )}

          <p className="text-sm sm:text-base font-medium text-[color:var(--wed-muted-ink)] mb-4">
            {resolvedGreeting}
          </p>

          <div className="my-5 space-y-1">
            <h1 className="weds-editorial-heading text-4xl sm:text-5xl font-semibold tracking-tight leading-[1.1]">
              {cover.coupleNames.partner1}
            </h1>
            <p className="weds-editorial-heading text-xl sm:text-2xl italic text-[color:var(--wed-accent)]">
              &amp;
            </p>
            <h1 className="weds-editorial-heading text-4xl sm:text-5xl font-semibold tracking-tight leading-[1.1]">
              {cover.coupleNames.partner2}
            </h1>
          </div>

          {cover.coverMedia?.url && cover.coverMedia.mediaType === 'image' && (
            <div className="my-6 overflow-hidden rounded-2xl border border-[color:var(--wed-accent)]/40">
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

          {/* Marigold Mandala Divider */}
          <svg
            aria-hidden="true"
            viewBox="0 0 240 20"
            className="mx-auto w-48 h-5 my-6 text-[color:var(--wed-accent)]"
            fill="none"
          >
            <line x1="8" y1="10" x2="96" y2="10" stroke="currentColor" strokeWidth="1" opacity="0.6" />
            <polygon points="120,2 128,10 120,18 112,10" fill="currentColor" />
            <line x1="144" y1="10" x2="232" y2="10" stroke="currentColor" strokeWidth="1" opacity="0.6" />
          </svg>

          <div className="my-5">
            <DestinationHorizonAccent venueCity={cover.venueCity} venueSetting={cover.venueSetting} />
          </div>

          <div className="inline-flex flex-wrap items-center justify-center gap-x-4 gap-y-2 rounded-2xl bg-[color:var(--wed-bg)]/85 border border-[color:var(--wed-accent)]/30 px-5 py-3 text-sm font-medium">
            <span className="weds-tabular font-semibold text-[color:var(--wed-primary)]">
              {dateRangeLabel}
            </span>
            <span aria-hidden="true" className="opacity-40">•</span>
            <span>{cover.venueCity}</span>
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
        </article>

        {footerActionSlot}
      </div>
    </div>
  );
}
