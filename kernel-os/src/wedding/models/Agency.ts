import { Schema, Document } from 'mongoose';
import { getWeddingModel } from '../db/weddingConnection';

export type WeddingPlanType =
  | 'free_sandbox'
  | 'single_event'
  | 'season_pack'
  | 'pro_agency'
  | 'custom_plan';
export type WeddingModuleKey = 'bts' | 'games' | 'custom_domain' | 'extra_wa_pack' | 'crew_pwa';

export interface IAgencyEntitlements {
  planType: WeddingPlanType;
  eventCreditsRemaining: number;
  maxActiveWeddings: number;
  maxGuestsPerWedding: number;
  enabledModules: WeddingModuleKey[];
  whatsappCreditBalance: number;
  updatedAt: Date;
}

export interface IAgencyWabaConfig {
  mode: 'platform_shared' | 'agency_waba';
  brandName?: string;
  wabaId?: string;
  phoneNumberId?: string;
  displayPhoneNumber?: string;
  accessToken?: string;
  coExEnabled?: boolean;
}

export interface IWeddingAgency extends Document {
  name: string;
  slug: string;
  brandLogoUrl?: string;
  brandAccentHex?: string;
  wabaConfig: IAgencyWabaConfig;
  entitlements: IAgencyEntitlements;
  processedEntitlementKeys: string[];
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const AgencySchema = new Schema<IWeddingAgency>(
  {
    name: { type: String, required: true, trim: true },
    slug: { type: String, required: true, unique: true, lowercase: true, trim: true },
    brandLogoUrl: { type: String },
    brandAccentHex: { type: String, default: '#B45309' },
    wabaConfig: {
      mode: { type: String, enum: ['platform_shared', 'agency_waba'], default: 'platform_shared' },
      brandName: { type: String, trim: true },
      wabaId: { type: String },
      phoneNumberId: { type: String },
      displayPhoneNumber: { type: String },
      accessToken: { type: String },
      coExEnabled: { type: Boolean, default: true },
    },
    entitlements: {
      planType: {
        type: String,
        enum: ['free_sandbox', 'single_event', 'season_pack', 'pro_agency', 'custom_plan'],
        default: 'free_sandbox',
      },
      eventCreditsRemaining: { type: Number, default: 0, min: 0 },
      maxActiveWeddings: { type: Number, default: 0, min: 0 },
      maxGuestsPerWedding: { type: Number, default: 250, min: 1 },
      enabledModules: {
        type: [String],
        default: ['bts', 'games', 'crew_pwa'],
      },
      whatsappCreditBalance: { type: Number, default: 0, min: 0 },
      updatedAt: { type: Date, default: Date.now },
    },
    processedEntitlementKeys: { type: [String], default: [] },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);

AgencySchema.index({ 'wabaConfig.phoneNumberId': 1 }, { sparse: true });
AgencySchema.pre('save', function (next) {
  if (Array.isArray(this.processedEntitlementKeys) && this.processedEntitlementKeys.length > 500) {
    this.processedEntitlementKeys = this.processedEntitlementKeys.slice(-500);
  }
  next();
});

export default function getWeddingAgencyModel() {
  return getWeddingModel<IWeddingAgency>('WeddingAgency', AgencySchema, 'agencies');
}
