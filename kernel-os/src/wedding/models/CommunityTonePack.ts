import { Schema, Document, Types } from 'mongoose';
import { getWeddingModel } from '../db/weddingConnection';

export interface IDefaultCeremonyTemplate {
  phaseKey: 'haldi' | 'mehendi' | 'sangeet' | 'pheras' | 'reception' | 'custom';
  title: string;
  localizedTitle?: Record<string, string>;
  dressCode: string;
  isSolemnRitual: boolean;
  isPrivateByDefault: boolean;
}

export interface ICommunityTonePack extends Document {
  packKey: string;
  scope: 'system' | 'agency';
  agencyId?: Types.ObjectId;
  name: string;
  defaultScript: string; // 'en' | 'hi' | 'gu' | 'mr' | 'bn' | 'ta' | 'te' | 'kn' | 'ml'
  recommendedThemeKey?: string;
  recommendedSacredCrest?: string;
  phrases: {
    blessingHeader: string;
    greeting: string; // supports {salutation} {householdName}
    welcomeLine: string;
    rsvpPrompt: string;
    thankYou: string;
    whatsappClosing: string;
    arrivalWelcome: string;
  };
  defaultCeremonies: IDefaultCeremonyTemplate[];
  createdAt: Date;
  updatedAt: Date;
}

const CommunityTonePackSchema = new Schema<ICommunityTonePack>(
  {
    packKey: { type: String, required: true, unique: true, lowercase: true, trim: true },
    scope: { type: String, enum: ['system', 'agency'], default: 'system' },
    agencyId: { type: Schema.Types.ObjectId, index: true, sparse: true },
    name: { type: String, required: true },
    defaultScript: { type: String, default: 'en' },
    recommendedThemeKey: { type: String },
    recommendedSacredCrest: { type: String },
    phrases: {
      blessingHeader: { type: String, required: true },
      greeting: { type: String, required: true },
      welcomeLine: { type: String, required: true },
      rsvpPrompt: { type: String, required: true },
      thankYou: { type: String, required: true },
      whatsappClosing: { type: String, required: true },
      arrivalWelcome: { type: String, required: true },
    },
    defaultCeremonies: [
      {
        _id: false,
        phaseKey: {
          type: String,
          enum: ['haldi', 'mehendi', 'sangeet', 'pheras', 'reception', 'custom'],
          required: true,
        },
        title: { type: String, required: true },
        localizedTitle: { type: Schema.Types.Mixed },
        dressCode: { type: String, default: 'Festive Traditional' },
        isSolemnRitual: { type: Boolean, default: false },
        isPrivateByDefault: { type: Boolean, default: false },
      },
    ],
  },
  { timestamps: true }
);

export default function getCommunityTonePackModel() {
  return getWeddingModel<ICommunityTonePack>(
    'WeddingCommunityTonePack',
    CommunityTonePackSchema,
    'communityTonePacks'
  );
}
