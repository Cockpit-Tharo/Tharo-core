import mongoose, { Schema, Document } from 'mongoose';

export type CustomAttributeType = 'text' | 'number' | 'date' | 'boolean' | 'select';

export interface ICustomAttributeSchema extends Document {
  tenantId: mongoose.Types.ObjectId;
  key: string;
  label: string;
  type: CustomAttributeType;
  options: string[];
  required: boolean;
  indexed: boolean;
  defaultValue?: string;
  createdAt: Date;
  updatedAt: Date;
}

const CustomAttributeSchemaModel = new Schema<ICustomAttributeSchema>(
  {
    tenantId: { type: Schema.Types.ObjectId, ref: 'Tenant', required: true, index: true },
    key: { type: String, required: true, trim: true },
    label: { type: String, required: true, trim: true },
    type: {
      type: String,
      enum: ['text', 'number', 'date', 'boolean', 'select'],
      default: 'text',
    },
    options: { type: [String], default: [] },
    required: { type: Boolean, default: false },
    indexed: { type: Boolean, default: false },
    defaultValue: { type: String },
  },
  { timestamps: true }
);

CustomAttributeSchemaModel.index({ tenantId: 1, key: 1 }, { unique: true });

export default mongoose.model<ICustomAttributeSchema>('CustomAttributeSchema', CustomAttributeSchemaModel);
