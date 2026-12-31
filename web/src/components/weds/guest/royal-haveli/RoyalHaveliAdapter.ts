'use client';

import type { PublicInviteCoverData } from '../../themes/types';
import { weddingApiFetch, WeddingApiError } from '@/weds/lib/apiClient';
import { buildWeddingHref } from '@/weds/lib/routing';
import {
  resolveFrontendRsvpFieldPolicy,
  type FrontendRsvpFieldPolicy,
} from '@/weds/lib/rsvpFieldPolicy';
import { ROYAL_HAVELI_ASSETS } from './assets';
import { getWeddingParentsLine } from '../../shared/consumerHelpers';
import {
  EXTRA_CUSTOM_GALLERY_CHAPTERS,
  GALLERY_SLOT_PRESETS,
  type CustomGallerySlotConfig,
  type GallerySlotKey,
} from './royalHaveliCopy';

export type RoyalHaveliChapterKey = 'haldi' | 'sangeet' | 'wedding';
export type PlainCeremonyVibe = 'mehndi' | 'myra' | 'reception' | 'default';
export type RsvpStatusValue = 'attending' | 'maybe' | 'declined' | 'pending';

export interface DressColorSwatch {
  label: string;
  hex: string;
}

export interface RoyalHaveliRsvpQuestion {
  key: string;
  label: string;
  type: 'boolean' | 'text' | 'single_choice' | 'multi_choice';
  options?: string[];
  required?: boolean;
  enabled: boolean;
  pageGroup: 'attendance' | 'dietary' | 'travel_stay';
  sortOrder: number;
  ceremonyIds?: string[];
  helperText?: string;
}

export interface RoyalHaveliRsvpConfig {
  rsvpDeadline?: string | null;
  dietaryOptions: Array<{ key: string; label: string; enabled: boolean }>;
  beverageConfig?: {
    enabled: boolean;
    label?: string;
    options?: Array<{ key: string; label: string; enabled: boolean }>;
  };
  questions: RoyalHaveliRsvpQuestion[];
  songRequestEnabled?: boolean;
  wheelchairToggleEnabled?: boolean;
  cribToggleEnabled?: boolean;
  giftPolicy?: 'none' | 'blessings_only' | 'no_boxed_gifts' | 'custom';
  giftPolicyNote?: string;
  allowPlusOneRequests?: boolean;
  allowMaybeRsvp?: boolean;
  allowDanceOptIn?: boolean;
  mealTags?: string[];
}

export interface RoyalHaveliEtiquetteModel {
  invocationLines: string[];
  showGaneshaEmblem: boolean;
  regionalGreeting?: string;
  destinationTagline?: string;
  storyEyebrow?: string;
  storyParagraph?: string;
  shehnaiPreludeTag?: string;
  shehnaiPreludeBody?: string;
  familyLineage?: {
    enabled: boolean;
    brideRelationLine?: string;
    brideGrandparents?: string[];
    brideSiblings?: string;
    groomRelationLine?: string;
    groomGrandparents?: string[];
    groomSiblings?: string;
    multiCitySchedule?: Array<{ dates: string; cityVenue: string }>;
  };
  sideContacts: Array<{
    side: 'bride' | 'groom';
    name: string;
    role?: string;
    phone: string;
  }>;
  closingHierarchy?: {
    invitees?: string[];
    bestWishes?: string[];
    withLove?: string[];
    closingMessage?: string;
  };
  showCountdown: boolean;
  showTrivia: boolean;
}

export interface RoyalHaveliGameModel {
  _id: string;
  type: string;
  title: string;
  description?: string;
  isPaused?: boolean;
  myScore?: number;
  questions: Array<{
    questionId: string;
    prompt: string;
    options: string[];
    selectedOptionIndex?: number;
  }>;
}

export interface RoyalHaveliCeremonyItem {
  id: string;
  title: string;
  phaseKey: string;
  chapterKey: RoyalHaveliChapterKey | 'extra';
  startTime: string;
  endTime: string;
  dateLabel: string;
  timeLabel: string;
  venueName: string;
  fullAddress?: string;
  venueMapUrl: string;
  dressCode: string;
  dressSwatches: DressColorSwatch[];
  programNotes: string;
  poeticSubtitle?: string;
  subRituals?: Array<{ label: string; time: string }>;
  hostContact?: { name: string; phone: string };
  mediaUrls?: string[];
  layoutStyle?: 'arch' | 'silk_scroll';
  mealTimings: string;
  isPrivate: boolean;
  skipRsvp: boolean;
  householdStatus: RsvpStatusValue;
  attendingCount: number;
  declinedCount: number;
}

export type RoyalHaveliTimelineChapter =
  | {
      kind: 'ceremony';
      id: string;
      renderKind: 'video_haldi' | 'video_sangeet' | 'video_mandap' | 'plain_heritage';
      vibe: PlainCeremonyVibe;
      chapterTag: string;
      ceremony: RoyalHaveliCeremonyItem;
      subEvents: RoyalHaveliCeremonyItem[];
      isPreviewTemplate: boolean;
      skipStageA?: boolean;
      photoSlots: Array<{ mediaIdx: number; src: string; caption: string; fallbackSrc: string }>;
    }
  | {
      kind: 'prelude';
      id: string;
      label: string;
    }
  | {
      kind: 'convergence';
      id: string;
      label: string;
    }
  | {
      kind: 'gallery';
      id: string;
      slotKey: string;
      tag: string;
      title: string;
      subtitle: string;
      frames: Array<{ mediaIdx: number; src: string; fallbackSrc: string; caption: string }>;
    };

export interface RoyalHaveliGuestMember {
  memberId: string;
  fullName: string;
  salutation?: string;
  dietaryTags: string[];
  accessibilityTags: string[];
  beverageChoice?: string;
  rsvpAnswers: Record<string, string | boolean | string[]>;
  travelLegs: Array<{
    direction: 'arrival' | 'departure';
    mode: 'flight' | 'train' | 'bus' | 'road';
    carrierCode?: string;
    arrivalTime?: string;
    departureTime?: string;
    originCity?: string;
    terminalOrStation?: string;
  }>;
  invitedCeremonyIds: string[];
  ceremonyRsvps: Record<string, RsvpStatusValue>;
}

export interface RoyalHaveliMediaItem {
  id: string;
  url: string;
  fallbackUrl?: string;
  mediaType: 'image' | 'reel';
  caption?: string;
  ceremonyTitle?: string;
}

export interface RoyalHaveliHospitalityInfo {
  rooms: Array<{
    hotelName: string;
    wing?: string;
    roomNumber: string;
    roomType?: string;
  }>;
  pickups: Array<{
    batchLabel: string;
    vehicleLabel?: string;
    driverName?: string;
    driverPhoneE164?: string;
    pickupGate?: string;
    windowStart?: string;
  }>;
  contacts: Array<{
    role: string;
    name?: string;
    phoneE164: string;
  }>;
}

export interface RawMemberRecord {
  _id?: string;
  memberId?: string;
  fullName?: string;
  salutation?: string;
  dietaryTags?: string[];
  accessibilityTags?: string[];
  beverageChoice?: string;
  rsvpAnswers?: Record<string, string | boolean | string[]>;
  travelLegs?: Array<{
    direction?: 'arrival' | 'departure';
    mode?: 'flight' | 'train' | 'bus' | 'road';
    carrierCode?: string;
    arrivalTime?: string;
    departureTime?: string;
    originCity?: string;
    terminalOrStation?: string;
  }>;
  invitedCeremonyIds?: string[];
  ceremonyRsvps?: Array<{ ceremonyId?: string; status?: string }>;
}

export interface RawCeremonyRecord {
  _id?: string;
  id?: string;
  title?: string;
  localizedTitle?: Record<string, string>;
  phaseKey?: string;
  startTime?: string;
  endTime?: string;
  venueName?: string;
  fullAddress?: string;
  venueMapUrl?: string;
  usingBackupVenue?: boolean;
  backupVenueName?: string;
  backupVenueMapUrl?: string;
  dressCode?: string;
  localizedDressCode?: Record<string, string>;
  dressColorSwatches?: DressColorSwatch[];
  programNotes?: string;
  poeticSubtitle?: string;
  subRituals?: Array<{ label: string; time: string }>;
  hostContact?: { name: string; phone: string };
  mediaUrls?: string[];
  layoutStyle?: 'arch' | 'silk_scroll';
  mealTimings?: string;
  isPrivate?: boolean;
  rsvpOverrides?: { skipRsvp?: boolean };
}

export interface RawHouseholdRecord {
  id?: string;
  _id?: string;
  householdName?: string;
  salutation?: string;
  accessToken?: string;
  rsvpStatus?: string;
  rsvpSubmittedByName?: string;
  guestOrigin?: 'local' | 'outstation' | 'nri';
  needsRoom?: 'unknown' | 'yes' | 'own_stay' | 'not_needed';
  needsPickup?: 'unknown' | 'yes' | 'self_arranged' | 'not_needed';
  earlyArrivalRequested?: boolean;
  lateCheckoutRequested?: boolean;
  invitedSeatCap?: number;
  effectiveSeatCap?: number;
  __v?: number;
  version?: number;
  songRequest?: string;
  sangeetPerformanceOptIn?: boolean;
  sangeetPerformanceNote?: string;
  declineBlessingNote?: string;
  members?: RawMemberRecord[];
}

export interface PendingRsvpReceipt {
  householdName?: string;
  submittedByMemberName?: string;
  rsvpStatus: string;
  attendingMemberCount: number;
  attendingCeremonyTitles: string[];
  songRequest?: string;
  declineBlessingNote?: string;
}

export interface RawPendingMemberRecord {
  memberId: string;
  fullName: string;
  salutation?: string;
  ageGroup?: 'adult' | 'child' | 'elder';
  isPrimary?: boolean;
  invitedCeremonyIds?: string[];
}

export interface RawMediaRecord {
  _id?: string;
  id?: string;
  signedUrl?: string;
  url?: string;
  mediaType?: string;
  caption?: string;
  ceremonyTitle?: string;
}

