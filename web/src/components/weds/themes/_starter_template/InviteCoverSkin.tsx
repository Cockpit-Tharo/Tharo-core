'use client';

import React from 'react';
import type { WeddingCoverThemeProps } from '../types';
import { DestinationHorizonAccent } from '../DestinationHorizonAccent';
import { CoupleMonogramCrest, DesignerBannerMedia } from '../sharedPrimitives';
import { StarterThemeFrame } from './ThemeFrame';

/**
 * Starter InviteCoverSkin following authentic Indian Invitation Storytelling Flow:
 * 1. Sacred Blessing -> 2. Parents' Invitation Blessing Line -> 3. Couple Monogram & Names
 * -> 4. Optional Custom Cover Banner -> 5. Destination Venue Line-Art Stamp -> 6. Login Card
 */
export function StarterInviteCoverSkin({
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
    <div className="min-h-[100dvh] w-full flex flex-col items-center px-3 py-5 sm:px-6 sm:py-8">
      <div className="w-full max-w-xl flex flex-col gap-5">
        {topBarSlot}

        <StarterThemeFrame>
          {/* Replace with your custom < 5 KB inline SVG arch / crown ornament */}
          {crest && (
            <p className="text-xs sm:text-sm font-semibold tracking-[0.18em] uppercase text-[color:var(--wed-primary)] mb-2">
              {crest}
            </p>
          )}

          <p className="text-sm font-medium text-[color:var(--wed-muted-ink)]">
            {resolvedGreeting}
          </p>

          <CoupleMonogramCrest
            partner1={cover.coupleNames.partner1}
            partner2={cover.coupleNames.partner2}
            variant="lotus"
            customCrestUrl={cover.customCrestUrl}
          />

          <div className="my-4 space-y-1">
            <h1 className="weds-editorial-heading text-4xl sm:text-5xl font-semibold tracking-tight leading-[1.08]">
              {cover.coupleNames.partner1}
            </h1>
            <p className="weds-editorial-heading text-xl italic text-[color:var(--wed-accent)]">
              &amp;
            </p>
            <h1 className="weds-editorial-heading text-4xl sm:text-5xl font-semibold tracking-tight leading-[1.08]">
              {cover.coupleNames.partner2}
            </h1>
          </div>

          <DesignerBannerMedia
            customCoverBannerUrl={cover.customCoverBannerUrl}
            coverMediaUrl={cover.coverMedia?.url}
            coverMediaType={cover.coverMedia?.mediaType}
            title={cover.title}
          />

          <p className="max-w-md mx-auto text-sm sm:text-base leading-relaxed text-[color:var(--wed-ink)]/85 mt-3">
            {resolvedWelcome}
          </p>

          <div className="my-5">
            <DestinationHorizonAccent venueCity={cover.venueCity} venueSetting={cover.venueSetting} />
          </div>

          <div className="inline-flex flex-wrap items-center justify-center gap-x-4 gap-y-2 rounded-2xl bg-[color:var(--wed-bg)]/90 border border-[color:var(--wed-accent)]/35 px-5 py-2.5 text-sm font-medium">
            <span className="weds-tabular font-semibold text-[color:var(--wed-primary)]">
              {dateRangeLabel}
            </span>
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
        </StarterThemeFrame>

        {footerActionSlot}
      </div>
    </div>
  );
}
