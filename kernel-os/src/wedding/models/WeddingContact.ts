import { Schema, Document, Types } from 'mongoose';
import { getWeddingModel } from '../db/weddingConnection';

export type WeddingContactSourceType = 'vcf' | 'google_csv' | 'csv' | 'xlsx' | 'manual' | 'household_sync';
export type WeddingContactSide = 'bride' | 'groom' | 'both' | 'vip';
export type WeddingContactOrigin = 'local' | 'outstation' | 'nri';

export interface IWeddingContact extends Document {
  agencyId: Types.ObjectId;
  fullName: string;
  salutation?: string;
  phoneE164: string;
  email?: string;
  sourceFile?: string;
  sourceType: WeddingContactSourceType;
  defaultSide: WeddingContactSide;
  defaultOrigin: WeddingContactOrigin;
  familyTag?: string;
  sourceWeddingId?: Types.ObjectId;
  customTags: string[];
  notes?: string;
  isDemo?: boolean;
  linkedWeddingIds: Types.ObjectId[];
  createdAt: Date;
  updatedAt: Date;
}

const WeddingContactSchema = new Schema<IWeddingContact>(
  {
    agencyId: { type: Schema.Types.ObjectId, required: true, index: true },
    fullName: { type: String, required: true, trim: true, maxlength: 140 },
    salutation: { type: String, trim: true, default: 'Dear', maxlength: 40 },
    phoneE164: { type: String, required: true, trim: true },
    email: { type: String, trim: true, lowercase: true },
    sourceFile: { type: String, trim: true, maxlength: 180 },
    sourceType: {
      type: String,
      enum: ['vcf', 'google_csv', 'csv', 'xlsx', 'manual', 'household_sync'],
      default: 'manual',
    },
    defaultSide: {
      type: String,
      enum: ['bride', 'groom', 'both', 'vip'],
      default: 'bride',
    },
    defaultOrigin: {
      type: String,
      enum: ['local', 'outstation', 'nri'],
      default: 'outstation',
    },
    familyTag: { type: String, trim: true, maxlength: 80 },
    sourceWeddingId: { type: Schema.Types.ObjectId },
    customTags: { type: [String], default: [] },
    notes: { type: String, trim: true, maxlength: 400 },
    isDemo: { type: Boolean, default: false, index: true },
    linkedWeddingIds: { type: [Schema.Types.ObjectId], default: [] },
  },
  { timestamps: true }
);

// Allows multiple family members sharing one elder's WhatsApp phone to coexist cleanly
// in the Agency Phonebook and auto-group into 1 Household on promotion.
WeddingContactSchema.index({ agencyId: 1, phoneE164: 1, fullName: 1 }, { unique: true });
WeddingContactSchema.index({ agencyId: 1, sourceFile: 1 });
WeddingContactSchema.index({ agencyId: 1, linkedWeddingIds: 1 });
WeddingContactSchema.index({ agencyId: 1, customTags: 1 });
WeddingContactSchema.index({ agencyId: 1, fullName: 1 });

export default function getWeddingContactModel() {
  return getWeddingModel<IWeddingContact>('WeddingContact', WeddingContactSchema, 'weddingContacts');
}
