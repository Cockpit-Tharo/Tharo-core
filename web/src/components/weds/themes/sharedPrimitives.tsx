'use client';

import React, { useState } from 'react';
import { MapPin, Sparkles } from 'lucide-react';
import type { WeddingThemeTokens } from '@/weds/lib/themeEngine';
import type { CeremonyCardSkinProps, WeddingThemeFrameProps } from './contract';
import type { DesignerPaletteOverrides } from './types';

export type CornerFlourishVariant =
  | 'jharokha'
  | 'temple'
  | 'alpana'
  | 'lotus'
  | 'dome'
  | 'jaali'
  | 'botanical'
  | 'editorial'
  | 'artdeco';

export type MonogramVariant =
  | 'lotus'
  | 'wreath'
  | 'medallion'
  | 'temple'
  | 'jaali'
  | 'minimal'
  | 'artdeco';

export function mergeDesignerTokens(
  base: WeddingThemeTokens,
  overrides?: DesignerPaletteOverrides | null
): WeddingThemeTokens {
  if (!overrides) return base;
  return {
    ...base,
    background: overrides.background || base.background,
    surface: overrides.surface || base.surface,
    primary: overrides.primary || base.primary,
    accent: overrides.accent || base.accent,
    ink: overrides.ink || base.ink,
    mutedInk: overrides.mutedInk || base.mutedInk,
  };
}

/**
 * Tactile Stationery Frame:
 * - Lightweight (< 1 KB) inline SVG cotton-paper / silk-grain texture overlay
 * - Double hairline antique-gold / metallic inset border (`1px` outer + `4px` inset)
 * - Four ornamental SVG corner flourishes tailored to each Indian wedding tradition
 */
export function TactilePaperFrame({
  children,
  className = '',
  texture = 'cotton',
  roundedClassName = 'rounded-[28px]',
  cornerVariant = 'jharokha',
}: WeddingThemeFrameProps & { cornerVariant?: CornerFlourishVariant }) {
  const innerRadius = roundedClassName.includes('rounded-none')
    ? 'rounded-none'
    : roundedClassName.includes('rounded-t-[160px]')
    ? 'rounded-t-[152px] rounded-b-[22px]'
    : 'rounded-[22px]';

  const weaveOpacity = texture === 'velvet' ? 0.055 : texture === 'silk' ? 0.035 : 0.045;
  const weaveStep = texture === 'silk' ? '6px' : texture === 'velvet' ? '4px' : '5px';

  const CornerOrnament = ({ posClass }: { posClass: string }) => (
    <svg
      aria-hidden="true"
      viewBox="0 0 28 28"
      className={`pointer-events-none absolute w-6 h-6 text-[color:var(--wed-accent)]/75 ${posClass}`}
      fill="none"
    >
      {cornerVariant === 'artdeco' ? (
        <>
          <path d="M2 26 V2 H26" stroke="currentColor" strokeWidth="1.25" />
          <path d="M7 22 V7 H22" stroke="currentColor" strokeWidth="0.9" opacity="0.7" />
          <rect x="11" y="11" width="4" height="4" transform="rotate(45 13 13)" fill="currentColor" />
        </>
      ) : cornerVariant === 'editorial' ? (
        <path d="M3 18 V3 H18" stroke="currentColor" strokeWidth="0.9" opacity="0.75" />
      ) : cornerVariant === 'botanical' ? (
        <>
          <path d="M3 25 C4 13, 13 4, 25 3" stroke="currentColor" strokeWidth="1.1" />
          <path d="M7 15 C11 11, 14 11, 16 7" stroke="currentColor" strokeWidth="1" opacity="0.7" />
          <circle cx="9" cy="9" r="1.6" fill="currentColor" />
        </>
      ) : cornerVariant === 'jaali' || cornerVariant === 'temple' ? (
        <>
          <path d="M2 24 V6 L6 2 H24" stroke="currentColor" strokeWidth="1.15" />
          <path d="M8 18 V8 H18" stroke="currentColor" strokeWidth="0.85" opacity="0.65" />
          <circle cx="6" cy="6" r="1.7" fill="currentColor" />
        </>
      ) : (
        <>
          <path d="M2 24 C3 14, 14 3, 24 2" stroke="currentColor" strokeWidth="1.15" />
          <path d="M6 22 C7 14, 14 7, 22 6" stroke="currentColor" strokeWidth="0.85" opacity="0.65" />
          <circle cx="8" cy="8" r="1.8" fill="currentColor" />
        </>
      )}
    </svg>
  );

  return (
    <article
      className={`relative overflow-hidden ${roundedClassName} bg-[color:var(--wed-surface)] border border-[color:var(--wed-accent)]/55 shadow-xl p-[4px] ${className}`}
    >
      {/* GPU-Safe CSS Cotton / Silk Micro-Weave Stationery Texture (Zero feTurbulence jank) */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          opacity: weaveOpacity,
          backgroundImage: `repeating-linear-gradient(0deg, transparent, transparent ${weaveStep}, var(--wed-ink) ${weaveStep}, var(--wed-ink) calc(${weaveStep} + 1px)), repeating-linear-gradient(90deg, transparent, transparent ${weaveStep}, var(--wed-accent) ${weaveStep}, var(--wed-accent) calc(${weaveStep} + 1px))`,
        }}
      />

      {/* 4px Inset Double-Hairline Metallic Stationery Frame */}
      <div
        className={`relative z-10 ${innerRadius} border border-[color:var(--wed-accent)]/40 px-5 py-7 sm:px-10 sm:py-11 text-center`}
      >
        <CornerOrnament posClass="top-2 left-2" />
        <CornerOrnament posClass="top-2 right-2 -scale-x-100" />
        <CornerOrnament posClass="bottom-2 left-2 -scale-y-100" />
        <CornerOrnament posClass="bottom-2 right-2 -scale-x-100 -scale-y-100" />
        {children}
      </div>
    </article>
  );
}

