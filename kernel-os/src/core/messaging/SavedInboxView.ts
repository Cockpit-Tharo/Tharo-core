import mongoose, { Schema, Document } from 'mongoose';
import { tenantQueryPlugin } from '../auth/tenantQueryPlugin';

export interface ISavedInboxView extends Document {
  tenantId: mongoose.Types.ObjectId;
  name: string;
  filters: Record<string, any>;
  isShared: boolean;
  createdBy: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const SavedInboxViewSchema = new Schema<ISavedInboxView>(
  {
    tenantId: { type: Schema.Types.ObjectId, ref: 'Tenant', required: true, index: true },
    name: { type: String, required: true, trim: true, maxlength: 100 },
    filters: { type: Schema.Types.Mixed, default: {} },
    isShared: { type: Boolean, default: false, index: true },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  },
  { timestamps: true }
);

SavedInboxViewSchema.index({ tenantId: 1, isShared: 1, createdBy: 1 });
SavedInboxViewSchema.plugin(tenantQueryPlugin);

const SavedInboxView =
  mongoose.models.SavedInboxView ||
  mongoose.model<ISavedInboxView>('SavedInboxView', SavedInboxViewSchema);

export default SavedInboxView;