export interface RoyalHaveliPortalPayload {
  accessMode?: 'public' | 'pending_open' | 'verified_session' | 'post_rsvp_auto_general';
  pendingRsvpAllowed?: boolean;
  isPostRsvpAutoGeneral?: boolean;
  isVerifiedSession?: boolean;
  recipientMember?: { memberId: string; fullName: string; salutation?: string } | null;
  pendingMembers?: RawPendingMemberRecord[];
  hasPrivateCeremoniesCount?: number;
  rsvpFieldPolicy?: FrontendRsvpFieldPolicy | null;
  wedding?: {
    venueTimezone?: string;
    venueName?: string;
    venueMapUrl?: string;
    audioUrl?: string;
    coupleNames?: { partner1?: string; partner2?: string };
    parentsNames?: {
      brideFather?: string;
      brideMother?: string;
      groomFather?: string;
      groomMother?: string;
      brideParents?: string;
      groomParents?: string;
    };
    helpdeskContacts?: Array<{ role: string; name?: string; phoneE164: string }>;
    hospitalityDirectory?: {
      plannerConciergePhone?: string;
      hotelDeskPhone?: string;
      transportDeskPhone?: string;
    };
    rsvpConfig?: Partial<RoyalHaveliRsvpConfig> & { mealOptions?: string[] };
    aiOcrEnabled?: boolean;
    customGalleries?: CustomGallerySlotConfig[];
    coupleStory?: PublicInviteCoverData['coupleStory'];
    royalHaveliMedia?: PublicInviteCoverData['royalHaveliMedia'];
    royalHaveliEtiquette?: RoyalHaveliEtiquetteModel | null;
  };
  household?: RawHouseholdRecord;
  ceremonyView?: {
    visibleCeremonies?: RawCeremonyRecord[];
  };
  unlockedDetails?: {
    invitedSeatCap?: number;
    effectiveSeatCap?: number;
    members?: RawMemberRecord[];
    btsFeed?: RawMediaRecord[];
    games?: RoyalHaveliGameModel[];
    publishedRooms?: RoyalHaveliHospitalityInfo['rooms'];
    pickupBatches?: RoyalHaveliHospitalityInfo['pickups'];
  };
}

export interface RoyalHaveliStoryModel {
  slug: string;
  host: string;
  weddingId: string;
  title: string;
  partner1: string;
  partner2: string;
  monogram: string;
  sacredCrest: string;
  greetingLine: string;
  welcomeLine: string;
  parentsText: string;
  venueCity: string;
  venueName: string;
  venueMapUrl: string;
  venueTimezone: string;
  audioUrl?: string;
  dateRangeLabel: string;
  startDate: string;
  endDate: string;
  publicCeremonyCount: number;

  accessToken?: string;
  accessMode: 'public' | 'pending_open' | 'verified_session' | 'post_rsvp_auto_general';
  pendingRsvpAllowed: boolean;
  isPostRsvpAutoGeneral: boolean;
  recipientMemberId?: string;
  recipientDisplayName?: string;
  recipientFirstName?: string;
  otherFamilyMemberNames: string[];
  hasPrivateCeremoniesHidden: boolean;
  rsvpSubmittedByName?: string;
  isVerified: boolean;
  isPersonalized: boolean;
  isPlannerPreview: boolean;
  householdId?: string;
  householdName: string;
  householdGreetingName: string;
  householdRsvpStatus: RsvpStatusValue;
  invitedSeatCap: number;
  effectiveSeatCap: number;
  householdVersion?: number;
  songRequest: string;
  sangeetPerformanceOptIn: boolean;
  sangeetPerformanceNote: string;
  declineBlessingNote: string;
  guestOrigin: 'local' | 'outstation' | 'nri';
  needsRoom: 'unknown' | 'yes' | 'own_stay' | 'not_needed';
  needsPickup: 'unknown' | 'yes' | 'self_arranged' | 'not_needed';
  earlyArrivalRequested: boolean;
  lateCheckoutRequested: boolean;
  mealTagOptions: string[];
  rsvpConfig: RoyalHaveliRsvpConfig;
  rsvpFieldPolicy: FrontendRsvpFieldPolicy;
  aiOcrEnabled: boolean;
  etiquette: RoyalHaveliEtiquetteModel;
  triviaGame: RoyalHaveliGameModel | null;

  hasAuthenticatedCeremonies: boolean;
  haldiChapter: RoyalHaveliCeremonyItem | null;
  haldiSubEvents: RoyalHaveliCeremonyItem[];
  sangeetChapter: RoyalHaveliCeremonyItem | null;
  sangeetSubEvents: RoyalHaveliCeremonyItem[];
  weddingChapter: RoyalHaveliCeremonyItem | null;
  weddingSubEvents: RoyalHaveliCeremonyItem[];
  extraCeremonies: RoyalHaveliCeremonyItem[];
  allVisibleCeremonies: RoyalHaveliCeremonyItem[];
  timelineChapters: RoyalHaveliTimelineChapter[];

  members: RoyalHaveliGuestMember[];
  momentsGallery: RoyalHaveliMediaItem[];
  storyFloatingPhotos: RoyalHaveliMediaItem[];
  sangeetStreetPhotos: RoyalHaveliMediaItem[];
  coupleHighlightImage: string;
  ourStoryParagraph: string;
  hospitality: RoyalHaveliHospitalityInfo;
  icsDownloadUrl: string | null;
  whatsappShareSummaryUrl: string;
}

const DEFAULT_SWATCHES: Record<RoyalHaveliChapterKey | 'extra', DressColorSwatch[]> = {
  haldi: [
    { label: 'Yellow', hex: '#FACC15' },
    { label: 'Orange', hex: '#F97316' },
    { label: 'Cream', hex: '#F6EFE2' },
  ],
  sangeet: [
    { label: 'Navy Blue', hex: '#1E3A8A' },
    { label: 'Gold', hex: '#D4AF37' },
    { label: 'Maroon', hex: '#7F1D1D' },
  ],
  wedding: [
    { label: 'Crimson', hex: '#BE123C' },
    { label: 'Gold', hex: '#D4AF37' },
    { label: 'Cream', hex: '#F6EFE2' },
  ],
  extra: [
    { label: 'Brown', hex: '#78350F' },
    { label: 'Cream', hex: '#F6EFE2' },
  ],
};

function classifyCeremonyRender(ceremony: RawCeremonyRecord): {
  chapterKey: RoyalHaveliChapterKey | 'extra';
  renderKind: 'video_haldi' | 'video_sangeet' | 'video_mandap' | 'plain_heritage';
  vibe: PlainCeremonyVibe;
  tag: string;
} {
  const phase = String(ceremony.phaseKey || '').toLowerCase();
  const title = String(ceremony.title || '').toLowerCase();

  // Pure Mehndi -> Dedicated Henna Emerald Plain Heritage Chapter
  if ((phase === 'mehendi' || /mehndi|mehendi|henna/.test(title)) && !/haldi|pithi/.test(title)) {
    return {
      chapterKey: 'extra',
      renderKind: 'plain_heritage',
      vibe: 'mehndi',
      tag: 'MEHNDI & HENNA AFTERNOON',
    };
  }

  // Haldi / Pithi -> Dedicated Haldi Portal (`loop-haldi.mp4`)
  if (phase === 'haldi' || /haldi|pithi/.test(title)) {
    return {
      chapterKey: 'haldi',
      renderKind: 'video_haldi',
      vibe: 'default',
      tag: 'HALDI • SUNLIT MORNING',
    };
  }

  // Reception / Evening Banquet -> Dedicated Champagne Plain Heritage Chapter
  if (phase === 'reception' || /reception|dawat|walima/.test(title)) {
    return {
      chapterKey: 'extra',
      renderKind: 'plain_heritage',
      vibe: 'reception',
      tag: 'GRAND RECEPTION EVENING',
    };
  }

  // Sangeet / Cocktail / Musical Evening -> Sangeet Night Portal (`loop-sangeet.mp4`)
  if (phase === 'sangeet' || /sangeet|cocktail|mahfil|garba|musical|dj/.test(title)) {
    return {
      chapterKey: 'sangeet',
      renderKind: 'video_sangeet',
      vibe: 'default',
      tag: 'SANGEET • STARLIT EVENING',
    };
  }

  // Shubh Vivah / Pheras / Baraat / Varmala -> Sunset Lakeside Mandap (`loop-mandap.mp4`)
  if (phase === 'pheras' || /phera|vivah|wedding|baraat|barat|varmala|jaimala|nikah|anand/.test(title)) {
    return {
      chapterKey: 'wedding',
      renderKind: 'video_mandap',
      vibe: 'default',
      tag: 'SHUBH VIVAH • SUNSET MANDAP',
    };
  }

  // Myra / Bhaat / Ganesh / Welcome / Chooda / Pool / Custom -> Extensible Plain Heritage Section
  if (/myra|mayra|bhaat|ganesh|welcome|chooda|ashirwad|tilak/.test(title)) {
    return {
      chapterKey: 'extra',
      renderKind: 'plain_heritage',
      vibe: 'myra',
      tag: 'FAMILY TRADITION & BLESSINGS',
    };
  }

  return {
    chapterKey: 'extra',
    renderKind: 'plain_heritage',
    vibe: 'default',
    tag: 'ROYAL CELEBRATION',
  };
}

function formatCeremonyDate(iso: string, tz: string, isHindi: boolean): string {
  try {
    return new Date(iso).toLocaleDateString(isHindi ? 'hi-IN' : 'en-IN', {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      timeZone: tz || 'Asia/Kolkata',
    });
  } catch {
    return '';
  }
}

function formatCeremonyTime(startIso: string, endIso: string | undefined, tz: string, isHindi: boolean): string {
  try {
    const opts: Intl.DateTimeFormatOptions = {
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
      timeZone: tz || 'Asia/Kolkata',
    };
    const locale = isHindi ? 'hi-IN' : 'en-IN';
    const startStr = new Date(startIso).toLocaleTimeString(locale, opts);
    if (!endIso) return startStr;
    const endStr = new Date(endIso).toLocaleTimeString(locale, opts);
    return `${startStr} – ${endStr}`;
  } catch {
    return '';
  }
}

function offsetIsoDate(isoBase: string, hoursOffset: number): string {
  const ts = Date.parse(isoBase);
  if (!Number.isFinite(ts)) return isoBase;
  return new Date(ts + hoursOffset * 3600000).toISOString();
}