/**
 * Auto-Generated Couple Initials Monogram Crest (e.g. `A & K`) inside a theme-matched
 * lotus / wreath / medallion SVG, automatically honoring `customCrestUrl` with fallback.
 */
export function CoupleMonogramCrest({
  partner1,
  partner2,
  variant = 'lotus',
  customCrestUrl,
}: {
  partner1: string;
  partner2: string;
  variant?: MonogramVariant;
  customCrestUrl?: string;
}) {
  const [imgFailed, setImgFailed] = useState(false);
  const i1 = (partner1 || 'A').trim().charAt(0).toUpperCase();
  const i2 = (partner2 || 'K').trim().charAt(0).toUpperCase();

  if (customCrestUrl && !imgFailed) {
    return (
      <div className="mx-auto my-3 flex items-center justify-center">
        <img
          src={customCrestUrl}
          alt={`${partner1} & ${partner2} monogram crest`}
          onError={() => setImgFailed(true)}
          className="h-16 w-auto max-w-[160px] object-contain"
        />
      </div>
    );
  }

  return (
    <div className="mx-auto my-3 relative w-20 h-20 flex items-center justify-center text-[color:var(--wed-accent)]">
      <svg aria-hidden="true" viewBox="0 0 88 88" className="absolute inset-0 w-full h-full" fill="none">
        {variant === 'artdeco' ? (
          <>
            <polygon points="44,4 82,44 44,84 6,44" stroke="currentColor" strokeWidth="1.2" />
            <polygon points="44,12 74,44 44,76 14,44" stroke="currentColor" strokeWidth="0.8" opacity="0.65" />
          </>
        ) : variant === 'minimal' ? (
          <>
            <circle cx="44" cy="44" r="36" stroke="currentColor" strokeWidth="0.9" />
            <circle cx="44" cy="44" r="31" stroke="currentColor" strokeWidth="0.6" opacity="0.55" />
          </>
        ) : variant === 'jaali' ? (
          <>
            <rect x="16" y="16" width="56" height="56" stroke="currentColor" strokeWidth="1.1" />
            <rect
              x="16"
              y="16"
              width="56"
              height="56"
              transform="rotate(45 44 44)"
              stroke="currentColor"
              strokeWidth="1.1"
              opacity="0.8"
            />
          </>
        ) : variant === 'wreath' ? (
          <>
            <circle cx="44" cy="44" r="34" stroke="currentColor" strokeWidth="1" strokeDasharray="4 3" />
            <path d="M16 58 C12 42, 18 24, 34 14 M72 58 C76 42, 70 24, 54 14" stroke="var(--wed-primary)" strokeWidth="1.15" strokeLinecap="round" />
          </>
        ) : (
          <>
            <circle cx="44" cy="44" r="34" stroke="currentColor" strokeWidth="1.15" />
            <circle cx="44" cy="44" r="29" stroke="currentColor" strokeWidth="0.7" strokeDasharray="2.5 2.5" opacity="0.75" />
            <path
              d="M44 4 L47 11 L44 14 L41 11 Z M44 84 L47 77 L44 74 L41 77 Z M4 44 L11 47 L14 44 L11 41 Z M84 44 L77 47 L74 44 L77 41 Z"
              fill="currentColor"
              opacity="0.85"
            />
          </>
        )}
      </svg>
      <span className="relative z-10 weds-editorial-heading text-lg font-semibold tracking-wider text-[color:var(--wed-primary)]">
        {i1}
        <span className="mx-0.5 text-xs italic text-[color:var(--wed-accent)]">&amp;</span>
        {i2}
      </span>
    </div>
  );
}

