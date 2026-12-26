import mongoose, { Schema, Document } from 'mongoose';
import { tenantQueryPlugin } from '../auth/tenantQueryPlugin';

export type TemplateStatus = 'APPROVED' | 'PENDING' | 'REJECTED' | 'PAUSED' | 'DISABLED';
export type TemplateCategory = 'MARKETING' | 'UTILITY' | 'AUTHENTICATION';
export type MetaSubmissionStatus =
  | 'not_submitted'
  | 'scheduled'
  | 'submitted'
  | 'approved'
  | 'rejected'
  | 'reclassified';

export interface ITemplateInteractiveOption {
  index: number;
  type: 'QUICK_REPLY' | 'URL' | 'PHONE_NUMBER' | 'COPY_CODE' | 'FLOW' | 'CATALOG' | 'MPM';
  label: string;
  actionId: string;
  url?: string;
  phoneNumber?: string;
}

export interface ITemplateVariableSlot {
  index: number;
  role: string;
  label: string;
  automateToken: string;
  sampleValue?: string;
}

export interface ITemplateComponent {
  type: 'HEADER' | 'BODY' | 'FOOTER' | 'BUTTONS' | 'CAROUSEL' | 'LIMITED_TIME_OFFER';
  format?: 'TEXT' | 'IMAGE' | 'VIDEO' | 'DOCUMENT' | 'LOCATION';
  text?: string;
  add_security_recommendation?: boolean;
  code_expiration_minutes?: number;
  limited_time_offer?: {
    text: string;
    has_expiration?: boolean;
  };
  cards?: Array<{
    components: Array<Record<string, any>>;
  }>;
  example?: { header_handle?: string[]; body_text?: string[][]; header_text?: string[] };
  buttons?: Array<{
    type: string;
    text?: string;
    url?: string;
    phone_number?: string;
    example?: string[];
    flow_id?: string;
    flow_action?: string;
    navigate_screen?: string;
  }>;
}

export interface IMetaTemplate extends Document {
  tenantId: mongoose.Types.ObjectId;
  vertical?: 'dental' | 'salon' | 'developer_os' | 'broker_os';
  wabaId: string;           // WhatsApp Business Account ID this template belongs to
  
  // Template Identity (from Meta API)
  metaTemplateId: string;   // Meta's internal template ID
  name: string;
  displayName?: string;     // Friendly name set by us
  language: string;         // e.g. 'en', 'hi', 'gu'
  category: TemplateCategory;
  status: TemplateStatus;
  
  // Structure
  components: ITemplateComponent[];
  
  // Variable Placeholders (extracted from components)
  bodyVariableCount: number;  // Number of {{N}} placeholders in BODY component
  headerType?: string;        // 'TEXT' | 'IMAGE' | 'VIDEO' | 'DOCUMENT'
  hasButtons: boolean;

  // Dual-Format Open-Window Copy & Numbered Menu Mapping
  plainTextBody?: string;
  plainTextMenuPreview?: string;
  interactiveOptions?: ITemplateInteractiveOption[];

  // Library & Workflow Binding
  libraryTemplateName?: string;
  libraryPack?: string;
  workflowKey?: string;
  isFixedSystemTemplate?: boolean;
  variableSlots?: ITemplateVariableSlot[];
  defaultTriggerEvent?: string;

  // Category Intent Classification & Meta Reclassification Diagnostics
  requestedCategory?: TemplateCategory;
  previousCategory?: TemplateCategory;
  detectedIntentCategory?: TemplateCategory;
  categoryAutoAdjusted?: boolean;
  categoryWarning?: string;

  // Meta Approval & Auto-Submission Tracking
  metaSubmissionStatus?: MetaSubmissionStatus;
  metaSubmissionError?: string;
  metaSubmittedAt?: Date;
  
  // Sync tracking
  qualityScore?: 'GREEN' | 'YELLOW' | 'RED' | 'UNKNOWN';
  syncedAt: Date;
  rejectionReason?: string; // If status is REJECTED, Meta's reason
  
  createdAt: Date;
  updatedAt: Date;
}

const MetaTemplateSchema = new Schema<IMetaTemplate>({
  tenantId: { type: Schema.Types.ObjectId, ref: 'Tenant', required: true, index: true },
  vertical: {
    type: String,
    enum: ['dental', 'salon', 'developer_os', 'broker_os'],
    index: true
  },
  wabaId: { type: String, required: true },
  
  metaTemplateId: { type: String, required: true },
  name: { type: String, required: true },
  displayName: { type: String },
  language: { type: String, required: true, default: 'en' },
  category: { type: String, enum: ['MARKETING', 'UTILITY', 'AUTHENTICATION'], required: true },
  status: { 
    type: String, 
    enum: ['APPROVED', 'PENDING', 'REJECTED', 'PAUSED', 'DISABLED'],
    default: 'PENDING',
    index: true
  },
  
  components: [{ type: Schema.Types.Mixed }],
  
  bodyVariableCount: { type: Number, default: 0 },
  headerType: { type: String },
  hasButtons: { type: Boolean, default: false },

  plainTextBody: { type: String },
  plainTextMenuPreview: { type: String },
  interactiveOptions: [{ type: Schema.Types.Mixed }],

  libraryTemplateName: { type: String, trim: true },
  libraryPack: { type: String, trim: true },
  workflowKey: { type: String, trim: true },
  isFixedSystemTemplate: { type: Boolean, default: false },
  variableSlots: [{ type: Schema.Types.Mixed }],
  defaultTriggerEvent: { type: String, trim: true },

  requestedCategory: { type: String, enum: ['MARKETING', 'UTILITY', 'AUTHENTICATION'] },
  previousCategory: { type: String, enum: ['MARKETING', 'UTILITY', 'AUTHENTICATION'] },
  detectedIntentCategory: { type: String, enum: ['MARKETING', 'UTILITY', 'AUTHENTICATION'] },
  categoryAutoAdjusted: { type: Boolean, default: false },
  categoryWarning: { type: String },

  metaSubmissionStatus: {
    type: String,
    enum: ['not_submitted', 'scheduled', 'submitted', 'approved', 'rejected', 'reclassified'],
    default: 'not_submitted'
  },
  metaSubmissionError: { type: String },
  metaSubmittedAt: { type: Date },
  
  qualityScore: {
    type: String,
    enum: ['GREEN', 'YELLOW', 'RED', 'UNKNOWN'],
    default: 'UNKNOWN',
  },
  syncedAt: { type: Date, default: Date.now },
  rejectionReason: { type: String }
}, { timestamps: true });

// Unique: one record per (tenant, wabaId, name, language) combination
// Essential for Coexistence where each WA Business App phone gets its own WABA inside one Tenant.
MetaTemplateSchema.index({ tenantId: 1, wabaId: 1, name: 1, language: 1 }, { unique: true });
MetaTemplateSchema.index({ tenantId: 1, status: 1, category: 1 });
MetaTemplateSchema.index({ tenantId: 1, workflowKey: 1 });
MetaTemplateSchema.index({ wabaId: 1, name: 1, language: 1 });
MetaTemplateSchema.plugin(tenantQueryPlugin);

export default mongoose.model<IMetaTemplate>('MetaTemplate', MetaTemplateSchema);
