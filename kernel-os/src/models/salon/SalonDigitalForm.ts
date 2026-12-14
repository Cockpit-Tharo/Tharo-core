import mongoose, { Schema, Document } from 'mongoose';
import { tenantQueryPlugin } from '../../core/auth/tenantQueryPlugin';
import { signPublicLinkToken } from '../../core/security/publicLinkToken';

export interface ISalonFormField {
  id: string;
  label: string;
  type: 'text' | 'select' | 'checkbox' | 'radio' | 'textarea' | 'boolean' | 'date';
  options?: string[];
  required: boolean;
  isAllergyTrigger?: boolean;
  helpText?: string;
}

export interface ISalonFormTemplate extends Document {
  tenantId: string;
  branchId?: string;
  title: string;
  category: 'Hair' | 'Chemical & Color' | 'Skin & Spa' | 'Nails & Lashes' | 'Body & Massage';
  description: string;
  estimatedMinutes: number;
  requiresPatchTest: boolean;
  requiredForServices: string[];
  fields: ISalonFormField[];
  activeSubmissionsCount: number;
  isPopular?: boolean;
  publicToken?: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface ISalonFormSubmission extends Document {
  tenantId: string;
  branchId?: string;
  templateId: string;
  formTitle: string;
  category: 'Hair' | 'Chemical & Color' | 'Skin & Spa' | 'Nails & Lashes' | 'Body & Massage';
  clientName: string;
  clientPhone: string;
  clientEmail?: string;
  stylistName: string;
  status: 'signed' | 'pending' | 'flagged';
  submittedAt?: Date;
  expiresAt?: Date;
  hasAllergies: boolean;
  allergyDetails: string[];
  signatureData?: string;
  notes?: string;
  patchTestDate?: string;
  answers: Map<string, any>;
  ipAddress?: string;
  device?: string;
  createdAt: Date;
  updatedAt: Date;
}

const SalonFormFieldSchema = new Schema(
  {
    id: { type: String, required: true },
    label: { type: String, required: true },
    type: {
      type: String,
      enum: ['text', 'select', 'checkbox', 'radio', 'textarea', 'boolean', 'date'],
      required: true
    },
    options: [{ type: String }],
    required: { type: Boolean, default: false },
    isAllergyTrigger: { type: Boolean, default: false },
    helpText: { type: String }
  },
  { _id: false }
);

const SalonFormTemplateSchema = new Schema<ISalonFormTemplate>(
  {
    tenantId: { type: String, required: true, index: true },
    branchId: { type: String, trim: true, default: 'main', index: true },
    title: { type: String, required: true },
    category: {
      type: String,
      enum: ['Hair', 'Chemical & Color', 'Skin & Spa', 'Nails & Lashes', 'Body & Massage'],
      required: true,
      index: true
    },
    description: { type: String, default: '' },
    estimatedMinutes: { type: Number, default: 3 },
    requiresPatchTest: { type: Boolean, default: false },
    requiredForServices: [{ type: String }],
    fields: [SalonFormFieldSchema],
    activeSubmissionsCount: { type: Number, default: 0 },
    isPopular: { type: Boolean, default: false },
    publicToken: { type: String, trim: true, index: true }
  },
  { timestamps: true }
);

SalonFormTemplateSchema.pre('save', function (next) {
  if (!this.publicToken && this._id) {
    try {
      this.publicToken = signPublicLinkToken({
        scope: 'salon_form',
        resourceId: String(this._id),
        tenantId: this.tenantId && this.tenantId !== 'default' ? String(this.tenantId) : undefined,
      });
    } catch {
      // Non-blocking in isolated test setups without signing secret
    }
  }
  next();
});

const SalonFormSubmissionSchema = new Schema<ISalonFormSubmission>(
  {
    tenantId: { type: String, required: true, index: true },
    branchId: { type: String, trim: true, default: 'main', index: true },
    templateId: { type: String, required: true, index: true },
    formTitle: { type: String, required: true },
    category: {
      type: String,
      enum: ['Hair', 'Chemical & Color', 'Skin & Spa', 'Nails & Lashes', 'Body & Massage'],
      required: true,
      index: true
    },
    clientName: { type: String, required: true, index: true },
    clientPhone: { type: String, required: true, index: true },
    clientEmail: { type: String },
    stylistName: { type: String, default: 'Senior Stylist' },
    status: {
      type: String,
      enum: ['signed', 'pending', 'flagged'],
      default: 'signed',
      index: true
    },
    submittedAt: { type: Date },
    expiresAt: { type: Date },
    hasAllergies: { type: Boolean, default: false, index: true },
    allergyDetails: [{ type: String }],
    signatureData: { type: String },
    notes: { type: String },
    patchTestDate: { type: String },
    answers: { type: Map, of: Schema.Types.Mixed, default: {} },
    ipAddress: { type: String },
    device: { type: String }
  },
  { timestamps: true }
);

SalonFormTemplateSchema.plugin(tenantQueryPlugin);
SalonFormSubmissionSchema.plugin(tenantQueryPlugin);

export const SalonFormTemplate =
  mongoose.models.SalonFormTemplate ||
  mongoose.model<ISalonFormTemplate>('SalonFormTemplate', SalonFormTemplateSchema);

export const SalonFormSubmission =
  mongoose.models.SalonFormSubmission ||
  mongoose.model<ISalonFormSubmission>('SalonFormSubmission', SalonFormSubmissionSchema);

