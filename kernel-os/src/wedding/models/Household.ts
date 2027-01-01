import crypto from 'node:crypto';
import { Schema, Document, Types } from 'mongoose';
import { getWeddingModel } from '../db/weddingConnection';

export function generateFamilyInviteCode(householdName?: string): string {
  const cleanWord = String(householdName || 'FAMILY')
    .toUpperCase()
    .replace(/[^A-Z]/g, '')
    .slice(0, 6) || 'FAMILY';
  const num = crypto.randomInt(100, 999);
  return `${cleanWord}-${num}`;
}

export function generateMomentsViewerCode(householdName?: string): string {
  const cleanWord = String(householdName || 'GUEST')
    .toUpperCase()
    .replace(/[^A-Z]/g, '')
    .slice(0, 4) || 'VIEW';
  const suffix = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `BTS-${cleanWord}-${suffix}`;
}

export type HouseholdSide = 'bride' | 'groom' | 'both';
export type HouseholdInviteScope = 'individual' | 'couple' | 'sahparivar' | 'named_only';
export type GuestOriginTier = 'local' | 'outstation' | 'nri';
export type HouseholdRsvpStatus = 'pending' | 'confirmed' | 'maybe' | 'declined' | 'partial';
export type NeedsRoomChoice = 'unknown' | 'yes' | 'own_stay' | 'not_needed';
export type NeedsPickupChoice = 'unknown' | 'yes' | 'self_arranged' | 'not_needed';
export type RsvpSource = 'portal' | 'whatsapp_audio' | 'whatsapp_text' | 'manual';
export type IdDocumentType = 'aadhaar_masked' | 'pan' | 'passport' | 'driving_license' | 'voter_id' | 'other';
export type MemberGender = 'male' | 'female' | 'other';

export interface IMemberCeremonyRsvp {
  ceremonyId: Types.ObjectId;
  status: 'pending' | 'attending' | 'maybe' | 'declined';
}

export interface ITravelLegOcrMeta {
  status: 'auto_applied' | 'needs_review' | 'confirmed' | 'discarded';
  confidence: number;
  extractedAt: Date;
  sourceChannel: 'whatsapp' | 'portal' | 'planner';
  sourceAttachmentId?: Types.ObjectId | null;
}

export interface IOcrReviewItem {
  _id: Types.ObjectId;
  kind: 'travel_ticket' | 'id_doc';
  status: 'needs_review' | 'auto_applied' | 'confirmed' | 'discarded' | 'undone';
  confidence: number;
  sourceChannel: 'whatsapp' | 'portal' | 'planner';
  storageKey?: string;
  fileName?: string;
  mimeType?: string;
  matchedMemberIds: Types.ObjectId[];
  appliedLegIds: Types.ObjectId[];
  previousLegsSnapshot?: Array<{ memberId: string; legs: any[] }>;
  extractedTicket?: {
    mode?: 'flight' | 'train' | 'bus' | 'road';
    direction?: 'arrival' | 'departure' | 'roundtrip';
    carrier?: string;
    flightOrTrainNumber?: string;
    originCity?: string;
    destinationCity?: string;
    terminalOrStation?: string;
    pnrOrBookingRef?: string;
    departureAtUtc?: string | null;
    arrivalAtUtc?: string | null;
    bookingStatus?: 'confirmed' | 'rac' | 'waitlisted' | 'cancelled' | 'unknown';
    bookingStatusDetail?: string;
    passengerNames?: string[];
    unmatchedNames?: string[];
  };
  /**
   * Sensitive ID number is encrypted at rest (`idNumberEncrypted`) ONLY when wedding `maskSensitiveIds === false`;
   * by default (`maskSensitiveIds !== false`), only `maskedLast4` is persisted.
   */
  extractedId?: {
    idDocType?: IdDocumentType;
    holderName?: string;
    dateOfBirth?: string;
    age?: number;
    gender?: MemberGender;
    idNumberEncrypted?: string;
    maskedLast4?: string;
    maskedOnServer?: boolean;
  };
  createdAt: Date;
  reviewedAt?: Date;
  reviewedByUserId?: Types.ObjectId;
}

