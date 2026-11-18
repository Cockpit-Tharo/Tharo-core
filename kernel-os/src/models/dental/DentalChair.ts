import mongoose, { Schema, Document } from 'mongoose';

export type DentalChairType = 'general' | 'surgical' | 'hygiene' | 'pediatric' | 'ortho';
export type DentalChairStatus = 'active' | 'maintenance' | 'inactive';

export interface IDentalChair extends Document {
  tenantId: string;
  branchId: string;
  chairId: string;
  name: string;
  operatoryNumber: number;
  chairType: DentalChairType;
  status: DentalChairStatus;
  assignedDoctorId?: string;
  assignedDoctorName?: string;
  notes?: string;
  createdAt: Date;
  updatedAt: Date;
}

const DentalChairSchema = new Schema<IDentalChair>(
  {
    tenantId: { type: String, required: true, index: true },
    branchId: { type: String, required: true, index: true },
    chairId: { type: String, required: true, trim: true },
    name: { type: String, required: true, trim: true },
    operatoryNumber: { type: Number, required: true, default: 1 },
    chairType: {
      type: String,
      enum: ['general', 'surgical', 'hygiene', 'pediatric', 'ortho'],
      default: 'general'
    },
    status: {
      type: String,
      enum: ['active', 'maintenance', 'inactive'],
      default: 'active'
    },
    assignedDoctorId: { type: String, trim: true },
    assignedDoctorName: { type: String, trim: true },
    notes: { type: String, trim: true }
  },
  { timestamps: true }
);

DentalChairSchema.index({ tenantId: 1, branchId: 1, chairId: 1 }, { unique: true });
DentalChairSchema.index({ tenantId: 1, branchId: 1, status: 1 });

export default mongoose.models.DentalChair ||
  mongoose.model<IDentalChair>('DentalChair', DentalChairSchema);
