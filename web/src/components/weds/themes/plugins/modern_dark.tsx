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

const entry = getThemeCatalogEntry('modern_dark');

function ModernDarkFrame(props: WeddingThemeFrameProps) {
  return (
    <TactilePaperFrame
      {...props}
      texture="velvet"
      cornerVariant="artdeco"
      roundedClassName={props.roundedClassName || 'rounded-[26px]'}
    />
  );
}

function ModernDarkCeremonyCard(props: CeremonyCardSkinProps) {
  return <BaseLuxuryCeremonyCard {...props} accentBorderStyle="border-[color:var(--wed-primary)]/40" />;
}

/**
 * Plugin 9: After-Hours Velvet (Modern Dark) — Art-deco metallic champagne/gold
 * geometric arches over velvet obsidian.
 */
function ModernDarkInviteCover({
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
          'radial-gradient(circle at 50% 0%, color-mix(in srgb, var(--wed-primary) 24%, transparent), transparent 55%)',
      }}
    >
      <div className="w-full max-w-xl flex flex-col gap-5">
        {topBarSlot}

        <ModernDarkFrame>
          {/* Art-Deco Champagne Gold Geometric Arch & Prism (< 2 KB) */}
          <svg
            aria-hidden="true"
            viewBox="0 0 300 48"
            className="mx-auto w-64 max-w-full h-12 mb-4 text-[color:var(--wed-primary)]"
            fill="none"
          >
            <path d="M12 40 L92 40 L150 6 L208 40 L288 40" stroke="currentColor" strokeWidth="1.25" />
            <path d="M56 40 L114 40 L150 18 L186 40 L244 40" stroke="var(--wed-accent)" strokeWidth="0.9" opacity="0.7" />
            <polygon points="150,24 157,31 150,38 143,31" fill="currentColor" />
          </svg>

          {crest && (
            <p className="text-[11px] uppercase tracking-[0.3em] text-[color:var(--wed-primary)] font-semibold mb-2">
              {crest}
            </p>
          )}

          <p className="text-xs sm:text-sm font-medium text-[color:var(--wed-accent)]">{resolvedGreeting}</p>

          <CoupleMonogramCrest
            partner1={cover.coupleNames.partner1}
            partner2={cover.coupleNames.partner2}
            variant="artdeco"
            customCrestUrl={cover.crestWebpUrl || cover.customCrestUrl}
          />

          <h1 className="weds-editorial-heading text-4xl sm:text-5xl font-semibold tracking-tight leading-tight my-3">
            {cover.coupleNames.partner1}
            <span className="mx-2 text-[color:var(--wed-primary)] font-light">+</span>
            {cover.coupleNames.partner2}
          </h1>

          <DesignerBannerMedia
            customCoverBannerUrl={cover.customCoverBannerUrl}
            coverMediaUrl={cover.coverMedia?.url}
            coverMediaType={cover.coverMedia?.mediaType}
            title={cover.title}
          />

          <p className="max-w-md mx-auto text-sm sm:text-base leading-relaxed text-[color:var(--wed-muted-ink)] mt-3">
            {resolvedWelcome}
          </p>

          <div className="my-5">
            <DestinationHorizonAccent venueCity={cover.venueCity} venueSetting={cover.venueSetting} />
          </div>

          <div className="mt-4 pt-4 border-t border-[color:var(--wed-primary)]/25 flex flex-wrap items-center justify-center gap-4 text-xs sm:text-sm tracking-wide">
            <span className="weds-tabular font-semibold text-[color:var(--wed-primary)]">{dateRangeLabel}</span>
            {daysToGo !== null && daysToGo >= 0 && (
              <>
                <span className="opacity-35">|</span>
                <span className="weds-tabular font-semibold text-[color:var(--wed-accent)]">
                  {daysToGo === 0 ? 'Live Tonight' : `T-${daysToGo} Days`}
                </span>
              </>
            )}
          </div>

          {personalizedSlot && <div className="mt-6">{personalizedSlot}</div>}
        </ModernDarkFrame>

        {footerActionSlot}
      </div>
    </div>
  );
}

const modernDarkPlugin: WeddingThemePlugin = {
  key: 'modern_dark',
  label: entry.name,
  religionTag: entry.tradition,
  defaultCrest: entry.defaultSacredCrest,
  tokens: entry.ceremonySkins.pre_wedding,
  ceremonySkins: entry.ceremonySkins,
  ThemeFrame: ModernDarkFrame,
  InviteCoverSkin: ModernDarkInviteCover,
  CeremonyCardSkin: ModernDarkCeremonyCard,
};

export default modernDarkPlugin;
