import mongoose, { Schema, Document } from 'mongoose';
import { tenantQueryPlugin } from '../../core/auth/tenantQueryPlugin';

export interface ISalonClientPackage {
  _id?: string;
  name: string;
  totalSessions: number;
  remainingSessions: number;
  discountPercentage?: number;
  purchasedAt?: Date;
  expiryDate?: Date;
  invoiceId?: string;
  templateId?: string;
  branchId?: string;
  isActive: boolean;
}

export interface ISalonClientTreatment {
  date: Date;
  serviceName: string;
  stylistName: string;
  price: number;
  notes?: string;
  colorFormula?: string;
}

export interface ISalonClientMediaVaultItem {
  _id?: string;
  key: string;
  caption?: string;
  category?: 'before' | 'after' | 'formula' | 'consultation' | 'other';
  takenAt?: Date;
  uploadedBy?: string;
}

export interface ISalonClient extends Document {
  tenantId: string;
  branchId?: string;
  name: string;
  phone: string;
  email?: string;
  gender?: 'female' | 'male' | 'other';
  dateOfBirth?: string;
  anniversaryDate?: string;
  referralSource?: string;
  segment: 'VIP' | 'Regular' | 'New' | 'At-Risk' | 'Inactive';
  membershipTier: 'None' | 'Silver' | 'Gold' | 'Platinum';
  loyaltyPoints: number;
  walletBalance: number;
  totalVisits: number;
  totalSpent: number;
  lastVisit?: Date;
  preferredStylist?: string;
  colorFormulaNotes?: string;
  patchTestAlert?: string;
  generalNotes?: string;
  tags: string[];
  packages: ISalonClientPackage[];
  treatmentHistory: ISalonClientTreatment[];
  mediaVault?: ISalonClientMediaVaultItem[];
  createdAt: Date;
  updatedAt: Date;
}

const SalonClientSchema = new Schema<ISalonClient>(
  {
    tenantId: { type: String, required: true, index: true },
    branchId: { type: String, trim: true, default: 'main', index: true },
    name: { type: String, required: true, trim: true },
    phone: { type: String, required: true, trim: true, index: true },
    email: { type: String, trim: true, lowercase: true },
    gender: { type: String, enum: ['female', 'male', 'other'], default: 'female' },
    dateOfBirth: { type: String, trim: true },
    anniversaryDate: { type: String, trim: true },
    referralSource: { type: String, trim: true },
    segment: {
      type: String,
      enum: ['VIP', 'Regular', 'New', 'At-Risk', 'Inactive'],
      default: 'New',
      index: true
    },
    membershipTier: {
      type: String,
      enum: ['None', 'Silver', 'Gold', 'Platinum'],
      default: 'None'
    },
    loyaltyPoints: { type: Number, default: 0 },
    walletBalance: { type: Number, default: 0 },
    totalVisits: { type: Number, default: 0 },
    totalSpent: { type: Number, default: 0 },
    lastVisit: { type: Date },
    preferredStylist: { type: String, trim: true },
    colorFormulaNotes: { type: String, trim: true },
    patchTestAlert: { type: String, trim: true },
    generalNotes: { type: String, trim: true },
    tags: [{ type: String, trim: true }],
    packages: [
      {
        name: { type: String, required: true },
        totalSessions: { type: Number, required: true },
        remainingSessions: { type: Number, required: true },
        discountPercentage: { type: Number, default: 0 },
        purchasedAt: { type: Date, default: Date.now },
        expiryDate: { type: Date },
        invoiceId: { type: String, trim: true },
        templateId: { type: String, trim: true },
        branchId: { type: String, trim: true },
        isActive: { type: Boolean, default: true }
      }
    ],
    treatmentHistory: [
      {
        date: { type: Date, default: Date.now },
        serviceName: { type: String, required: true },
        stylistName: { type: String, required: true },
        price: { type: Number, required: true },
        notes: { type: String },
        colorFormula: { type: String }
      }
    ],
    mediaVault: [
      {
        key: { type: String, required: true, trim: true },
        caption: { type: String, trim: true, default: '' },
        category: {
          type: String,
          enum: ['before', 'after', 'formula', 'consultation', 'other'],
          default: 'after',
        },
        takenAt: { type: Date, default: Date.now },
        uploadedBy: { type: String, trim: true, default: '' },
      },
    ]
  },
  {
    timestamps: true
  }
);

SalonClientSchema.index({ tenantId: 1, phone: 1 });
SalonClientSchema.index({ tenantId: 1, segment: 1 });
SalonClientSchema.index({ tenantId: 1, name: 'text', phone: 'text', email: 'text' });
SalonClientSchema.plugin(tenantQueryPlugin);

export default mongoose.models.SalonClient || mongoose.model<ISalonClient>('SalonClient', SalonClientSchema);
