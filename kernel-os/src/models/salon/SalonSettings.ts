import mongoose, { Schema, Document } from 'mongoose';
import { tenantQueryPlugin } from '../../core/auth/tenantQueryPlugin';
import type { ISalonPolicy } from '../../core/salon/salonPolicy';

export interface ISalonHoliday {
  date: string; // YYYY-MM-DD
  name: string;
  isFullDay?: boolean;
  closedFrom?: string; // "HH:mm"
  closedTo?: string;   // "HH:mm"
}

export interface ISalonCoupon {
  code: string;
  type: 'fixed' | 'percentage';
  value: number;
  minSubtotal: number;
  active: boolean;
}

export interface ISalonGoogleProfile {
  businessName: string;
  placeId: string;
  rating: number;
  reviewCount: number;
  directCount?: number;
  mapsUrl: string;
  reviewUrl: string;
  lastSyncedAt?: Date;
}

export interface ISalonSettings extends Document {
  tenantId: string;
  branchId: string;
  branchName: string;
  code?: string;
  type?: 'Flagship' | 'Satellite' | 'Specialist' | 'Express';
  city?: string;
  state?: string;
  pincode?: string;
  branchManager?: string;
  chairsCount?: number;
  stationsCount?: number;
  isPrimary?: boolean;
  isActive?: boolean;
  gstin: string;
  address: string;
  phone: string;
  email: string;
  upiVpa: string;
  payeeName?: string;
  businessHours?: {
    start: string;
    end: string;
    timezone: string;
  };
  defaultSlotDurationMinutes?: number;
  defaultCapacityCount?: number;
  holidays: ISalonHoliday[];
  weeklyOffDays: number[];
  holidayWorkOverrides: string[];
  googleProfile: ISalonGoogleProfile;
  coupons: ISalonCoupon[];
  salonPolicy?: Partial<ISalonPolicy>;
  createdAt: Date;
  updatedAt: Date;
}

const DEFAULT_SALON_COUPONS: ISalonCoupon[] = [
  { code: 'WELCOME10', type: 'percentage', value: 10, minSubtotal: 0, active: true },
  { code: 'GLOW10', type: 'percentage', value: 10, minSubtotal: 1000, active: true },
  { code: 'VIP15', type: 'percentage', value: 15, minSubtotal: 2000, active: true },
  { code: 'VIP20', type: 'percentage', value: 20, minSubtotal: 1000, active: true },
  { code: 'THARO500', type: 'fixed', value: 500, minSubtotal: 1500, active: true },
  { code: 'BRIDAL20', type: 'percentage', value: 20, minSubtotal: 5000, active: true },
];

const SalonCouponSchema = new Schema<ISalonCoupon>(
  {
    code: { type: String, required: true, uppercase: true, trim: true },
    type: { type: String, enum: ['fixed', 'percentage'], default: 'percentage' },
    value: { type: Number, required: true },
    minSubtotal: { type: Number, default: 0 },
    active: { type: Boolean, default: true },
  },
  { _id: false }
);

const SalonSettingsSchema = new Schema<ISalonSettings>(
  {
    tenantId: { type: String, required: true, index: true },
    branchId: { type: String, trim: true, default: 'main', index: true },
    branchName: { type: String, trim: true, default: 'Main Studio' },
    code: { type: String, trim: true, default: '' },
    type: { type: String, enum: ['Flagship', 'Satellite', 'Specialist', 'Express'], default: 'Satellite' },
    city: { type: String, trim: true, default: '' },
    state: { type: String, trim: true, default: '' },
    pincode: { type: String, trim: true, default: '' },
    branchManager: { type: String, trim: true, default: '' },
    chairsCount: { type: Number },
    stationsCount: { type: Number },
    isPrimary: { type: Boolean, default: false },
    isActive: { type: Boolean, default: true, index: true },
    gstin: { type: String, trim: true, default: '' },
    address: { type: String, trim: true, default: '' },
    phone: { type: String, trim: true, default: '' },
    email: { type: String, trim: true, default: '' },
    upiVpa: { type: String, trim: true, default: '' },
    payeeName: { type: String, trim: true },
    businessHours: {
      start: { type: String, trim: true },
      end: { type: String, trim: true },
      timezone: { type: String, trim: true },
      _id: false,
    },
    defaultSlotDurationMinutes: { type: Number },
    defaultCapacityCount: { type: Number },
    holidays: [
      {
        date: { type: String, required: true },
        name: { type: String, required: true, trim: true },
        isFullDay: { type: Boolean, default: true },
        closedFrom: { type: String, trim: true },
        closedTo: { type: String, trim: true },
        _id: false,
      },
    ],
    weeklyOffDays: { type: [Number], default: [] },
    holidayWorkOverrides: { type: [String], default: [] },
    googleProfile: {
      businessName: { type: String, trim: true, default: '' },
      placeId: { type: String, trim: true, default: '' },
      rating: { type: Number, default: 0 },
      reviewCount: { type: Number, default: 0 },
      directCount: { type: Number, default: 0 },
      mapsUrl: { type: String, trim: true, default: '' },
      reviewUrl: { type: String, trim: true, default: '' },
      lastSyncedAt: { type: Date },
    },
    coupons: {
      type: [SalonCouponSchema],
      default: DEFAULT_SALON_COUPONS,
    },
    salonPolicy: { type: Schema.Types.Mixed, default: {} },
  },
  { timestamps: true }
);

SalonSettingsSchema.index({ tenantId: 1, branchId: 1 }, { unique: true });
SalonSettingsSchema.plugin(tenantQueryPlugin);

export const SalonSettings =
  mongoose.models.SalonSettings ||
  mongoose.model<ISalonSettings>('SalonSettings', SalonSettingsSchema);

export default SalonSettings;
