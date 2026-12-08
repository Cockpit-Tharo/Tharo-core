import { Schema, Document, Types } from 'mongoose';
import { getWeddingModel } from '../db/weddingConnection';

export interface IWeddingGame extends Document {
  agencyId: Types.ObjectId;
  weddingId: Types.ObjectId;
  ceremonyId?: Types.ObjectId | null;
  type: 'predictions' | 'trivia' | 'ispy';
  title: string;
  description?: string;
  isEnabled: boolean;
  lockedDuringSolemnRitual: boolean;
  questions: Array<{
    questionId: string;
    prompt: string;
    options: string[];
    correctOptionIndex?: number;
  }>;
  responses: Array<{
    householdId: Types.ObjectId;
    memberId?: Types.ObjectId;
    memberName: string;
    answers: Record<string, string | number>;
    photoStorageKey?: string;
    score: number;
    submittedAt: Date;
  }>;
  createdAt: Date;
  updatedAt: Date;
}

const WeddingGameSchema = new Schema<IWeddingGame>(
  {
    agencyId: { type: Schema.Types.ObjectId, required: true, index: true },
    weddingId: { type: Schema.Types.ObjectId, required: true, index: true },
    ceremonyId: { type: Schema.Types.ObjectId, default: null },
    type: { type: String, enum: ['predictions', 'trivia', 'ispy'], required: true },
    title: { type: String, required: true, trim: true },
    description: { type: String },
    isEnabled: { type: Boolean, default: true },
    lockedDuringSolemnRitual: { type: Boolean, default: true },
    questions: [
      {
        _id: false,
        questionId: { type: String, required: true },
        prompt: { type: String, required: true },
        options: { type: [String], default: [] },
        correctOptionIndex: { type: Number },
      },
    ],
    responses: [
      {
        _id: false,
        householdId: { type: Schema.Types.ObjectId, required: true },
        memberId: { type: Schema.Types.ObjectId },
        memberName: { type: String, required: true },
        answers: { type: Schema.Types.Mixed, default: {} },
        photoStorageKey: { type: String },
        score: { type: Number, default: 0 },
        submittedAt: { type: Date, default: Date.now },
      },
    ],
  },
  { timestamps: true }
);

WeddingGameSchema.index({ agencyId: 1, weddingId: 1, type: 1 });

export default function getWeddingGameModel() {
  return getWeddingModel<IWeddingGame>('WeddingGame', WeddingGameSchema, 'games');
}
