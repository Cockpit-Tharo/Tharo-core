import { Schema, Document, Types } from 'mongoose';
import { getWeddingModel } from '../db/weddingConnection';
import { IThemeTokens } from './ThemePreset';

export type CeremonyState = 'scheduled' | 'pre_event' | 'delayed' | 'live' | 'completed';

export interface ICeremonyRsvpOverrides {
  skipRsvp?: boolean;
  pureVegOnly?: boolean;
  barDisabled?: boolean;
  customMealLabel?: string;
}

export interface ICeremonyContingencyPlan {
  planId: string;
  label: string;
  category?: 'weather' | 'heat' | 'curfew' | 'timing' | 'overflow' | 'comfort' | 'custom';
  venueName?: string;
  venueMapUrl?: string;
  delayMinutes?: number;
  guestNoticeTemplate?: string;
}

export type CeremonyServingStyle = 'buffet' | 'plated' | 'thali' | 'family_style' | 'sit_down';

export interface ICeremony extends Document {
  agencyId: Types.ObjectId;
  weddingId: Types.ObjectId;
  title: string;
  localizedTitle: Record<string, string>;
  phaseKey: 'haldi' | 'mehendi' | 'sangeet' | 'pheras' | 'reception' | 'custom';
  sortOrder: number;
  startTime: Date;
  endTime: Date;
  preEventLeadMinutes: number;
  customPrepLeadMinutes?: number;
  delayMinutes: number;
  state: CeremonyState;
  servingStyle?: CeremonyServingStyle;
  servesFood?: boolean;
  servesBar?: boolean;
  isPrivate: boolean;
  isSolemnRitual: boolean;
  strictStartTime?: boolean;
  venueMode: 'in_property' | 'external_map';
  wayfindingNote?: string;
  venueName: string;
  venueMapUrl?: string;
  backupVenueName?: string;
  backupVenueMapUrl?: string;
  usingBackupVenue: boolean;
  contingencies?: ICeremonyContingencyPlan[];
  activeContingencyId?: string;
  activeNoticeReason?: string;
  activeChangeNote?: string;
  icsSequence: number;
  dressCode: string;
  dressColorSwatches?: Array<{ label: string; hex: string }>;
  localizedDressCode: Record<string, string>;
  programNotes?: string;
  mealTimings?: string;
  poeticSubtitle?: string;
  fullAddress?: string;
  subRituals?: Array<{ label: string; time: string }>;
  hostContact?: { name: string; phone: string };
  mediaKeys?: string[];
  layoutStyle?: 'arch' | 'silk_scroll';
  rsvpOverrides?: ICeremonyRsvpOverrides;
  themeTokens: IThemeTokens;
  zipArchive: {
    status: 'idle' | 'building' | 'ready' | 'failed';
    storageKey?: string;
    fileCount?: number;
    builtAt?: Date;
    startedAt?: Date;
    error?: string;
  };
  createdAt: Date;
  updatedAt: Date;
}

const ThemeTokenSubSchema = new Schema<IThemeTokens>(
  {
    background: { type: String, required: true },
    surface: { type: String, required: true },
    primary: { type: String, required: true },
    accent: { type: String, required: true },
    ink: { type: String, required: true },
    mutedInk: { type: String, required: true },
    motifAsset: { type: String, required: true },
    headerBanner: { type: String },
  },
  { _id: false }
);

