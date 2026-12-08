'use client';

import React from 'react';
import type { WeddingCoverThemeProps } from './types';
import { DestinationHorizonAccent } from './DestinationHorizonAccent';

/**
 * Theme 7: Christian Grace — Botanical eucalyptus arch, delicate cross & rings emblem, alabaster, sage & champagne.
 */
export default function ChristianGraceCover({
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
          'radial-gradient(circle at 18% 12%, color-mix(in srgb, var(--wed-primary) 9%, transparent), transparent 46%), radial-gradient(circle at 82% 88%, color-mix(in srgb, var(--wed-accent) 13%, transparent), transparent 46%)',
      }}
    >
      <div className="w-full max-w-xl flex flex-col gap-5">
        {topBarSlot}

        <article className="relative overflow-hidden rounded-t-[160px] rounded-b-[28px] bg-[color:var(--wed-surface)] border border-[color:var(--wed-accent)]/40 shadow-lg px-6 pt-12 pb-8 sm:px-11 sm:pt-14 sm:pb-11 text-center">
          {/* Botanical Arch + Intertwined Rings & Cross Emblem (< 2.2 KB) */}
          <svg
            aria-hidden="true"
            viewBox="0 0 180 64"
            className="mx-auto w-44 h-auto mb-3 text-[color:var(--wed-primary)]"
            fill="none"
          >
            <path d="M90 8 V34 M80 18 H100" stroke="var(--wed-accent)" strokeWidth="1.4" strokeLinecap="round" />
            <circle cx="84" cy="46" r="8" stroke="currentColor" strokeWidth="1.2" opacity="0.85" />
            <circle cx="96" cy="46" r="8" stroke="var(--wed-accent)" strokeWidth="1.2" opacity="0.85" />
            <path d="M22 44 C40 30, 56 30, 68 40 M158 44 C140 30, 124 30, 112 40" stroke="currentColor" strokeWidth="1.1" strokeLinecap="round" opacity="0.65" />
          </svg>

          {crest && (
            <p className="text-xs font-semibold tracking-[0.2em] uppercase text-[color:var(--wed-accent)] mb-2">
              {crest}
            </p>
          )}

          <p className="text-sm sm:text-base font-medium text-[color:var(--wed-muted-ink)] mb-4">
            {resolvedGreeting}
          </p>

          <div className="my-5 space-y-1">
            <h1 className="weds-editorial-heading text-4xl sm:text-5xl font-medium tracking-tight leading-[1.1] text-[color:var(--wed-ink)]">
              {cover.coupleNames.partner1}
            </h1>
            <p className="weds-editorial-heading text-xl italic text-[color:var(--wed-accent)]">&amp;</p>
            <h1 className="weds-editorial-heading text-4xl sm:text-5xl font-medium tracking-tight leading-[1.1] text-[color:var(--wed-ink)]">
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

          <div className="inline-flex flex-wrap items-center justify-center gap-x-4 gap-y-2 rounded-full bg-[color:var(--wed-bg)] border border-[color:var(--wed-primary)]/20 px-6 py-2.5 text-sm font-medium">
            <span className="weds-tabular font-semibold text-[color:var(--wed-primary)]">{dateRangeLabel}</span>
            {daysToGo !== null && daysToGo >= 0 && (
              <>
                <span aria-hidden="true" className="opacity-40">•</span>
                <span className="weds-tabular text-[color:var(--wed-accent)] font-semibold">
                  {daysToGo === 0 ? 'Vows Today' : `${daysToGo} days to go`}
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
