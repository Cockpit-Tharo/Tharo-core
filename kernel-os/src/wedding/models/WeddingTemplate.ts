import { Schema, Document, Types } from 'mongoose';
import { getWeddingModel } from '../db/weddingConnection';

export type WeddingTemplateCategory = 'UTILITY' | 'MARKETING' | 'AUTHENTICATION';
export type WeddingTemplateStatus = 'DRAFT' | 'PENDING_META' | 'APPROVED' | 'REJECTED';

export interface IWeddingTemplateButton {
  type: 'QUICK_REPLY' | 'URL' | 'PHONE_NUMBER';
  text: string;
  url?: string;
  phoneNumber?: string;
}

export interface IWeddingTemplate extends Document {
  agencyId: Types.ObjectId;
  name: string;
  title: string;
  category: WeddingTemplateCategory;
  status: WeddingTemplateStatus;
  language?: string;
  headerType?: 'NONE' | 'TEXT' | 'IMAGE';
  headerText?: string;
  headerMediaKey?: string;
  attachPortalLink?: boolean;
  metaTemplateId?: string;
  body: string;
  footerText?: string;
  buttons?: IWeddingTemplateButton[];
  isSystemPreset: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const WeddingTemplateSchema = new Schema<IWeddingTemplate>(
  {
    agencyId: { type: Schema.Types.ObjectId, required: true, index: true },
    name: { type: String, required: true, trim: true, lowercase: true },
    title: { type: String, required: true, trim: true },
    category: { type: String, enum: ['UTILITY', 'MARKETING', 'AUTHENTICATION'], default: 'UTILITY' },
    status: {
      type: String,
      enum: ['DRAFT', 'PENDING_META', 'APPROVED', 'REJECTED'],
      default: 'DRAFT',
    },
    language: { type: String, default: 'en', trim: true },
    headerType: { type: String, enum: ['NONE', 'TEXT', 'IMAGE'], default: 'NONE' },
    headerText: { type: String, trim: true },
    headerMediaKey: { type: String, trim: true, default: '' },
    attachPortalLink: { type: Boolean, default: true },
    metaTemplateId: { type: String, trim: true, default: '' },
    body: { type: String, required: true },
    footerText: { type: String, trim: true },
    buttons: {
      type: [
        {
          type: { type: String, enum: ['QUICK_REPLY', 'URL', 'PHONE_NUMBER'], required: true },
          text: { type: String, required: true, trim: true },
          url: { type: String, trim: true },
          phoneNumber: { type: String, trim: true },
        },
      ],
      default: [],
    },
    isSystemPreset: { type: Boolean, default: false },
  },
  { timestamps: true }
);

WeddingTemplateSchema.index({ agencyId: 1, name: 1 }, { unique: true });

export default function getWeddingTemplateModel() {
  return getWeddingModel<IWeddingTemplate>('WeddingTemplate', WeddingTemplateSchema, 'templates');
}
