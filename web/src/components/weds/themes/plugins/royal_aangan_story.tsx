'use client';

import React from 'react';
import { getThemeCatalogEntry } from '@/weds/lib/themeEngine';
import type { CeremonyCardSkinProps, WeddingThemeFrameProps, WeddingThemePlugin } from '../contract';
import type { WeddingCoverThemeProps } from '../types';
import { DestinationHorizonAccent } from '../DestinationHorizonAccent';
import {
  BaseLuxuryCeremonyCard,
  CoupleMonogramCrest,
  DesignerBannerMedia,
  TactilePaperFrame,
} from '../sharedPrimitives';

const entry = getThemeCatalogEntry('royal_aangan_story');

function RoyalAanganFrame(props: WeddingThemeFrameProps) {
  return (
    <TactilePaperFrame
      {...props}
      texture="cotton"
      cornerVariant="jharokha"
      roundedClassName={props.roundedClassName || 'rounded-[30px]'}
    />
  );
}

function RoyalAanganCeremonyCard(props: CeremonyCardSkinProps) {
  return <BaseLuxuryCeremonyCard {...props} accentBorderStyle="border-[color:var(--wed-accent)]/55" />;
}

/**
 * Fallback static cover when `RoyalAanganStoryExperience` isn't used (e.g., compact embeds).
 */
function RoyalAanganCoverFallback({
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
  const crest = cover.sacredCrest || resolvedBlessing || entry.defaultSacredCrest;
  return (
    <div className="min-h-[100dvh] w-full flex flex-col items-center px-3 py-5 sm:px-6 sm:py-8">
      <div className="w-full max-w-xl flex flex-col gap-5">
        {topBarSlot}
        <RoyalAanganFrame>
          {crest && (
            <p className="text-xs sm:text-sm font-semibold tracking-[0.16em] text-[color:var(--wed-primary)] mb-3">
              {crest}
            </p>
          )}
          <p className="text-xs sm:text-sm font-medium text-[color:var(--wed-muted-ink)] max-w-sm mx-auto leading-relaxed">
            {resolvedGreeting}
          </p>
          <CoupleMonogramCrest
            partner1={cover.coupleNames.partner1}
            partner2={cover.coupleNames.partner2}
            variant="lotus"
            customCrestUrl={cover.crestWebpUrl || cover.customCrestUrl}
          />
          <div className="my-3 space-y-1">
            <h1 className="weds-editorial-heading text-4xl sm:text-5xl font-semibold tracking-tight leading-[1.08] text-[color:var(--wed-ink)]">
              {cover.coupleNames.partner1}
            </h1>
            <p className="weds-editorial-heading text-xl sm:text-2xl italic text-[color:var(--wed-accent)]">
              and
            </p>
            <h1 className="weds-editorial-heading text-4xl sm:text-5xl font-semibold tracking-tight leading-[1.08] text-[color:var(--wed-ink)]">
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
          <div className="inline-flex flex-wrap items-center justify-center gap-x-4 gap-y-2 rounded-2xl bg-[color:var(--wed-bg)]/90 border border-[color:var(--wed-accent)]/40 px-5 py-3 text-sm font-medium">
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
          {personalizedSlot}
        </RoyalAanganFrame>
        {footerActionSlot}
      </div>
    </div>
  );
}

const RoyalAanganStoryPlugin: WeddingThemePlugin = {
  key: entry.key,
  label: entry.name,
  religionTag: entry.tradition,
  defaultCrest: entry.defaultSacredCrest,
  tokens: entry.ceremonySkins.pre_wedding,
  ceremonySkins: entry.ceremonySkins,
  ThemeFrame: RoyalAanganFrame,
  InviteCoverSkin: RoyalAanganCoverFallback,
  CeremonyCardSkin: RoyalAanganCeremonyCard,
};

export default RoyalAanganStoryPlugin;
