import type React from 'react';
import type { WeddingThemeTokens, WeddingVenueSetting } from '@/weds/lib/themeEngine';

export interface DesignerPaletteOverrides {
  background?: string;
  surface?: string;
  primary?: string;
  accent?: string;
  ink?: string;
  mutedInk?: string;
}

export interface PublicInviteCoverData {
  weddingId: string;
  slug: string;
  title: string;
  coupleNames: {
    partner1: string;
    partner2: string;
  };
  startDate: string;
  endDate: string;
  venueCity: string;
  venueTimezone?: string;
  venueSetting?: WeddingVenueSetting;
  sacredCrest?: string;
  tonePackKey?: string;
  status: string;
  publicCeremonyCount?: number;
  hasWeddingGuide?: boolean;
  allowMomentsViewerSharing?: boolean;
  isDemoPlannerPreview?: boolean;
  coverMedia?: {
    url?: string;
    mediaType?: 'image' | 'pdf' | 'video';
  } | null;
  baseThemeTokens: WeddingThemeTokens;
  themePresetKey?: string;
  inviteCardMode?: 'layered_theme' | 'full_custom_designer';
  customCrestUrl?: string;
  customCoverBannerUrl?: string;
  backdropWebpUrl?: string;
  archFrameWebpUrl?: string;
  crestWebpUrl?: string;
  customPaletteOverrides?: DesignerPaletteOverrides | null;
  defaultLocale: string;
  enabledLocales: string[];
  coupleStory?: {
    enabled: boolean;
    headline?: string;
    milestones?: any[];
    keyPeople?: any[];
  } | null;
  toneCopy: {
    default: {
      blessingHeader: string;
      greeting: string;
      welcomeLine: string;
      rsvpPrompt: string;
    };
    locales?: Record<
      string,
      Partial<{
        blessingHeader: string;
        greeting: string;
        welcomeLine: string;
        rsvpPrompt: string;
      }>
    >;
  };
}

export interface WeddingCoverThemeProps {
  cover: PublicInviteCoverData;
  resolvedGreeting: string;
  resolvedBlessing: string;
  resolvedWelcome: string;
  dateRangeLabel: string;
  daysToGo: number | null;
  topBarSlot?: React.ReactNode;
  personalizedSlot?: React.ReactNode;
  footerActionSlot?: React.ReactNode;
}
