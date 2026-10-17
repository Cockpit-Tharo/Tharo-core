import mongoose, { Schema, Document } from 'mongoose';

export interface ISnippet extends Document {
  tenantId: mongoose.Types.ObjectId;
  code: string;       // Shortcode without slash, e.g. "hours", "pricing", "location", "bank"
  title: string;      // e.g. "Operating Hours"
  content: string;    // The actual text inserted into the composer
  category: string;   // e.g. "General", "Billing", "Appointments"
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
  createdBy: { type: Schema.Types.ObjectId, ref: 'User' }
}, { timestamps: true });

// Ensure unique shortcode per tenant
SnippetSchema.index({ tenantId: 1, code: 1 }, { unique: true });

export default mongoose.model<ISnippet>('Snippet', SnippetSchema);
