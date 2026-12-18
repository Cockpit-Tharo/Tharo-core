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

const entry = getThemeCatalogEntry('jain_sangam');

function JainSangamFrame(props: WeddingThemeFrameProps) {
  return (
    <TactilePaperFrame
      {...props}
      texture="cotton"
      cornerVariant="lotus"
      roundedClassName={props.roundedClassName || 'rounded-[32px]'}
    />
  );
}

function JainSangamCeremonyCard(props: CeremonyCardSkinProps) {
  return <BaseLuxuryCeremonyCard {...props} accentBorderStyle="border-[color:var(--wed-accent)]/45" />;
}

/**
 * Plugin 4: Jain Sangam — Sacred Jain Ashtamangala 8-petal lotus emblem,
 * bilingual `|| जय जिनेन्द्र ||`, serene pearl-ivory parchment, saffron & antique gold filigree.
 */
function JainSangamInviteCover({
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
          'radial-gradient(circle at 50% 0%, color-mix(in srgb, var(--wed-accent) 15%, transparent), transparent 52%)',
      }}
    >
      <div className="w-full max-w-xl flex flex-col gap-5">
        {topBarSlot}

        <JainSangamFrame>
          {/* Ashtamangala 8-Petal Serene Lotus Emblem (< 2.4 KB) */}
          <svg
            aria-hidden="true"
            viewBox="0 0 140 76"
            className="mx-auto w-32 h-auto mb-3 text-[color:var(--wed-accent)]"
            fill="none"
          >
            <circle cx="70" cy="38" r="26" stroke="currentColor" strokeWidth="1" strokeDasharray="3 3" opacity="0.7" />
            <path
              d="M70 12 C77 23, 77 31, 70 38 C63 31, 63 23, 70 12 Z M70 64 C77 53, 77 45, 70 38 C63 45, 63 53, 70 64 Z M44 38 C55 31, 63 31, 70 38 C63 45, 55 45, 44 38 Z M96 38 C85 31, 77 31, 70 38 C77 45, 85 45, 96 38 Z"
              stroke="var(--wed-primary)"
              strokeWidth="1.25"
            />
            <circle cx="70" cy="38" r="4.5" fill="currentColor" />
            <path d="M12 38 H34 M106 38 H128" stroke="currentColor" strokeWidth="0.9" opacity="0.65" />
          </svg>

          <div className="space-y-0.5 mb-3">
            <p className="text-xs sm:text-sm font-semibold tracking-[0.16em] text-[color:var(--wed-primary)]">
              || जय जिनेन्द्र ||
            </p>
            {crest && (
              <p className="text-[11px] font-semibold tracking-[0.22em] uppercase text-[color:var(--wed-accent)]">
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

          <div className="rounded-2xl bg-[color:var(--wed-bg)]/85 border border-[color:var(--wed-accent)]/30 py-5 px-4 my-3">
            <h1 className="weds-editorial-heading text-4xl sm:text-5xl font-semibold tracking-tight leading-[1.1] text-[color:var(--wed-ink)]">
              {cover.coupleNames.partner1}
            </h1>
            <p className="weds-editorial-heading text-lg italic text-[color:var(--wed-accent)] my-1">
              with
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

          <div className="inline-flex flex-wrap items-center justify-center gap-x-4 gap-y-2 rounded-full bg-[color:var(--wed-bg)] border border-[color:var(--wed-accent)]/40 px-6 py-2.5 text-sm font-medium">
            <span className="weds-tabular font-semibold text-[color:var(--wed-primary)]">{dateRangeLabel}</span>
            {daysToGo !== null && daysToGo >= 0 && (
              <>
                <span aria-hidden="true" className="opacity-40">•</span>
                <span className="weds-tabular text-[color:var(--wed-accent)] font-semibold">
                  {daysToGo === 0 ? 'Auspicious Day Today' : `${daysToGo} days to go`}
                </span>
              </>
            )}
          </div>

          {personalizedSlot && <div className="mt-6">{personalizedSlot}</div>}
        </JainSangamFrame>

        {footerActionSlot}
      </div>
    </div>
  );
}

const jainSangamPlugin: WeddingThemePlugin = {
  key: 'jain_sangam',
  label: entry.name,
  religionTag: entry.tradition,
  defaultCrest: entry.defaultSacredCrest,
  tokens: entry.ceremonySkins.pre_wedding,
  ceremonySkins: entry.ceremonySkins,
  ThemeFrame: JainSangamFrame,
  InviteCoverSkin: JainSangamInviteCover,
  CeremonyCardSkin: JainSangamCeremonyCard,
};

export default jainSangamPlugin;
