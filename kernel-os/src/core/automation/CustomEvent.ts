import mongoose, { Schema, Document } from 'mongoose';
import { tenantQueryPlugin } from '../auth/tenantQueryPlugin';

export interface ICustomEvent extends Document {
  tenantId: mongoose.Types.ObjectId;
  name: string;
  key: string;
  description?: string;
  propertiesSchema?: Record<string, any> | any[];
  triggerCount: number;
  lastFiredAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const CustomEventSchema = new Schema<ICustomEvent>(
  {
    tenantId: { type: Schema.Types.ObjectId, ref: 'Tenant', required: true, index: true },
    name: { type: String, required: true, trim: true, maxlength: 140 },
    key: { type: String, required: true, trim: true, lowercase: true, maxlength: 120 },
    description: { type: String, trim: true, default: '', maxlength: 500 },
    propertiesSchema: { type: Schema.Types.Mixed, default: {} },
    triggerCount: { type: Number, default: 0 },
    lastFiredAt: { type: Date },
  },
  { timestamps: true }
);

CustomEventSchema.index({ tenantId: 1, key: 1 }, { unique: true });
CustomEventSchema.index({ tenantId: 1, createdAt: -1 });
CustomEventSchema.plugin(tenantQueryPlugin);

export default (mongoose.models.CustomEvent as mongoose.Model<ICustomEvent>) ||
  mongoose.model<ICustomEvent>('CustomEvent', CustomEventSchema);
