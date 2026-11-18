import mongoose, { Schema, Document } from 'mongoose';

export type DentalInsuranceClaimStatus =
  | 'submitted'
  | 'pre_authorized'
  | 'approved'
  | 'settled'
  | 'rejected';

export interface IDentalInsuranceClaimRecord extends Document {
  tenantId: string;
  branchId: string;
  invoiceId?: string;
  invoiceNumber?: string;
  customerId?: string;
  patientName: string;
  patientPhone: string;
  tpaName: string;
  policyNumber: string;
  preAuthCode?: string;
  claimAmount: number;
  approvedAmount?: number;
  settledAmount?: number;
  patientCoPay: number;
  rejectionReason?: string;
  status: DentalInsuranceClaimStatus;
  claimReferenceNumber?: string;
  settledAt?: Date;
  notes?: string;
  createdAt: Date;
  updatedAt: Date;
}

const DentalInsuranceClaimSchema = new Schema<IDentalInsuranceClaimRecord>(
  {
    tenantId: { type: String, required: true, index: true },
    branchId: { type: String, default: 'branch_calicut', index: true },
    invoiceId: { type: String, index: true, trim: true },
    invoiceNumber: { type: String, trim: true },
    customerId: { type: String, index: true, trim: true },
    patientName: { type: String, required: true, trim: true },
    patientPhone: { type: String, required: true, trim: true },
    tpaName: { type: String, required: true, trim: true },
    policyNumber: { type: String, required: true, trim: true },
    preAuthCode: { type: String, trim: true },
    claimAmount: { type: Number, required: true, min: 0 },
    approvedAmount: { type: Number, min: 0 },
    settledAmount: { type: Number, min: 0 },
    patientCoPay: { type: Number, default: 0, min: 0 },
    rejectionReason: { type: String, trim: true },
    status: {
      type: String,
      enum: ['submitted', 'pre_authorized', 'approved', 'settled', 'rejected'],
      default: 'submitted',
      index: true
    },
    claimReferenceNumber: { type: String, trim: true },
    settledAt: { type: Date },
    notes: { type: String, trim: true }
  },
  { timestamps: true }
);

DentalInsuranceClaimSchema.index({ tenantId: 1, status: 1, createdAt: -1 });
DentalInsuranceClaimSchema.index({ tenantId: 1, invoiceId: 1 });

export const DentalInsuranceClaim =
  (mongoose.models.DentalInsuranceClaim as mongoose.Model<IDentalInsuranceClaimRecord>) ||
  mongoose.model<IDentalInsuranceClaimRecord>('DentalInsuranceClaim', DentalInsuranceClaimSchema);

export default DentalInsuranceClaim;
