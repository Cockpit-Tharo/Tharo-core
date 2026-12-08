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

const entry = getThemeCatalogEntry('royal_rajasthani');

function RoyalRajasthaniFrame(props: WeddingThemeFrameProps) {
  return (
    <TactilePaperFrame
      {...props}
      texture="cotton"
      cornerVariant="jharokha"
      roundedClassName={props.roundedClassName || 'rounded-[30px]'}
    />
  );
}

function RoyalRajasthaniCeremonyCard(props: CeremonyCardSkinProps) {
  return <BaseLuxuryCeremonyCard {...props} accentBorderStyle="border-[color:var(--wed-accent)]/55" />;
}

/**
 * Plugin 1: Royal Rajasthani — Scalloped Mughal/Rajasthani Jharokha arch,
 * bilingual `|| श्री गणेशाय नमः ||`, peacock/marigold corner motifs, sandstone-to-crimson stationery.
 */
function RoyalRajasthaniInviteCover({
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
          'radial-gradient(circle at 18% 8%, color-mix(in srgb, var(--wed-accent) 18%, transparent), transparent 46%), radial-gradient(circle at 84% 92%, color-mix(in srgb, var(--wed-primary) 14%, transparent), transparent 48%)',
      }}
    >
      <div className="w-full max-w-xl flex flex-col gap-5">
        {topBarSlot}

        <RoyalRajasthaniFrame>
          {/* Scalloped Mughal / Rajasthani Jharokha Arch + Marigold & Peacock Filigree (< 3 KB) */}
          <svg
            aria-hidden="true"
            viewBox="0 0 360 70"
            className="mx-auto w-68 sm:w-84 h-auto mb-3 text-[color:var(--wed-accent)]"
            fill="none"
          >
            <path
              d="M12 60 C44 58, 56 38, 86 38 C104 38, 114 26, 134 26 C152 26, 164 14, 180 5 C196 14, 208 26, 226 26 C246 26, 256 38, 274 38 C304 38, 316 58, 348 60"
              stroke="currentColor"
              strokeWidth="1.65"
            />
            <path
              d="M38 60 C66 56, 78 44, 102 44 C122 44, 134 32, 152 32 C164 32, 172 24, 180 17 C188 24, 196 32, 208 32 C226 32, 238 44, 258 44 C282 44, 294 56, 322 60"
              stroke="var(--wed-primary)"
              strokeWidth="0.95"
              opacity="0.7"
            />
            <path
              d="M180 28 C186 34, 186 42, 180 48 C174 42, 174 34, 180 28 Z"
              fill="var(--wed-primary)"
              opacity="0.9"
            />
            <circle cx="136" cy="44" r="2.6" fill="currentColor" />
            <circle cx="224" cy="44" r="2.6" fill="currentColor" />
            <circle cx="96" cy="52" r="2" fill="currentColor" opacity="0.75" />
            <circle cx="264" cy="52" r="2" fill="currentColor" opacity="0.75" />
          </svg>

          {/* 1. Bilingual Sacred Blessing */}
          <div className="space-y-0.5 mb-3">
            <p className="text-xs sm:text-sm font-semibold tracking-[0.14em] text-[color:var(--wed-primary)]">
              || श्री गणेशाय नमः ||
            </p>
            {crest && (
              <p className="text-[11px] font-semibold tracking-[0.2em] uppercase text-[color:var(--wed-accent)]">
                {crest}
              </p>
            )}
          </div>

          {/* 2. Parents' Invitation Blessing Line */}
          <p className="text-xs sm:text-sm font-medium text-[color:var(--wed-muted-ink)] max-w-sm mx-auto leading-relaxed">
            {resolvedGreeting}
          </p>

          {/* 3. Couple Monogram Crest & Names */}
          <CoupleMonogramCrest
            partner1={cover.coupleNames.partner1}
            partner2={cover.coupleNames.partner2}
            variant="lotus"
            customCrestUrl={cover.customCrestUrl}
          />

          <div className="my-3 space-y-1">
            <h1 className="weds-editorial-heading text-4xl sm:text-5xl font-semibold tracking-tight leading-[1.08] text-[color:var(--wed-ink)]">
              {cover.coupleNames.partner1}
            </h1>
            <p className="weds-editorial-heading text-xl sm:text-2xl italic text-[color:var(--wed-accent)]">
              weds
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

          {/* 4. Destination Venue Line-Art Stamp */}
          <div className="my-6">
            <DestinationHorizonAccent venueCity={cover.venueCity} venueSetting={cover.venueSetting} />
          </div>

          <div className="inline-flex flex-wrap items-center justify-center gap-x-4 gap-y-2 rounded-2xl bg-[color:var(--wed-bg)]/90 border border-[color:var(--wed-accent)]/40 px-5 py-3 text-sm font-medium">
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
        </RoyalRajasthaniFrame>

        {/* 5. End-of-Invite Celebration Login Card */}
        {footerActionSlot}
      </div>
    </div>
  );
}

const royalRajasthaniPlugin: WeddingThemePlugin = {
  key: 'royal_rajasthani',
  label: entry.name,
  religionTag: entry.tradition,
  defaultCrest: entry.defaultSacredCrest,
  tokens: entry.ceremonySkins.pre_wedding,
  ceremonySkins: entry.ceremonySkins,
  ThemeFrame: RoyalRajasthaniFrame,
  InviteCoverSkin: RoyalRajasthaniInviteCover,
  CeremonyCardSkin: RoyalRajasthaniCeremonyCard,
};

export default royalRajasthaniPlugin;
