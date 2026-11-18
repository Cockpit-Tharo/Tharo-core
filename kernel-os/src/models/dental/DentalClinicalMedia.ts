import mongoose, { Schema, Document } from 'mongoose';

export type DentalClinicalMediaCategory = 'iopa' | 'opg' | 'cbct' | 'intraoral' | 'document';
export type DentalClinicalMediaSource = 'upload' | 'whatsapp';

export interface IDentalClinicalMedia extends Document {
  tenantId: string;
  branchId: string;
  customerId: string;
  patientName: string;
  toothNumbers: number[];
  category: DentalClinicalMediaCategory;
  url: string;
  mimeType: string;
  caption?: string;
  source: DentalClinicalMediaSource;
  capturedAt: Date;
  createdAt: Date;
  updatedAt: Date;
}

const DentalClinicalMediaSchema = new Schema<IDentalClinicalMedia>(
  {
    tenantId: { type: String, required: true, index: true },
    branchId: { type: String, required: true, default: 'branch_calicut', index: true },
    customerId: { type: String, required: true, index: true },
    patientName: { type: String, required: true, trim: true },
    toothNumbers: [{ type: Number }],
    category: {
      type: String,
      enum: ['iopa', 'opg', 'cbct', 'intraoral', 'document'],
      default: 'iopa',
      index: true
    },
    url: { type: String, required: true, trim: true },
    mimeType: { type: String, default: 'image/jpeg', trim: true },
    caption: { type: String, trim: true },
    source: {
      type: String,
      enum: ['upload', 'whatsapp'],
      default: 'upload'
    },
    capturedAt: { type: Date, default: Date.now, index: true }
  },
  { timestamps: true }
);

DentalClinicalMediaSchema.index({ tenantId: 1, customerId: 1, capturedAt: -1 });
DentalClinicalMediaSchema.index({ tenantId: 1, branchId: 1, category: 1 });

export const DentalClinicalMedia =
  (mongoose.models.DentalClinicalMedia as mongoose.Model<IDentalClinicalMedia>) ||
  mongoose.model<IDentalClinicalMedia>('DentalClinicalMedia', DentalClinicalMediaSchema);

export default DentalClinicalMedia;
