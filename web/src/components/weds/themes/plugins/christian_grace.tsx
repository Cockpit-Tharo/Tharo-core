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

const entry = getThemeCatalogEntry('christian_grace');

function ChristianGraceFrame(props: WeddingThemeFrameProps) {
  return (
    <TactilePaperFrame
      {...props}
      texture="cotton"
      cornerVariant="botanical"
      roundedClassName={props.roundedClassName || 'rounded-t-[160px] rounded-b-[28px]'}
    />
  );
}

function ChristianGraceCeremonyCard(props: CeremonyCardSkinProps) {
  return <BaseLuxuryCeremonyCard {...props} accentBorderStyle="border-[color:var(--wed-primary)]/25" />;
}

/**
 * Plugin 7: Christian Grace — Botanical floral arch with minimalist cross/rings crest,
 * alabaster cotton texture, sage green & champagne stationery.
 */
function ChristianGraceInviteCover({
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
    <div
      className="min-h-[100dvh] w-full flex flex-col items-center px-3 py-5 sm:px-6 sm:py-8"
      style={{
        backgroundImage:
          'radial-gradient(circle at 18% 12%, color-mix(in srgb, var(--wed-primary) 10%, transparent), transparent 46%), radial-gradient(circle at 82% 88%, color-mix(in srgb, var(--wed-accent) 14%, transparent), transparent 46%)',
      }}
    >
      <div className="w-full max-w-xl flex flex-col gap-5">
        {topBarSlot}

        <ChristianGraceFrame>
          {/* Minimalist Cross, Intertwined Rings & Eucalyptus Botanical Sprig (< 2.4 KB) */}
          <svg
            aria-hidden="true"
            viewBox="0 0 200 68"
            className="mx-auto w-48 h-auto mt-3 mb-3 text-[color:var(--wed-primary)]"
            fill="none"
          >
            <path d="M100 8 V34 M90 18 H110" stroke="var(--wed-accent)" strokeWidth="1.4" strokeLinecap="round" />
            <circle cx="94" cy="48" r="8.5" stroke="currentColor" strokeWidth="1.2" opacity="0.9" />
            <circle cx="106" cy="48" r="8.5" stroke="var(--wed-accent)" strokeWidth="1.2" opacity="0.9" />
            <path d="M20 46 C42 30, 60 30, 74 42 M180 46 C158 30, 140 30, 126 42" stroke="currentColor" strokeWidth="1.1" strokeLinecap="round" opacity="0.7" />
          </svg>

          {crest && (
            <p className="text-xs font-semibold tracking-[0.22em] uppercase text-[color:var(--wed-accent)] mb-2">
              {crest}
            </p>
          )}

          <p className="text-xs sm:text-sm font-medium text-[color:var(--wed-muted-ink)] max-w-sm mx-auto">
            {resolvedGreeting}
          </p>

          <CoupleMonogramCrest
            partner1={cover.coupleNames.partner1}
            partner2={cover.coupleNames.partner2}
            variant="wreath"
            customCrestUrl={cover.crestWebpUrl || cover.customCrestUrl}
          />

          <div className="my-3 space-y-1">
            <h1 className="weds-editorial-heading text-4xl sm:text-5xl font-medium tracking-tight leading-[1.1] text-[color:var(--wed-ink)]">
              {cover.coupleNames.partner1}
            </h1>
            <p className="weds-editorial-heading text-xl italic text-[color:var(--wed-accent)]">&amp;</p>
            <h1 className="weds-editorial-heading text-4xl sm:text-5xl font-medium tracking-tight leading-[1.1] text-[color:var(--wed-ink)]">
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

          <div className="my-6">
            <DestinationHorizonAccent venueCity={cover.venueCity} venueSetting={cover.venueSetting} />
          </div>

          <div className="inline-flex flex-wrap items-center justify-center gap-x-4 gap-y-2 rounded-full bg-[color:var(--wed-bg)] border border-[color:var(--wed-primary)]/25 px-6 py-2.5 text-sm font-medium">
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
        </ChristianGraceFrame>

        {footerActionSlot}
      </div>
    </div>
  );
}

const christianGracePlugin: WeddingThemePlugin = {
  key: 'christian_grace',
  label: entry.name,
  religionTag: entry.tradition,
  defaultCrest: entry.defaultSacredCrest,
  tokens: entry.ceremonySkins.pre_wedding,
  ceremonySkins: entry.ceremonySkins,
  ThemeFrame: ChristianGraceFrame,
  InviteCoverSkin: ChristianGraceInviteCover,
  CeremonyCardSkin: ChristianGraceCeremonyCard,
};

export default christianGracePlugin;
