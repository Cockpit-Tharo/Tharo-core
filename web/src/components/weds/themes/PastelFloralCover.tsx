'use client';

import React from 'react';
import type { WeddingCoverThemeProps } from './types';

/**
 * Theme 3: Pastel Floral — Soft rosewater scalloped botanical arch SVG vignette & romantic italic serif headings.
 */
export default function PastelFloralCover({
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
          'radial-gradient(circle at 12% 15%, color-mix(in srgb, var(--wed-accent) 14%, transparent), transparent 42%), radial-gradient(circle at 88% 82%, color-mix(in srgb, var(--wed-primary) 10%, transparent), transparent 45%)',
      }}
    >
      <div className="w-full max-w-xl flex flex-col gap-5">
        {topBarSlot}

        <article className="relative overflow-hidden rounded-t-[140px] rounded-b-[32px] bg-[color:var(--wed-surface)] border border-[color:var(--wed-accent)]/35 shadow-lg px-6 pt-12 pb-9 sm:px-12 sm:pt-16 sm:pb-12 text-center">
          {/* Botanical Garland Inline SVG (< 2 KB) */}
          <svg
            aria-hidden="true"
            viewBox="0 0 220 42"
            className="mx-auto w-44 h-10 mb-3 text-[color:var(--wed-accent)]"
            fill="none"
          >
            <path d="M18 32 Q110 2 202 32" stroke="currentColor" strokeWidth="1.2" opacity="0.65" />
            <ellipse cx="70" cy="18" rx="8" ry="4" transform="rotate(-24 70 18)" fill="currentColor" opacity="0.28" />
            <ellipse cx="150" cy="18" rx="8" ry="4" transform="rotate(24 150 18)" fill="currentColor" opacity="0.28" />
            <circle cx="110" cy="13" r="5" fill="currentColor" opacity="0.85" />
            <circle cx="98" cy="16" r="2.5" fill="currentColor" opacity="0.55" />
            <circle cx="122" cy="16" r="2.5" fill="currentColor" opacity="0.55" />
          </svg>

          {resolvedBlessing && (
            <p className="text-xs tracking-[0.18em] uppercase font-medium text-[color:var(--wed-primary)] mb-2">
              {resolvedBlessing}
            </p>
          )}

          <p className="text-sm text-[color:var(--wed-muted-ink)] mb-4">{resolvedGreeting}</p>

          <h1 className="weds-editorial-heading italic text-4xl sm:text-5xl font-medium leading-tight">
            {cover.coupleNames.partner1}
            <span className="block text-2xl sm:text-3xl not-italic text-[color:var(--wed-accent)] my-1">
              &amp;
            </span>
            {cover.coupleNames.partner2}
          </h1>

          {cover.coverMedia?.url && cover.coverMedia.mediaType === 'image' && (
            <div className="my-6 overflow-hidden rounded-[24px] border border-[color:var(--wed-accent)]/30">
              <img
                src={cover.coverMedia.url}
                alt={cover.title}
                className="w-full max-h-80 object-cover"
              />
            </div>
          )}

          <p className="max-w-md mx-auto text-sm sm:text-base leading-relaxed text-[color:var(--wed-ink)]/85 mt-5">
            {resolvedWelcome}
          </p>

          <div className="mt-6 flex flex-wrap items-center justify-center gap-2 text-xs sm:text-sm">
            <span className="rounded-full px-4 py-1.5 bg-[color:var(--wed-bg)] border border-[color:var(--wed-accent)]/30 font-semibold weds-tabular text-[color:var(--wed-primary)]">
              {dateRangeLabel}
            </span>
            <span className="rounded-full px-4 py-1.5 bg-[color:var(--wed-bg)] border border-[color:var(--wed-accent)]/30 font-medium">
              {cover.venueCity}
            </span>
            {daysToGo !== null && daysToGo >= 0 && (
              <span className="rounded-full px-4 py-1.5 bg-[color:var(--wed-primary)] text-[color:var(--wed-bg)] font-semibold weds-tabular">
                {daysToGo === 0 ? 'Today' : `${daysToGo} days`}
              </span>
            )}
          </div>

          {personalizedSlot && <div className="mt-6">{personalizedSlot}</div>}
        </article>

        {footerActionSlot}
      </div>
    </div>
  );
}
