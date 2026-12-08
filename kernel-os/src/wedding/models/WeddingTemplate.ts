import { Schema, Document, Types } from 'mongoose';
import { getWeddingModel } from '../db/weddingConnection';

export type WeddingTemplateCategory = 'UTILITY' | 'MARKETING';
export type WeddingTemplateStatus = 'APPROVED' | 'DRAFT';

export interface IWeddingTemplate extends Document {
  agencyId: Types.ObjectId;
  name: string;
  title: string;
  category: WeddingTemplateCategory;
  status: WeddingTemplateStatus;
  body: string;
  isSystemPreset: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const WeddingTemplateSchema = new Schema<IWeddingTemplate>(
  {
    agencyId: { type: Schema.Types.ObjectId, required: true, index: true },
    name: { type: String, required: true, trim: true, lowercase: true },
    title: { type: String, required: true, trim: true },
    category: { type: String, enum: ['UTILITY', 'MARKETING'], default: 'UTILITY' },
    status: { type: String, enum: ['APPROVED', 'DRAFT'], default: 'APPROVED' },
    body: { type: String, required: true },
    isSystemPreset: { type: Boolean, default: false },
  },
  { timestamps: true }
);

WeddingTemplateSchema.index({ agencyId: 1, name: 1 }, { unique: true });

export default function getWeddingTemplateModel() {
  return getWeddingModel<IWeddingTemplate>('WeddingTemplate', WeddingTemplateSchema, 'templates');
}
