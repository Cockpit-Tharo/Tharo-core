import { Schema, Document, Types } from 'mongoose';
import { getWeddingModel } from '../db/weddingConnection';

export type WeddingPlanType =
  | 'free_sandbox'
  | 'single_event'
  | 'season_pack'
  | 'pro_agency'
  | 'custom_plan';
export type WeddingModuleKey = 'bts' | 'games' | 'custom_domain' | 'extra_wa_pack' | 'crew_pwa';

export interface IAgencyGovernanceDefaults {
  defaultIdRetentionDays: number;
  defaultGalleryRetentionDays: number;
  whatsappQuietHoursEnabled: boolean;
  whatsappQuietHoursStart: string; // HH:mm in venue local time
  whatsappQuietHoursEnd: string;   // HH:mm in venue local time
  requireHostESignBeforeBroadcast: boolean;
  requireCoPlannerConfirmForHighRisk: boolean;
  defaultHostPermissions: {
    canOverrideCeremonies: boolean;
    canSendBroadcasts: boolean;
    canApproveThemes: boolean;
    canModerateMoments: boolean;
    canManageGuestRequests: boolean;
  };
}

export interface IAgencyWabaCompliance {
  sharedWabaCollisionPolicy: 'tag_unassigned' | 'route_latest_active' | 'route_first_match';
  defaultFallbackTemplateLocale: string;
  maxRetryAttempts: number;
  retryBackoffMinutes: number;
}

export interface IAgencyCatalogDietaryOption {
  key: string;
  label: string;
  enabled: boolean;
  isNonVeg?: boolean;
  isChauviharEarlyMeal?: boolean;
}

export interface IAgencyCatalogBeverageOption {
  key: string;
  label: string;
  enabled: boolean;
}

export interface IAgencyCatalogFunctionGroup {
  groupId: string;
  label: string;
  description?: string;
  defaultInviteScope: 'individual' | 'couple' | 'sahparivar' | 'named_only';
  defaultSeatCap: number;
}

/** @deprecated Prefer IAgencyCatalogFunctionGroup. */
export type IAgencyCatalogInviteTier = IAgencyCatalogFunctionGroup;

export interface IAgencyCatalogQuestionPreset {
  key: string;
  label: string;
  enabled: boolean;
}

export interface IAgencyCatalogs {
  dietaryOptions: IAgencyCatalogDietaryOption[];
  beverageOptions: IAgencyCatalogBeverageOption[];
  defaultFunctionGroups: IAgencyCatalogFunctionGroup[];
  /** @deprecated Legacy storage field read-mapped via readAgencyDefaultFunctionGroups(). */
  defaultInviteTiers?: any[];
  rsvpQuestionPresets: IAgencyCatalogQuestionPreset[];
}

export type AgencyCreditLedgerType =
  | 'plan_upgrade'
  | 'credit_pack'
  | 'wedding_consumed'
  | 'wedding_refunded'
  | 'manual_adjustment';

export interface IAgencyCreditLedgerEntry {
  entryId: string;
  type: AgencyCreditLedgerType;
  deltaCredits: number;
  balanceAfter: number;
  note: string;
  weddingId?: Types.ObjectId;
  actorName?: string;
  createdAt: Date;
}

export interface IAgencyEntitlements {
  planType: WeddingPlanType;
  eventCreditsRemaining: number;
  maxActiveWeddings: number;
  maxGuestsPerWedding: number;
  maxAdminSeats?: number;
  enabledModules: WeddingModuleKey[];
  whatsappCreditBalance: number;
  updatedAt: Date;
}

export type WeddingSenderMode = 'agency_default' | 'dedicated_cloud_api' | 'host_coex';
export type WeddingSenderConnectionStatus = 'connected' | 'offboarded_reconnecting' | 'disconnected';

