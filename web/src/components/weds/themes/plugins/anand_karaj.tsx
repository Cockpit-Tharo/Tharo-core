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

const entry = getThemeCatalogEntry('anand_karaj');

function AnandKarajFrame(props: WeddingThemeFrameProps) {
  return (
    <TactilePaperFrame
      {...props}
      texture="silk"
      cornerVariant="dome"
      roundedClassName={props.roundedClassName || 'rounded-[28px]'}
    />
  );
}

function AnandKarajCeremonyCard(props: CeremonyCardSkinProps) {
  return <BaseLuxuryCeremonyCard {...props} accentBorderStyle="border-[color:var(--wed-primary)]/35" />;
}

/**
 * Plugin 5: Sikh Anand Karaj — ੴ (Ik Onkar) & Khanda floral dome crest,
 * bilingual `ੴ ਸਤਿ ਨਾਮੁ`, royal sapphire, saffron & pearl-gold silk stationery.
 */
function AnandKarajInviteCover({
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
          'radial-gradient(circle at 50% 6%, color-mix(in srgb, var(--wed-primary) 13%, transparent), transparent 48%), radial-gradient(circle at 80% 92%, color-mix(in srgb, var(--wed-accent) 16%, transparent), transparent 45%)',
      }}
    >
      <div className="w-full max-w-xl flex flex-col gap-5">
        {topBarSlot}

        <AnandKarajFrame>
          {/* Royal Sikh Dome + ੴ Ik Onkar Floral Medallion Crest (< 2.6 KB) */}
          <svg
            aria-hidden="true"
            viewBox="0 0 320 72"
            className="mx-auto w-64 sm:w-72 h-auto mb-3 text-[color:var(--wed-accent)]"
            fill="none"
          >
            <path d="M22 60 C72 58, 108 32, 160 10 C212 32, 248 58, 298 60" stroke="var(--wed-primary)" strokeWidth="1.55" />
            <path d="M54 60 C92 56, 122 38, 160 20 C198 38, 228 56, 266 60" stroke="currentColor" strokeWidth="0.9" opacity="0.7" />
            <circle cx="160" cy="40" r="17" stroke="currentColor" strokeWidth="1.4" />
            <circle cx="160" cy="40" r="12" stroke="var(--wed-primary)" strokeWidth="0.85" strokeDasharray="2 2" />
            <text x="160" y="45" textAnchor="middle" fill="var(--wed-primary)" fontSize="15" fontWeight="700">
              ੴ
            </text>
          </svg>

          <div className="space-y-0.5 mb-3">
            <p className="text-xs sm:text-sm font-semibold tracking-[0.14em] text-[color:var(--wed-primary)]">
              ੴ ਸਤਿ ਨਾਮੁ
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
            variant="medallion"
            customCrestUrl={cover.crestWebpUrl || cover.customCrestUrl}
          />

          <div className="my-4 space-y-1">
            <h1 className="weds-editorial-heading text-4xl sm:text-5xl font-semibold tracking-tight leading-[1.1] text-[color:var(--wed-ink)]">
              {cover.coupleNames.partner1}
            </h1>
            <p className="weds-editorial-heading text-xl sm:text-2xl italic text-[color:var(--wed-accent)]">
              &amp;
            </p>
            <h1 className="weds-editorial-heading text-4xl sm:text-5xl font-semibold tracking-tight leading-[1.1] text-[color:var(--wed-ink)]">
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

          <div className="inline-flex flex-wrap items-center justify-center gap-x-4 gap-y-2 rounded-2xl bg-[color:var(--wed-bg)] border border-[color:var(--wed-primary)]/25 px-5 py-3 text-sm font-medium">
            <span className="weds-tabular font-semibold text-[color:var(--wed-primary)]">{dateRangeLabel}</span>
            {daysToGo !== null && daysToGo >= 0 && (
              <>
                <span aria-hidden="true" className="opacity-40">•</span>
                <span className="weds-tabular text-[color:var(--wed-accent)] font-semibold">
                  {daysToGo === 0 ? 'Anand Karaj Today' : `${daysToGo} days to go`}
                </span>
              </>
            )}
          </div>

          {personalizedSlot && <div className="mt-6">{personalizedSlot}</div>}
        </AnandKarajFrame>

        {footerActionSlot}
      </div>
    </div>
  );
}

const anandKarajPlugin: WeddingThemePlugin = {
  key: 'anand_karaj',
  label: entry.name,
  religionTag: entry.tradition,
  defaultCrest: entry.defaultSacredCrest,
  tokens: entry.ceremonySkins.pre_wedding,
  ceremonySkins: entry.ceremonySkins,
  ThemeFrame: AnandKarajFrame,
  InviteCoverSkin: AnandKarajInviteCover,
  CeremonyCardSkin: AnandKarajCeremonyCard,
};

export default anandKarajPlugin;
