'use client';

import React from 'react';
import {
  buildWeddingThemeCssVars,
  CeremonyPhaseKey,
  getThemeCatalogEntry,
  getThemeTokensForPhase,
  WeddingVenueSetting,
} from '@/weds/lib/themeEngine';
import { DestinationHorizonAccent } from './DestinationHorizonAccent';
import { IPhone18ProFrame } from './IPhone18ProFrame';
import { CoupleMonogramCrest, mergeDesignerTokens, type MonogramVariant } from './sharedPrimitives';
import { WeddingEnvelopeSeal } from '../guest/WeddingEnvelopeSeal';
import type { DesignerPaletteOverrides } from './types';

export interface CoupleStoryPreviewBadge {
  enabled: boolean;
  headline?: string;
  milestoneCount?: number;
  peopleCount?: number;
}

function resolveThemeMonogramVariant(themeKey: string): MonogramVariant {
  switch (String(themeKey || '').toLowerCase()) {
    case 'south_indian_gold':
      return 'temple';
    case 'classic_nikah':
      return 'jaali';
    case 'anand_karaj':
    case 'heritage_courtyard':
      return 'medallion';
    case 'christian_grace':
      return 'wreath';
    case 'minimal_ivory':
      return 'minimal';
    case 'modern_dark':
      return 'artdeco';
    default:
      return 'lotus';
  }
}

interface ThemeMobilePreviewFrameProps {
  themeKey: string;
  phase: CeremonyPhaseKey;
  partner1: string;
  partner2: string;
  venueCity: string;
  venueSetting: WeddingVenueSetting;
  sacredCrest?: string;
  greetingLine?: string;
  dateRangeLabel?: string;
  inviteCardMode?: 'layered_theme' | 'full_custom_designer';
  backdropArtworkUrl?: string;
  archFrameArtworkUrl?: string;
  customCrestUrl?: string;
  customPaletteOverrides?: DesignerPaletteOverrides | null;
  previewEnvelopeSeal?: boolean;
  onBreakPreviewSeal?: () => void;
  coupleStoryPreview?: CoupleStoryPreviewBadge | null;
  /** Render inner screen content only when mounted inside the persistent shared iPhone stage */
  embedded?: boolean;
}

const PHASE_LABELS: Record<CeremonyPhaseKey, string> = {
  pre_wedding: 'Invitation Cover',
  haldi: 'Haldi / Pithi',
  mehendi: 'Mehendi',
  sangeet: 'Sangeet Night',
  pheras: 'Sacred Vows / Pheras',
  reception: 'Reception Gala',
  post_wedding: 'Post-Wedding Memories',
};

/**
 * Live interactive mobile phone preview frame used by both World A (Planner)
 * and World B (Host) Theme & Design tabs to inspect all 9 Shaadi themes across ceremony phases.
 */