/**
 * Renders Designer Override `customCoverBannerUrl` (priority) or published `coverMedia.url`
 * inside an archival framed mount, gracefully hiding if broken.
 */
export function DesignerBannerMedia({
  customCoverBannerUrl,
  coverMediaUrl,
  coverMediaType,
  title,
}: {
  customCoverBannerUrl?: string;
  coverMediaUrl?: string;
  coverMediaType?: 'image' | 'pdf' | 'video';
  title: string;
}) {
  const [failed, setFailed] = useState(false);
  const src = customCoverBannerUrl || (coverMediaType === 'image' ? coverMediaUrl : undefined);
  if (!src || failed) return null;

  return (
    <div className="my-5 overflow-hidden rounded-2xl border border-[color:var(--wed-accent)]/45 bg-[color:var(--wed-bg)] p-1 shadow-xs">
      <img
        src={src}
        alt={title}
        onError={() => setFailed(true)}
        className="w-full max-h-72 object-cover rounded-xl"
      />
    </div>
  );
}

export interface AttireColorSwatch {
  name: string;
  hex: string;
}

const KEYWORD_SWATCH_MAP: Array<{ match: RegExp; swatch: AttireColorSwatch }> = [
  { match: /marigold|haldi|yellow|mustard|turmeric|citrus|saffron/i, swatch: { name: 'Marigold', hex: '#EAB308' } },
  { match: /emerald|green|mehendi|henna|phulkari/i, swatch: { name: 'Emerald', hex: '#0F766E' } },
  { match: /sage|botanical|olive|eucalyptus|mint/i, swatch: { name: 'Sage', hex: '#6B8E78' } },
  { match: /crimson|red|sindoor|maroon|benarasi|panetar|paithani/i, swatch: { name: 'Sindoor', hex: '#9F1239' } },
  { match: /gold|zari|champagne|kasavu|brass|gota/i, swatch: { name: 'Champagne Gold', hex: '#C6973F' } },
  { match: /ivory|white|cream|alabaster|pearl|linen/i, swatch: { name: 'Ivory', hex: '#F4EFE6' } },
  { match: /blush|pink|rose|pastel|floral|bandhani/i, swatch: { name: 'Rose Blush', hex: '#E18AA2' } },
  { match: /midnight|black|obsidian|glam|cocktail|evening|velvet|western/i, swatch: { name: 'Midnight', hex: '#1E293B' } },
  { match: /sapphire|royal|navy|blue/i, swatch: { name: 'Royal Sapphire', hex: '#1E3A8A' } },
];

const PHASE_FALLBACK_SWATCHES: Record<string, AttireColorSwatch[]> = {
  haldi: [
    { name: 'Marigold', hex: '#F59E0B' },
    { name: 'Ivory', hex: '#FAF6EE' },
    { name: 'Saffron', hex: '#D97706' },
  ],
  mehendi: [
    { name: 'Emerald', hex: '#15803D' },
    { name: 'Sage', hex: '#7C9A82' },
    { name: 'Gota Gold', hex: '#C6973F' },
  ],
  sangeet: [
    { name: 'Midnight', hex: '#172554' },
    { name: 'Champagne', hex: '#D4AF37' },
    { name: 'Plum', hex: '#701A75' },
  ],
  pheras: [
    { name: 'Sindoor', hex: '#9F1239' },
    { name: 'Antique Gold', hex: '#B8860B' },
    { name: 'Ivory Silk', hex: '#F7F1E5' },
  ],
  reception: [
    { name: 'Obsidian', hex: '#18181B' },
    { name: 'Champagne Gold', hex: '#D4AF37' },
    { name: 'Pearl', hex: '#F4F4F5' },
  ],
};

export function resolveAttireSwatches(dressCode?: string, phaseKey?: string): AttireColorSwatch[] {
  const found: AttireColorSwatch[] = [];
  const text = String(dressCode || '');
  for (const rule of KEYWORD_SWATCH_MAP) {
    if (rule.match.test(text) && !found.some((s) => s.name === rule.swatch.name)) {
      found.push(rule.swatch);
    }
    if (found.length >= 4) break;
  }
  if (found.length >= 2) return found;

  const fallback =
    (phaseKey && PHASE_FALLBACK_SWATCHES[phaseKey.toLowerCase()]) || [
      { name: 'Antique Gold', hex: '#C6973F' },
      { name: 'Ivory', hex: '#F5F0E6' },
      { name: 'Heritage Wine', hex: '#881337' },
    ];
  for (const sw of fallback) {
    if (!found.some((f) => f.name === sw.name) && found.length < 3) {
      found.push(sw);
    }
  }
  return found;
}

