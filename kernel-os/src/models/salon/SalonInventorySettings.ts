import mongoose, { Schema, Document } from 'mongoose';

export interface ISalonInventorySettings extends Document {
  tenantId: string;
  branchId?: string;
  retailLabel: string;
  backbarLabel: string;
  customCategories: string[];
  createdAt: Date;
  updatedAt: Date;
}

const SalonInventorySettingsSchema = new Schema<ISalonInventorySettings>(
  {
    tenantId: { type: String, required: true, index: true },
    branchId: { type: String, trim: true, default: 'main', index: true },
    retailLabel: { type: String, trim: true, default: 'Retail' },
    backbarLabel: { type: String, trim: true, default: 'Backbar' },
    customCategories: {
      type: [String],
      default: [
        'Hair Care',
        'Color & Developer',
        'Skin & Facial',
        'Wax & Depilatory',
        'Nails & Lashes',
        'Sanitization & Tools',
        'Men\'s Grooming'
      ]
    }
  },
  {
    timestamps: true
  }
);

SalonInventorySettingsSchema.index({ tenantId: 1, branchId: 1 }, { unique: true });

export const SalonInventorySettings =
  mongoose.models.SalonInventorySettings ||
  mongoose.model<ISalonInventorySettings>('SalonInventorySettings', SalonInventorySettingsSchema);

export default SalonInventorySettings;
