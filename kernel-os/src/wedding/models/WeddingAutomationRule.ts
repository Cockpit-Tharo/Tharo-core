import { Schema, Document, Types } from 'mongoose';
import { getWeddingModel } from '../db/weddingConnection';

export type WeddingAutomationCategory =
  | 'rsvp'
  | 'ceremonies'
  | 'logistics'
  | 'vendors_hosts'
  | 'post_wedding';

export type WeddingAutomationTriggerType =
  | 'rsvp_pending_chaser'
  | 'ceremony_briefing'
  | 'missing_travel_nudge'
  | 'missing_id_nudge'
  | 'room_reveal_alert'
  | 'host_daily_digest'
  | 'vendor_snapshots'
  | 'post_wedding_album'
  | 'custom_schedule';

export interface IWeddingAutomationAudienceFilter {
  rsvpStatus?: 'all' | 'pending' | 'maybe' | 'confirmed';
  side?: 'all' | 'bride' | 'groom';
  ceremonyId?: string;
  functionGroupId?: string;
  outstationOnly?: boolean;
  missingTravel?: boolean;
  missingId?: boolean;
}

export interface IWeddingAutomationQuietHours {
  enabled: boolean;
  startLocal: string; // HH:mm in wedding.venueTimezone
  endLocal: string; // HH:mm in wedding.venueTimezone
}

export interface IWeddingAutomationRule extends Document {
  agencyId: Types.ObjectId;
  weddingId: Types.ObjectId;
  ruleKey: string;
  isSystemBlueprint: boolean;
  category: WeddingAutomationCategory;
  name: string;
  description: string;
  enabled: boolean;
  triggerType: WeddingAutomationTriggerType;
  offsetHours: number;
  scheduleTimeLocal: string;
  audienceFilter: IWeddingAutomationAudienceFilter;
  templateName: string;
  templateLanguage: string;
  customVariables: Record<string, string>;
  messageBodyOverride: string;
  quietHours: IWeddingAutomationQuietHours;
  respectOptOut: boolean;
  respectPrivateVenues: boolean;
  respectRoomVisibility: boolean;
  targetSubTab: string;
  lastRunAt?: Date | null;
  nextRunAt?: Date | null;
  sentCount: number;
  skippedCount: number;
  failedCount: number;
  createdAt: Date;
  updatedAt: Date;
}

const WeddingAutomationRuleSchema = new Schema<IWeddingAutomationRule>(
  {
    agencyId: { type: Schema.Types.ObjectId, required: true, index: true },
    weddingId: { type: Schema.Types.ObjectId, required: true, index: true },
    ruleKey: { type: String, required: true, trim: true, lowercase: true, maxlength: 80 },
    isSystemBlueprint: { type: Boolean, default: false },
    category: {
      type: String,
      enum: ['rsvp', 'ceremonies', 'logistics', 'vendors_hosts', 'post_wedding'],
      required: true,
    },
    name: { type: String, required: true, trim: true, maxlength: 120 },
    description: { type: String, default: '', trim: true, maxlength: 500 },
    enabled: { type: Boolean, default: false },
    triggerType: {
      type: String,
      enum: [
        'rsvp_pending_chaser',
        'ceremony_briefing',
        'missing_travel_nudge',
        'missing_id_nudge',
        'room_reveal_alert',
        'host_daily_digest',
        'vendor_snapshots',
        'post_wedding_album',
        'custom_schedule',
      ],
      required: true,
    },
    offsetHours: { type: Number, default: -24, min: -720, max: 720 },
    scheduleTimeLocal: { type: String, default: '10:00', trim: true, maxlength: 10 },
    audienceFilter: {
      type: {
        rsvpStatus: {
          type: String,
          enum: ['all', 'pending', 'maybe', 'confirmed'],
          default: 'all',
        },
        side: {
          type: String,
          enum: ['all', 'bride', 'groom'],
          default: 'all',
        },
        ceremonyId: { type: String, trim: true, default: '' },
        functionGroupId: { type: String, trim: true, default: '' },
        outstationOnly: { type: Boolean, default: false },
        missingTravel: { type: Boolean, default: false },
        missingId: { type: Boolean, default: false },
      },
      default: () => ({
        rsvpStatus: 'all',
        side: 'all',
        ceremonyId: '',
        functionGroupId: '',
        outstationOnly: false,
        missingTravel: false,
        missingId: false,
      }),
    },
    templateName: { type: String, default: 'tharo_wedding_utility_v1', trim: true, maxlength: 120 },
    templateLanguage: { type: String, default: 'en', trim: true, maxlength: 16 },
    customVariables: { type: Schema.Types.Mixed, default: {} },
    messageBodyOverride: { type: String, default: '', trim: true, maxlength: 1200 },
    quietHours: {
      type: {
        enabled: { type: Boolean, default: true },
        startLocal: { type: String, default: '22:00', trim: true, maxlength: 10 },
        endLocal: { type: String, default: '07:00', trim: true, maxlength: 10 },
      },
      default: () => ({ enabled: true, startLocal: '22:00', endLocal: '07:00' }),
    },
    respectOptOut: { type: Boolean, default: true },
    respectPrivateVenues: { type: Boolean, default: true },
    respectRoomVisibility: { type: Boolean, default: true },
    targetSubTab: { type: String, default: 'households', trim: true, maxlength: 40 },
    lastRunAt: { type: Date, default: null },
    nextRunAt: { type: Date, default: null },
    sentCount: { type: Number, default: 0, min: 0 },
    skippedCount: { type: Number, default: 0, min: 0 },
    failedCount: { type: Number, default: 0, min: 0 },
  },
  { timestamps: true }
);

WeddingAutomationRuleSchema.index({ agencyId: 1, weddingId: 1, ruleKey: 1 }, { unique: true });
WeddingAutomationRuleSchema.index({ agencyId: 1, weddingId: 1, enabled: 1, nextRunAt: 1 });

export default function getWeddingAutomationRuleModel() {
  return getWeddingModel<IWeddingAutomationRule>(
    'WeddingAutomationRule',
    WeddingAutomationRuleSchema,
    'automationRules'
  );
}
