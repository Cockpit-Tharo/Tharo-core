import type React from 'react';
import type { CeremonyPhaseKey, WeddingThemeTokens } from '@/weds/lib/themeEngine';
import type { WeddingCoverThemeProps } from './types';

export interface WeddingThemeFrameProps {
  children: React.ReactNode;
  className?: string;
  /** Optional subtle surface texture mode */
  texture?: 'cotton' | 'silk' | 'velvet';
  /** Optional inner arch or editorial styling hint */
  roundedClassName?: string;
}

export interface CeremonyCardSkinProps {
  title: string;
  phaseKey?: string;
  dayLabel: string;
  timeRangeLabel: string;
  venueLabel: string;
  dressCode: string;
  programNotes?: string;
  delayMinutes?: number;
  isSolemnRitual?: boolean;
  usingBackupVenue?: boolean;
  backupBadgeLabel?: string;
  mapHref?: string;
  primarySwatchColor?: string;
  venueTitleLabel: string;
  dressCodeTitleLabel: string;
  mapsCtaLabel?: string;
}

/**
 * Typed Wedding Theme Plugin Contract.
 * Every built-in theme and creative-team custom theme implements this exact interface
 * and is registered in `THEME_REGISTRY` via dynamic `import()` (0 KB downloaded for unused themes).
 */
export interface WeddingThemePlugin {
  /** Stable unique preset key matching `ThemePreset.presetKey` in MongoDB */
  key: string;
  /** Human-friendly display name for Planner & Host galleries */
  label: string;
  /** Cultural / religious / editorial classification tag */
  religionTag: string;
  /** Default sacred blessing / invocation header */
  defaultCrest: string;
  /** Default base palette tokens */
  tokens: WeddingThemeTokens;
  /** Optional full 7-phase ceremony palette map */
  ceremonySkins?: Record<CeremonyPhaseKey, WeddingThemeTokens>;
  /** Tactile stationery frame with paper/silk texture & inset metallic borders */
  ThemeFrame: React.ComponentType<WeddingThemeFrameProps>;
  /** Full architectural Public Invitation Cover layout */
  InviteCoverSkin: React.ComponentType<WeddingCoverThemeProps>;
  /** Theme-styled Ceremony Timeline Card with attire swatches & ritual badge */
  CeremonyCardSkin: React.ComponentType<CeremonyCardSkinProps>;
}