const CeremonySchema = new Schema<ICeremony>(
  {
    agencyId: { type: Schema.Types.ObjectId, required: true, index: true },
    weddingId: { type: Schema.Types.ObjectId, required: true, index: true },
    title: { type: String, required: true, trim: true },
    localizedTitle: { type: Schema.Types.Mixed, default: {} },
    phaseKey: {
      type: String,
      enum: ['haldi', 'mehendi', 'sangeet', 'pheras', 'reception', 'custom'],
      default: 'custom',
    },
    sortOrder: { type: Number, default: 0 },
    startTime: { type: Date, required: true },
    endTime: { type: Date, required: true },
    preEventLeadMinutes: { type: Number, default: 120 },
    customPrepLeadMinutes: { type: Number, min: 15, max: 360 },
    delayMinutes: { type: Number, default: 0 },
    state: {
      type: String,
      enum: ['scheduled', 'pre_event', 'delayed', 'live', 'completed'],
      default: 'scheduled',
    },
    servingStyle: {
      type: String,
      enum: ['buffet', 'plated', 'thali', 'family_style', 'sit_down'],
    },
    servesFood: { type: Boolean, default: true },
    servesBar: { type: Boolean, default: false },
    isPrivate: { type: Boolean, default: false },
    isSolemnRitual: { type: Boolean, default: false },
    strictStartTime: { type: Boolean, default: false },
    venueMode: { type: String, enum: ['in_property', 'external_map'], default: 'external_map' },
    wayfindingNote: { type: String, trim: true },
    venueName: { type: String, required: true, trim: true },
    venueMapUrl: { type: String },
    backupVenueName: { type: String },
    backupVenueMapUrl: { type: String },
    usingBackupVenue: { type: Boolean, default: false },
    contingencies: {
      type: [
        new Schema<ICeremonyContingencyPlan>(
          {
            planId: { type: String, required: true },
            label: { type: String, required: true, trim: true },
            category: {
              type: String,
              enum: ['weather', 'heat', 'curfew', 'timing', 'overflow', 'comfort', 'custom'],
              default: 'custom',
            },
            venueName: { type: String, trim: true },
            venueMapUrl: { type: String, trim: true },
            delayMinutes: { type: Number, default: 0 },
            guestNoticeTemplate: { type: String, trim: true },
          },
          { _id: false }
        ),
      ],
      default: [],
    },
    activeContingencyId: { type: String, trim: true },
    activeNoticeReason: { type: String, trim: true },
    activeChangeNote: { type: String, trim: true },
    icsSequence: { type: Number, default: 0 },
    dressCode: { type: String, default: 'Festive Traditional' },
    dressColorSwatches: {
      type: [
        {
          _id: false,
          label: { type: String, trim: true, required: true },
          hex: { type: String, trim: true, required: true },
        },
      ],
      default: [],
    },
    localizedDressCode: { type: Schema.Types.Mixed, default: {} },
    programNotes: { type: String },
    mealTimings: { type: String },
    poeticSubtitle: { type: String, trim: true, maxlength: 220 },
    fullAddress: { type: String, trim: true, maxlength: 360 },
    subRituals: {
      type: [
        {
          _id: false,
          label: { type: String, trim: true, required: true, maxlength: 80 },
          time: { type: String, trim: true, required: true, maxlength: 40 },
        },
      ],
      default: [],
    },
    hostContact: {
      name: { type: String, trim: true, maxlength: 80 },
      phone: { type: String, trim: true, maxlength: 40 },
    },
    mediaKeys: { type: [String], default: [] },
    layoutStyle: {
      type: String,
      enum: ['arch', 'silk_scroll'],
    },
    rsvpOverrides: {
      skipRsvp: { type: Boolean, default: false },
      pureVegOnly: { type: Boolean, default: false },
      barDisabled: { type: Boolean, default: false },
      customMealLabel: { type: String, trim: true },
    },
    themeTokens: { type: ThemeTokenSubSchema, required: true },
    zipArchive: {
      status: { type: String, enum: ['idle', 'building', 'ready', 'failed'], default: 'idle' },
      storageKey: { type: String },
      fileCount: { type: Number },
      builtAt: { type: Date },
      startedAt: { type: Date },
      error: { type: String },
    },
  },
  { timestamps: true }
);

CeremonySchema.index({ agencyId: 1, weddingId: 1, sortOrder: 1 });
CeremonySchema.index({ weddingId: 1, state: 1, startTime: 1 });

export default function getCeremonyModel() {
  return getWeddingModel<ICeremony>('WeddingCeremony', CeremonySchema, 'ceremonies');
}
