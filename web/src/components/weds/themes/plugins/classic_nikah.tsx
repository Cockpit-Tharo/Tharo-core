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

const entry = getThemeCatalogEntry('classic_nikah');

function ClassicNikahFrame(props: WeddingThemeFrameProps) {
  return (
    <TactilePaperFrame
      {...props}
      texture="silk"
      cornerVariant="jaali"
      roundedClassName={props.roundedClassName || 'rounded-[30px]'}
    />
  );
}

function ClassicNikahCeremonyCard(props: CeremonyCardSkinProps) {
  return <BaseLuxuryCeremonyCard {...props} accentBorderStyle="border-[color:var(--wed-primary)]/35" />;
}

/**
 * Plugin 6: Classic Nikah — Bismillah calligraphic ornament, crescent-floral medallion &
 * geometric Jaali lattice border, emerald & pearl-gold silk stationery.
 */
function ClassicNikahInviteCover({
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
  const crest = (
    cover.sacredCrest !== undefined ? cover.sacredCrest : resolvedBlessing || entry.defaultSacredCrest
  ).trim();
  return (
    <div
      className="min-h-[100dvh] w-full flex flex-col items-center px-3 py-5 sm:px-6 sm:py-8"
      style={{
        backgroundImage:
          'radial-gradient(circle at 50% 10%, color-mix(in srgb, var(--wed-primary) 13%, transparent), transparent 52%)',
      }}
    >
      <div className="w-full max-w-xl flex flex-col gap-5">
        {topBarSlot}

        <ClassicNikahFrame>
          {/* Mughal Pointed Arch + Geometric Jaali & Crescent-Star Medallion (< 2.8 KB) */}
          <svg
            aria-hidden="true"
            viewBox="0 0 300 66"
            className="mx-auto w-64 sm:w-72 max-w-full h-auto mb-3 text-[color:var(--wed-primary)]"
            fill="none"
          >
            <path d="M16 56 Q84 52 150 6 Q216 52 284 56" stroke="currentColor" strokeWidth="1.5" />
            <path d="M44 56 Q98 48 150 18 Q202 48 256 56" stroke="var(--wed-accent)" strokeWidth="1" opacity="0.8" />
            {/* Crescent & 8-Point Jaali Star (only when sacred crest is enabled) */}
            {crest && (
              <>
                <path
                  d="M153 27 A10 10 0 1 0 153 47 A8 8 0 1 1 153 27 Z"
                  fill="var(--wed-accent)"
                />
                <polygon
                  points="158,31 160,35 164,37 160,39 158,43 156,39 152,37 156,35"
                  fill="currentColor"
                />
              </>
            )}
          </svg>

          {crest && (
            <div className="space-y-0.5 mb-3">
              <p className="text-sm sm:text-base font-medium text-[color:var(--wed-primary)]" dir="rtl">
                بِسْمِ اللهِ الرَّحْمٰنِ الرَّحِيْمِ
              </p>
              <p className="weds-editorial-heading italic text-xs sm:text-sm text-[color:var(--wed-accent)]">
                {crest}
              </p>
            </div>
          )}

          <p className="text-xs sm:text-sm font-medium text-[color:var(--wed-muted-ink)] max-w-sm mx-auto">
            {resolvedGreeting}
          </p>

          <CoupleMonogramCrest
            partner1={cover.coupleNames.partner1}
            partner2={cover.coupleNames.partner2}
            variant="jaali"
            customCrestUrl={cover.crestWebpUrl || cover.customCrestUrl}
          />

          <h1 className="space-y-1 my-3 weds-editorial-heading text-4xl sm:text-5xl font-semibold text-[color:var(--wed-ink)]">
            <span className="block">{cover.coupleNames.partner1}</span>
            <span className="block font-sans text-xs uppercase tracking-[0.28em] text-[color:var(--wed-accent)] font-semibold py-1">
              with
            </span>
            <span className="block">{cover.coupleNames.partner2}</span>
          </h1>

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

          <div className="inline-flex flex-wrap items-center justify-center gap-3 rounded-full bg-[color:var(--wed-bg)] border border-[color:var(--wed-primary)]/30 px-5 py-2.5 text-sm">
            <span className="weds-tabular font-semibold text-[color:var(--wed-primary)]">{dateRangeLabel}</span>
            {daysToGo !== null && daysToGo >= 0 && (
              <>
                <span className="text-[color:var(--wed-accent)]">✦</span>
                <span className="weds-tabular font-semibold text-[color:var(--wed-accent)]">
                  {daysToGo === 0 ? 'Today' : `${daysToGo} days`}
                </span>
              </>
            )}
          </div>

          {personalizedSlot && <div className="mt-6">{personalizedSlot}</div>}
        </ClassicNikahFrame>

        {footerActionSlot}
      </div>
    </div>
  );
}

const classicNikahPlugin: WeddingThemePlugin = {
  key: 'classic_nikah',
  label: entry.name,
  religionTag: entry.tradition,
  defaultCrest: entry.defaultSacredCrest,
  tokens: entry.ceremonySkins.pre_wedding,
  ceremonySkins: entry.ceremonySkins,
  ThemeFrame: ClassicNikahFrame,
  InviteCoverSkin: ClassicNikahInviteCover,
  CeremonyCardSkin: ClassicNikahCeremonyCard,
};

export default classicNikahPlugin;