export function ThemeMobilePreviewFrame({
  themeKey,
  phase,
  partner1,
  partner2,
  venueCity,
  venueSetting,
  sacredCrest,
  greetingLine,
  dateRangeLabel = '14 Nov – 16 Nov',
  inviteCardMode = 'layered_theme',
  backdropArtworkUrl,
  archFrameArtworkUrl,
  customCrestUrl,
  customPaletteOverrides,
  previewEnvelopeSeal = false,
  onBreakPreviewSeal,
  coupleStoryPreview,
  embedded = false,
}: ThemeMobilePreviewFrameProps) {
  const entry = getThemeCatalogEntry(themeKey);
  const baseTokens = getThemeTokensForPhase(themeKey, phase);
  const tokens = mergeDesignerTokens(baseTokens, customPaletteOverrides);
  const vars = buildWeddingThemeCssVars(tokens);
  const effectiveCrest = sacredCrest !== undefined ? sacredCrest : entry.defaultSacredCrest;
  const monogramVariant = resolveThemeMonogramVariant(themeKey);

  const innerContent = previewEnvelopeSeal ? (
        <WeddingEnvelopeSeal
          compact
          showLocaleSwitch={false}
          partner1={partner1}
          partner2={partner2}
          venueCity={venueCity}
          dateRangeLabel={dateRangeLabel}
          sacredCrest={effectiveCrest}
          onOpen={() => onBreakPreviewSeal?.()}
        />
      ) : (
      <div className="flex-1 flex flex-col justify-between px-3.5 pt-1.5 pb-1 text-center">
        <div className="space-y-2.5">
          <div className="flex items-center justify-between text-[10px] font-semibold">
            <span
              className="rounded-full px-2.5 py-0.5 border"
              style={{
                borderColor: 'color-mix(in srgb, var(--wed-accent) 45%, transparent)',
                color: 'var(--wed-primary)',
                backgroundColor: 'var(--wed-surface)',
              }}
            >
              {PHASE_LABELS[phase]}
            </span>
            <span style={{ color: 'var(--wed-muted-ink)' }}>EN · हिं</span>
          </div>

          {themeKey === 'royal_aangan_story' && inviteCardMode !== 'full_custom_designer' ? (
            <div
              className="rounded-[22px] overflow-hidden border shadow-sm relative text-center"
              style={{
                backgroundColor: 'var(--wed-bg)',
                borderColor: 'color-mix(in srgb, var(--wed-accent) 45%, transparent)',
              }}
            >
              <div className="pt-2 px-3 pb-3 space-y-1.5">
                <img
                  src="/weds/story-royal-aangan/peacock-chandelier.webp"
                  alt=""
                  className="mx-auto w-9 h-9 object-contain -mb-2"
                />
                {effectiveCrest && (
                  <p className="text-[8px] font-semibold uppercase tracking-[0.18em]" style={{ color: 'var(--wed-primary)' }}>
                    {effectiveCrest}
                  </p>
                )}
                <p className="weds-editorial-heading text-lg font-semibold leading-tight">
                  {partner1} <span className="italic font-normal" style={{ color: 'var(--wed-accent)' }}>and</span> {partner2}
                </p>
                <p className="text-[9px] weds-tabular font-semibold uppercase tracking-[0.14em]" style={{ color: 'var(--wed-muted-ink)' }}>
                  {dateRangeLabel} · {venueCity}
                </p>
                <div className="mx-auto w-full rounded-t-[84px] rounded-b-[14px] overflow-hidden border aspect-[4/3] mt-1.5" style={{ borderColor: 'color-mix(in srgb, var(--wed-accent) 45%, transparent)' }}>
                  <img
                    src={backdropArtworkUrl || '/weds/story-royal-aangan/aangan-courtyard.webp'}
                    alt="Story Courtyard Preview"
                    className="w-full h-full object-cover"
                  />
                </div>
                <p className="text-[8.5px] uppercase tracking-[0.16em] pt-0.5" style={{ color: 'var(--wed-muted-ink)' }}>
                  Scroll Story · Wax Seal · 5 Palettes
                </p>
              </div>
            </div>
          ) : inviteCardMode === 'full_custom_designer' && backdropArtworkUrl && phase === 'pre_wedding' ? (
            <div
              className="rounded-[22px] overflow-hidden border shadow-sm"
              style={{
                backgroundColor: 'var(--wed-surface)',
                borderColor: 'color-mix(in srgb, var(--wed-accent) 45%, transparent)',
              }}
            >
              <img
                src={backdropArtworkUrl}
                alt={`${partner1} & ${partner2} designer invitation`}
                className="w-full max-h-[240px] object-cover block"
              />
              <div className="p-3 space-y-1">
                <p className="weds-editorial-heading text-base font-semibold leading-tight">
                  {partner1} &amp; {partner2}
                </p>
                <p className="text-[10px] weds-tabular" style={{ color: 'var(--wed-muted-ink)' }}>
                  {venueCity} · {dateRangeLabel}
                </p>
              </div>
            </div>
          ) : (
          <div
            className="rounded-[22px] p-3.5 border shadow-sm space-y-2 relative overflow-hidden"
            style={{
              backgroundColor: 'var(--wed-surface)',
              borderColor: 'color-mix(in srgb, var(--wed-accent) 45%, transparent)',
            }}
          >
            {backdropArtworkUrl && phase === 'pre_wedding' && (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 opacity-[0.14]"
                style={{
                  backgroundImage: `url(${backdropArtworkUrl})`,
                  backgroundSize: 'cover',
                  backgroundPosition: 'center',
                }}
              />
            )}
            {archFrameArtworkUrl && phase === 'pre_wedding' && (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 opacity-[0.26]"
                style={{
                  backgroundImage: `url(${archFrameArtworkUrl})`,
                  backgroundSize: 'contain',
                  backgroundPosition: 'top center',
                  backgroundRepeat: 'no-repeat',
                }}
              />
            )}
            <div className="relative z-10 space-y-2">
            {effectiveCrest && (
              <p
                className="text-[9.5px] font-semibold uppercase tracking-[0.18em]"
                style={{ color: 'var(--wed-primary)' }}
              >
                {effectiveCrest}
              </p>
            )}

            <p className="text-[11px]" style={{ color: 'var(--wed-muted-ink)' }}>
              {greetingLine || 'Warmest greetings, Dear Family!'}
            </p>

            <div className="scale-75 -my-2">
              <CoupleMonogramCrest
                partner1={partner1}
                partner2={partner2}
                variant={monogramVariant}
                customCrestUrl={customCrestUrl}
              />
            </div>

            <div className="py-0.5">
              <p className="weds-editorial-heading text-[22px] font-semibold leading-tight">
                {partner1}
              </p>
              <p className="weds-editorial-heading italic text-sm" style={{ color: 'var(--wed-accent)' }}>
                &amp;
              </p>
              <p className="weds-editorial-heading text-[22px] font-semibold leading-tight">
                {partner2}
              </p>
            </div>

            <DestinationHorizonAccent venueCity={venueCity} venueSetting={venueSetting} compact />

            <div
              className="rounded-xl px-3 py-1 text-[10.5px] font-semibold weds-tabular inline-block"
              style={{
                backgroundColor: 'var(--wed-bg)',
                color: 'var(--wed-primary)',
              }}
            >
              {dateRangeLabel}
            </div>
            </div>
          </div>
          )}

          <div
            className="rounded-2xl p-2.5 text-left border space-y-1"
            style={{
              backgroundColor: 'var(--wed-surface)',
              borderColor: 'color-mix(in srgb, var(--wed-accent) 30%, transparent)',
            }}
          >
            <div className="flex items-center justify-between text-[9.5px] font-semibold">
              <span style={{ color: 'var(--wed-primary)' }}>LIVE SCHEDULE PREVIEW</span>
              <span className="weds-tabular" style={{ color: 'var(--wed-accent)' }}>
                {entry.name}
              </span>
            </div>
            <p className="text-[11.5px] font-semibold leading-snug">
              {phase === 'haldi'
                ? 'Pithi & Marigold Brunch'
                : phase === 'sangeet'
                ? 'Sangeet & Cocktails Gala'
                : phase === 'pheras'
                ? 'Sacred Ceremony & Vows'
                : 'Welcome & Hospitality Check-In'}
            </p>
            <p className="text-[10.5px] leading-snug" style={{ color: 'var(--wed-muted-ink)' }}>
              {venueCity} · Dress code &amp; live timings shift automatically per ceremony.
            </p>
          </div>

          {coupleStoryPreview?.enabled && (
            <div
              className="rounded-2xl p-2.5 text-left border space-y-0.5"
              style={{
                backgroundColor: 'var(--wed-surface)',
                borderColor: 'color-mix(in srgb, var(--wed-accent) 30%, transparent)',
              }}
            >
              <div className="text-[9.5px] font-semibold uppercase tracking-wider" style={{ color: 'var(--wed-accent)' }}>
                OUR STORY &amp; FAMILY
              </div>
              <p className="text-[11px] font-semibold truncate">
                {coupleStoryPreview.headline?.trim() || `${partner1} & ${partner2}`}
              </p>
              <p className="text-[10px]" style={{ color: 'var(--wed-muted-ink)' }}>
                {coupleStoryPreview.milestoneCount || 0} milestones · {coupleStoryPreview.peopleCount || 0} family portraits
              </p>
            </div>
          )}
        </div>

        <div
          className="mt-3 rounded-full py-2 px-4 text-xs font-semibold"
          style={{
            backgroundColor: 'var(--wed-primary)',
            color: 'var(--wed-primary-ink)',
          }}
        >
          Enter Celebration
        </div>
      </div>
  );

  if (embedded) {
    return (
      <div
        style={{
          ...vars,
          backgroundColor: 'var(--wed-bg)',
          color: 'var(--wed-ink)',
        }}
        className="flex-1 min-h-0 flex flex-col text-center overflow-hidden"
      >
        {innerContent}
      </div>
    );
  }

  return (
    <IPhone18ProFrame
      screenStyle={{
        ...vars,
        backgroundColor: 'var(--wed-bg)',
        color: 'var(--wed-ink)',
      }}
      screenClassName="text-center"
    >
      {innerContent}
    </IPhone18ProFrame>
  );
}
