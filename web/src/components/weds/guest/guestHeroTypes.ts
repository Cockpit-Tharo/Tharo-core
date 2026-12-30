import type { PublicInviteCoverData } from '../themes/types';
import type { FrontendRsvpFieldPolicy } from '@/weds/lib/rsvpFieldPolicy';

export type InviteHeroMode = 'video' | 'image_carousel' | 'web_theme';

export interface InviteHeroVideoPayload {
  url: string;
  posterUrl?: string;
  thumbnailUrl?: string;
  hasAudio?: boolean;
  aspectRatio?: '9:16' | '4:5' | '16:9';
  fileSizeBytes?: number;
  durationSec?: number;
}

export interface InviteHeroSlidePayload {
  id: string;
  url: string;
  thumbnailUrl?: string;
  altText?: string;
  scope?: 'all' | 'cover' | 'ceremony' | 'closing';
  ceremonyId?: string;
  order?: number;
}

export interface ResolvedInviteHeroPayload {
  heroMode: InviteHeroMode;
  source?: string;
  overrideId?: string;
  video?: InviteHeroVideoPayload | null;
  slides?: InviteHeroSlidePayload[];
  expiresInSeconds: number;
}

export interface PublicInviteCoverWithPhase6 extends PublicInviteCoverData {
  lifecycleStatus?: 'active' | 'completed';
  completedAt?: string | null;
  officialAlbumUrl?: string | null;
  officialAlbumLabel?: string | null;
  hero?: ResolvedInviteHeroPayload | null;
}

export type ResolvedRsvpFieldPolicyPayload = FrontendRsvpFieldPolicy;