export function buildRoyalHaveliModel(params: {
  cover: PublicInviteCoverData;
  host: string;
  personalized?: {
    accessToken: string;
    householdName: string;
    salutation: string;
    rsvpStatus: string;
    inviteScope?: string;
    customGreetingSuffix?: string;
    invitedSeatCap?: number;
    isVerifiedSession: boolean;
    accessMode?: 'public' | 'pending_open' | 'verified_session' | 'post_rsvp_auto_general';
    pendingRsvpAllowed?: boolean;
    isPostRsvpAutoGeneral?: boolean;
    recipientMember?: { memberId: string; fullName: string; salutation?: string } | null;
    pendingMembers?: RawPendingMemberRecord[];
    hasPrivateCeremoniesCount?: number;
    rsvpSubmittedByName?: string;
    householdVersion?: number;
  } | null;
  portalData?: RoyalHaveliPortalPayload | null;
  resolvedGreeting: string;
  resolvedBlessing: string;
  resolvedWelcome: string;
  dateRangeLabel: string;
  isPlannerPreview?: boolean;
  isHindi?: boolean;
  galleryDemo?: boolean;
  customGalleries?: CustomGallerySlotConfig[];
  identityRejected?: boolean;
  isPostRsvpAutoGeneral?: boolean;
}): RoyalHaveliStoryModel {
  const {
    cover,
    host,
    personalized,
    portalData,
    resolvedGreeting,
    resolvedBlessing,
    resolvedWelcome,
    dateRangeLabel,
    isPlannerPreview = false,
    isHindi = false,
    galleryDemo = false,
    customGalleries,
    identityRejected = false,
    isPostRsvpAutoGeneral: propAutoGeneral = false,
  } = params;

  const weddingObj = portalData?.wedding || {};
  const isVerified = Boolean(portalData?.isVerifiedSession || personalized?.isVerifiedSession);
  const autoGeneralDetected = Boolean(
    propAutoGeneral ||
      portalData?.isPostRsvpAutoGeneral ||
      personalized?.isPostRsvpAutoGeneral ||
      (!isVerified && portalData?.accessMode === 'post_rsvp_auto_general')
  );
  const scrubPersonalContext = identityRejected || autoGeneralDetected;
  const hhObj = scrubPersonalContext ? {} : portalData?.household || {};
  const unlocked = scrubPersonalContext ? {} : portalData?.unlockedDetails || {};
  const tz = weddingObj.venueTimezone || cover.venueTimezone || 'Asia/Kolkata';

  const partner1 = weddingObj.coupleNames?.partner1 || cover.coupleNames?.partner1 || 'Bride';
  const partner2 = weddingObj.coupleNames?.partner2 || cover.coupleNames?.partner2 || 'Groom';
  const monogram = `${partner1.charAt(0).toUpperCase()} & ${partner2.charAt(0).toUpperCase()}`;

  const recipientMemberSource = scrubPersonalContext
    ? null
    : portalData?.recipientMember ?? personalized?.recipientMember ?? null;
  const recipientMemberId = recipientMemberSource?.memberId
    ? String(recipientMemberSource.memberId)
    : undefined;

  const rawUnlockedMembers = Array.isArray(unlocked.members) ? unlocked.members : [];
  const rawPendingMembers = scrubPersonalContext
    ? []
    : Array.isArray(portalData?.pendingMembers)
      ? portalData.pendingMembers
      : Array.isArray(personalized?.pendingMembers)
        ? personalized.pendingMembers
        : [];

  let members: RoyalHaveliGuestMember[] =
    rawUnlockedMembers.length > 0
      ? rawUnlockedMembers.map((m) => {
          const rsvpMap: Record<string, RsvpStatusValue> = {};
          if (Array.isArray(m.ceremonyRsvps)) {
            for (const r of m.ceremonyRsvps) {
              if (r?.ceremonyId) {
                rsvpMap[String(r.ceremonyId)] = (r.status as RsvpStatusValue) || 'pending';
              }
            }
          }
          return {
            memberId: String(m._id || m.memberId || ''),
            fullName: String(m.fullName || 'Guest'),
            salutation: m.salutation || '',
            dietaryTags: Array.isArray(m.dietaryTags) ? m.dietaryTags : [],
            accessibilityTags: Array.isArray(m.accessibilityTags) ? m.accessibilityTags : [],
            beverageChoice: m.beverageChoice || '',
            rsvpAnswers: (m.rsvpAnswers && typeof m.rsvpAnswers === 'object' ? m.rsvpAnswers : {}) as Record<
              string,
              string | boolean | string[]
            >,
            travelLegs: Array.isArray(m.travelLegs)
              ? m.travelLegs.map((l) => ({
                  direction: l.direction === 'departure' ? 'departure' : 'arrival',
                  mode: (l.mode || 'flight') as 'flight' | 'train' | 'bus' | 'road',
                  carrierCode: l.carrierCode || '',
                  arrivalTime: l.arrivalTime || '',
                  departureTime: l.departureTime || '',
                  originCity: l.originCity || '',
                  terminalOrStation: l.terminalOrStation || '',
                }))
              : [],
            invitedCeremonyIds: Array.isArray(m.invitedCeremonyIds) ? m.invitedCeremonyIds.map(String) : [],
            ceremonyRsvps: rsvpMap,
          };
        })
      : rawPendingMembers.map((m) => ({
          memberId: String(m.memberId || ''),
          fullName: String(m.fullName || 'Guest'),
          salutation: m.salutation || '',
          dietaryTags: [],
          accessibilityTags: [],
          beverageChoice: '',
          rsvpAnswers: {},
          travelLegs: [],
          invitedCeremonyIds: Array.isArray(m.invitedCeremonyIds) ? m.invitedCeremonyIds.map(String) : [],
          ceremonyRsvps: {},
        }));

  if (recipientMemberId && members.length > 1) {
    members = [...members].sort((a, b) => {
      if (a.memberId === recipientMemberId) return -1;
      if (b.memberId === recipientMemberId) return 1;
      return 0;
    });
  }

  const rawCeremonies = Array.isArray(portalData?.ceremonyView?.visibleCeremonies)
    ? [...portalData.ceremonyView.visibleCeremonies]
    : [];

  // Strict chronological ordering
  rawCeremonies.sort((a, b) => {
    const ta = a.startTime ? Date.parse(a.startTime) : 0;
    const tb = b.startTime ? Date.parse(b.startTime) : 0;
    return ta - tb;
  });

  const classifiedItems: Array<{
    item: RoyalHaveliCeremonyItem;
    renderKind: 'video_haldi' | 'video_sangeet' | 'video_mandap' | 'plain_heritage';
    vibe: PlainCeremonyVibe;
    tag: string;
  }> = rawCeremonies.map((c) => {
    const cid = String(c._id || c.id || '');
    const classified = classifyCeremonyRender(c);
    let attendingCount = 0;
    let declinedCount = 0;
    let anyAttending = false;
    let anyMaybe = false;
    let allDeclined = members.length > 0;

    for (const mem of members) {
      const st = mem.ceremonyRsvps[cid];
      if (st === 'attending') {
        attendingCount++;
        anyAttending = true;
        allDeclined = false;
      } else if (st === 'maybe') {
        anyMaybe = true;
        allDeclined = false;
      } else if (st === 'declined') {
        declinedCount++;
      } else {
        allDeclined = false;
      }
    }

    const hhCeremonyStatus: RsvpStatusValue = anyAttending
      ? 'attending'
      : anyMaybe
        ? 'maybe'
        : allDeclined && declinedCount > 0
          ? 'declined'
          : (hhObj.rsvpStatus as RsvpStatusValue) || 'pending';

    const swatches =
      Array.isArray(c.dressColorSwatches) && c.dressColorSwatches.length > 0
        ? c.dressColorSwatches
        : DEFAULT_SWATCHES[classified.chapterKey];

    const startTime = c.startTime || cover.startDate;
    const endTime = c.endTime || startTime;

    const item: RoyalHaveliCeremonyItem = {
      id: cid,
      title: (isHindi && c.localizedTitle?.hi) || c.title || 'Ceremony',
      phaseKey: String(c.phaseKey || 'custom'),
      chapterKey: classified.chapterKey,
      startTime,
      endTime,
      dateLabel: formatCeremonyDate(startTime, tz, isHindi),
      timeLabel: formatCeremonyTime(startTime, endTime, tz, isHindi),
      venueName:
        c.usingBackupVenue && c.backupVenueName
          ? c.backupVenueName
          : c.venueName || weddingObj.venueName || cover.venueCity,
      fullAddress: c.fullAddress || '',
      venueMapUrl:
        (c.usingBackupVenue && c.backupVenueMapUrl ? c.backupVenueMapUrl : c.venueMapUrl) ||
        weddingObj.venueMapUrl ||
        `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
          `${c.venueName || cover.venueCity} ${cover.venueCity}`
        )}`,
      dressCode: (isHindi && c.localizedDressCode?.hi) || c.dressCode || 'Traditional Indian Festive',
      dressSwatches: swatches,
      programNotes: c.programNotes || '',
      poeticSubtitle: c.poeticSubtitle || '',
      subRituals: Array.isArray(c.subRituals) ? c.subRituals : [],
      hostContact: c.hostContact,
      mediaUrls: Array.isArray(c.mediaUrls) ? c.mediaUrls.filter(Boolean) : [],
      layoutStyle: c.layoutStyle,
      mealTimings: c.mealTimings || '',
      isPrivate: Boolean(c.isPrivate),
      skipRsvp: Boolean(c.rsvpOverrides?.skipRsvp),
      householdStatus: hhCeremonyStatus,
      attendingCount,
      declinedCount,
    };

    return {
      item,
      renderKind: classified.renderKind,
      vibe: classified.vibe,
      tag: classified.tag,
    };
  });

  const allVisibleCeremonies = classifiedItems.map((x) => x.item);
  const haldiSubEvents = allVisibleCeremonies.filter((c) => c.chapterKey === 'haldi');
  const sangeetSubEvents = allVisibleCeremonies.filter((c) => c.chapterKey === 'sangeet');
  const weddingSubEvents = allVisibleCeremonies.filter((c) => c.chapterKey === 'wedding');
  const extraCeremonies = allVisibleCeremonies.filter((c) => c.chapterKey === 'extra');

  // Strict DB-only identity: never fabricate or mock a family name
  const effectiveRsvpStatus = (
    hhObj.rsvpStatus ||
    (!scrubPersonalContext ? personalized?.rsvpStatus : undefined) ||
    'pending'
  ) as RsvpStatusValue;
  const pendingRsvpAllowed = Boolean(
    !scrubPersonalContext &&
      !isVerified &&
      effectiveRsvpStatus === 'pending' &&
      (portalData?.pendingRsvpAllowed || personalized?.pendingRsvpAllowed) &&
      (personalized?.accessToken || hhObj.accessToken)
  );
  const accessMode: 'public' | 'pending_open' | 'verified_session' | 'post_rsvp_auto_general' =
    isVerified
      ? 'verified_session'
      : identityRejected
        ? 'public'
        : autoGeneralDetected
          ? 'post_rsvp_auto_general'
          : pendingRsvpAllowed
            ? 'pending_open'
            : 'public';
  const accessToken = scrubPersonalContext ? undefined : personalized?.accessToken || hhObj.accessToken;
  const hhNameRaw = scrubPersonalContext
    ? ''
    : (hhObj.householdName || personalized?.householdName || '').trim();
  const salutationRaw = scrubPersonalContext
    ? ''
    : (hhObj.salutation || personalized?.salutation || '').trim();
  const householdGreetingName = hhNameRaw
    ? `${salutationRaw ? `${salutationRaw} ` : ''}${hhNameRaw}`.trim()
    : '';
  const recipientDisplayName = scrubPersonalContext
    ? undefined
    : recipientMemberSource?.fullName?.trim() || hhNameRaw || undefined;
  const recipientFirstName = recipientDisplayName
    ? recipientDisplayName.split(/\s+/)[0] || recipientDisplayName
    : undefined;
  const otherFamilyMemberNames = scrubPersonalContext
    ? []
    : members
        .filter((m) => !recipientMemberId || m.memberId !== recipientMemberId)
        .map((m) => m.fullName.split(/\s+/)[0] || m.fullName)
        .filter(Boolean);
  const hasPrivateCeremoniesHidden = Boolean(
    !scrubPersonalContext &&
      !isVerified &&
      Number(portalData?.hasPrivateCeremoniesCount ?? personalized?.hasPrivateCeremoniesCount ?? 0) > 0
  );
  const isPersonalized = Boolean(!scrubPersonalContext && (isVerified || hhNameRaw));

  const parentsText =
    getWeddingParentsLine(weddingObj) || 'With the blessings of our elders and families';

  // Media gallery construction (Explicit Royal Haveli slots -> Couple Story -> BTS Feed -> Cover Media -> Heirloom defaults)
  const rhMedia = weddingObj.royalHaveliMedia || cover.royalHaveliMedia || null;
  const coupleStoryObj = weddingObj.coupleStory || cover.coupleStory || null;
  const storyMilestonesMedia: RoyalHaveliMediaItem[] = Array.isArray(coupleStoryObj?.milestones)
    ? (coupleStoryObj.milestones as Array<{
        id?: string;
        photoUrl?: string;
        title?: string;
        dateLabel?: string;
      }>)
        .filter((m) => Boolean(m?.photoUrl))
        .map((m, idx) => ({
          id: `story-ms-${m.id || idx}`,
          url: String(m.photoUrl),
          fallbackUrl: ROYAL_HAVELI_ASSETS.posters.aanganDesktop,
          mediaType: 'image' as const,
          caption: m.title || m.dateLabel || `${partner1} & ${partner2}`,
        }))
    : [];

  const mapExplicitSlot = (
    list: Array<{ url?: string; caption?: string }> | undefined,
    prefix: string,
    defaultFallback: string
  ): RoyalHaveliMediaItem[] =>
    Array.isArray(list)
      ? list
          .filter((x) => Boolean(x?.url))
          .map((x, i) => ({
            id: `${prefix}-${i}`,
            url: String(x.url),
            fallbackUrl: defaultFallback,
            mediaType: 'image' as const,
            caption: x.caption || `${partner1} & ${partner2}`,
          }))
      : [];

  const explicitAlbum = mapExplicitSlot(
    rhMedia?.album,
    'rh-album',
    ROYAL_HAVELI_ASSETS.posters.aanganDesktop
  );
  const rawFeed = Array.isArray(unlocked.btsFeed) ? unlocked.btsFeed : [];
  const feedMedia: RoyalHaveliMediaItem[] = rawFeed
    .filter((p) => p?.signedUrl || p?.url)
    .map((p, idx) => ({
      id: String(p._id || p.id || `bts-${idx}`),
      url: String(p.signedUrl || p.url),
      fallbackUrl: ROYAL_HAVELI_ASSETS.posters.aanganDesktop,
      mediaType: p.mediaType === 'reel' ? 'reel' : 'image',
      caption: p.caption || p.ceremonyTitle || `${partner1} & ${partner2}`,
      ceremonyTitle: p.ceremonyTitle || '',
    }));

  const dbMedia: RoyalHaveliMediaItem[] = [
    ...explicitAlbum,
    ...storyMilestonesMedia,
    ...feedMedia,
  ];

  if (cover.coverMedia?.url && cover.coverMedia.mediaType === 'image') {
    dbMedia.push({
      id: 'cover-media',
      url: cover.coverMedia.url,
      fallbackUrl: ROYAL_HAVELI_ASSETS.posters.aanganDesktop,
      mediaType: 'image',
      caption: `${partner1} & ${partner2}`,
    });
  } else if (cover.customCoverBannerUrl) {
    dbMedia.push({
      id: 'custom-banner',
      url: cover.customCoverBannerUrl,
      fallbackUrl: ROYAL_HAVELI_ASSETS.posters.aanganDesktop,
      mediaType: 'image',
      caption: `${partner1} & ${partner2}`,
    });
  }

  const curatedAlbumDefaults: RoyalHaveliMediaItem[] = [
    {
      id: 'heirloom-1',
      url: ROYAL_HAVELI_ASSETS.posters.aanganDesktop,
      fallbackUrl: ROYAL_HAVELI_ASSETS.posters.aanganDesktop,
      mediaType: 'image',
      caption: 'The Proposal · First Chapter',
    },
    {
      id: 'heirloom-2',
      url: ROYAL_HAVELI_ASSETS.posters.haldiDesktop,
      fallbackUrl: ROYAL_HAVELI_ASSETS.posters.haldiDesktop,
      mediaType: 'image',
      caption: 'Pre-Wedding Shoot · Golden Sun',
    },
    {
      id: 'heirloom-3',
      url: ROYAL_HAVELI_ASSETS.posters.sangeetDesktop,
      fallbackUrl: ROYAL_HAVELI_ASSETS.posters.sangeetDesktop,
      mediaType: 'image',
      caption: 'Starlit Sangeet · Family Rehearsals',
    },
    {
      id: 'heirloom-4',
      url: ROYAL_HAVELI_ASSETS.posters.mandapDesktop,
      fallbackUrl: ROYAL_HAVELI_ASSETS.posters.mandapDesktop,
      mediaType: 'image',
      caption: 'Forever Begins · Lakeside Vows',
    },
    {
      id: 'heirloom-5',
      url: ROYAL_HAVELI_ASSETS.posters.aanganMobile,
      fallbackUrl: ROYAL_HAVELI_ASSETS.posters.aanganDesktop,
      mediaType: 'image',
      caption: 'Mehndi Courtyard · Jasmine & Gold',
    },
    {
      id: 'heirloom-6',
      url: ROYAL_HAVELI_ASSETS.posters.mandapMobile,
      fallbackUrl: ROYAL_HAVELI_ASSETS.posters.mandapDesktop,
      mediaType: 'image',
      caption: 'Ashirwad · Elders & Blessings',
    },
  ];

  // Guarantee a rich 6-slot album blending uploaded couple photos + heirloom defaults
  const momentsGallery: RoyalHaveliMediaItem[] = [...dbMedia];
  for (const defItem of curatedAlbumDefaults) {
    if (momentsGallery.length >= 6) break;
    momentsGallery.push(defItem);
  }

  const explicitBaraat = mapExplicitSlot(
    rhMedia?.baraatStrip,
    'rh-baraat',
    ROYAL_HAVELI_ASSETS.posters.aanganDesktop
  );
  const storyFloatingPhotos: RoyalHaveliMediaItem[] =
    explicitBaraat.length > 0
      ? explicitBaraat.slice(0, 3)
      : [
          momentsGallery[0] || curatedAlbumDefaults[0],
          momentsGallery[1] || curatedAlbumDefaults[1],
          momentsGallery[3] || curatedAlbumDefaults[3],
        ];

  const explicitShehnai = mapExplicitSlot(
    rhMedia?.shehnaiStrip,
    'rh-shehnai',
    ROYAL_HAVELI_ASSETS.posters.sangeetDesktop
  );
  const sangeetStreetPhotos: RoyalHaveliMediaItem[] =
    explicitShehnai.length > 0
      ? explicitShehnai.slice(0, 2)
      : [
          momentsGallery[2] || curatedAlbumDefaults[2],
          momentsGallery[4] || curatedAlbumDefaults[4],
        ];

  const coupleHighlightImage =
    rhMedia?.storyPortrait?.url ||
    storyMilestonesMedia[0]?.url ||
    dbMedia[0]?.url ||
    ROYAL_HAVELI_ASSETS.posters.aanganMobile;

  // Helper to slice explicit ceremony URLs or distinct non-repeating windows from `momentsGallery`
  const pickCeremonyPhotos = (
    explicitUrls: string[] | undefined,
    startOffset: number,
    count: number,
    defaultFallback: string,
    captionPrefix?: string
  ): Array<{ mediaIdx: number; src: string; fallbackSrc: string; caption: string }> => {
    const cleanExplicit = Array.isArray(explicitUrls) ? explicitUrls.filter(Boolean) : [];
    if (cleanExplicit.length > 0) {
      return cleanExplicit.slice(0, count).map((url, i) => ({
        mediaIdx: i % Math.max(1, momentsGallery.length),
        src: url,
        fallbackSrc: defaultFallback,
        caption: captionPrefix ? `${captionPrefix} · ${i + 1}` : `${partner1} & ${partner2}`,
      }));
    }
    return pickMediaWindow(startOffset, count, defaultFallback, captionPrefix);
  };

  // Helper to slice distinct non-repeating windows from `momentsGallery`
  const pickMediaWindow = (
    startOffset: number,
    count: number,
    defaultFallback: string,
    captionPrefix?: string
  ): Array<{ mediaIdx: number; src: string; fallbackSrc: string; caption: string }> => {
    const len = momentsGallery.length;
    const out: Array<{ mediaIdx: number; src: string; fallbackSrc: string; caption: string }> = [];
    for (let i = 0; i < count; i++) {
      const idx = (startOffset + i) % len;
      const item = momentsGallery[idx];
      out.push({
        mediaIdx: idx,
        src: item?.url || defaultFallback,
        fallbackSrc: item?.fallbackUrl || defaultFallback,
        caption: item?.caption || (captionPrefix ? `${captionPrefix} · ${i + 1}` : `${partner1} & ${partner2}`),
      });
    }
    return out;
  };

  const makeGalleryChapter = (slotKey: GallerySlotKey, idOverride?: string): RoyalHaveliTimelineChapter => {
    const preset = GALLERY_SLOT_PRESETS[slotKey];
    const windowOffset = slotKey === 'mehndi' ? 0 : slotKey === 'myra' ? 2 : 3;
    const slotFallback =
      slotKey === 'mehndi'
        ? ROYAL_HAVELI_ASSETS.posters.aanganDesktop
        : slotKey === 'myra'
          ? ROYAL_HAVELI_ASSETS.posters.haldiDesktop
          : ROYAL_HAVELI_ASSETS.posters.mandapDesktop;

    const explicitGallery = mapExplicitSlot(
      rhMedia?.gallerySlots?.[slotKey],
      `rh-gal-${slotKey}`,
      slotFallback
    );

    return {
      kind: 'gallery',
      id: idOverride || `rh-gallery-${slotKey}`,
      slotKey,
      tag: isHindi ? preset.tagHi : preset.tag,
      title: isHindi ? preset.titleHi : preset.title,
      subtitle: isHindi ? preset.subtitleHi : preset.subtitle,
      frames:
        explicitGallery.length > 0
          ? explicitGallery.slice(0, 4).map((it, i) => ({
              mediaIdx: i % Math.max(1, momentsGallery.length),
              src: it.url,
              fallbackSrc: it.fallbackUrl || slotFallback,
              caption: it.caption || preset.title,
            }))
          : pickMediaWindow(windowOffset, 4, slotFallback),
    };
  };

  const makeCustomGalleryChapter = (
    cfg: CustomGallerySlotConfig,
    orderIdx: number
  ): RoyalHaveliTimelineChapter => ({
    kind: 'gallery',
    id: cfg.id,
    slotKey: cfg.id,
    tag: cfg.tag,
    title: cfg.title,
    subtitle: cfg.subtitle,
    frames: pickMediaWindow(
      cfg.mediaOffset ?? orderIdx,
      4,
      ROYAL_HAVELI_ASSETS.posters.aanganDesktop
    ),
  });

  // Merge extensible custom galleries (wedding payload + prop override + EXTRA_CUSTOM_GALLERY_CHAPTERS)
  const extraGalleryMap = new Map<string, CustomGallerySlotConfig>();
  for (const cfg of [
    ...EXTRA_CUSTOM_GALLERY_CHAPTERS,
    ...(Array.isArray(weddingObj.customGalleries) ? weddingObj.customGalleries : []),
    ...(Array.isArray(customGalleries) ? customGalleries : []),
  ]) {
    if (cfg?.id && cfg?.title) extraGalleryMap.set(cfg.id, cfg);
  }
  const extraGalleries = Array.from(extraGalleryMap.values());

  // ── Compile Dynamic Spine-Aware Chronological Timeline Chapters ──
  const timelineChapters: RoyalHaveliTimelineChapter[] = [];

  if (classifiedItems.length > 0) {
    let addedHaldiPortal = false;
    let addedSangeetPortal = false;
    let addedMandapPortal = false;
    let insertedConvergence = false;

    const filledSpineSlots = new Set<GallerySlotKey>();
    const preHaldiExtras: typeof classifiedItems = [];
    const midExtras: typeof classifiedItems = [];
    const postMandapExtras: typeof classifiedItems = [];

    let seenHaldi = false;
    let seenSangeetOrMandap = false;
    for (const entry of classifiedItems) {
      if (entry.renderKind === 'video_haldi') seenHaldi = true;
      if (entry.renderKind === 'video_sangeet' || entry.renderKind === 'video_mandap') {
        seenSangeetOrMandap = true;
      }
      if (entry.renderKind === 'plain_heritage') {
        if (galleryDemo) continue;
        if (entry.vibe === 'mehndi') filledSpineSlots.add('mehndi');
        else if (entry.vibe === 'reception') filledSpineSlots.add('reception');
        else filledSpineSlots.add('myra');

        if (!seenHaldi && entry.vibe !== 'reception') preHaldiExtras.push(entry);
        else if (!seenSangeetOrMandap && entry.vibe !== 'reception') midExtras.push(entry);
        else if (seenSangeetOrMandap || entry.vibe === 'reception') postMandapExtras.push(entry);
        else preHaldiExtras.push(entry);
      }
    }

    let plainPhotoCursor = 0;
    const toPlainChapter = (entry: (typeof classifiedItems)[number]): RoyalHaveliTimelineChapter => {
      const fb =
        entry.vibe === 'mehndi'
          ? ROYAL_HAVELI_ASSETS.posters.aanganDesktop
          : entry.vibe === 'reception'
            ? ROYAL_HAVELI_ASSETS.posters.mandapDesktop
            : ROYAL_HAVELI_ASSETS.posters.haldiDesktop;
      const offset = plainPhotoCursor;
      plainPhotoCursor = (plainPhotoCursor + 2) % momentsGallery.length;
      return {
        kind: 'ceremony',
        id: `rh-chap-${entry.item.id}`,
        renderKind: 'plain_heritage',
        vibe: entry.vibe,
        chapterTag: entry.tag,
        ceremony: entry.item,
        subEvents: [entry.item],
        isPreviewTemplate: false,
        photoSlots: pickCeremonyPhotos(entry.item.mediaUrls, offset, 3, fb, entry.item.title),
      };
    };

    // 1. Pre-Haldi Mehndi / Early Events OR Mehndi Gallery Fallback + Pre-Haldi Custom Galleries
    if (preHaldiExtras.length > 0) {
      for (const e of preHaldiExtras) timelineChapters.push(toPlainChapter(e));
    } else if (!filledSpineSlots.has('mehndi')) {
      timelineChapters.push(makeGalleryChapter('mehndi'));
    }
    extraGalleries
      .filter((g) => g.placement === 'pre_haldi')
      .forEach((g, idx) => timelineChapters.push(makeCustomGalleryChapter(g, idx)));

    // 2. Haldi Core Video Portal (if invited)
    for (const entry of classifiedItems) {
      if (entry.renderKind !== 'video_haldi' || addedHaldiPortal) continue;
      addedHaldiPortal = true;
      timelineChapters.push({
        kind: 'ceremony',
        id: `rh-chap-${entry.item.id}`,
        renderKind: 'video_haldi',
        vibe: 'default',
        chapterTag: entry.tag,
        ceremony: entry.item,
        subEvents: haldiSubEvents,
        isPreviewTemplate: false,
        photoSlots: pickCeremonyPhotos(
          entry.item.mediaUrls,
          1,
          1,
          ROYAL_HAVELI_ASSETS.posters.haldiDesktop,
          entry.item.title
        ),
      });
    }

    // 3. Mid-Story Myra / Custom Events OR Myra Gallery Fallback + Mid Custom Galleries
    if (midExtras.length > 0) {
      for (const e of midExtras) timelineChapters.push(toPlainChapter(e));
    } else if (!filledSpineSlots.has('myra')) {
      timelineChapters.push(makeGalleryChapter('myra'));
    }
    extraGalleries
      .filter((g) => g.placement === 'mid')
      .forEach((g, idx) => timelineChapters.push(makeCustomGalleryChapter(g, idx + 1)));

    // 4. Shehnai Prelude -> Sangeet Core Video Portal (if invited)
    for (const entry of classifiedItems) {
      if (entry.renderKind !== 'video_sangeet' || addedSangeetPortal) continue;
      addedSangeetPortal = true;
      timelineChapters.push({
        kind: 'prelude',
        id: 'rh-beat-shehnai-prelude',
        label: isHindi ? 'शहनाई स्वागत' : 'Shehnai Prelude',
      });
      timelineChapters.push({
        kind: 'ceremony',
        id: `rh-chap-${entry.item.id}`,
        renderKind: 'video_sangeet',
        vibe: 'default',
        chapterTag: entry.tag,
        ceremony: entry.item,
        subEvents: sangeetSubEvents,
        isPreviewTemplate: false,
        skipStageA: true,
        photoSlots: pickCeremonyPhotos(
          entry.item.mediaUrls,
          2,
          1,
          ROYAL_HAVELI_ASSETS.posters.sangeetDesktop,
          entry.item.title
        ),
      });
    }

    // 5. Grand Baraat Convergence & Dead-Center Varmala
    insertedConvergence = true;
    timelineChapters.push({
      kind: 'convergence',
      id: 'rh-beat-convergence',
      label: 'Baraat & Varmala',
    });

    // 6. Shubh Vivah / Sunset Lakeside Mandap + Sacred Agni (if invited)
    for (const entry of classifiedItems) {
      if (entry.renderKind !== 'video_mandap' || addedMandapPortal) continue;
      addedMandapPortal = true;
      timelineChapters.push({
        kind: 'ceremony',
        id: `rh-chap-${entry.item.id}`,
        renderKind: 'video_mandap',
        vibe: 'default',
        chapterTag: entry.tag,
        ceremony: entry.item,
        subEvents: weddingSubEvents,
        isPreviewTemplate: false,
        photoSlots: pickCeremonyPhotos(
          entry.item.mediaUrls,
          3,
          1,
          ROYAL_HAVELI_ASSETS.posters.mandapDesktop,
          entry.item.title
        ),
      });
    }

    // 7. Reception / Closing Custom Events OR Family Gallery Fallback + Closing Custom Galleries
    if (postMandapExtras.length > 0) {
      for (const e of postMandapExtras) timelineChapters.push(toPlainChapter(e));
    } else if (!filledSpineSlots.has('reception')) {
      timelineChapters.push(makeGalleryChapter('reception'));
    }
    extraGalleries
      .filter((g) => !g.placement || g.placement === 'post_mandap')
      .forEach((g, idx) => timelineChapters.push(makeCustomGalleryChapter(g, idx + 2)));

    void insertedConvergence;
  } else {
    // Public / Unauthenticated Save-the-Date Full Template Showcase Sequence
    const cityLabel = `${cover.venueCity} · Unlocked upon RSVP`;
    const publicMap = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(cover.venueCity)}`;
    const day1Start = cover.startDate;
    const day2Start = offsetIsoDate(cover.startDate, 22);
    const day3Start = cover.endDate || offsetIsoDate(cover.startDate, 44);

    const makeShowcaseCeremony = (cfg: {
      id: string;
      title: string;
      phaseKey: string;
      chapterKey: RoyalHaveliChapterKey | 'extra';
      isoStart: string;
      timeText: string;
      dressCode: string;
      swatches: DressColorSwatch[];
      notes: string;
    }): RoyalHaveliCeremonyItem => ({
      id: cfg.id,
      title: cfg.title,
      phaseKey: cfg.phaseKey,
      chapterKey: cfg.chapterKey,
      startTime: cfg.isoStart,
      endTime: cfg.isoStart,
      dateLabel: formatCeremonyDate(cfg.isoStart, tz, isHindi) || dateRangeLabel,
      timeLabel: cfg.timeText,
      venueName: cityLabel,
      venueMapUrl: publicMap,
      dressCode: cfg.dressCode,
      dressSwatches: cfg.swatches,
      programNotes: cfg.notes,
      mealTimings: '',
      isPrivate: true,
      skipRsvp: false,
      householdStatus: 'pending',
      attendingCount: 0,
      declinedCount: 0,
    });

    const mehndiShowcase = makeShowcaseCeremony({
      id: 'showcase-mehndi',
      title: isHindi ? 'मेहंदी एवं स्वागत दोपहर' : 'Mehndi & Henna Afternoon',
      phaseKey: 'mehendi',
      chapterKey: 'extra',
      isoStart: day1Start,
      timeText: '1:30 PM Onwards',
      dressCode: 'Green · Mint · Gold',
      swatches: [
        { label: 'Green', hex: '#15803D' },
        { label: 'Mint', hex: '#86EFAC' },
        { label: 'Gold', hex: '#D4AF37' },
      ],
      notes: 'Artisanal henna, folk melodies, lac bangle craft, and courtyard high-tea.',
    });

    const haldiShowcase = makeShowcaseCeremony({
      id: 'showcase-haldi',
      title: isHindi ? 'शुभ हल्दी' : 'Haldi Morning',
      phaseKey: 'haldi',
      chapterKey: 'haldi',
      isoStart: day2Start,
      timeText: '10:00 AM Onwards',
      dressCode: 'Yellow · Orange · Cream',
      swatches: DEFAULT_SWATCHES.haldi,
      notes: 'Sun-drenched marigold showers beneath the swaying courtyard jhoola.',
    });

    const myraShowcase = makeShowcaseCeremony({
      id: 'showcase-myra',
      title: isHindi ? 'मायरा एवं परिवार मिलन' : 'Myra & Family Blessings',
      phaseKey: 'custom',
      chapterKey: 'extra',
      isoStart: offsetIsoDate(day2Start, 4),
      timeText: '3:00 PM Onwards',
      dressCode: 'Orange · Red · Cream',
      swatches: [
        { label: 'Orange', hex: '#F97316' },
        { label: 'Yellow', hex: '#FACC15' },
        { label: 'Cream', hex: '#F6EFE2' },
      ],
      notes: 'Cherished maternal blessings, traditional folk songs & afternoon mithai.',
    });

    const sangeetShowcase = makeShowcaseCeremony({
      id: 'showcase-sangeet',
      title: isHindi ? 'संगीत संध्या' : 'Sangeet & Cocktail Evening',
      phaseKey: 'sangeet',
      chapterKey: 'sangeet',
      isoStart: offsetIsoDate(day2Start, 8),
      timeText: '7:30 PM Onwards',
      dressCode: 'Navy Blue · Gold · Maroon',
      swatches: DEFAULT_SWATCHES.sangeet,
      notes: 'Candlelit courtyard dances, family performances, and celebration under the stars.',
    });

    const weddingShowcase = makeShowcaseCeremony({
      id: 'showcase-wedding',
      title: isHindi ? 'शुभ विवाह' : 'Shubh Vivah · Lakeside Mandap',
      phaseKey: 'pheras',
      chapterKey: 'wedding',
      isoStart: day3Start,
      timeText: '4:30 PM Onwards',
      dressCode: 'Red · Cream · Gold',
      swatches: DEFAULT_SWATCHES.wedding,
      notes: 'Auspicious Baraat welcome, golden-hour Varmala, and sacred Saat Phere by the lake.',
    });

    const receptionShowcase = makeShowcaseCeremony({
      id: 'showcase-reception',
      title: isHindi ? 'भव्य स्वागत समारोह' : 'Grand Reception Evening',
      phaseKey: 'reception',
      chapterKey: 'extra',
      isoStart: offsetIsoDate(day3Start, 4),
      timeText: '8:30 PM Onwards',
      dressCode: 'Black · Gold · White',
      swatches: [
        { label: 'Gold', hex: '#D4AF37' },
        { label: 'Black', hex: '#171717' },
        { label: 'White', hex: '#FFFFFF' },
      ],
      notes: 'An intimate formal toast, royal banquet dinner, and heartfelt music beneath chandeliers.',
    });

    timelineChapters.push(
      galleryDemo
        ? makeGalleryChapter('mehndi', 'rh-beat-3')
        : {
            kind: 'ceremony',
            id: 'rh-beat-3',
            renderKind: 'plain_heritage',
            vibe: 'mehndi',
            chapterTag: 'MEHNDI & HENNA AFTERNOON',
            ceremony: mehndiShowcase,
            subEvents: [mehndiShowcase],
            isPreviewTemplate: true,
            photoSlots: pickMediaWindow(0, 3, ROYAL_HAVELI_ASSETS.posters.aanganDesktop, 'Mehndi'),
          },
      ...extraGalleries
        .filter((g) => g.placement === 'pre_haldi')
        .map((g, idx) => makeCustomGalleryChapter(g, idx)),
      {
        kind: 'ceremony',
        id: 'rh-beat-4',
        renderKind: 'video_haldi',
        vibe: 'default',
        chapterTag: 'HALDI • SUNLIT MORNING',
        ceremony: haldiShowcase,
        subEvents: [haldiShowcase],
        isPreviewTemplate: true,
        photoSlots: pickMediaWindow(1, 1, ROYAL_HAVELI_ASSETS.posters.haldiDesktop),
      },
      galleryDemo
        ? makeGalleryChapter('myra', 'rh-beat-5')
        : {
            kind: 'ceremony',
            id: 'rh-beat-5',
            renderKind: 'plain_heritage',
            vibe: 'myra',
            chapterTag: 'MYRA & FAMILY WELCOME · CUSTOM FUNCTION',
            ceremony: myraShowcase,
            subEvents: [myraShowcase],
            isPreviewTemplate: true,
            photoSlots: pickMediaWindow(2, 3, ROYAL_HAVELI_ASSETS.posters.haldiDesktop, 'Myra'),
          },
      ...extraGalleries
        .filter((g) => g.placement === 'mid')
        .map((g, idx) => makeCustomGalleryChapter(g, idx + 1)),
      {
        kind: 'prelude',
        id: 'rh-beat-shehnai-prelude',
        label: isHindi ? 'शहनाई स्वागत' : 'Shehnai Prelude',
      },
      {
        kind: 'ceremony',
        id: 'rh-beat-6',
        renderKind: 'video_sangeet',
        vibe: 'default',
        chapterTag: 'SANGEET • STARLIT EVENING',
        ceremony: sangeetShowcase,
        subEvents: [sangeetShowcase],
        isPreviewTemplate: true,
        skipStageA: true,
        photoSlots: pickCeremonyPhotos(
          sangeetShowcase.mediaUrls,
          2,
          1,
          ROYAL_HAVELI_ASSETS.posters.sangeetDesktop,
          sangeetShowcase.title
        ),
      },
      {
        kind: 'convergence',
        id: 'rh-beat-7',
        label: 'Baraat & Varmala',
      },
      {
        kind: 'ceremony',
        id: 'rh-beat-8',
        renderKind: 'video_mandap',
        vibe: 'default',
        chapterTag: 'SHUBH VIVAH • SUNSET MANDAP',
        ceremony: weddingShowcase,
        subEvents: [],
        isPreviewTemplate: true,
        photoSlots: pickCeremonyPhotos(
          weddingShowcase.mediaUrls,
          3,
          1,
          ROYAL_HAVELI_ASSETS.posters.mandapDesktop,
          weddingShowcase.title
        ),
      },
      galleryDemo
        ? makeGalleryChapter('reception', 'rh-beat-9')
        : {
            kind: 'ceremony',
            id: 'rh-beat-9',
            renderKind: 'plain_heritage',
            vibe: 'reception',
            chapterTag: 'GRAND RECEPTION EVENING',
            ceremony: receptionShowcase,
            subEvents: [receptionShowcase],
            isPreviewTemplate: true,
            photoSlots: pickMediaWindow(3, 3, ROYAL_HAVELI_ASSETS.posters.mandapDesktop, 'Reception'),
          },
      ...extraGalleries
        .filter((g) => !g.placement || g.placement === 'post_mandap')
        .map((g, idx) => makeCustomGalleryChapter(g, idx + 2))
    );
  }

  const helpdeskContacts: Array<{ role: string; name?: string; phoneE164: string }> = Array.isArray(
    weddingObj.helpdeskContacts
  )
    ? [...weddingObj.helpdeskContacts]
    : [];
  if (helpdeskContacts.length === 0 && weddingObj.hospitalityDirectory) {
    const dir = weddingObj.hospitalityDirectory;
    if (dir.plannerConciergePhone) {
      helpdeskContacts.push({ role: 'Wedding Concierge', phoneE164: dir.plannerConciergePhone });
    }
    if (dir.hotelDeskPhone) {
      helpdeskContacts.push({ role: 'Hotel Hospitality', phoneE164: dir.hotelDeskPhone });
    }
    if (dir.transportDeskPhone) {
      helpdeskContacts.push({ role: 'Transport & Chauffeur', phoneE164: dir.transportDeskPhone });
    }
  }

  const rooms = Array.isArray(unlocked.publishedRooms) ? unlocked.publishedRooms : [];
  const pickups = Array.isArray(unlocked.pickupBatches) ? unlocked.pickupBatches : [];

  const versionCandidate = scrubPersonalContext
    ? undefined
    : typeof hhObj.__v === 'number'
      ? hhObj.__v
      : typeof hhObj.version === 'number'
        ? hhObj.version
        : typeof personalized?.householdVersion === 'number'
          ? personalized.householdVersion
          : undefined;

  const icsDownloadUrl = isVerified
    ? `/api/wedding/guest/portal/${encodeURIComponent(cover.slug)}/me/calendar.ics`
    : accessToken
      ? `/api/wedding/guest/portal/${encodeURIComponent(cover.slug)}/g/${encodeURIComponent(accessToken)}/calendar.ics`
      : null;

  const confirmedSummary = allVisibleCeremonies
    .filter((c) => c.householdStatus === 'attending')
    .map((c) => c.title)
    .join(', ');
  const waMessage = `Namaste! ${
    householdGreetingName ? `${householdGreetingName} ` : 'We '
  }confirmed RSVP for ${partner1} & ${partner2}'s wedding (${
    confirmedSummary || dateRangeLabel
  }). Looking forward to celebrating in ${cover.venueCity}!`;

  return {
    slug: cover.slug,
    host,
    weddingId: cover.weddingId,
    title: cover.title,
    partner1,
    partner2,
    monogram,
    sacredCrest: cover.sacredCrest || resolvedBlessing || '|| श्री गणेशाय नमः ||',
    greetingLine: resolvedGreeting,
    welcomeLine:
      resolvedWelcome ||
      `With the blessings of our elders, you are warmly invited to celebrate the wedding of ${partner1} & ${partner2}.`,
    parentsText,
    venueCity: cover.venueCity,
    venueName: weddingObj.venueName || cover.venueCity,
    venueMapUrl:
      weddingObj.venueMapUrl ||
      `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(cover.venueCity)}`,
    venueTimezone: tz,
    audioUrl: rhMedia?.ambientAudio?.url || weddingObj.audioUrl,
    dateRangeLabel,
    startDate: cover.startDate,
    endDate: cover.endDate,
    publicCeremonyCount: cover.publicCeremonyCount || 0,

    accessToken,
    accessMode,
    pendingRsvpAllowed,
    isPostRsvpAutoGeneral: autoGeneralDetected,
    recipientMemberId,
    recipientDisplayName,
    recipientFirstName,
    otherFamilyMemberNames,
    hasPrivateCeremoniesHidden,
    rsvpSubmittedByName: isVerified
      ? hhObj.rsvpSubmittedByName || personalized?.rsvpSubmittedByName || undefined
      : undefined,
    isVerified,
    isPersonalized,
    isPlannerPreview,
    householdId: hhObj.id || hhObj._id,
    householdName: hhNameRaw,
    householdGreetingName,
    householdRsvpStatus: effectiveRsvpStatus,
    invitedSeatCap: scrubPersonalContext
      ? 4
      : Number(unlocked.invitedSeatCap ?? hhObj.invitedSeatCap ?? personalized?.invitedSeatCap ?? 4),
    effectiveSeatCap: scrubPersonalContext
      ? 4
      : Number(unlocked.effectiveSeatCap ?? hhObj.effectiveSeatCap ?? 4),
    householdVersion: versionCandidate,
    songRequest: hhObj.songRequest || '',
    sangeetPerformanceOptIn: Boolean(hhObj.sangeetPerformanceOptIn),
    sangeetPerformanceNote: hhObj.sangeetPerformanceNote || '',
    declineBlessingNote: hhObj.declineBlessingNote || '',
    guestOrigin: (hhObj.guestOrigin || 'outstation') as 'local' | 'outstation' | 'nri',
    needsRoom: (hhObj.needsRoom || 'unknown') as 'unknown' | 'yes' | 'own_stay' | 'not_needed',
    needsPickup: (hhObj.needsPickup || 'unknown') as
      | 'unknown'
      | 'yes'
      | 'self_arranged'
      | 'not_needed',
    earlyArrivalRequested: Boolean(hhObj.earlyArrivalRequested),
    lateCheckoutRequested: Boolean(hhObj.lateCheckoutRequested),
    mealTagOptions:
      Array.isArray(weddingObj.rsvpConfig?.dietaryOptions)
        ? weddingObj.rsvpConfig.dietaryOptions
            .filter((d) => d && d.enabled !== false)
            .map((d) => String(d.label || '').trim())
            .filter(Boolean)
        : Array.isArray(weddingObj.rsvpConfig?.mealTags) && weddingObj.rsvpConfig.mealTags.length > 0
          ? weddingObj.rsvpConfig.mealTags
          : Array.isArray(weddingObj.rsvpConfig?.mealOptions) && weddingObj.rsvpConfig.mealOptions.length > 0
            ? weddingObj.rsvpConfig.mealOptions
            : ['Vegetarian', 'Non-Vegetarian'],
    rsvpConfig: {
      rsvpDeadline: weddingObj.rsvpConfig?.rsvpDeadline || null,
      dietaryOptions: Array.isArray(weddingObj.rsvpConfig?.dietaryOptions)
        ? weddingObj.rsvpConfig.dietaryOptions
        : [],
      beverageConfig: weddingObj.rsvpConfig?.beverageConfig,
      questions: Array.isArray(weddingObj.rsvpConfig?.questions)
        ? weddingObj.rsvpConfig.questions
        : [],
      songRequestEnabled: weddingObj.rsvpConfig?.songRequestEnabled !== false,
      wheelchairToggleEnabled: weddingObj.rsvpConfig?.wheelchairToggleEnabled !== false,
      cribToggleEnabled: weddingObj.rsvpConfig?.cribToggleEnabled !== false,
      giftPolicy: weddingObj.rsvpConfig?.giftPolicy || 'none',
      giftPolicyNote: weddingObj.rsvpConfig?.giftPolicyNote || '',
      allowPlusOneRequests: weddingObj.rsvpConfig?.allowPlusOneRequests !== false,
      allowMaybeRsvp: weddingObj.rsvpConfig?.allowMaybeRsvp !== false,
      allowDanceOptIn: weddingObj.rsvpConfig?.allowDanceOptIn !== false,
      mealTags: weddingObj.rsvpConfig?.mealTags,
    },
    rsvpFieldPolicy: resolveFrontendRsvpFieldPolicy(weddingObj, hhObj, portalData?.rsvpFieldPolicy),
    aiOcrEnabled: weddingObj.aiOcrEnabled !== false,
    etiquette: (() => {
      const rawEtiq =
        weddingObj.royalHaveliEtiquette ||
        (cover.royalHaveliEtiquette as RoyalHaveliEtiquetteModel | null) ||
        ({} as Partial<RoyalHaveliEtiquetteModel>);
      const defaultInvocation = cover.sacredCrest || resolvedBlessing || '|| श्री गणेशाय नमः ||';
      return {
        invocationLines:
          Array.isArray(rawEtiq?.invocationLines) && rawEtiq.invocationLines.length > 0
            ? rawEtiq.invocationLines
            : [defaultInvocation],
        showGaneshaEmblem: rawEtiq?.showGaneshaEmblem !== false,
        regionalGreeting: rawEtiq?.regionalGreeting || '',
        destinationTagline: rawEtiq?.destinationTagline || '',
        storyEyebrow: rawEtiq?.storyEyebrow || '',
        storyParagraph: rawEtiq?.storyParagraph || '',
        shehnaiPreludeTag: rawEtiq?.shehnaiPreludeTag || '',
        shehnaiPreludeBody: rawEtiq?.shehnaiPreludeBody || '',
        familyLineage: rawEtiq?.familyLineage,
        sideContacts: Array.isArray(rawEtiq?.sideContacts) ? rawEtiq.sideContacts : [],
        closingHierarchy: rawEtiq?.closingHierarchy,
        showCountdown: rawEtiq?.showCountdown !== false,
        showTrivia: rawEtiq?.showTrivia !== false,
      };
    })(),
    triviaGame: (() => {
      const unlockedGames = Array.isArray(unlocked.games) ? unlocked.games : [];
      const pubGames = Array.isArray(cover.publicGames) ? cover.publicGames : [];
      const list = unlockedGames.length > 0 ? unlockedGames : pubGames;
      const picked = list.find((g) => ['trivia', 'predictions', 'this_or_that'].includes(g.type));
      if (!picked || !Array.isArray(picked.questions) || picked.questions.length === 0) {
        return null;
      }
      return {
        _id: String(picked._id),
        type: picked.type,
        title: picked.title || 'Place Your Bets',
        description: picked.description || '',
        isPaused: Boolean((picked as RoyalHaveliGameModel).isPaused),
        myScore: (picked as RoyalHaveliGameModel).myScore,
        questions: picked.questions.map((q) => ({
          questionId: q.questionId,
          prompt: q.prompt,
          options: Array.isArray(q.options) ? q.options : [],
          selectedOptionIndex:
            'selectedOptionIndex' in q && typeof q.selectedOptionIndex === 'number'
              ? q.selectedOptionIndex
              : undefined,
        })),
      };
    })(),

    hasAuthenticatedCeremonies: rawCeremonies.length > 0,
    haldiChapter: haldiSubEvents[0] || null,
    haldiSubEvents,
    sangeetChapter: sangeetSubEvents[0] || null,
    sangeetSubEvents,
    weddingChapter: weddingSubEvents[0] || null,
    weddingSubEvents,
    extraCeremonies,
    allVisibleCeremonies,
    timelineChapters,

    members,
    momentsGallery,
    storyFloatingPhotos,
    sangeetStreetPhotos,
    coupleHighlightImage,
    ourStoryParagraph:
      (weddingObj.royalHaveliEtiquette?.storyParagraph ||
        (cover.royalHaveliEtiquette as RoyalHaveliEtiquetteModel | null)?.storyParagraph ||
        '').trim() ||
      (typeof coupleStoryObj?.headline === 'string' && coupleStoryObj.headline.trim()) ||
      resolvedWelcome ||
      `From quiet chai conversations to lifelong vows, ${partner1} & ${partner2} invite your family to witness their new beginning in ${cover.venueCity}.`,
    hospitality: {
      rooms,
      pickups,
      contacts: helpdeskContacts,
    },
    icsDownloadUrl,
    whatsappShareSummaryUrl: `https://wa.me/?text=${encodeURIComponent(
      `${waMessage} ${buildWeddingHref(host, cover.slug)}`
    )}`,
  };
}

export async function submitRoyalHaveliRsvpMutation(params: {
  slug: string;
  accessToken?: string;
  usePendingTokenRoute?: boolean;
  submittedByMemberId?: string;
  mode: 'attending' | 'maybe' | 'declined' | 'preserve';
  expectedVersion?: number;
  declineBlessingNote?: string;
  songRequest?: string;
  sangeetPerformanceOptIn?: boolean;
  sangeetPerformanceNote?: string;
  guestOrigin?: 'local' | 'outstation' | 'nri';
  needsRoom?: 'unknown' | 'yes' | 'own_stay' | 'not_needed';
  needsPickup?: 'unknown' | 'yes' | 'self_arranged' | 'not_needed';
  earlyArrivalRequested?: boolean;
  lateCheckoutRequested?: boolean;
  applyFirstTravelToAllMembers?: boolean;
  pendingTickets?: Array<{
    storageKey: string;
    fileName?: string;
    mimeType?: string;
    direction?: 'arrival' | 'departure' | 'roundtrip';
  }>;
  memberUpdates?: Array<{
    memberId: string;
    ceremonyRsvps?: Array<{ ceremonyId: string; status: 'attending' | 'maybe' | 'declined' }>;
    attendingCeremonyIds?: string[];
    maybeCeremonyIds?: string[];
    dietaryTags?: string[];
    accessibilityTags?: string[];
    beverageChoice?: string;
    rsvpAnswers?: Record<string, string | boolean | string[]>;
    travelLegs?: Array<{
      direction: 'arrival' | 'departure';
      mode: 'flight' | 'train' | 'bus' | 'road';
      carrierCode?: string;
      arrivalTime?: string;
      departureTime?: string;
      originCity?: string;
      terminalOrStation?: string;
    }>;
  }>;
}): Promise<{
  household: RawHouseholdRecord;
  newVersion?: number;
  zeroOtpSubmitted?: boolean;
  receipt?: PendingRsvpReceipt;
}> {
  const endpoint = `/guest/portal/${encodeURIComponent(params.slug)}/me/rsvp`;
  const tokenEndpoint = params.accessToken
    ? `/guest/portal/${encodeURIComponent(params.slug)}/g/${encodeURIComponent(params.accessToken)}/rsvp`
    : endpoint;
  const bodyPayload: Record<string, unknown> = {
    mode: params.mode,
    ...(typeof params.expectedVersion === 'number' && Number.isFinite(params.expectedVersion)
      ? { expectedVersion: params.expectedVersion }
      : {}),
    ...(params.submittedByMemberId ? { submittedByMemberId: params.submittedByMemberId } : {}),
    ...(params.declineBlessingNote !== undefined ? { declineBlessingNote: params.declineBlessingNote } : {}),
    ...(params.songRequest !== undefined ? { songRequest: params.songRequest } : {}),
    ...(params.sangeetPerformanceOptIn !== undefined
      ? { sangeetPerformanceOptIn: params.sangeetPerformanceOptIn }
      : {}),
    ...(params.sangeetPerformanceNote !== undefined
      ? { sangeetPerformanceNote: params.sangeetPerformanceNote }
      : {}),
    ...(params.guestOrigin !== undefined ? { guestOrigin: params.guestOrigin } : {}),
    ...(params.needsRoom !== undefined ? { needsRoom: params.needsRoom } : {}),
    ...(params.needsPickup !== undefined ? { needsPickup: params.needsPickup } : {}),
    ...(params.earlyArrivalRequested !== undefined
      ? { earlyArrivalRequested: params.earlyArrivalRequested }
      : {}),
    ...(params.lateCheckoutRequested !== undefined
      ? { lateCheckoutRequested: params.lateCheckoutRequested }
      : {}),
    ...(params.applyFirstTravelToAllMembers !== undefined
      ? { applyFirstTravelToAllMembers: params.applyFirstTravelToAllMembers }
      : {}),
    ...(params.pendingTickets && params.pendingTickets.length > 0
      ? { pendingTickets: params.pendingTickets }
      : {}),
    ...(params.memberUpdates ? { memberUpdates: params.memberUpdates } : {}),
  };

  if (params.usePendingTokenRoute && params.accessToken) {
    const res = await weddingApiFetch<{
      household: RawHouseholdRecord;
      version?: number;
      newVersion?: number;
      zeroOtpSubmitted?: boolean;
      receipt?: PendingRsvpReceipt;
    }>(tokenEndpoint, {
      method: 'POST',
      body: JSON.stringify(bodyPayload),
    });
    const newVersion =
      typeof res.newVersion === 'number'
        ? res.newVersion
        : typeof res.version === 'number'
          ? res.version
          : typeof res.household?.__v === 'number'
            ? res.household.__v
            : undefined;
    return {
      household: res.household,
      newVersion,
      zeroOtpSubmitted: Boolean(res.zeroOtpSubmitted),
      receipt: res.receipt,
    };
  }

  try {
    const res = await weddingApiFetch<{
      household: RawHouseholdRecord;
      version?: number;
      newVersion?: number;
      zeroOtpSubmitted?: boolean;
      receipt?: PendingRsvpReceipt;
    }>(endpoint, {
      method: 'POST',
      body: JSON.stringify(bodyPayload),
    });
    const newVersion =
      typeof res.newVersion === 'number'
        ? res.newVersion
        : typeof res.version === 'number'
          ? res.version
          : typeof res.household?.__v === 'number'
            ? res.household.__v
            : typeof res.household?.version === 'number'
              ? res.household.version
              : undefined;
    return {
      household: res.household,
      newVersion,
      zeroOtpSubmitted: Boolean(res.zeroOtpSubmitted),
      receipt: res.receipt,
    };
  } catch (err: unknown) {
    const status = err instanceof WeddingApiError ? err.status : undefined;
    if (params.accessToken && (status === 401 || status === 404)) {
      const res = await weddingApiFetch<{
        household: RawHouseholdRecord;
        version?: number;
        newVersion?: number;
        zeroOtpSubmitted?: boolean;
        receipt?: PendingRsvpReceipt;
      }>(tokenEndpoint, {
        method: 'POST',
        body: JSON.stringify(bodyPayload),
      });
      const newVersion =
        typeof res.newVersion === 'number'
          ? res.newVersion
          : typeof res.version === 'number'
            ? res.version
            : typeof res.household?.__v === 'number'
              ? res.household.__v
              : typeof res.household?.version === 'number'
                ? res.household.version
                : undefined;
      return {
        household: res.household,
        newVersion,
        zeroOtpSubmitted: Boolean(res.zeroOtpSubmitted),
        receipt: res.receipt,
      };
    }
    throw err;
  }
}

export async function uploadRoyalHaveliGuestIdDoc(params: {
  slug: string;
  accessToken?: string;
  isVerified: boolean;
  memberId: string;
  idDocumentType: 'aadhaar_masked' | 'passport' | 'driving_license' | 'voter_id' | 'other';
  file: File;
  consentAccepted: boolean;
}): Promise<{ memberId: string; hasIdDoc: boolean }> {
  const mimeType = params.file.type || 'image/jpeg';
  const signEndpoint =
    params.isVerified || !params.accessToken
      ? `/guest/portal/${encodeURIComponent(params.slug)}/me/upload-url`
      : `/guest/portal/${encodeURIComponent(params.slug)}/g/${encodeURIComponent(params.accessToken)}/pending-id-upload-url`;

  const signed = await weddingApiFetch<{
    uploadUrl: string;
    storageKey: string;
    headers?: Record<string, string>;
  }>(signEndpoint, {
    method: 'POST',
    body: JSON.stringify({
      category: 'id_doc',
      fileName: params.file.name || 'checkin-id.jpg',
      mimeType,
      fileSizeBytes: params.file.size,
    }),
  });

  if (signed.uploadUrl) {
    const putHeaders: Record<string, string> = {
      ...(signed.headers || {}),
      'Content-Type': mimeType,
    };
    const putRes = await fetch(signed.uploadUrl, {
      method: 'PUT',
      headers: putHeaders,
      body: params.file,
    });
    if (!putRes.ok) {
      throw new Error('Could not upload ID document to storage. Please retry or click Skip / Send Later.');
    }
  }

  const commitEndpoint =
    params.isVerified || !params.accessToken
      ? `/guest/portal/${encodeURIComponent(params.slug)}/me/member-docs`
      : `/guest/portal/${encodeURIComponent(params.slug)}/g/${encodeURIComponent(params.accessToken)}/pending-member-docs`;

  const committed = await weddingApiFetch<{ ok: boolean; memberId: string; hasIdDoc: boolean }>(
    commitEndpoint,
    {
      method: 'POST',
      body: JSON.stringify({
        memberId: params.memberId,
        idDocKey: signed.storageKey,
        idDocumentType: params.idDocumentType,
        consentAccepted: params.consentAccepted,
      }),
    }
  );
  return { memberId: committed.memberId, hasIdDoc: Boolean(committed.hasIdDoc) };
}

export interface RoyalHaveliUploadedTicketPreview {
  storageKey: string;
  fileName: string;
  mimeType: string;
  detected: boolean;
  tickets: Array<{
    mode?: 'flight' | 'train' | 'bus' | 'road';
    direction?: 'arrival' | 'departure' | 'roundtrip';
    carrierCode?: string;
    originCity?: string;
    arrivalAtUtc?: string | null;
    departureAtUtc?: string | null;
  }>;
}

export async function uploadAndScanRoyalHaveliTicket(params: {
  slug: string;
  accessToken?: string;
  isVerified: boolean;
  aiOcrEnabled: boolean;
  file: File;
}): Promise<RoyalHaveliUploadedTicketPreview> {
  const mimeType = params.file.type || 'application/pdf';
  const signEndpoint =
    params.isVerified || !params.accessToken
      ? `/guest/portal/${encodeURIComponent(params.slug)}/me/upload-url`
      : `/guest/portal/${encodeURIComponent(params.slug)}/g/${encodeURIComponent(params.accessToken)}/pending-ticket-upload-url`;

  const signed = await weddingApiFetch<{
    uploadUrl: string;
    storageKey: string;
    headers?: Record<string, string>;
  }>(signEndpoint, {
    method: 'POST',
    body: JSON.stringify({
      category: 'travel_ticket',
      fileName: params.file.name || 'travel-ticket.pdf',
      mimeType,
      fileSizeBytes: params.file.size,
    }),
  });

  if (signed.uploadUrl) {
    const putHeaders: Record<string, string> = {
      ...(signed.headers || {}),
      'Content-Type': mimeType,
    };
    const putRes = await fetch(signed.uploadUrl, {
      method: 'PUT',
      headers: putHeaders,
      body: params.file,
    });
    if (!putRes.ok) {
      throw new Error('Could not upload travel ticket. You can still enter flight details manually.');
    }
  }

  let detected = false;
  let tickets: RoyalHaveliUploadedTicketPreview['tickets'] = [];
  if (params.aiOcrEnabled) {
    const previewEndpoint =
      params.isVerified || !params.accessToken
        ? `/guest/portal/${encodeURIComponent(params.slug)}/me/tickets/ocr-preview`
        : `/guest/portal/${encodeURIComponent(params.slug)}/g/${encodeURIComponent(params.accessToken)}/pending-ticket-ocr-preview`;
    try {
      const res = await weddingApiFetch<{
        detected?: boolean;
        ticket?: any;
        tickets?: any[];
      }>(previewEndpoint, {
        method: 'POST',
        body: JSON.stringify({
          storageKey: signed.storageKey,
          fileName: params.file.name,
          mimeType,
        }),
      });
      const list =
        Array.isArray(res?.tickets) && res.tickets.length > 0
          ? res.tickets
          : res?.ticket
          ? [res.ticket]
          : [];
      detected = Boolean(res?.detected && list.length > 0);
      tickets = list;
    } catch {
      detected = false;
    }
  }

  return {
    storageKey: signed.storageKey,
    fileName: params.file.name || 'travel-ticket.pdf',
    mimeType,
    detected,
    tickets,
  };
}

export function downloadCeremonyIcs(ceremony: RoyalHaveliCeremonyItem, partner1: string, partner2: string) {
  const pad = (n: number) => String(n).padStart(2, '0');
  const toIcsUtc = (iso: string) => {
    const d = new Date(iso);
    if (!Number.isFinite(d.getTime())) return '';
    return (
      d.getUTCFullYear() +
      pad(d.getUTCMonth() + 1) +
      pad(d.getUTCDate()) +
      'T' +
      pad(d.getUTCHours()) +
      pad(d.getUTCMinutes()) +
      pad(d.getUTCSeconds()) +
      'Z'
    );
  };
  const start = toIcsUtc(ceremony.startTime);
  const end = toIcsUtc(ceremony.endTime) || start;
  const uid = `rh-${ceremony.id}-${Date.now()}@weds.tharo.tech`;
  const esc = (s: string) =>
    s.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\n/g, '\\n');
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Tharo Wedding OS//Royal Haveli//EN',
    'CALSCALE:GREGORIAN',
    'BEGIN:VEVENT',
    `UID:${uid}`,
    `DTSTAMP:${toIcsUtc(new Date().toISOString())}`,
    `DTSTART:${start}`,
    `DTEND:${end}`,
    `SUMMARY:${esc(`${partner1} & ${partner2} — ${ceremony.title}`)}`,
    `LOCATION:${esc(ceremony.venueName)}`,
    `DESCRIPTION:${esc(`Dress Code: ${ceremony.dressCode}${ceremony.programNotes ? ` | ${ceremony.programNotes}` : ''}`)}`,
    'END:VEVENT',
    'END:VCALENDAR',
  ].join('\r\n');

  const blob = new Blob([lines], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${ceremony.title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.ics`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