/**
 * Ceremony Attire Palette Swatches: displays crisp color swatch circles + labels
 * alongside each ceremony's dress code on `/<slug>/timetable`.
 */
export function CeremonyAttireSwatches({
  dressCode,
  phaseKey,
}: {
  dressCode?: string;
  phaseKey?: string;
}) {
  const swatches = resolveAttireSwatches(dressCode, phaseKey);
  return (
    <div className="flex flex-wrap items-center gap-2 pt-1">
      {swatches.map((sw) => (
        <span
          key={sw.name}
          className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-medium bg-[color:var(--wed-bg)]/90 border border-[color:var(--wed-accent)]/30 text-[color:var(--wed-ink)]"
        >
          <span
            aria-hidden="true"
            className="w-3 h-3 rounded-full border border-black/20 shrink-0 shadow-xs"
            style={{ backgroundColor: sw.hex }}
          />
          <span>{sw.name}</span>
        </span>
      ))}
    </div>
  );
}

/**
 * Shared Stationery Ceremony Card used by Theme Plugins' `CeremonyCardSkin`
 */
export function BaseLuxuryCeremonyCard({
  title,
  phaseKey,
  dayLabel,
  timeRangeLabel,
  venueLabel,
  dressCode,
  programNotes,
  delayMinutes,
  isSolemnRitual,
  usingBackupVenue,
  backupBadgeLabel,
  mapHref,
  primarySwatchColor,
  venueTitleLabel,
  dressCodeTitleLabel,
  mapsCtaLabel = 'Maps',
  accentBorderStyle = 'border-[color:var(--wed-accent)]/40',
}: CeremonyCardSkinProps & { accentBorderStyle?: string }) {
  return (
    <article
      className={`weds-ornamental-card rounded-2xl border ${accentBorderStyle} p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4`}
    >
      <div className="space-y-1.5">
        <div className="flex flex-wrap items-center gap-2">
          <span
            className="w-3 h-3 rounded-full shrink-0 border border-black/15"
            style={{ backgroundColor: primarySwatchColor || 'var(--wed-primary)' }}
          />
          <h3 className="weds-editorial-heading text-lg font-semibold leading-snug">{title}</h3>
          {isSolemnRitual && (
            <span className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold bg-[color:var(--wed-primary)]/12 text-[color:var(--wed-primary)]">
              <Sparkles className="w-2.5 h-2.5" />
              Sacred Ritual
            </span>
          )}
          {delayMinutes && delayMinutes > 0 ? (
            <span className="rounded-full px-2 py-0.5 text-[11px] font-semibold bg-amber-500/15 text-amber-800 weds-tabular">
              +{delayMinutes}m
            </span>
          ) : null}
          {usingBackupVenue && (
            <span className="rounded-full px-2 py-0.5 text-[10px] font-semibold bg-amber-500/15 text-amber-800">
              {backupBadgeLabel || 'Updated Venue'}
            </span>
          )}
        </div>

        <p className="text-xs sm:text-sm text-[color:var(--wed-muted-ink)] weds-tabular">
          {dayLabel} · {timeRangeLabel}
        </p>

        <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-[color:var(--wed-ink)]/85">
          <span>
            <strong>{venueTitleLabel}:</strong> {venueLabel}
          </span>
          <span>
            <strong>{dressCodeTitleLabel}:</strong> {dressCode}
          </span>
        </div>

        <CeremonyAttireSwatches dressCode={dressCode} phaseKey={phaseKey} />

        {programNotes && (
          <p className="text-xs text-[color:var(--wed-muted-ink)] pt-1 leading-relaxed">
            {programNotes}
          </p>
        )}
      </div>

      {mapHref && (
        <a
          href={mapHref}
          target="_blank"
          rel="noreferrer"
          className="shrink-0 inline-flex items-center justify-center gap-1.5 min-h-[40px] px-4 rounded-full border border-[color:var(--wed-accent)]/40 bg-[color:var(--wed-bg)] text-xs font-semibold text-[color:var(--wed-primary)]"
        >
          <MapPin className="w-3.5 h-3.5" />
          <span>{mapsCtaLabel}</span>
        </a>
      )}
    </article>
  );
}
