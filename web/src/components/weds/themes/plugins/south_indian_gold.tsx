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

const entry = getThemeCatalogEntry('south_indian_gold');

function SouthIndianSilkFrame(props: WeddingThemeFrameProps) {
  return (
    <TactilePaperFrame
      {...props}
      texture="silk"
      cornerVariant="temple"
      roundedClassName={props.roundedClassName || 'rounded-[24px]'}
    />
  );
}

function SouthIndianCeremonyCard(props: CeremonyCardSkinProps) {
  return <BaseLuxuryCeremonyCard {...props} accentBorderStyle="border-[color:var(--wed-accent)]/60" />;
}

/**
 * Plugin 2: South Indian Kanjeevaram Gold — Temple Gopuram arch, mango-leaf toran &
 * brass kutthu vilakku lamp SVG, Kanjeevaram silk gold & temple maroon border weave.
 */
function SouthIndianGoldInviteCover({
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
          'repeating-linear-gradient(45deg, color-mix(in srgb, var(--wed-accent) 4.5%, transparent) 0 12px, transparent 12px 24px)',
      }}
    >
      <div className="w-full max-w-xl flex flex-col gap-5">
        {topBarSlot}

        <SouthIndianSilkFrame className="border-y-4 border-[color:var(--wed-accent)]">
          {/* Mango-Leaf Toran + Temple Gopuram + Brass Kutthu Vilakku Lamp SVG (< 3 KB) */}
          <svg
            aria-hidden="true"
            viewBox="0 0 340 72"
            className="mx-auto w-72 sm:w-80 max-w-full h-auto mb-3 text-[color:var(--wed-primary)]"
            fill="none"
          >
            <path d="M10 10 Q170 30 330 10" stroke="var(--wed-accent)" strokeWidth="1.8" />
            {[46, 86, 126, 214, 254, 294].map((x) => (
              <path
                key={x}
                d={`M${x} 18 C${x - 6} 27, ${x - 4} 34, ${x} 38 C${x + 4} 34, ${x + 6} 27, ${x} 18 Z`}
                fill="var(--wed-accent)"
                opacity="0.6"
              />
            ))}
            {/* Brass Kutthu Vilakku Lamp Centerpiece */}
            <path d="M170 16 C174 22, 173 27, 170 31 C167 27, 166 22, 170 16 Z" fill="var(--wed-accent)" />
            <path
              d="M156 36 H184 L179 42 H161 Z M170 42 V58 M158 58 H182 M152 63 H188"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>

          {crest && (
            <div className="space-y-0.5 mb-3">
              <p className="text-xs sm:text-sm font-semibold tracking-[0.14em] text-[color:var(--wed-primary)]">
                || शुभ मुहूर्तम् ||
              </p>
              <p className="text-[11px] uppercase tracking-[0.2em] font-bold text-[color:var(--wed-accent)]">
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
            variant="temple"
            customCrestUrl={cover.crestWebpUrl || cover.customCrestUrl}
          />

          <div className="my-4 py-4 border-y border-[color:var(--wed-accent)]/45">
            <h1 className="weds-editorial-heading text-3xl sm:text-5xl font-bold tracking-tight leading-tight">
              {cover.coupleNames.partner1}
              <span className="mx-3 text-[color:var(--wed-accent)] font-normal italic">&amp;</span>
              {cover.coupleNames.partner2}
            </h1>
          </div>

          <DesignerBannerMedia
            customCoverBannerUrl={cover.customCoverBannerUrl}
            coverMediaUrl={cover.coverMedia?.url}
            coverMediaType={cover.coverMedia?.mediaType}
            title={cover.title}
          />

          <p className="max-w-md mx-auto text-sm sm:text-base leading-relaxed text-[color:var(--wed-ink)]/90 mt-3">
            {resolvedWelcome}
          </p>

          <div className="my-5">
            <DestinationHorizonAccent venueCity={cover.venueCity} venueSetting={cover.venueSetting} />
          </div>

          <div className="inline-flex flex-wrap items-center justify-center gap-3 rounded-xl bg-[color:var(--wed-bg)] border border-[color:var(--wed-accent)]/45 px-5 py-3 text-sm">
            <span className="font-bold text-[color:var(--wed-primary)] weds-tabular">{dateRangeLabel}</span>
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
        </SouthIndianSilkFrame>

        {footerActionSlot}
      </div>
    </div>
  );
}

const southIndianGoldPlugin: WeddingThemePlugin = {
  key: 'south_indian_gold',
  label: entry.name,
  religionTag: entry.tradition,
  defaultCrest: entry.defaultSacredCrest,
  tokens: entry.ceremonySkins.pre_wedding,
  ceremonySkins: entry.ceremonySkins,
  ThemeFrame: SouthIndianSilkFrame,
  InviteCoverSkin: SouthIndianGoldInviteCover,
  CeremonyCardSkin: SouthIndianCeremonyCard,
};

export default southIndianGoldPlugin;
