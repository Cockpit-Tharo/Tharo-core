'use client';

import React from 'react';
import type { WeddingCoverThemeProps } from './types';
import { DestinationHorizonAccent } from './DestinationHorizonAccent';

/**
 * Theme 4: South Indian Kanjeevaram Gold — Temple mango-leaf toran SVG crown, zari woven double border, kumkum accents.
 */
export default function SouthIndianGoldCover({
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
          'repeating-linear-gradient(45deg, color-mix(in srgb, var(--wed-accent) 4%, transparent) 0 10px, transparent 10px 20px)',
      }}
    >
      <div className="w-full max-w-xl flex flex-col gap-5">
        {topBarSlot}

        <article className="relative overflow-hidden rounded-2xl bg-[color:var(--wed-surface)] border-y-4 border-x-2 border-[color:var(--wed-accent)] shadow-xl px-5 py-8 sm:px-10 sm:py-11 text-center">
          {/* Temple Mango Leaf Toran + Kolam Crown SVG (< 2 KB) */}
          <svg
            aria-hidden="true"
            viewBox="0 0 320 44"
            className="mx-auto w-72 h-11 mb-4 text-[color:var(--wed-primary)]"
            fill="none"
          >
            <path d="M8 8 Q160 32 312 8" stroke="var(--wed-accent)" strokeWidth="2" />
            {[40, 80, 120, 160, 200, 240, 280].map((x) => (
              <path
                key={x}
                d={`M${x} 16 C${x - 7} 26, ${x - 4} 34, ${x} 38 C${x + 4} 34, ${x + 7} 26, ${x} 16 Z`}
                fill={x === 160 ? 'var(--wed-primary)' : 'var(--wed-accent)'}
                opacity={x === 160 ? '0.9' : '0.55'}
              />
            ))}
          </svg>

          {(cover.sacredCrest || resolvedBlessing) && (
            <p className="text-xs sm:text-sm uppercase tracking-[0.2em] font-bold text-[color:var(--wed-primary)] mb-2">
              {cover.sacredCrest || resolvedBlessing}
            </p>
          )}

          <p className="text-sm sm:text-base font-medium text-[color:var(--wed-muted-ink)] mb-4">
            {resolvedGreeting}
          </p>

          <div className="my-5 py-4 border-y border-[color:var(--wed-accent)]/45">
            <h1 className="weds-editorial-heading text-3xl sm:text-5xl font-bold tracking-tight">
              {cover.coupleNames.partner1}
              <span className="mx-3 text-[color:var(--wed-accent)] font-normal">&amp;</span>
              {cover.coupleNames.partner2}
            </h1>
          </div>

          {cover.coverMedia?.url && cover.coverMedia.mediaType === 'image' && (
            <div className="my-5 overflow-hidden rounded-xl border-2 border-[color:var(--wed-accent)]/50">
              <img
                src={cover.coverMedia.url}
                alt={cover.title}
                className="w-full max-h-80 object-cover"
              />
            </div>
          )}

          <p className="max-w-md mx-auto text-sm sm:text-base leading-relaxed text-[color:var(--wed-ink)]/90">
            {resolvedWelcome}
          </p>

          <div className="my-5">
            <DestinationHorizonAccent venueCity={cover.venueCity} venueSetting={cover.venueSetting} />
          </div>

          <div className="mt-4 rounded-xl bg-[color:var(--wed-bg)] border border-[color:var(--wed-accent)]/40 px-4 py-3 flex flex-wrap items-center justify-center gap-3 text-sm">
            <span className="font-bold text-[color:var(--wed-primary)] weds-tabular">
              {dateRangeLabel}
            </span>
            <span className="text-[color:var(--wed-accent)]">❖</span>
            <span className="font-semibold">{cover.venueCity}</span>
            {daysToGo !== null && daysToGo >= 0 && (
              <>
                <span className="text-[color:var(--wed-accent)]">❖</span>
                <span className="weds-tabular font-semibold text-[color:var(--wed-accent)]">
                  {daysToGo === 0 ? 'Muhurtham Day' : `${daysToGo} days`}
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
