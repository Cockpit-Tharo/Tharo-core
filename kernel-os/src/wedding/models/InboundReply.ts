import { Schema, Document, Types } from 'mongoose';
import { getWeddingModel } from '../db/weddingConnection';

export type InboundReplyType = 'text' | 'audio' | 'image' | 'video' | 'document' | 'reaction' | 'other';
export type InboundReviewStatus = 'unreviewed' | 'applied' | 'dismissed';

export interface IInboundReply extends Document {
  agencyId: Types.ObjectId;
  weddingId?: Types.ObjectId | null;
  householdId?: Types.ObjectId | null;
  memberId?: Types.ObjectId | null;
  fromPhoneE164: string;
  senderProfileName?: string;
  wamid: string;
  contextWamid?: string;
  channelPhoneNumberId: string;
  replyType: InboundReplyType;
  textBody?: string;
  /**
   * Strict Zero-Audio-Download Metadata Only:
   * Wedding OS never downloads, streams, caches, or transcribes WhatsApp voice notes.
   */
  voiceMeta?: {
    isVoiceNote: boolean;
    mimeType?: string;
    noAudioDownloadEnforced: true;
  };
  mediaMeta?: {
    mediaId: string;
    mimeType: string;
    fileName?: string;
    sha256?: string;
    expiresAt?: Date;
  };
  ocrSummary?: {
    status: 'auto_applied' | 'needs_review' | 'ignored' | 'failed';
    classification?: 'travel_ticket' | 'id_doc' | 'other';
    confidence?: number;
    summaryText?: string;
    reviewItemId?: Types.ObjectId | null;
  };
  whatsappOpenLink: string;
  needsWeddingTag: boolean;
  isUnlinkedNumber: boolean;
  reviewStatus: InboundReviewStatus;
  plannerReaction?: string;
  guestReaction?: string;
  hiddenInCrm?: boolean;
  appliedRsvpSnapshot?: {
    rsvpStatus: string;
    notes?: string;
    appliedByUserId: Types.ObjectId;
    appliedAt: Date;
  };
  receivedAt: Date;
  createdAt: Date;
  updatedAt: Date;
}

const InboundReplySchema = new Schema<IInboundReply>(
  {
    agencyId: { type: Schema.Types.ObjectId, required: true, index: true },
    weddingId: { type: Schema.Types.ObjectId, default: null, index: true },
    householdId: { type: Schema.Types.ObjectId, default: null, index: true },
    memberId: { type: Schema.Types.ObjectId, default: null },
    fromPhoneE164: { type: String, required: true, trim: true, index: true },
    senderProfileName: { type: String, trim: true },
    wamid: { type: String, required: true, unique: true },
    contextWamid: { type: String, index: true, sparse: true },
    channelPhoneNumberId: { type: String, required: true },
    replyType: {
      type: String,
      enum: ['text', 'audio', 'image', 'video', 'document', 'reaction', 'other'],
      required: true,
    },
    textBody: { type: String },
    voiceMeta: {
      isVoiceNote: { type: Boolean },
      mimeType: { type: String },
      noAudioDownloadEnforced: { type: Boolean, default: true },
    },
    mediaMeta: {
      mediaId: { type: String, trim: true },
      mimeType: { type: String, trim: true },
      fileName: { type: String, trim: true },
      sha256: { type: String, trim: true },
      expiresAt: { type: Date },
    },
    ocrSummary: {
      status: { type: String, enum: ['auto_applied', 'needs_review', 'ignored', 'failed'] },
      classification: { type: String, enum: ['travel_ticket', 'id_doc', 'other'] },
      confidence: { type: Number, min: 0, max: 1 },
      summaryText: { type: String, trim: true, maxlength: 400 },
      reviewItemId: { type: Schema.Types.ObjectId, default: null },
    },
    whatsappOpenLink: { type: String, required: true },
    needsWeddingTag: { type: Boolean, default: false, index: true },
    isUnlinkedNumber: { type: Boolean, default: false, index: true },
    reviewStatus: {
      type: String,
      enum: ['unreviewed', 'applied', 'dismissed'],
      default: 'unreviewed',
    },
    plannerReaction: { type: String, trim: true, default: '' },
    guestReaction: { type: String, trim: true, default: '' },
    hiddenInCrm: { type: Boolean, default: false },
    appliedRsvpSnapshot: {
      rsvpStatus: { type: String },
      notes: { type: String },
      appliedByUserId: { type: Schema.Types.ObjectId },
      appliedAt: { type: Date },
    },
    receivedAt: { type: Date, default: Date.now },
  },
  { timestamps: true }
);

InboundReplySchema.index({ agencyId: 1, weddingId: 1, replyType: 1, reviewStatus: 1 });
InboundReplySchema.index({ createdAt: 1 }, { expireAfterSeconds: 90 * 24 * 60 * 60 });

export default function getInboundReplyModel() {
  return getWeddingModel<IInboundReply>('WeddingInboundReply', InboundReplySchema, 'inboundReplies');
}
