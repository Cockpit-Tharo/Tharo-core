import { Schema, Document, Types } from 'mongoose';
import { getWeddingModel } from '../db/weddingConnection';
import { IThemeTokens } from './ThemePreset';
import type { IHospitalitySheetConfig } from '../utils/hospitalityConfig';

export type WeddingStatus = 'draft' | 'active' | 'live' | 'post_wedding' | 'archived';

export type WeddingCommunity =
  | 'hindu'
  | 'jain'
  | 'sikh'
  | 'muslim'
  | 'christian'
  | 'interfaith'
  | 'other';

export type WeddingMode = 'destination' | 'local';

export interface IHospitalityDirectory {
  hotelDeskPhone?: string;
  transportDeskPhone?: string;
  medicalDeskPhone?: string;
  plannerConciergePhone?: string;
}

export type WeddingVenueSetting =
  | 'palace_fort'
  | 'beach_resort'
  | 'hills_garden'
  | 'temple_heritage'
  | 'city_banquet';

export type WeddingInviteCardMode = 'layered_theme' | 'full_custom_designer';
export type WeddingInviteHeroMode = 'video' | 'image_carousel' | 'web_theme';

export interface IInviteHeroVideo {
  storageKey: string;
  posterStorageKey: string;
  mimeType: 'video/mp4';
  sizeBytes: number;
  durationSec?: number;
  width?: number;
  height?: number;
  aspectRatio?: '9:16' | '4:5' | '16:9';
  hasAudio: boolean;
  deliveryMode?: 'progressive_mp4' | 'hls_r2';
  hlsManifestKey?: string;
}

export interface IInviteHeroSlide {
  id: string;
  order: number;
  storageKey: string;
  mimeType: string;
  width?: number;
  height?: number;
  sizeBytes?: number;
  scope: 'all' | 'cover' | 'ceremony' | 'closing';
  ceremonyId?: Types.ObjectId | null;
  altText?: string;
}

export interface IInviteHeroOverride {
  id: string;
  targetType: 'guest_group' | 'function_group' | 'invite_tier';
  targetId: string;
  priority?: number;
  heroMode: 'video' | 'image_carousel';
  video?: IInviteHeroVideo | null;
  slides?: IInviteHeroSlide[];
  updatedAt?: Date;
}

export interface IHostSupportDirectoryItem {
  id: string;
  name: string;
  responsibilityTag: string;
  propertyScope?: string;
  phoneE164: string;
}

export interface IWeddingPermitItem {
  id: string;
  permitType: string;
  referenceNo?: string;
  validUntil?: Date | null;
  cutoffTime?: string;
  fileStorageKey?: string;
  notes?: string;
}

export interface IDesignerPaletteOverrides {
  background?: string;
  surface?: string;
  primary?: string;
  accent?: string;
  ink?: string;
  mutedInk?: string;
}

export interface IHostDesignRequest {
  themeKey?: string;
  sacredCrest?: string;
  venueSetting?: WeddingVenueSetting;
  note?: string;
  requestedAt?: Date;
  requestedByName?: string;
  status: 'pending' | 'published' | 'declined';
}

export type InviteScope = 'individual' | 'couple' | 'sahparivar' | 'named_only';

export interface IFunctionGroupConfig {
  groupId: string;
  /** @deprecated Legacy alias read-mapped into groupId. */
  tierId?: string;
  label: string;
  description?: string;
  ceremonyIds: Types.ObjectId[];
  defaultInviteScope: InviteScope;
  defaultSeatCap: number;
  questionVisibility: {
    showStayNeeded: boolean;
    showTravelArrival: boolean;
    showAccessibility: boolean;
  };
  sortOrder: number;
}

/** @deprecated Prefer IFunctionGroupConfig. */
export type IInviteTierConfig = IFunctionGroupConfig;

export interface IDietaryOptionConfig {
  key: string;
  label: string;
  description?: string;
  enabled: boolean;
  isChauviharEarlyMeal?: boolean;
  isNonVeg?: boolean;
  sortOrder: number;
}

export interface IHospQuestionConfig {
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
  groupHeading?: string;
}

export interface IRoyalHaveliMediaSlotItem {
  storageKey: string;
  caption?: string;
}

export interface IRoyalHaveliMediaConfig {
  storyPortraitKey?: string;
  ambientAudioKey?: string;
  baraatStripKeys?: IRoyalHaveliMediaSlotItem[];
  shehnaiStripKeys?: IRoyalHaveliMediaSlotItem[];
  gallerySlotKeys?: {
    mehndi?: IRoyalHaveliMediaSlotItem[];
    myra?: IRoyalHaveliMediaSlotItem[];
    reception?: IRoyalHaveliMediaSlotItem[];
  };
  albumKeys?: IRoyalHaveliMediaSlotItem[];
}