export interface ITravelLeg {
  _id: Types.ObjectId;
  direction: 'arrival' | 'departure';
  mode: 'flight' | 'train' | 'bus' | 'road';
  carrierCode?: string;
  arrivalTime?: Date;
  departureTime?: Date;
  originCity?: string;
  destinationCity?: string;
  terminalOrStation?: string;
  pnrOrBookingRef?: string;
  bookingStatus?: 'confirmed' | 'rac' | 'waitlisted' | 'cancelled' | 'unknown';
  bookingStatusDetail?: string;
  ticketStorageKey?: string;
  batchId?: Types.ObjectId | null;
  pickupStatus: 'pending' | 'picked_up' | 'dropped';
  ocrMeta?: ITravelLegOcrMeta;
}

export interface IHouseholdTicketAttachment {
  _id: Types.ObjectId;
  storageKey: string;
  fileName: string;
  mimeType: string;
  direction?: 'arrival' | 'departure' | 'roundtrip';
  appliesToMemberIds: Types.ObjectId[];
  uploadedAt: Date;
  uploadedByRole?: 'guest' | 'planner';
  sourceChannel?: 'whatsapp' | 'portal' | 'planner';
  ocrStatus?: 'pending' | 'auto_applied' | 'needs_review' | 'confirmed' | 'discarded';
  ocrConfidence?: number;
  ocrExtracted?: Record<string, any>;
}

export interface IHouseholdMember {
  _id: Types.ObjectId;
  fullName: string;
  salutation: string;
  isPrimary?: boolean;
  claimedAt?: Date;
  phoneE164?: string;
  email?: string;
  age?: number;
  dateOfBirth?: string;
  gender?: MemberGender;
  relationLabel?: string;
  whatsappRecipient?: boolean;
  ageGroup: 'adult' | 'child' | 'elder';
  joinSource?: 'planner_import' | 'invite_code' | 'slot_claim' | 'manual';
  invitedCeremonyIds: Types.ObjectId[];
  ceremonyRsvps: IMemberCeremonyRsvp[];
  dietaryTags: string[];
  accessibilityTags: string[];
  beverageChoice?: string;
  rsvpAnswers?: Record<string, string | boolean | string[]>;
  idDocKey?: string;
  idDocUploadedAt?: Date;
  idDocumentType?: IdDocumentType;
  idHolderName?: string;
  idDateOfBirth?: string;
  idNumberEncrypted?: string;
  idMaskedLast4?: string;
  idMaskedOnServer?: boolean;
  idOcrConfidence?: number;
  idConsentAcceptedAt?: Date;
  idConsentVersion?: string;
  idConsentPurpose?: string;
  travelLegs: ITravelLeg[];
}

