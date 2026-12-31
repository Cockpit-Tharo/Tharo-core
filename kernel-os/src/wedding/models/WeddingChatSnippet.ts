import { Schema, Document, Types } from 'mongoose';
import { getWeddingModel } from '../db/weddingConnection';

export interface IWeddingChatSnippet extends Document {
  agencyId: Types.ObjectId;
  weddingId?: Types.ObjectId | null;
  title: string;
  shortcut: string;
  body: string;
  category: string;
  createdByUserId?: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const WeddingChatSnippetSchema = new Schema<IWeddingChatSnippet>(
  {
    agencyId: { type: Schema.Types.ObjectId, required: true, index: true },
    weddingId: { type: Schema.Types.ObjectId, default: null, index: true },
    title: { type: String, required: true, trim: true, maxlength: 80 },
    shortcut: { type: String, required: true, trim: true, lowercase: true, maxlength: 32 },
    body: { type: String, required: true, trim: true, maxlength: 2000 },
    category: { type: String, trim: true, default: 'general', maxlength: 40 },
    createdByUserId: { type: Schema.Types.ObjectId },
  },
  { timestamps: true }
);

WeddingChatSnippetSchema.index({ agencyId: 1, shortcut: 1 }, { unique: true });

export default function getWeddingChatSnippetModel() {
  return getWeddingModel<IWeddingChatSnippet>(
    'WeddingChatSnippet',
    WeddingChatSnippetSchema,
    'chatSnippets'
  );
}