export interface IRoyalHaveliEtiquetteConfig {
  invocationLines?: string[];
  showGaneshaEmblem?: boolean;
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
  sideContacts?: Array<{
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
  showCountdown?: boolean;
  showTrivia?: boolean;
}

export interface IHostPermissions {
  canOverrideCeremonies: boolean;
  canSendBroadcasts: boolean;
  canApproveThemes: boolean;
  canModerateMoments: boolean;
  canManageGuestRequests: boolean;
  // Granular view-only visibility toggles (Host Portal)
  showDashboardRsvpKpis?: boolean;
  showDashboardRoomsKpi?: boolean;
  showDashboardArrivalsKpi?: boolean;
  showDashboardLiveCeremony?: boolean;
  showDashboardRecentUpdates?: boolean;
  showGuestsTab?: boolean;
  allowHostCallPrimaryContact?: boolean;
  showGuestDietary?: boolean;
  showGuestTierAndTags?: boolean;
  showGuestArrivalRoomBadges?: boolean;
  showSojournArrivals?: boolean;
  showSojournDriverCall?: boolean;
  showSojournRooms?: boolean;
  showSojournCheckInKey?: boolean;
  showSojournHamper?: boolean;
  showEventsTab?: boolean;
  showEventsHeadcount?: boolean;
  showEventsDressCodeWayfinding?: boolean;
  showSupportTab?: boolean;
  showSupportGuestIssues?: boolean;
  allowHostLogIssue?: boolean;
}

export const DEFAULT_HOST_PERMISSIONS: IHostPermissions = {
  canOverrideCeremonies: false,
  canSendBroadcasts: false,
  canApproveThemes: true,
  canModerateMoments: true,
  canManageGuestRequests: true,
  showDashboardRsvpKpis: true,
  showDashboardRoomsKpi: true,
  showDashboardArrivalsKpi: true,
  showDashboardLiveCeremony: true,
  showDashboardRecentUpdates: true,
  showGuestsTab: true,
  allowHostCallPrimaryContact: true,
  showGuestDietary: true,
  showGuestTierAndTags: true,
  showGuestArrivalRoomBadges: true,
  showSojournArrivals: true,
  showSojournDriverCall: true,
  showSojournRooms: true,
  showSojournCheckInKey: true,
  showSojournHamper: true,
  showEventsTab: true,
  showEventsHeadcount: true,
  showEventsDressCodeWayfinding: true,
  showSupportTab: true,
  showSupportGuestIssues: true,
  allowHostLogIssue: false,
};

export type SectionNoteKey = 'meals' | 'drinks' | 'rooms' | 'travel' | 'general';

export type PlannerRsvpCanvasKey =
  | 'function_groups'
  | 'rsvp_questions'
  | 'meals_drinks'
  | 'travel_privacy';

export type GuestRsvpSectionKey =
  | 'ceremonies'
  | 'meals'
  | 'stay_travel'
  | 'questions'
  | 'extras'
  | 'gift_helpdesk'
  | 'general';

export interface ISectionNoteConfig {
  enabled: boolean;
  label: string;
  placeholder: string;
  required?: boolean;
}

export interface IWeddingRsvpConfig {
  presetSource?: string;
  rsvpDeadline?: Date | null;
  lockRsvpAfterDeadline?: boolean;
  askMeals?: boolean;
  mealQuestionLabel?: string;
  askFoodAllergies?: boolean;
  sectionNotes?: Partial<Record<SectionNoteKey, ISectionNoteConfig>>;
  plannerCanvasOrder?: PlannerRsvpCanvasKey[];
  guestSectionOrder?: GuestRsvpSectionKey[];
  dietaryOptions: IDietaryOptionConfig[];
  beverageConfig: {
    enabled: boolean;
    label: string;
    options: Array<{ key: string; label: string; enabled: boolean }>;
  };
  questions: IHospQuestionConfig[];
  allowMomentsViewerSharing: boolean;
  momentsViewerCapPerHousehold: number;
  allowDeclinedGuestMomentsAccess: boolean;
  collectDeclineBlessings?: boolean;
  livestreamUrl?: string;
  prepReminderEnabled?: boolean;
  prepReminderLeadMinutes?: number;
  gate3TravelFilterEnabled?: boolean;
  transitBufferMinutes?: number;
  minAttendanceWindowMinutes?: number;
  songRequestEnabled?: boolean;
  wheelchairToggleEnabled?: boolean;
  cribToggleEnabled?: boolean;
  giftPolicy?: 'none' | 'blessings_only' | 'no_boxed_gifts' | 'registry' | 'custom';
  giftPolicyNote?: string;
  giftRegistryUrl?: string;
  requireIdProofForOutstation?: boolean;
  hidePrivateVenuesUntilRsvp?: boolean;
  functionGroupsConfigured?: boolean;
  askHotelStay?: boolean;
  askPickupNeed?: boolean;
  allowTicketUploadInRsvp?: boolean;
  allowPlusOneRequests?: boolean;
  allowMaybeRsvp?: boolean;
  allowDanceOptIn?: boolean;
  autoRsvpNudgeEnabled?: boolean;
  autoRoomRevealGuardEnabled?: boolean;
  mealTags?: string[];
  hotelCheckInHour?: number; // Default: 14 (2:00 PM venue local time)
  hotelCheckInMinute?: number; // Default: 0 (0 or 30)
  hotelCheckOutHour?: number; // Default: 11 (11:00 AM venue local time)
  hotelCheckOutMinute?: number; // Default: 0 (0 or 30)
  hotelCheckoutNote?: string;
}

export type WeddingGuideCategory = 'arrival' | 'weather' | 'attire' | 'venue' | 'faq';

export interface IWeddingGuideItem {
  itemId: string;
  category: WeddingGuideCategory;
  title: string;
  summary: string;
  linkUrl?: string;
}

export type HelpdeskContactCategory =
  | 'medical_wheelchair'
  | 'hotel_desk'
  | 'transport'
  | 'planner_desk'
  | 'emergency';

export interface IHelpdeskContact {
  contactId: string;
  category: HelpdeskContactCategory;
  label: string;
  contactName: string;
  phoneE164: string;
  deskLocation?: string;
  notes?: string;
  enabled?: boolean;
}

export interface IToneCopyLocaleBlock {
  blessingHeader: string;
  greeting: string;
  welcomeLine: string;
  rsvpPrompt: string;
  thankYou: string;
  whatsappClosing: string;
  arrivalWelcome: string;
}

export interface IHotelDeskLink {
  _id: Types.ObjectId;
  hotelName: string;
  token: string;
  pinHash?: string;
  hasPin: boolean;
  enabled: boolean;
  useWeddingDefault?: boolean;
  customConfig?: IHospitalitySheetConfig;
  createdAt: Date;
  rotatedAt?: Date;
  revokedAt?: Date;
}

export interface ICoupleStoryMilestone {
  id: string;
  title: string;
  dateLabel: string;
  description: string;
  photoStorageKey?: string;
  sortOrder: number;
}

export interface ICoupleStoryPerson {
  id: string;
  side: 'bride' | 'groom';
  name: string;
  relationLabel: string;
  shortBio?: string;
  photoStorageKey?: string;
  sortOrder: number;
}

export interface IWeddingCoupleStory {
  enabled: boolean;
  headline: string;
  milestones: ICoupleStoryMilestone[];
  keyPeople: ICoupleStoryPerson[];
}

export interface IWedding extends Document {
  agencyId: Types.ObjectId;
  title: string;
  coupleNames: {
    partner1: string;
    partner2: string;
    partner1Role?: 'bride' | 'groom' | 'partner';
    partner2Role?: 'bride' | 'groom' | 'partner';
  };
  parentsNames?: {
    brideFather?: string;
    brideMother?: string;
    groomFather?: string;
    groomMother?: string;
    brideParents?: string;
    groomParents?: string;
  };
  hashtag?: string;
  estimatedGuests?: number;
  estimatedRoomBlocks?: number;
  subdomainSlug: string;
  customDomain?: string | null;
  startDate: Date;
  endDate: Date;
  weddingMode?: WeddingMode;
  community?: WeddingCommunity;
  customCommunityLabel?: string;
  dietaryPreset?: 'pure_veg' | 'jain' | 'non_veg_bar' | 'custom';
  dietaryPresets?: string[];
  venueCountry?: string;
  venueName?: string;
  venueMapUrl?: string;
  venueCity: string;
  setupChecklistDismissed?: boolean;
  venueSetting: WeddingVenueSetting;
  sacredCrest?: string;
  hospitalityDeskPhoneE164?: string;
  hospitalityDirectory?: IHospitalityDirectory;
  venueTimezone?: string;
  helpdeskContacts?: IHelpdeskContact[];
  weddingGuideItems?: IWeddingGuideItem[];
  allowCrewWatermarkedIdView?: boolean;
  aiOcrEnabled?: boolean;
  maskSensitiveIds?: boolean;
  privacyContactEmail?: string;
  privacyContactPhoneE164?: string;
  leadPartnerName?: string;
  leadPartnerPhoneE164?: string;
  leadPartnerUserId?: Types.ObjectId | null;
  themeConfirmedByHost?: boolean;
  themeConfirmedAt?: Date | null;
  hostPermissions?: IHostPermissions;
  hostSideIsolation?: boolean;
  hostSideIsolationEnabled?: boolean;
  hostPortalEnabled?: boolean;
  hostPortalPublishedAt?: Date | null;
  hostOtpRequired?: boolean;
  hidePendingGuestNames?: boolean;
  hostSupportDirectory?: IHostSupportDirectoryItem[];
  permits?: IWeddingPermitItem[];
  lifecycleStatus?: 'active' | 'completed';
  completedAt?: Date | null;
  tableQrToken?: string;
  tableQrEnabled?: boolean;
  catererLinkToken?: string;
  catererLinkEnabled?: boolean;
  hotelDeskLinks?: IHotelDeskLink[];
  hospitalityConfig?: IHospitalitySheetConfig;
  hostIntake?: {
    status: 'not_started' | 'submitted' | 'applied';
    submittedAt?: Date;
    submittedByName?: string;
    brideFather?: string;
    brideMother?: string;
    groomFather?: string;
    groomMother?: string;
    brideParents?: string;
    groomParents?: string;
    sacredCrest?: string;
    giftPolicy?: 'none' | 'blessings_only' | 'no_boxed_gifts' | 'custom';
    giftPolicyNote?: string;
    ritualsNote?: string;
    dietaryNote?: string;
    appliedAt?: Date;
  };
  officialAlbumUrl?: string;
  officialAlbumLabel?: string;
  wabaAddonUnlocked?: boolean;
  guestCapBoost?: number;
  wabaOverride?: {
    useAgencyDefault: boolean;
    senderMode?: 'agency_default' | 'dedicated_cloud_api' | 'host_coex';
    wabaEntryId?: string;
    label?: string;
    brandName?: string;
    wabaId?: string;
    phoneNumberId?: string;
    displayPhoneNumber?: string;
    accessToken?: string;
    coExEnabled?: boolean;
    connectionStatus?: 'connected' | 'offboarded_reconnecting' | 'disconnected';
    offboardedAt?: Date;
    lastCoexActivityAt?: Date;
    portfolioMessagingLimit?: string;
    portfolioMessagingLimitUpdatedAt?: Date;
    verifiedName?: string;
    pendingDisplayName?: string;
    nameStatus?: string;
    newNameStatus?: string;
    displayNameApprovedAt?: Date;
    monthlyServiceReplyMonth?: string;
    monthlyServiceReplyCount?: number;
    businessProfile?: {
      about?: string;
      description?: string;
      profilePictureUrl?: string;
      updatedAt?: Date;
    };
  };
  dailyHostDigestEnabled?: boolean;
  dailyHostDigestTime?: string;
  dailyHostDigestLastSentDateKey?: string;
  dailyHostDigestLastMetrics?: Record<
    string,
    { rsvpYes: number; rsvpDeclined: number; pendingRequests: number; pendingPhotos: number }
  >;
  vendorSnapshots?: {
    catererPhoneE164?: string;
    catererT24Enabled?: boolean;
    catererT6Enabled?: boolean;
    hotelDeskSnapshotsEnabled?: boolean;
    lastCatererT24SentKey?: string;
    lastCatererT6SentKey?: string;
    lastHotelT24SentKey?: string;
  };
  pipoConfig?: {
    conciergeEnabled: boolean;
    culturalTone: 'warm_en' | 'marwari_en' | 'jain_en' | 'gujarati_en' | 'punjabi_en' | 'hi';
    allowGuestRsvpUpdates: boolean;
    quietHoursEnabled: boolean;
  };
  coupleStory?: IWeddingCoupleStory;
  galleryOptInPhones?: Array<{
    phoneE164: string;
    guestName?: string;
    optedInAt: Date;
  }>;
  isDemo: boolean;
  demoSeedVersion?: number;
  isPublished: boolean;
  status: WeddingStatus;
  activeCeremonyId?: Types.ObjectId | null;
  liveOverride: {
    mode: 'auto' | 'pinned' | 'delayed';
    pinnedCeremonyId?: Types.ObjectId | null;
    delayMinutes: number;
    cascadeApplied: boolean;
    reason?: string;
    updatedAt?: Date;
    updatedByUserId?: Types.ObjectId;
  };
  themePresetKey: string;
  inviteCardMode?: WeddingInviteCardMode;
  inviteHeroMode?: WeddingInviteHeroMode;
  inviteHeroVideo?: IInviteHeroVideo | null;
  inviteHeroSlides?: IInviteHeroSlide[];
  inviteHeroOverrides?: IInviteHeroOverride[];
  inviteHeroHostDraft?: Record<string, any> | null;
  baseThemeTokens: IThemeTokens;
  postWeddingThemeTokens?: IThemeTokens;
  customCrestUrl?: string;
  customCoverBannerUrl?: string;
  backdropWebpKey?: string;
  archFrameWebpKey?: string;
  crestWebpKey?: string;
  royalHaveliMedia?: IRoyalHaveliMediaConfig;
  royalHaveliEtiquette?: IRoyalHaveliEtiquetteConfig;
  customPaletteOverrides?: IDesignerPaletteOverrides;
  hostDesignRequest?: IHostDesignRequest;
  customInviteMedia: {
    url?: string;
    storageKey?: string;
    mediaType?: 'image' | 'pdf' | 'video';
    status: 'none' | 'host_draft' | 'published';
    uploadedByRole?: 'planner' | 'host';
    ceremonyPageMap?: Record<string, number>;
    updatedAt?: Date;
  };
  eSignApproval: {
    approved: boolean;
    approvedAt?: Date;
    approvedByUserId?: Types.ObjectId;
    approvedByName?: string;
    snapshotHash?: string;
    snapshot?: Record<string, any>;
  };
  defaultLocale: string;
  enabledLocales: string[];
  tonePackKey: string;
  toneCopy: {
    default: IToneCopyLocaleBlock;
    locales?: Record<string, Partial<IToneCopyLocaleBlock>>;
  };
  guestCamMode: 'auto_live' | 'approve_first';
  postWeddingGalleryOpenToAll: boolean;
  functionGroups?: IFunctionGroupConfig[];
  /** @deprecated Legacy storage field read-mapped via readWeddingFunctionGroups(). */
  inviteTiers?: any[];
  rsvpConfig?: IWeddingRsvpConfig;
  idRetentionDays: number; // Default: 10 days post-wedding for sensitive ID docs & travel tickets
  galleryRetentionDays: number; // Default: 45 days post-wedding for BTS & wedding photos/ZIPs
  retentionState: {
    idReminderSentAt?: Date | null;
    idPurgedAt?: Date | null;
    idReminderScheduledFor?: Date | null;
    idPurgeScheduledFor?: Date | null;
    galleryReminderSentAt?: Date | null;
    mediaPurgedAt?: Date | null;
    galleryReminderScheduledFor?: Date | null;
    galleryPurgeScheduledFor?: Date | null;
  };
  masterArchive: {
    status: 'idle' | 'building' | 'ready' | 'failed';
    storageKey?: string;
    fileCount?: number;
    builtAt?: Date;
    startedAt?: Date;
    consentAcceptedAt?: Date;
    consentedByUserId?: Types.ObjectId;
    error?: string;
  };
  createdAt: Date;
  updatedAt: Date;
}

const ToneCopyBlockSchema = new Schema<IToneCopyLocaleBlock>(
  {
    blessingHeader: { type: String, default: '' },
    greeting: { type: String, default: 'Namaste, {salutation} {householdName}!' },
    welcomeLine: { type: String, default: 'We are delighted to invite your family to celebrate with us.' },
    rsvpPrompt: { type: String, default: 'Please confirm your presence below.' },
    thankYou: { type: String, default: 'Thank you for blessing our celebration!' },
    whatsappClosing: { type: String, default: 'With warm regards' },
    arrivalWelcome: { type: String, default: 'Welcome! Here are your stay and ceremony details.' },
  },
  { _id: false }
);

const ThemeTokenInlineSchema = new Schema<IThemeTokens>(
  {
    background: { type: String, required: true },
    surface: { type: String, required: true },
    primary: { type: String, required: true },
    accent: { type: String, required: true },
    ink: { type: String, required: true },
    mutedInk: { type: String, required: true },
    motifAsset: { type: String, required: true },
    headerBanner: { type: String },
  },
  { _id: false }
);

const FunctionGroupSubSchema = new Schema<IFunctionGroupConfig>(
  {
    groupId: { type: String, required: true, trim: true },
    tierId: { type: String, trim: true },
    label: { type: String, required: true, trim: true },
    description: { type: String, trim: true },
    ceremonyIds: { type: [Schema.Types.ObjectId], default: [] },
    defaultInviteScope: {
      type: String,
      enum: ['individual', 'couple', 'sahparivar', 'named_only'],
      default: 'sahparivar',
    },
    defaultSeatCap: { type: Number, default: 4, min: 1, max: 30 },
    questionVisibility: {
      showStayNeeded: { type: Boolean, default: true },
      showTravelArrival: { type: Boolean, default: true },
      showAccessibility: { type: Boolean, default: true },
    },
    sortOrder: { type: Number, default: 0 },
  },
  { _id: false }
);

const HospitalityColumnsSchema = new Schema(
  {
    roomDetails: { type: Boolean, default: true },
    guestDetails: { type: Boolean, default: true },
    stayAndArrival: { type: Boolean, default: true },
    welcomeHamper: { type: Boolean, default: true },
    hamperDetails: { type: Boolean, default: true },
    keyHandover: { type: Boolean, default: true },
    idProofKyc: { type: Boolean, default: true },
    accessibility: { type: Boolean, default: true },
    dietaryAndAllergy: { type: Boolean, default: false },
    departureFlight: { type: Boolean, default: false },
  },
  { _id: false }
);

const HospitalitySheetConfigSchema = new Schema(
  {
    columns: { type: HospitalityColumnsSchema, default: () => ({}) },
    defaultRowScope: {
      type: String,
      enum: ['all', 'assigned', 'early_checkin', 'hampers_pending', 'keys_pending', 'missing_id'],
      default: 'all',
    },
    includeUnassignedIdsInAllZip: { type: Boolean, default: true },
    allowDeskHamperEdit: { type: Boolean, default: true },
    allowDeskKeyHandover: { type: Boolean, default: true },
  },
  { _id: false }
);

const HotelDeskLinkSchema = new Schema<IHotelDeskLink>(
  {
    hotelName: { type: String, required: true, trim: true, maxlength: 140 },
    token: { type: String, required: true, trim: true },
    pinHash: { type: String, trim: true },
    hasPin: { type: Boolean, default: false },
    enabled: { type: Boolean, default: true },
    useWeddingDefault: { type: Boolean, default: true },
    customConfig: { type: HospitalitySheetConfigSchema },
    createdAt: { type: Date, default: Date.now },
    rotatedAt: { type: Date },
    revokedAt: { type: Date },
  },
  { _id: true }
);

const WeddingSchema = new Schema<IWedding>(
  {
    agencyId: { type: Schema.Types.ObjectId, required: true, index: true },
    title: { type: String, required: true, trim: true },
    coupleNames: {
      partner1: { type: String, required: true, trim: true },
      partner2: { type: String, required: true, trim: true },
      partner1Role: { type: String, enum: ['bride', 'groom', 'partner'], default: 'bride' },
      partner2Role: { type: String, enum: ['bride', 'groom', 'partner'], default: 'groom' },
    },
    parentsNames: {
      brideFather: { type: String, trim: true },
      brideMother: { type: String, trim: true },
      groomFather: { type: String, trim: true },
      groomMother: { type: String, trim: true },
      brideParents: { type: String, trim: true },
      groomParents: { type: String, trim: true },
    },
    hashtag: { type: String, trim: true, maxlength: 64 },
    estimatedGuests: { type: Number, min: 0, max: 50000 },
    estimatedRoomBlocks: { type: Number, min: 0, max: 10000 },
    subdomainSlug: { type: String, required: true, unique: true, lowercase: true, trim: true },
    customDomain: { type: String, default: undefined, lowercase: true, trim: true },
    startDate: { type: Date, required: true },
    endDate: { type: Date, required: true },
    weddingMode: { type: String, enum: ['destination', 'local'], default: 'destination' },
    community: {
      type: String,
      enum: ['hindu', 'jain', 'sikh', 'muslim', 'christian', 'interfaith', 'other'],
      default: 'hindu',
    },
    customCommunityLabel: { type: String, trim: true },
    dietaryPreset: {
      type: String,
      enum: ['pure_veg', 'jain', 'non_veg_bar', 'custom'],
      default: 'custom',
    },
    dietaryPresets: {
      type: [String],
      default: [],
    },
    venueCountry: { type: String, trim: true, uppercase: true, default: 'IN' },
    venueName: { type: String, trim: true },
    venueMapUrl: { type: String, trim: true },
    venueCity: { type: String, required: true, trim: true },
    setupChecklistDismissed: { type: Boolean, default: false },
    venueSetting: {
      type: String,
      enum: ['palace_fort', 'beach_resort', 'hills_garden', 'temple_heritage', 'city_banquet'],
      default: 'city_banquet',
    },
    sacredCrest: { type: String, trim: true, default: '' },
    hospitalityDeskPhoneE164: { type: String },
    hospitalityDirectory: {
      hotelDeskPhone: { type: String, trim: true },
      transportDeskPhone: { type: String, trim: true },
      medicalDeskPhone: { type: String, trim: true },
      plannerConciergePhone: { type: String, trim: true },
    },
    venueTimezone: { type: String, trim: true, default: 'Asia/Kolkata' },
    helpdeskContacts: {
      type: [
        {
          _id: false,
          contactId: { type: String, required: true, trim: true },
          category: {
            type: String,
            enum: ['medical_wheelchair', 'hotel_desk', 'transport', 'planner_desk', 'emergency'],
            required: true,
          },
          label: { type: String, required: true, trim: true },
          contactName: { type: String, required: true, trim: true },
          phoneE164: { type: String, required: true, trim: true },
          deskLocation: { type: String, trim: true },
          notes: { type: String, trim: true },
          enabled: { type: Boolean, default: true },
        },
      ],
      default: [],
    },
    weddingGuideItems: {
      type: [
        {
          _id: false,
          itemId: { type: String, required: true, trim: true },
          category: {
            type: String,
            enum: ['arrival', 'weather', 'attire', 'venue', 'faq'],
            default: 'faq',
          },
          title: { type: String, required: true, trim: true },
          summary: { type: String, required: true, trim: true },
          linkUrl: { type: String, trim: true },
        },
      ],
      default: [],
    },
    allowCrewWatermarkedIdView: { type: Boolean, default: false },
    aiOcrEnabled: { type: Boolean, default: true },
    maskSensitiveIds: { type: Boolean, default: true },
    privacyContactEmail: { type: String, trim: true, lowercase: true },
    privacyContactPhoneE164: { type: String, trim: true },
    leadPartnerName: { type: String, trim: true },
    leadPartnerPhoneE164: { type: String, trim: true },
    leadPartnerUserId: { type: Schema.Types.ObjectId, default: null },
    themeConfirmedByHost: { type: Boolean, default: false },
    themeConfirmedAt: { type: Date, default: null },
    hostPermissions: {
      canOverrideCeremonies: { type: Boolean, default: false },
      canSendBroadcasts: { type: Boolean, default: false },
      canApproveThemes: { type: Boolean, default: true },
      canModerateMoments: { type: Boolean, default: true },
      canManageGuestRequests: { type: Boolean, default: true },
      showDashboardRsvpKpis: { type: Boolean, default: true },
      showDashboardRoomsKpi: { type: Boolean, default: true },
      showDashboardArrivalsKpi: { type: Boolean, default: true },
      showDashboardLiveCeremony: { type: Boolean, default: true },
      showDashboardRecentUpdates: { type: Boolean, default: true },
      showGuestsTab: { type: Boolean, default: true },
      allowHostCallPrimaryContact: { type: Boolean, default: true },
      showGuestDietary: { type: Boolean, default: true },
      showGuestTierAndTags: { type: Boolean, default: true },
      showGuestArrivalRoomBadges: { type: Boolean, default: true },
      showSojournArrivals: { type: Boolean, default: true },
      showSojournDriverCall: { type: Boolean, default: true },
      showSojournRooms: { type: Boolean, default: true },
      showSojournCheckInKey: { type: Boolean, default: true },
      showSojournHamper: { type: Boolean, default: true },
      showEventsTab: { type: Boolean, default: true },
      showEventsHeadcount: { type: Boolean, default: true },
      showEventsDressCodeWayfinding: { type: Boolean, default: true },
      showSupportTab: { type: Boolean, default: true },
      showSupportGuestIssues: { type: Boolean, default: true },
      allowHostLogIssue: { type: Boolean, default: false },
    },
    hostSideIsolation: { type: Boolean, default: false },
    hostSideIsolationEnabled: { type: Boolean, default: false },
    hostPortalEnabled: { type: Boolean, default: true },
    hostPortalPublishedAt: { type: Date, default: null },
    hostOtpRequired: { type: Boolean, default: true },
    hidePendingGuestNames: { type: Boolean, default: false },
    hostSupportDirectory: { type: [Schema.Types.Mixed], default: [] },
    permits: { type: [Schema.Types.Mixed], default: [] },
    lifecycleStatus: { type: String, enum: ['active', 'completed'], default: 'active' },
    completedAt: { type: Date, default: null },
    tableQrToken: { type: String, trim: true },
    tableQrEnabled: { type: Boolean, default: true },
    catererLinkToken: { type: String, trim: true },
    catererLinkEnabled: { type: Boolean, default: false },
    hotelDeskLinks: { type: [HotelDeskLinkSchema], default: [] },
    hospitalityConfig: { type: HospitalitySheetConfigSchema, default: () => ({}) },
    hostIntake: {
      status: {
        type: String,
        enum: ['not_started', 'submitted', 'applied'],
        default: 'not_started',
      },
      submittedAt: { type: Date },
      submittedByName: { type: String, trim: true },
      brideFather: { type: String, trim: true },
      brideMother: { type: String, trim: true },
      groomFather: { type: String, trim: true },
      groomMother: { type: String, trim: true },
      brideParents: { type: String, trim: true },
      groomParents: { type: String, trim: true },
      sacredCrest: { type: String, trim: true },
      giftPolicy: {
        type: String,
        enum: ['none', 'blessings_only', 'no_boxed_gifts', 'custom'],
      },
      giftPolicyNote: { type: String, trim: true },
      ritualsNote: { type: String, trim: true },
      dietaryNote: { type: String, trim: true },
      appliedAt: { type: Date },
    },
    officialAlbumUrl: { type: String, trim: true },
    officialAlbumLabel: { type: String, trim: true },
    wabaAddonUnlocked: { type: Boolean, default: false },
    guestCapBoost: { type: Number, default: 0, min: 0 },
    wabaOverride: {
      useAgencyDefault: { type: Boolean, default: true },
      senderMode: {
        type: String,
        enum: ['agency_default', 'dedicated_cloud_api', 'host_coex'],
        default: 'agency_default',
      },
      wabaEntryId: { type: String, trim: true },
      label: { type: String, trim: true },
      brandName: { type: String, trim: true },
      wabaId: { type: String, trim: true },
      phoneNumberId: { type: String, trim: true },
      displayPhoneNumber: { type: String, trim: true },
      accessToken: { type: String },
      coExEnabled: { type: Boolean, default: true },
      connectionStatus: {
        type: String,
        enum: ['connected', 'offboarded_reconnecting', 'disconnected'],
        default: 'connected',
      },
      offboardedAt: { type: Date },
      lastCoexActivityAt: { type: Date },
      portfolioMessagingLimit: { type: String, trim: true },
      portfolioMessagingLimitUpdatedAt: { type: Date },
      verifiedName: { type: String, trim: true },
      pendingDisplayName: { type: String, trim: true },
      nameStatus: { type: String, trim: true },
      newNameStatus: { type: String, trim: true },
      displayNameApprovedAt: { type: Date },
      monthlyServiceReplyMonth: { type: String, trim: true },
      monthlyServiceReplyCount: { type: Number, default: 0, min: 0 },
      businessProfile: {
        type: {
          _id: false,
          about: { type: String, trim: true, maxlength: 139 },
          description: { type: String, trim: true, maxlength: 512 },
          profilePictureUrl: { type: String, trim: true },
          updatedAt: { type: Date },
        },
        default: undefined,
      },
    },
    dailyHostDigestEnabled: { type: Boolean, default: false },
    dailyHostDigestTime: { type: String, trim: true, default: '20:00' },
    dailyHostDigestLastSentDateKey: { type: String, trim: true },
    dailyHostDigestLastMetrics: { type: Schema.Types.Mixed, default: undefined },
    vendorSnapshots: {
      catererPhoneE164: { type: String, trim: true },
      catererT24Enabled: { type: Boolean, default: false },
      catererT6Enabled: { type: Boolean, default: false },
      hotelDeskSnapshotsEnabled: { type: Boolean, default: false },
      lastCatererT24SentKey: { type: String, trim: true },
      lastCatererT6SentKey: { type: String, trim: true },
      lastHotelT24SentKey: { type: String, trim: true },
    },
    pipoConfig: {
      conciergeEnabled: { type: Boolean, default: false },
      culturalTone: {
        type: String,
        enum: ['warm_en', 'marwari_en', 'jain_en', 'gujarati_en', 'punjabi_en', 'hi'],
        default: 'warm_en',
      },
      allowGuestRsvpUpdates: { type: Boolean, default: true },
      quietHoursEnabled: { type: Boolean, default: false },
    },
    galleryOptInPhones: {
      type: [
        {
          _id: false,
          phoneE164: { type: String, required: true, trim: true },
          guestName: { type: String, trim: true },
          optedInAt: { type: Date, default: Date.now },
        },
      ],
      default: [],
    },
    isDemo: { type: Boolean, default: false, index: true },
    demoSeedVersion: { type: Number, default: 0 },
    isPublished: { type: Boolean, default: false },
    status: {
      type: String,
      enum: ['draft', 'active', 'live', 'post_wedding', 'archived'],
      default: 'draft',
      index: true,
    },
    activeCeremonyId: { type: Schema.Types.ObjectId, default: null },
    liveOverride: {
      mode: { type: String, enum: ['auto', 'pinned', 'delayed'], default: 'auto' },
      pinnedCeremonyId: { type: Schema.Types.ObjectId, default: null },
      delayMinutes: { type: Number, default: 0 },
      cascadeApplied: { type: Boolean, default: false },
      reason: { type: String },
      updatedAt: { type: Date },
      updatedByUserId: { type: Schema.Types.ObjectId },
    },
    themePresetKey: { type: String, default: 'royal_haveli' },
    inviteCardMode: {
      type: String,
      enum: ['layered_theme', 'full_custom_designer'],
      default: 'layered_theme',
    },
    inviteHeroMode: {
      type: String,
      enum: ['video', 'image_carousel', 'web_theme'],
      default: undefined,
    },
    inviteHeroVideo: { type: Schema.Types.Mixed, default: null },
    inviteHeroSlides: { type: [Schema.Types.Mixed], default: [] },
    inviteHeroOverrides: { type: [Schema.Types.Mixed], default: [] },
    inviteHeroHostDraft: { type: Schema.Types.Mixed, default: null },
    baseThemeTokens: { type: ThemeTokenInlineSchema, required: true },
    postWeddingThemeTokens: { type: ThemeTokenInlineSchema },
    customCrestUrl: { type: String, trim: true, default: '' },
    customCoverBannerUrl: { type: String, trim: true, default: '' },
    backdropWebpKey: { type: String, trim: true, default: '' },
    archFrameWebpKey: { type: String, trim: true, default: '' },
    crestWebpKey: { type: String, trim: true, default: '' },
    royalHaveliMedia: { type: Schema.Types.Mixed, default: undefined },
    royalHaveliEtiquette: { type: Schema.Types.Mixed, default: undefined },
    customPaletteOverrides: {
      background: { type: String, trim: true },
      surface: { type: String, trim: true },
      primary: { type: String, trim: true },
      accent: { type: String, trim: true },
      ink: { type: String, trim: true },
      mutedInk: { type: String, trim: true },
    },
    hostDesignRequest: {
      themeKey: { type: String },
      sacredCrest: { type: String },
      venueSetting: {
        type: String,
        enum: ['palace_fort', 'beach_resort', 'hills_garden', 'temple_heritage', 'city_banquet'],
      },
      note: { type: String },
      requestedAt: { type: Date },
      requestedByName: { type: String },
      status: { type: String, enum: ['pending', 'published', 'declined'] },
    },
    customInviteMedia: {
      url: { type: String },
      storageKey: { type: String },
      mediaType: { type: String, enum: ['image', 'pdf', 'video'] },
      status: { type: String, enum: ['none', 'host_draft', 'published'], default: 'none' },
      uploadedByRole: { type: String, enum: ['planner', 'host'] },
      ceremonyPageMap: { type: Schema.Types.Mixed },
      updatedAt: { type: Date },
    },
    eSignApproval: {
      approved: { type: Boolean, default: false },
      approvedAt: { type: Date },
      approvedByUserId: { type: Schema.Types.ObjectId },
      approvedByName: { type: String },
      snapshotHash: { type: String },
      snapshot: { type: Schema.Types.Mixed },
    },
    defaultLocale: { type: String, default: 'en' },
    enabledLocales: { type: [String], default: ['en', 'hi'] },
    tonePackKey: { type: String, default: 'pack_modern_en' },
    toneCopy: {
      default: { type: ToneCopyBlockSchema, required: true },
      locales: { type: Schema.Types.Mixed, default: {} },
    },
    guestCamMode: { type: String, enum: ['auto_live', 'approve_first'], default: 'approve_first' },
    postWeddingGalleryOpenToAll: { type: Boolean, default: false },
    functionGroups: { type: [FunctionGroupSubSchema], default: [] },
    // Legacy fallback read non-destructively via readWeddingFunctionGroups().
    inviteTiers: { type: [Schema.Types.Mixed], default: undefined },
    rsvpConfig: { type: Schema.Types.Mixed, default: undefined },
    idRetentionDays: { type: Number, default: 10, min: 1, max: 365 },
    galleryRetentionDays: { type: Number, default: 45, min: 1, max: 365 },
    retentionState: {
      idReminderSentAt: { type: Date, default: null },
      idPurgedAt: { type: Date, default: null },
      idReminderScheduledFor: { type: Date, default: null },
      idPurgeScheduledFor: { type: Date, default: null },
      galleryReminderSentAt: { type: Date, default: null },
      mediaPurgedAt: { type: Date, default: null },
      galleryReminderScheduledFor: { type: Date, default: null },
      galleryPurgeScheduledFor: { type: Date, default: null },
    },
    masterArchive: {
      status: { type: String, enum: ['idle', 'building', 'ready', 'failed'], default: 'idle' },
      storageKey: { type: String },
      fileCount: { type: Number },
      builtAt: { type: Date },
      startedAt: { type: Date },
      consentAcceptedAt: { type: Date },
      consentedByUserId: { type: Schema.Types.ObjectId },
      error: { type: String },
    },
    coupleStory: {
      type: {
        _id: false,
        enabled: { type: Boolean, default: false },
        headline: { type: String, trim: true, maxlength: 120, default: '' },
        milestones: {
          type: [
            {
              _id: false,
              id: { type: String, required: true, trim: true, maxlength: 64 },
              title: { type: String, required: true, trim: true, maxlength: 80 },
              dateLabel: { type: String, trim: true, maxlength: 40, default: '' },
              description: { type: String, trim: true, maxlength: 300, default: '' },
              photoStorageKey: { type: String, trim: true, default: '' },
              sortOrder: { type: Number, default: 0 },
            },
          ],
          default: [],
        },
        keyPeople: {
          type: [
            {
              _id: false,
              id: { type: String, required: true, trim: true, maxlength: 64 },
              side: { type: String, enum: ['bride', 'groom'], required: true },
              name: { type: String, required: true, trim: true, maxlength: 80 },
              relationLabel: { type: String, required: true, trim: true, maxlength: 50 },
              shortBio: { type: String, trim: true, maxlength: 200, default: '' },
              photoStorageKey: { type: String, trim: true, default: '' },
              sortOrder: { type: Number, default: 0 },
            },
          ],
          default: [],
        },
      },
      default: () => ({
        enabled: false,
        headline: '',
        milestones: [],
        keyPeople: [],
      }),
    },
  },
  { timestamps: true }
);

WeddingSchema.index(
  { customDomain: 1 },
  {
    unique: true,
    partialFilterExpression: { customDomain: { $type: 'string' } },
  }
);
WeddingSchema.index(
  { agencyId: 1 },
  {
    unique: true,
    partialFilterExpression: { isDemo: true },
  }
);
WeddingSchema.index({ agencyId: 1, status: 1, isDemo: 1 });
WeddingSchema.index({ 'wabaOverride.phoneNumberId': 1 }, { sparse: true });
WeddingSchema.index({ catererLinkToken: 1 }, { sparse: true });
WeddingSchema.index({ 'hotelDeskLinks.token': 1 }, { sparse: true });

export default function getWeddingModelDef() {
  return getWeddingModel<IWedding>('Wedding', WeddingSchema, 'weddings');
}
