import mongoose, { Schema, Document } from 'mongoose';
import { tenantQueryPlugin } from '../auth/tenantQueryPlugin';

export interface ISnippet extends Document {
  tenantId: mongoose.Types.ObjectId;
  code: string;       // Shortcode without slash, e.g. "hours", "pricing", "location", "bank"
  title: string;      // e.g. "Operating Hours"
  content: string;    // The actual text inserted into the composer
  category: string;   // e.g. "General", "Billing", "Appointments"
  scope?: 'everyone' | 'me' | 'agent';
  targetAgentId?: mongoose.Types.ObjectId;
  mediaUrl?: string;
  mediaType?: 'image' | 'video' | 'document' | 'audio';
  createdBy?: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const SnippetSchema = new Schema<ISnippet>({
  tenantId: { type: Schema.Types.ObjectId, ref: 'Tenant', required: true, index: true },
  code: { type: String, required: true, trim: true, lowercase: true },
  title: { type: String, required: true, trim: true },
  content: { type: String, required: true },
  category: { type: String, default: 'General', trim: true },
  scope: { type: String, enum: ['everyone', 'me', 'agent'], default: 'everyone' },
  targetAgentId: { type: Schema.Types.ObjectId, ref: 'User' },
  mediaUrl: { type: String, trim: true },
  mediaType: { type: String, enum: ['image', 'video', 'document', 'audio'] },
  createdBy: { type: Schema.Types.ObjectId, ref: 'User' }
}, { timestamps: true });

// Ensure unique shortcode per tenant/scope/creator
SnippetSchema.index({ tenantId: 1, code: 1, scope: 1, createdBy: 1 }, { unique: true });
SnippetSchema.index({ tenantId: 1, code: 1 });
SnippetSchema.plugin(tenantQueryPlugin);

export default mongoose.model<ISnippet>('Snippet', SnippetSchema);