export interface IHousehold extends Document {
  agencyId: Types.ObjectId;
  weddingId: Types.ObjectId;
  householdName: string;
  salutation: string;
  accessToken: string;
  familyInviteCode: string;
  momentsViewerCode?: string;
  functionGroupId?: string;
  /** @deprecated Legacy field; read via readHouseholdFunctionGroupId(). */
  inviteTierId?: string;
  inviteScope: HouseholdInviteScope;
  customGreetingSuffix?: string;
  invitedSeatCap: number;
  maxMembersCap: number;
  familyLinkLocked?: boolean;
  side: HouseholdSide;
  guestOrigin?: GuestOriginTier;
  needsRoom?: NeedsRoomChoice;
  needsPickup?: NeedsPickupChoice;
  /** @deprecated Legacy storage field; Dispatch Wave removed from planner workflows. */
  inviteWave?: string;
  inviteOpenedAt?: Date;
  inviteLinkClicks?: number;
  whatsappOptOut?: boolean;
  sangeetPerformanceOptIn?: boolean;
  sangeetPerformanceNote?: string;
  songRequest?: string;
  earlyArrivalRequested?: boolean;
  lateCheckoutRequested?: boolean;
  primaryPhoneE164: string;
  primaryEmail?: string;
  preferredLocale?: string;
  inviteStatus: 'pending' | 'sent' | 'opened';
  inviteSentAt?: Date;
  rsvpStatus: HouseholdRsvpStatus;
  rsvpSource: RsvpSource;
  initialRsvpSubmittedAt?: Date | null;
  rsvpSubmittedByMemberId?: Types.ObjectId;
  rsvpSubmittedByName?: string;
  importantNotes?: string;
  sectionNotes?: {
    meals?: string;
    drinks?: string;
    rooms?: string;
    travel?: string;
    general?: string;
  };
  wheelchairNeeded?: boolean;
  cribNeeded?: boolean;
  stayNeeded?: string;
  beverageSelections?: string[];
  customQuestionAnswers?: Record<string, any>;
  hamperStatus?: 'not_needed' | 'pending' | 'packed' | 'placed_in_room' | 'handed_over';
  hamperTier?: string;
  hamperNotes?: string;
  hamperUpdatedBy?: string;
  hamperUpdatedAt?: Date | null;
  declineBlessingNote?: string;
  declineNoteHidden?: boolean;
  replyChannels: Array<'audio' | 'text'>;
  latestReplyType?: 'audio' | 'text';
  hasUnreviewedReply: boolean;
  lastInboundAt?: Date;
  elderlyFlag: boolean;
  accessibilityNeeds: string[];
  gateCheckedInAt?: Date | null;
  gateCheckedInBy?: string;
  roomIds: Types.ObjectId[];
  customTags: string[];
  notifyAllMemberPhones?: boolean;
  isIndividualGuest?: boolean;
  ticketAttachments?: IHouseholdTicketAttachment[];
  ocrReviewQueue?: IOcrReviewItem[];
  members: IHouseholdMember[];
  internalNotes?: string;
  chatDeskTag?: string;
  chatResolved?: boolean;
  chatPinned?: boolean;
  chatSnoozedUntil?: Date | null;
  internalChatNotes?: Array<{
    _id: Types.ObjectId;
    text: string;
    authorName?: string;
    createdAt: Date;
  }>;
  pipoChatMode?: 'pipo' | 'human';
  pipoHandedOffReason?: string;
  pipoHandedOffAt?: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const TravelLegSchema = new Schema<ITravelLeg>(
  {
    direction: { type: String, enum: ['arrival', 'departure'], default: 'arrival' },
    mode: { type: String, enum: ['flight', 'train', 'bus', 'road'], default: 'flight' },
    carrierCode: { type: String, trim: true },
    arrivalTime: { type: Date },
    departureTime: { type: Date },
    originCity: { type: String, trim: true },
    destinationCity: { type: String, trim: true },
    terminalOrStation: { type: String, trim: true },
    pnrOrBookingRef: { type: String, trim: true, maxlength: 40 },
    bookingStatus: {
      type: String,
      enum: ['confirmed', 'rac', 'waitlisted', 'cancelled', 'unknown'],
      default: 'unknown',
    },
    bookingStatusDetail: { type: String, trim: true, maxlength: 60 },
    ticketStorageKey: { type: String },
    batchId: { type: Schema.Types.ObjectId, default: null },
    pickupStatus: { type: String, enum: ['pending', 'picked_up', 'dropped'], default: 'pending' },
    ocrMeta: {
      status: { type: String, enum: ['auto_applied', 'needs_review', 'confirmed', 'discarded'] },
      confidence: { type: Number, min: 0, max: 1 },
      extractedAt: { type: Date },
      sourceChannel: { type: String, enum: ['whatsapp', 'portal', 'planner'] },
      sourceAttachmentId: { type: Schema.Types.ObjectId, default: null },
    },
  },
  { _id: true }
);

const HouseholdTicketAttachmentSchema = new Schema<IHouseholdTicketAttachment>(
  {
    storageKey: { type: String, required: true, trim: true },
    fileName: { type: String, required: true, trim: true, maxlength: 180 },
    mimeType: { type: String, required: true, trim: true, maxlength: 120 },
    direction: {
      type: String,
      enum: ['arrival', 'departure', 'roundtrip'],
      default: 'arrival',
    },
    appliesToMemberIds: { type: [Schema.Types.ObjectId], default: [] },
    uploadedAt: { type: Date, default: Date.now },
    uploadedByRole: { type: String, enum: ['guest', 'planner'], default: 'guest' },
    sourceChannel: { type: String, enum: ['whatsapp', 'portal', 'planner'], default: 'portal' },
    ocrStatus: {
      type: String,
      enum: ['pending', 'auto_applied', 'needs_review', 'confirmed', 'discarded'],
    },
    ocrConfidence: { type: Number, min: 0, max: 1 },
    ocrExtracted: { type: Schema.Types.Mixed },
  },
  { _id: true }
);

const OcrReviewItemSchema = new Schema<IOcrReviewItem>(
  {
    kind: { type: String, enum: ['travel_ticket', 'id_doc'], required: true },
    status: {
      type: String,
      enum: ['needs_review', 'auto_applied', 'confirmed', 'discarded', 'undone'],
      default: 'needs_review',
    },
    confidence: { type: Number, min: 0, max: 1, default: 0 },
    sourceChannel: { type: String, enum: ['whatsapp', 'portal', 'planner'], default: 'whatsapp' },
    storageKey: { type: String, trim: true },
    fileName: { type: String, trim: true, maxlength: 180 },
    mimeType: { type: String, trim: true, maxlength: 120 },
    matchedMemberIds: { type: [Schema.Types.ObjectId], default: [] },
    appliedLegIds: { type: [Schema.Types.ObjectId], default: [] },
    previousLegsSnapshot: { type: Schema.Types.Mixed },
    extractedTicket: { type: Schema.Types.Mixed },
    extractedId: {
      idDocType: {
        type: String,
        enum: ['aadhaar_masked', 'pan', 'passport', 'driving_license', 'voter_id', 'other'],
      },
      holderName: { type: String, trim: true, maxlength: 120 },
      dateOfBirth: { type: String, trim: true, maxlength: 20 },
      age: { type: Number, min: 0, max: 120 },
      gender: { type: String, enum: ['male', 'female', 'other'] },
      idNumberEncrypted: { type: String, trim: true, maxlength: 512 },
      maskedLast4: { type: String, trim: true, maxlength: 4 },
      maskedOnServer: { type: Boolean, default: false },
    },
    createdAt: { type: Date, default: Date.now },
    reviewedAt: { type: Date },
    reviewedByUserId: { type: Schema.Types.ObjectId },
  },
  { _id: true }
);

const HouseholdMemberSchema = new Schema<IHouseholdMember>(
  {
    fullName: { type: String, required: true, trim: true },
    salutation: { type: String, default: 'Ji', trim: true },
    isPrimary: { type: Boolean, default: false },
    claimedAt: { type: Date },
    phoneE164: { type: String, trim: true },
    email: { type: String, trim: true, lowercase: true },
    age: { type: Number, min: 0, max: 120 },
    dateOfBirth: { type: String, trim: true, maxlength: 20 },
    gender: { type: String, enum: ['male', 'female', 'other'] },
    relationLabel: { type: String, trim: true, maxlength: 60 },
    whatsappRecipient: { type: Boolean, default: false },
    ageGroup: { type: String, enum: ['adult', 'child', 'elder'], default: 'adult' },
    joinSource: {
      type: String,
      enum: ['planner_import', 'invite_code', 'slot_claim', 'manual'],
      default: 'planner_import',
    },
    invitedCeremonyIds: { type: [Schema.Types.ObjectId], default: [] },
    ceremonyRsvps: [
      {
        _id: false,
        ceremonyId: { type: Schema.Types.ObjectId, required: true },
        status: { type: String, enum: ['pending', 'attending', 'maybe', 'declined'], default: 'pending' },
      },
    ],
    dietaryTags: { type: [String], default: [] },
    accessibilityTags: { type: [String], default: [] },
    beverageChoice: { type: String, trim: true },
    rsvpAnswers: { type: Schema.Types.Mixed, default: {} },
    idDocKey: { type: String },
    idDocUploadedAt: { type: Date },
    idDocumentType: {
      type: String,
      enum: ['aadhaar_masked', 'pan', 'passport', 'driving_license', 'voter_id', 'other'],
    },
    idHolderName: { type: String, trim: true, maxlength: 120 },
    idDateOfBirth: { type: String, trim: true, maxlength: 20 },
    idNumberEncrypted: { type: String, trim: true, maxlength: 512 },
    idMaskedLast4: { type: String, trim: true, maxlength: 4 },
    idMaskedOnServer: { type: Boolean, default: false },
    idOcrConfidence: { type: Number, min: 0, max: 1 },
    idConsentAcceptedAt: { type: Date },
    idConsentVersion: { type: String, trim: true },
    idConsentPurpose: { type: String, trim: true },
    travelLegs: { type: [TravelLegSchema], default: [] },
  },
  { _id: true }
);

const HouseholdSchema = new Schema<IHousehold>(
  {
    agencyId: { type: Schema.Types.ObjectId, required: true, index: true },
    weddingId: { type: Schema.Types.ObjectId, required: true, index: true },
    householdName: { type: String, required: true, trim: true },
    salutation: { type: String, default: 'Dear', trim: true },
    accessToken: { type: String, required: true, trim: true },
    familyInviteCode: {
      type: String,
      required: true,
      uppercase: true,
      trim: true,
      default: function (this: any) {
        return generateFamilyInviteCode(this?.householdName);
      },
    },
    momentsViewerCode: {
      type: String,
      uppercase: true,
      trim: true,
      default: function (this: any) {
        return generateMomentsViewerCode(this?.householdName);
      },
    },
    functionGroupId: { type: String, trim: true, index: true },
    inviteTierId: { type: String, trim: true },
    inviteScope: {
      type: String,
      enum: ['individual', 'couple', 'sahparivar', 'named_only'],
      default: 'sahparivar',
    },
    customGreetingSuffix: { type: String, trim: true },
    invitedSeatCap: { type: Number, default: 6, min: 1, max: 30 },
    maxMembersCap: { type: Number, default: 6, min: 1, max: 30 },
    familyLinkLocked: { type: Boolean, default: false },
    side: { type: String, enum: ['bride', 'groom', 'both'], default: 'bride' },
    guestOrigin: { type: String, enum: ['local', 'outstation', 'nri'], default: 'outstation' },
    needsRoom: {
      type: String,
      enum: ['unknown', 'yes', 'own_stay', 'not_needed'],
      default: 'unknown',
    },
    needsPickup: {
      type: String,
      enum: ['unknown', 'yes', 'self_arranged', 'not_needed'],
      default: 'unknown',
    },
    inviteWave: { type: String, trim: true, maxlength: 60 },
    inviteOpenedAt: { type: Date },
    inviteLinkClicks: { type: Number, default: 0, min: 0 },
    whatsappOptOut: { type: Boolean, default: false, index: true },
    sangeetPerformanceOptIn: { type: Boolean, default: false },
    sangeetPerformanceNote: { type: String, trim: true, maxlength: 200 },
    songRequest: { type: String, trim: true, maxlength: 200 },
    earlyArrivalRequested: { type: Boolean, default: false },
    lateCheckoutRequested: { type: Boolean, default: false },
    primaryPhoneE164: { type: String, required: false, default: '', trim: true },
    primaryEmail: { type: String, trim: true, lowercase: true },
    preferredLocale: { type: String },
    inviteStatus: { type: String, enum: ['pending', 'sent', 'opened'], default: 'pending' },
    inviteSentAt: { type: Date },
    rsvpStatus: {
      type: String,
      enum: ['pending', 'confirmed', 'maybe', 'declined', 'partial'],
      default: 'pending',
    },
    rsvpSource: {
      type: String,
      enum: ['portal', 'whatsapp_audio', 'whatsapp_text', 'manual'],
      default: 'portal',
    },
    initialRsvpSubmittedAt: { type: Date, default: null },
    rsvpSubmittedByMemberId: { type: Schema.Types.ObjectId, required: false },
    rsvpSubmittedByName: { type: String, trim: true, maxlength: 140 },
    importantNotes: { type: String, trim: true, maxlength: 600 },
    sectionNotes: {
      type: {
        _id: false,
        meals: { type: String, trim: true, maxlength: 500 },
        drinks: { type: String, trim: true, maxlength: 500 },
        rooms: { type: String, trim: true, maxlength: 500 },
        travel: { type: String, trim: true, maxlength: 500 },
        general: { type: String, trim: true, maxlength: 500 },
      },
      default: undefined,
    },
    wheelchairNeeded: { type: Boolean, default: false },
    cribNeeded: { type: Boolean, default: false },
    stayNeeded: { type: String, trim: true, maxlength: 40 },
    beverageSelections: { type: [String], default: [] },
    customQuestionAnswers: { type: Schema.Types.Mixed, default: undefined },
    hamperStatus: {
      type: String,
      enum: ['not_needed', 'pending', 'packed', 'placed_in_room', 'handed_over'],
      default: 'not_needed',
    },
    hamperTier: { type: String, trim: true, maxlength: 80 },
    hamperNotes: { type: String, trim: true, maxlength: 300 },
    hamperUpdatedBy: { type: String, trim: true, maxlength: 120 },
    hamperUpdatedAt: { type: Date, default: null },
    declineBlessingNote: { type: String, trim: true },
    declineNoteHidden: { type: Boolean, default: false },
    replyChannels: { type: [String], enum: ['audio', 'text'], default: [] },
    latestReplyType: { type: String, enum: ['audio', 'text'] },
    hasUnreviewedReply: { type: Boolean, default: false },
    lastInboundAt: { type: Date },
    elderlyFlag: { type: Boolean, default: false },
    accessibilityNeeds: { type: [String], default: [] },
    gateCheckedInAt: { type: Date, default: null },
    gateCheckedInBy: { type: String, trim: true },
    roomIds: { type: [Schema.Types.ObjectId], default: [] },
    customTags: { type: [String], default: [] },
    notifyAllMemberPhones: { type: Boolean, default: false },
    isIndividualGuest: { type: Boolean, default: false },
    ticketAttachments: { type: [HouseholdTicketAttachmentSchema], default: [] },
    ocrReviewQueue: { type: [OcrReviewItemSchema], default: [] },
    members: { type: [HouseholdMemberSchema], default: [] },
    internalNotes: { type: String },
    chatDeskTag: { type: String, trim: true },
    chatResolved: { type: Boolean, default: false },
    chatPinned: { type: Boolean, default: false },
    chatSnoozedUntil: { type: Date, default: null },
    internalChatNotes: [
      {
        _id: { type: Schema.Types.ObjectId, auto: true },
        text: { type: String, required: true },
        authorName: { type: String, trim: true },
        createdAt: { type: Date, default: Date.now },
      },
    ],
    pipoChatMode: {
      type: String,
      enum: ['pipo', 'human'],
      default: 'pipo',
      index: true,
    },
    pipoHandedOffReason: { type: String, trim: true, maxlength: 240 },
    pipoHandedOffAt: { type: Date, default: null },
  },
  { timestamps: true }
);

HouseholdSchema.pre('validate', function (next) {
  if (this.isNew && this.isIndividualGuest && this.inviteScope !== 'individual') {
    this.inviteScope = 'individual';
  }
  const memberCount = Array.isArray(this.members) ? this.members.length : 0;
  const capModified = this.isModified('maxMembersCap') || this.isModified('invitedSeatCap');
  const capDirectModified =
    (typeof this.isDirectModified === 'function' &&
      (this.isDirectModified('maxMembersCap') || this.isDirectModified('invitedSeatCap'))) ||
    (!this.isNew && capModified);
  const useMaxOnly =
    !this.isModified('invitedSeatCap') && this.isModified('maxMembersCap');
  const capRaw = useMaxOnly
    ? this.maxMembersCap
    : (this.invitedSeatCap ?? this.maxMembersCap ?? 6);
  let clamped = Math.max(1, memberCount, Math.min(30, Number(capRaw) || 6));
  if (!capDirectModified) {
    if (this.inviteScope === 'individual') clamped = Math.max(1, memberCount);
    else if (this.inviteScope === 'couple') clamped = Math.max(memberCount, Math.min(2, clamped));
    else if (this.inviteScope === 'named_only' && memberCount > 0) {
      clamped = Math.max(1, memberCount);
    }
  } else {
    clamped = Math.max(1, memberCount, Math.min(30, clamped));
  }
  this.invitedSeatCap = clamped;
  this.maxMembersCap = clamped;
  if (Array.isArray(this.members) && this.members.length > 0 && !this.members.some((m: any) => m.isPrimary)) {
    (this.members[0] as any).isPrimary = true;
  }
  if (!this.momentsViewerCode) {
    this.momentsViewerCode = generateMomentsViewerCode(this.householdName);
  }
  next();
});

HouseholdSchema.index({ weddingId: 1, accessToken: 1 }, { unique: true });
HouseholdSchema.index({ weddingId: 1, familyInviteCode: 1 }, { unique: true });
HouseholdSchema.index(
  { weddingId: 1, momentsViewerCode: 1 },
  { unique: true, partialFilterExpression: { momentsViewerCode: { $type: 'string' } } }
);
HouseholdSchema.index({ accessToken: 1 });
HouseholdSchema.index({ agencyId: 1, weddingId: 1, rsvpStatus: 1 });
HouseholdSchema.index(
  { weddingId: 1, primaryPhoneE164: 1 },
  {
    unique: true,
    partialFilterExpression: { primaryPhoneE164: { $type: 'string', $gt: '' } },
  }
);
HouseholdSchema.index({ weddingId: 1, 'members.phoneE164': 1 });
HouseholdSchema.index({ weddingId: 1, hasUnreviewedReply: 1, replyChannels: 1 });

export default function getHouseholdModel() {
  return getWeddingModel<IHousehold>('WeddingHousehold', HouseholdSchema, 'households');
}
