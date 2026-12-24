import mongoose, { Document, Schema } from 'mongoose';

export type WebsiteLeadSource =
  | 'contact_form'
  | 'plan_quiz'
  | 'waitlist'
  | 'custom_quote'
  | 'billing_fallback';

export type WebsiteLeadStatus =
  | 'new'
  | 'contacted'
  | 'qualified'
  | 'converted'
  | 'archived';

export interface IWebsiteLead extends Document {
  source: WebsiteLeadSource;
  name: string;
  email?: string;
  phone?: string;
  businessName?: string;
  vertical?: string;
  branchCount?: string;
  teamSize?: string;
  recommendedPlanId?: string;
  quizAnswers?: Record<string, unknown>;
  message?: string;
  status: WebsiteLeadStatus;
  linkedUserId?: mongoose.Types.ObjectId | null;
  linkedTenantId?: mongoose.Types.ObjectId | null;
  referrerUrl?: string;
  notes?: string;
  createdAt: Date;
  updatedAt: Date;
}

const WebsiteLeadSchema = new Schema<IWebsiteLead>(
  {
    source: {
      type: String,
      enum: ['contact_form', 'plan_quiz', 'waitlist', 'custom_quote', 'billing_fallback'],
      default: 'contact_form',
      required: true,
    },
    name: { type: String, trim: true, default: 'Website Visitor', maxlength: 140 },
    email: { type: String, trim: true, lowercase: true, maxlength: 180 },
    phone: { type: String, trim: true, maxlength: 32 },
    businessName: { type: String, trim: true, maxlength: 160 },
    vertical: { type: String, trim: true, lowercase: true, maxlength: 60 },
    branchCount: { type: String, trim: true, maxlength: 60 },
    teamSize: { type: String, trim: true, maxlength: 60 },
    recommendedPlanId: { type: String, trim: true, maxlength: 60 },
    quizAnswers: { type: Schema.Types.Mixed },
    message: { type: String, trim: true, maxlength: 4000 },
    status: {
      type: String,
      enum: ['new', 'contacted', 'qualified', 'converted', 'archived'],
      default: 'new',
      required: true,
    },
    linkedUserId: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    linkedTenantId: { type: Schema.Types.ObjectId, ref: 'Tenant', default: null },
    referrerUrl: { type: String, trim: true, maxlength: 500 },
    notes: { type: String, trim: true, maxlength: 2000 },
  },
  { timestamps: true }
);

WebsiteLeadSchema.index({ status: 1, createdAt: -1 });
WebsiteLeadSchema.index({ vertical: 1, createdAt: -1 });
WebsiteLeadSchema.index({ email: 1 });

export const WebsiteLead =
  mongoose.models.WebsiteLead ||
  mongoose.model<IWebsiteLead>('WebsiteLead', WebsiteLeadSchema);

export default WebsiteLead;
