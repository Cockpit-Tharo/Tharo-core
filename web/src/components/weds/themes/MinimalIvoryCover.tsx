'use client';

import React from 'react';
import type { WeddingCoverThemeProps } from './types';
import { DestinationHorizonAccent } from './DestinationHorizonAccent';

/**
 * Theme 2: Minimal Ivory — Editorial Vogue-inspired gallery cover with double hairline border & crest monogram.
 */
export default function MinimalIvoryCover({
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
  const monogram = `${cover.coupleNames.partner1.charAt(0)}·${cover.coupleNames.partner2.charAt(0)}`;

  return (
    <div className="min-h-[100dvh] w-full flex flex-col items-center px-4 py-6 sm:px-8 sm:py-10 bg-[color:var(--wed-bg)]">
      <div className="w-full max-w-xl flex flex-col gap-6">
        {topBarSlot}

        <article className="relative bg-[color:var(--wed-surface)] border border-[color:var(--wed-ink)]/15 p-2 sm:p-3">
          <div className="border border-[color:var(--wed-ink)]/25 px-6 py-10 sm:px-12 sm:py-14 text-center space-y-6">
            {/* Editorial Circular Monogram Crest */}
            <div className="mx-auto w-14 h-14 rounded-full border border-[color:var(--wed-accent)] flex items-center justify-center">
              <span className="weds-editorial-heading text-lg tracking-widest text-[color:var(--wed-ink)]">
                {monogram}
              </span>
            </div>

            {(cover.sacredCrest || resolvedBlessing) && (
              <p className="text-[11px] uppercase tracking-[0.28em] text-[color:var(--wed-muted-ink)]">
                {cover.sacredCrest || resolvedBlessing}
              </p>
            )}

            <div className="space-y-2 py-2">
              <h1 className="weds-editorial-heading text-4xl sm:text-5xl font-normal tracking-wide uppercase">
                {cover.coupleNames.partner1}
              </h1>
              <div className="flex items-center justify-center gap-3">
                <span className="h-px w-10 bg-[color:var(--wed-accent)]/60" />
                <span className="weds-editorial-heading text-base italic text-[color:var(--wed-accent)]">
                  and
                </span>
                <span className="h-px w-10 bg-[color:var(--wed-accent)]/60" />
              </div>
              <h1 className="weds-editorial-heading text-4xl sm:text-5xl font-normal tracking-wide uppercase">
                {cover.coupleNames.partner2}
              </h1>
            </div>

            {cover.coverMedia?.url && cover.coverMedia.mediaType === 'image' && (
              <div className="overflow-hidden border border-[color:var(--wed-ink)]/15">
                <img
                  src={cover.coverMedia.url}
                  alt={cover.title}
                  className="w-full max-h-80 object-cover"
                />
              </div>
            )}

            <div className="space-y-2 max-w-md mx-auto">
              <p className="text-sm font-medium text-[color:var(--wed-ink)]">{resolvedGreeting}</p>
              <p className="text-sm leading-relaxed text-[color:var(--wed-muted-ink)]">
                {resolvedWelcome}
              </p>
            </div>

            <div className="py-1">
              <DestinationHorizonAccent venueCity={cover.venueCity} venueSetting={cover.venueSetting} />
            </div>

            <div className="pt-4 border-t border-[color:var(--wed-ink)]/12 flex flex-wrap items-center justify-center gap-4 text-xs uppercase tracking-[0.2em] text-[color:var(--wed-ink)]/80">
              <span className="weds-tabular font-semibold">{dateRangeLabel}</span>
              <span>/</span>
              <span>{cover.venueCity}</span>
              {daysToGo !== null && daysToGo >= 0 && (
                <>
                  <span>/</span>
                  <span className="weds-tabular text-[color:var(--wed-accent)]">
                    {daysToGo === 0 ? 'Today' : `${daysToGo}D`}
                  </span>
                </>
              )}
            </div>

            {personalizedSlot && <div className="pt-2">{personalizedSlot}</div>}
          </div>
        </article>

        {footerActionSlot}
      </div>
    </div>
  );
}
