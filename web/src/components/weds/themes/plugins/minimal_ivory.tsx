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

const entry = getThemeCatalogEntry('minimal_ivory');

function MinimalIvoryFrame(props: WeddingThemeFrameProps) {
  return (
    <TactilePaperFrame
      {...props}
      texture="cotton"
      cornerVariant="editorial"
      roundedClassName={props.roundedClassName || 'rounded-none'}
    />
  );
}

function MinimalIvoryCeremonyCard(props: CeremonyCardSkinProps) {
  return <BaseLuxuryCeremonyCard {...props} accentBorderStyle="border-[color:var(--wed-ink)]/20" />;
}

/**
 * Plugin 8: Minimal Ivory — High-fashion editorial layout with oversized serif numerals,
 * crisp hairline rules, tactile cotton grain, and optional toggleable religion crest.
 */
function MinimalIvoryInviteCover({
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
  const crest = (cover.sacredCrest !== undefined ? cover.sacredCrest : resolvedBlessing || '').trim();
  const start = new Date(cover.startDate);
  const venueTz = cover.venueTimezone || 'Asia/Kolkata';
  let dd = '14';
  let mm = '11';
  if (Number.isFinite(start.getTime())) {
    try {
      const parts = new Intl.DateTimeFormat('en-GB', {
        timeZone: venueTz,
        day: '2-digit',
        month: '2-digit',
      }).formatToParts(start);
      dd = parts.find((p) => p.type === 'day')?.value || String(start.getUTCDate()).padStart(2, '0');
      mm = parts.find((p) => p.type === 'month')?.value || String(start.getUTCMonth() + 1).padStart(2, '0');
    } catch {
      dd = String(start.getUTCDate()).padStart(2, '0');
      mm = String(start.getUTCMonth() + 1).padStart(2, '0');
    }
  }

  return (
    <div className="min-h-[100dvh] w-full flex flex-col items-center px-4 py-6 sm:px-8 sm:py-10 bg-[color:var(--wed-bg)]">
      <div className="w-full max-w-xl flex flex-col gap-6">
        {topBarSlot}

        <MinimalIvoryFrame>
          {/* Editorial Top Strip with Oversized Serif Date Numerals */}
          <div className="flex items-end justify-between border-b border-[color:var(--wed-ink)]/15 pb-4 mb-6 text-left">
            <div>
              {crest && (
                <p className="text-[10px] uppercase tracking-[0.26em] text-[color:var(--wed-accent)] font-semibold mb-1">
                  {crest}
                </p>
              )}
              <p className="text-xs uppercase tracking-[0.2em] text-[color:var(--wed-muted-ink)]">
                Wedding Invitation
              </p>
            </div>
            <div className="weds-editorial-heading weds-tabular text-3xl sm:text-4xl font-light tracking-tight leading-none text-[color:var(--wed-ink)]">
              {dd}
              <span className="mx-1 text-[color:var(--wed-accent)]">·</span>
              {mm}
            </div>
          </div>

          <CoupleMonogramCrest
            partner1={cover.coupleNames.partner1}
            partner2={cover.coupleNames.partner2}
            variant="minimal"
            customCrestUrl={cover.crestWebpUrl || cover.customCrestUrl}
          />

          <p className="text-xs sm:text-sm font-medium text-[color:var(--wed-muted-ink)] mt-2">
            {resolvedGreeting}
          </p>

          <h1 className="weds-editorial-heading text-4xl sm:text-5xl font-normal tracking-wide uppercase py-5">
            <span className="block">{cover.coupleNames.partner1}</span>
            <span className="my-2 flex items-center justify-center gap-3 text-base normal-case tracking-normal">
              <span className="h-px w-12 bg-[color:var(--wed-accent)]/60" />
              <span className="weds-editorial-heading text-base italic text-[color:var(--wed-accent)]">and</span>
              <span className="h-px w-12 bg-[color:var(--wed-accent)]/60" />
            </span>
            <span className="block">{cover.coupleNames.partner2}</span>
          </h1>

          <DesignerBannerMedia
            customCoverBannerUrl={cover.customCoverBannerUrl}
            coverMediaUrl={cover.coverMedia?.url}
            coverMediaType={cover.coverMedia?.mediaType}
            title={cover.title}
          />

          <p className="max-w-md mx-auto text-sm leading-relaxed text-[color:var(--wed-muted-ink)]">
            {resolvedWelcome}
          </p>

          <div className="my-6">
            <DestinationHorizonAccent venueCity={cover.venueCity} venueSetting={cover.venueSetting} />
          </div>

          <div className="pt-4 border-t border-[color:var(--wed-ink)]/15 flex flex-wrap items-center justify-center gap-4 text-xs uppercase tracking-[0.2em] text-[color:var(--wed-ink)]/85">
            <span className="weds-tabular font-semibold">{dateRangeLabel}</span>
            {daysToGo !== null && daysToGo >= 0 && (
              <>
                <span>/</span>
                <span className="weds-tabular text-[color:var(--wed-accent)] font-semibold">
                  {daysToGo === 0 ? 'Today' : `${daysToGo}D`}
                </span>
              </>
            )}
          </div>

          {personalizedSlot && <div className="mt-6">{personalizedSlot}</div>}
        </MinimalIvoryFrame>

        {footerActionSlot}
      </div>
    </div>
  );
}

const minimalIvoryPlugin: WeddingThemePlugin = {
  key: 'minimal_ivory',
  label: entry.name,
  religionTag: entry.tradition,
  defaultCrest: entry.defaultSacredCrest,
  tokens: entry.ceremonySkins.pre_wedding,
  ceremonySkins: entry.ceremonySkins,
  ThemeFrame: MinimalIvoryFrame,
  InviteCoverSkin: MinimalIvoryInviteCover,
  CeremonyCardSkin: MinimalIvoryCeremonyCard,
};

export default minimalIvoryPlugin;