export interface IAgencyWabaPoolEntry {
  entryId: string;
  label: string;
  brandName?: string;
  wabaId: string;
  phoneNumberId: string;
  displayPhoneNumber: string;
  accessToken?: string;
  coExEnabled?: boolean;
  senderMode?: WeddingSenderMode;
  portfolioMessagingLimit?: string;
  portfolioMessagingLimitUpdatedAt?: Date;
  verifiedName?: string;
  pendingDisplayName?: string;
  nameStatus?: string;
  newNameStatus?: string;
  displayNameApprovedAt?: Date;
  connectionStatus?: WeddingSenderConnectionStatus;
  offboardedAt?: Date;
  lastCoexActivityAt?: Date;
  monthlyServiceReplyMonth?: string;
  monthlyServiceReplyCount?: number;
  businessProfile?: {
    about?: string;
    description?: string;
    profilePictureUrl?: string;
    updatedAt?: Date;
  };
  isDefault?: boolean;
  connectedAt?: Date;
}

export interface IAgencyWabaConfig {
  mode: 'platform_shared' | 'agency_waba';
  brandName?: string;
  wabaId?: string;
  phoneNumberId?: string;
  displayPhoneNumber?: string;
  accessToken?: string;
  coExEnabled?: boolean;
  portfolioMessagingLimit?: string;
  portfolioMessagingLimitUpdatedAt?: Date;
  verifiedName?: string;
  nameStatus?: string;
  newNameStatus?: string;
  connectionStatus?: WeddingSenderConnectionStatus;
  offboardedAt?: Date;
  lastCoexActivityAt?: Date;
  monthlyServiceReplyMonth?: string;
  monthlyServiceReplyCount?: number;
}

