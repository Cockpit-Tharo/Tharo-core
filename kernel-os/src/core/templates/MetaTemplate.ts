import mongoose, { Schema, Document } from 'mongoose';

export type TemplateStatus = 'APPROVED' | 'PENDING' | 'REJECTED' | 'PAUSED' | 'DISABLED';
export type TemplateCategory = 'MARKETING' | 'UTILITY' | 'AUTHENTICATION';

export interface ITemplateComponent {
  type: 'HEADER' | 'BODY' | 'FOOTER' | 'BUTTONS';
  format?: 'TEXT' | 'IMAGE' | 'VIDEO' | 'DOCUMENT' | 'LOCATION';
  text?: string;
  example?: { header_handle?: string[]; body_text?: string[][] };
  buttons?: { type: string; text: string; url?: string; phone_number?: string }[];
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
  
  // Sync tracking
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
  
  syncedAt: { type: Date, default: Date.now },
  rejectionReason: { type: String }
}, { timestamps: true });

// Unique: one record per (tenant, name, language) combination
MetaTemplateSchema.index({ tenantId: 1, name: 1, language: 1 }, { unique: true });
MetaTemplateSchema.index({ tenantId: 1, status: 1, category: 1 });

export default mongoose.model<IMetaTemplate>('MetaTemplate', MetaTemplateSchema);
