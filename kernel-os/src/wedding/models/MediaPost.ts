import { Schema, Document, Types } from 'mongoose';
import { getWeddingModel } from '../db/weddingConnection';

export interface IMediaPost extends Document {
  agencyId: Types.ObjectId;
  weddingId: Types.ObjectId;
  ceremonyId?: Types.ObjectId | null;
  authorType: 'planner' | 'content_creator' | 'host' | 'guest';
  authorHouseholdId?: Types.ObjectId | null;
  authorName: string;
  mediaType: 'story_video' | 'photo' | 'carousel' | 'reel';
  storageKey: string;
  mediaKeys?: string[];
  storyTitle?: string;
  thumbnailKey?: string;
  mimeType: string;
  sizeBytes?: number;
  caption?: string;
  moderationStatus: 'published' | 'pending_review' | 'hidden';
  reactions: {
    heart: number;
    fire: number;
    pray: number;
  };
  reactedByKeys?: string[];
  isOfficialHighlight: boolean;
  expiresAt?: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const MediaPostSchema = new Schema<IMediaPost>(
  {
    agencyId: { type: Schema.Types.ObjectId, required: true, index: true },
    weddingId: { type: Schema.Types.ObjectId, required: true, index: true },
    ceremonyId: { type: Schema.Types.ObjectId, default: null, index: true },
    authorType: {
      type: String,
      enum: ['planner', 'content_creator', 'host', 'guest'],
      required: true,
    },
    authorHouseholdId: { type: Schema.Types.ObjectId, default: null },
    authorName: { type: String, required: true, trim: true },
    mediaType: {
      type: String,
      enum: ['story_video', 'photo', 'carousel', 'reel'],
      default: 'photo',
    },
    storageKey: { type: String, required: true },
    mediaKeys: { type: [String], default: [] },
    storyTitle: { type: String, trim: true, maxlength: 100 },
    thumbnailKey: { type: String },
    mimeType: { type: String, default: 'image/jpeg' },
    sizeBytes: { type: Number },
    caption: { type: String, trim: true, maxlength: 300 },
    moderationStatus: {
      type: String,
      enum: ['published', 'pending_review', 'hidden'],
      default: 'published',
      index: true,
    },
    reactions: {
      heart: { type: Number, default: 0 },
      fire: { type: Number, default: 0 },
      pray: { type: Number, default: 0 },
    },
    reactedByKeys: { type: [String], default: [] },
    isOfficialHighlight: { type: Boolean, default: false },
    expiresAt: { type: Date, default: null },
  },
  { timestamps: true }
);

MediaPostSchema.index({ weddingId: 1, ceremonyId: 1, moderationStatus: 1, createdAt: -1 });
MediaPostSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export default function getMediaPostModel() {
  return getWeddingModel<IMediaPost>('WeddingMediaPost', MediaPostSchema, 'mediaPosts');
}
