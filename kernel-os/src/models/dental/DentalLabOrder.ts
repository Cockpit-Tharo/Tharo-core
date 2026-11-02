import mongoose, { Schema, Document } from 'mongoose';

export type DentalLabOrderStatus = 
  | 'sent_to_lab' 
  | 'in_fabrication' 
  | 'received_at_clinic' 
  | 'cemented_fitted';

export interface IDentalLabOrder extends Document {
  tenantId: string;
  branchId: string;
  customerId: string;
  patientName: string;
  patientPhone: string;
  toothNumbers: number[];
  itemType: string; // 'Zirconia Crown', 'PFM Crown', 'Implant Abutment', 'Clear Aligner Set', 'Complete Denture'
  shade: string; // 'A1', 'A2', 'A3', 'A3.5', 'B1', 'B2', 'Bleach'
  labName: string; // 'DentCare Dental Lab', 'Laxmi Dental', 'Illusion Aligners'
  cost: number;
  sentDate: Date;
  expectedDate: Date;
  status: DentalLabOrderStatus;
  receivedAt?: Date;
  notes?: string;
  createdAt: Date;
  updatedAt: Date;
}

const DentalLabOrderSchema = new Schema<IDentalLabOrder>(
  {
    tenantId: { type: String, required: true, index: true },
    branchId: { type: String, required: true, default: 'branch_default', index: true },
    customerId: { type: String, required: true, index: true },
    patientName: { type: String, required: true, trim: true },
    patientPhone: { type: String, required: true, trim: true },
    toothNumbers: [{ type: Number, required: true }],
    itemType: { type: String, required: true, trim: true },
    shade: { type: String, required: true, trim: true },
    labName: { type: String, required: true, trim: true },
    cost: { type: Number, required: true, min: 0 },
    sentDate: { type: Date, required: true, default: Date.now },
    expectedDate: { type: Date, required: true },
    status: {
      type: String,
      enum: ['sent_to_lab', 'in_fabrication', 'received_at_clinic', 'cemented_fitted'],
      default: 'sent_to_lab',
      index: true
    },
    receivedAt: { type: Date },
    notes: { type: String }
  },
  {
    timestamps: true
  }
);

DentalLabOrderSchema.index({ tenantId: 1, branchId: 1, status: 1 });

export default mongoose.models.DentalLabOrder ||
  mongoose.model<IDentalLabOrder>('DentalLabOrder', DentalLabOrderSchema);

