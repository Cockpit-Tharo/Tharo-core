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

const entry = getThemeCatalogEntry('heritage_courtyard');

function HeritageCourtyardFrame(props: WeddingThemeFrameProps) {
  return (
    <TactilePaperFrame
      {...props}
      texture="silk"
      cornerVariant="alpana"
      roundedClassName={props.roundedClassName || 'rounded-[28px]'}
    />
  );
}

function HeritageCourtyardCeremonyCard(props: CeremonyCardSkinProps) {
  return <BaseLuxuryCeremonyCard {...props} accentBorderStyle="border-[color:var(--wed-primary)]/35" />;
}

/**
 * Plugin 3: Heritage Courtyard (Hindu Marathi / Bengali / Gujarati)
 * Paithani & Alpana lotus/paisley courtyard frame, saffron, sindoor red & raw-silk ivory.
 */
function HeritageCourtyardInviteCover({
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
          'radial-gradient(circle at 12% 14%, color-mix(in srgb, var(--wed-primary) 12%, transparent), transparent 45%), radial-gradient(circle at 88% 82%, color-mix(in srgb, var(--wed-accent) 16%, transparent), transparent 46%)',
      }}
    >
      <div className="w-full max-w-xl flex flex-col gap-5">
        {topBarSlot}

        <HeritageCourtyardFrame>
          {/* Alpana Lotus & Paithani Paisley Courtyard Arch (< 2.6 KB) */}
          <svg
            aria-hidden="true"
            viewBox="0 0 280 62"
            className="mx-auto w-56 sm:w-72 h-auto mb-3 text-[color:var(--wed-primary)]"
            fill="none"
          >
            <path d="M140 8 C149 20, 154 31, 140 44 C126 31, 131 20, 140 8 Z" stroke="currentColor" strokeWidth="1.4" />
            <path
              d="M140 16 C158 20, 168 30, 158 42 C148 40, 144 32, 140 24 C136 32, 132 40, 122 42 C112 30, 122 20, 140 16 Z"
              stroke="currentColor"
              strokeWidth="1.15"
              opacity="0.85"
            />
            <path d="M18 46 Q64 24 106 46 M174 46 Q216 24 262 46" stroke="var(--wed-accent)" strokeWidth="1.35" strokeLinecap="round" />
            <circle cx="72" cy="37" r="2.8" fill="var(--wed-accent)" />
            <circle cx="208" cy="37" r="2.8" fill="var(--wed-accent)" />
            <circle cx="140" cy="52" r="3" fill="currentColor" />
          </svg>

          <div className="space-y-0.5 mb-3">
            <p className="text-xs sm:text-sm font-semibold tracking-[0.14em] text-[color:var(--wed-primary)]">
              || शुभ विवाह ||
            </p>
            {crest && (
              <p className="text-[11px] font-semibold tracking-[0.18em] uppercase text-[color:var(--wed-accent)]">
                {crest}
              </p>
            )}
          </div>

          <p className="text-xs sm:text-sm font-medium text-[color:var(--wed-muted-ink)] max-w-sm mx-auto">
            {resolvedGreeting}
          </p>

          <CoupleMonogramCrest
            partner1={cover.coupleNames.partner1}
            partner2={cover.coupleNames.partner2}
            variant="lotus"
            customCrestUrl={cover.crestWebpUrl || cover.customCrestUrl}
          />

          <div className="my-4 flex flex-col items-center gap-1">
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

          <div className="inline-flex flex-wrap items-center justify-center gap-x-4 gap-y-2 rounded-2xl bg-[color:var(--wed-bg)] border border-[color:var(--wed-accent)]/40 px-5 py-3 text-sm font-medium">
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
        </HeritageCourtyardFrame>

        {footerActionSlot}
      </div>
    </div>
  );
}

const heritageCourtyardPlugin: WeddingThemePlugin = {
  key: 'heritage_courtyard',
  label: entry.name,
  religionTag: entry.tradition,
  defaultCrest: entry.defaultSacredCrest,
  tokens: entry.ceremonySkins.pre_wedding,
  ceremonySkins: entry.ceremonySkins,
  ThemeFrame: HeritageCourtyardFrame,
  InviteCoverSkin: HeritageCourtyardInviteCover,
  CeremonyCardSkin: HeritageCourtyardCeremonyCard,
};

export default heritageCourtyardPlugin;