export interface IWeddingAgency extends Document {
  name: string;
  slug: string;
  coreTenantId?: Types.ObjectId;
  legalName?: string;
  gstin?: string;
  billingStateCode?: string;
  billingStateName?: string;
  billingAddress?: string;
  brandLogoUrl?: string;
  brandLogoStorageKey?: string;
  brandAccentHex?: string;
  defaultWhatsappFooter?: string;
  customDomain?: string;
  customDomainStatus?: 'unconfigured' | 'pending_dns' | 'verified';
  defaultCountry?: string;
  defaultTimezone?: string;
  launchpadDismissed?: boolean;
  wabaConfig: IAgencyWabaConfig;
  wabaPool?: IAgencyWabaPoolEntry[];
  governanceDefaults?: IAgencyGovernanceDefaults;
  wabaCompliance?: IAgencyWabaCompliance;
  catalogs?: IAgencyCatalogs;
  creditLedger?: IAgencyCreditLedgerEntry[];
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
    coreTenantId: { type: Schema.Types.ObjectId, ref: 'Tenant' },
    legalName: { type: String, trim: true },
    gstin: { type: String, trim: true, uppercase: true },
    billingStateCode: { type: String, trim: true, maxlength: 4 },
    billingStateName: { type: String, trim: true, maxlength: 80 },
    billingAddress: { type: String, trim: true, maxlength: 300 },
    brandLogoUrl: { type: String },
    brandLogoStorageKey: { type: String, trim: true },
    brandAccentHex: { type: String, default: '#B45309' },
    defaultWhatsappFooter: { type: String, trim: true },
    customDomain: { type: String, trim: true, lowercase: true },
    customDomainStatus: {
      type: String,
      enum: ['unconfigured', 'pending_dns', 'verified'],
      default: 'unconfigured',
    },
    defaultCountry: { type: String, trim: true, uppercase: true, default: 'IN' },
    defaultTimezone: { type: String, trim: true, default: 'Asia/Kolkata' },
    launchpadDismissed: { type: Boolean, default: false },
    wabaConfig: {
      mode: { type: String, enum: ['platform_shared', 'agency_waba'], default: 'platform_shared' },
      brandName: { type: String, trim: true },
      wabaId: { type: String },
      phoneNumberId: { type: String },
      displayPhoneNumber: { type: String },
      accessToken: { type: String },
      coExEnabled: { type: Boolean, default: true },
      portfolioMessagingLimit: { type: String, trim: true },
      portfolioMessagingLimitUpdatedAt: { type: Date },
      verifiedName: { type: String, trim: true },
      nameStatus: { type: String, trim: true },
      newNameStatus: { type: String, trim: true },
      connectionStatus: {
        type: String,
        enum: ['connected', 'offboarded_reconnecting', 'disconnected'],
        default: 'connected',
      },
      offboardedAt: { type: Date },
      lastCoexActivityAt: { type: Date },
      monthlyServiceReplyMonth: { type: String, trim: true },
      monthlyServiceReplyCount: { type: Number, default: 0, min: 0 },
    },
    wabaPool: {
      type: [
        {
          _id: false,
          entryId: { type: String, required: true, trim: true },
          label: { type: String, required: true, trim: true },
          brandName: { type: String, trim: true },
          wabaId: { type: String, required: true, trim: true },
          phoneNumberId: { type: String, required: true, trim: true },
          displayPhoneNumber: { type: String, required: true, trim: true },
          accessToken: { type: String },
          coExEnabled: { type: Boolean, default: true },
          senderMode: {
            type: String,
            enum: ['agency_default', 'dedicated_cloud_api', 'host_coex'],
            default: 'dedicated_cloud_api',
          },
          portfolioMessagingLimit: { type: String, trim: true },
          portfolioMessagingLimitUpdatedAt: { type: Date },
          verifiedName: { type: String, trim: true },
          pendingDisplayName: { type: String, trim: true },
          nameStatus: { type: String, trim: true },
          newNameStatus: { type: String, trim: true },
          displayNameApprovedAt: { type: Date },
          connectionStatus: {
            type: String,
            enum: ['connected', 'offboarded_reconnecting', 'disconnected'],
            default: 'connected',
          },
          offboardedAt: { type: Date },
          lastCoexActivityAt: { type: Date },
          monthlyServiceReplyMonth: { type: String, trim: true },
          monthlyServiceReplyCount: { type: Number, default: 0, min: 0 },
          businessProfile: {
            type: {
              _id: false,
              about: { type: String, trim: true, maxlength: 139 },
              description: { type: String, trim: true, maxlength: 512 },
              profilePictureUrl: { type: String, trim: true },
              updatedAt: { type: Date },
            },
            default: undefined,
          },
          isDefault: { type: Boolean, default: false },
          connectedAt: { type: Date, default: Date.now },
        },
      ],
      default: [],
    },
    governanceDefaults: {
      defaultIdRetentionDays: { type: Number, default: 10, min: 1, max: 365 },
      defaultGalleryRetentionDays: { type: Number, default: 45, min: 1, max: 365 },
      whatsappQuietHoursEnabled: { type: Boolean, default: true },
      whatsappQuietHoursStart: { type: String, default: '22:00' },
      whatsappQuietHoursEnd: { type: String, default: '07:00' },
      requireHostESignBeforeBroadcast: { type: Boolean, default: false },
      requireCoPlannerConfirmForHighRisk: { type: Boolean, default: false },
      defaultHostPermissions: {
        canOverrideCeremonies: { type: Boolean, default: false },
        canSendBroadcasts: { type: Boolean, default: false },
        canApproveThemes: { type: Boolean, default: true },
        canModerateMoments: { type: Boolean, default: true },
        canManageGuestRequests: { type: Boolean, default: true },
      },
    },
    wabaCompliance: {
      sharedWabaCollisionPolicy: {
        type: String,
        enum: ['tag_unassigned', 'route_latest_active', 'route_first_match'],
        default: 'tag_unassigned',
      },
      defaultFallbackTemplateLocale: { type: String, trim: true, default: 'en' },
      maxRetryAttempts: { type: Number, default: 3, min: 1, max: 5 },
      retryBackoffMinutes: { type: Number, default: 5, min: 1, max: 60 },
    },
    catalogs: {
      dietaryOptions: {
        type: [
          {
            _id: false,
            key: { type: String, required: true, trim: true },
            label: { type: String, required: true, trim: true },
            enabled: { type: Boolean, default: true },
            isNonVeg: { type: Boolean, default: false },
            isChauviharEarlyMeal: { type: Boolean, default: false },
          },
        ],
        default: [
          { key: 'veg', label: 'Pure Veg', enabled: true },
          { key: 'jain', label: 'Jain', enabled: true },
          { key: 'vegan', label: 'Vegan / Dairy-Free', enabled: true },
          { key: 'non_veg', label: 'Non-Veg', enabled: false, isNonVeg: true },
        ],
      },
      beverageOptions: {
        type: [
          {
            _id: false,
            key: { type: String, required: true, trim: true },
            label: { type: String, required: true, trim: true },
            enabled: { type: Boolean, default: true },
          },
        ],
        default: [
          { key: 'mocktails', label: 'Mocktails / Non-Alcoholic', enabled: true },
          { key: 'wine_beer', label: 'Beer & Wine', enabled: false },
          { key: 'spirits', label: 'Cocktails & Spirits', enabled: false },
        ],
      },
      defaultFunctionGroups: {
        type: [
          {
            _id: false,
            groupId: { type: String, required: true, trim: true },
            label: { type: String, required: true, trim: true },
            description: { type: String, trim: true },
            defaultInviteScope: {
              type: String,
              enum: ['individual', 'couple', 'sahparivar', 'named_only'],
              default: 'sahparivar',
            },
            defaultSeatCap: { type: Number, default: 6, min: 1, max: 30 },
          },
        ],
        default: [
          {
            groupId: 'close_family',
            label: 'Close Family — All Ceremonies',
            description: 'Full celebration access with hospitality stay',
            defaultInviteScope: 'sahparivar',
            defaultSeatCap: 8,
          },
          {
            groupId: 'friends_couple',
            label: 'Friends & Couple Pass',
            description: 'Ceremony & Reception pass for couples',
            defaultInviteScope: 'couple',
            defaultSeatCap: 2,
          },
        ],
      },
      // Legacy fallback read non-destructively via readAgencyDefaultFunctionGroups().
      defaultInviteTiers: { type: [Schema.Types.Mixed], default: undefined },
      rsvpQuestionPresets: {
        type: [
          {
            _id: false,
            key: { type: String, required: true, trim: true },
            label: { type: String, required: true, trim: true },
            enabled: { type: Boolean, default: true },
          },
        ],
        default: [
          { key: 'song_request', label: 'Sangeet Song / Performance Request', enabled: true },
          { key: 'wheelchair_assist', label: 'Elder Care / Wheelchair Assistance', enabled: true },
          { key: 'baby_crib', label: 'Baby Crib / Child Care Need', enabled: true },
        ],
      },
    },
    creditLedger: {
      type: [
        {
          _id: false,
          entryId: { type: String, required: true, trim: true },
          type: {
            type: String,
            enum: ['plan_upgrade', 'credit_pack', 'wedding_consumed', 'wedding_refunded', 'manual_adjustment'],
            required: true,
          },
          deltaCredits: { type: Number, required: true },
          balanceAfter: { type: Number, required: true },
          note: { type: String, required: true, trim: true },
          weddingId: { type: Schema.Types.ObjectId },
          actorName: { type: String, trim: true },
          createdAt: { type: Date, default: Date.now },
        },
      ],
      default: [],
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
      maxAdminSeats: { type: Number, min: 1 },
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

AgencySchema.index({ coreTenantId: 1 }, { sparse: true });
AgencySchema.index({ 'wabaConfig.phoneNumberId': 1 }, { sparse: true });
AgencySchema.index({ 'wabaPool.phoneNumberId': 1 }, { sparse: true });
AgencySchema.pre('save', function (next) {
  if (Array.isArray(this.processedEntitlementKeys) && this.processedEntitlementKeys.length > 500) {
    this.processedEntitlementKeys = this.processedEntitlementKeys.slice(-500);
  }
  if (Array.isArray(this.creditLedger) && this.creditLedger.length > 200) {
    this.creditLedger = this.creditLedger.slice(-200);
  }
  next();
});

export default function getWeddingAgencyModel() {
  return getWeddingModel<IWeddingAgency>('WeddingAgency', AgencySchema, 'agencies');
}
