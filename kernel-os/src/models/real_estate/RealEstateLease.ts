import mongoose, { Schema, Document } from 'mongoose';

export interface IRealEstateLease extends Document {
  tenantId: string;
  leaseNumber: string;
  propertyTitle: string;
  tenantName: string;
  tenantPhone: string;
  tenantEmail?: string;
  ownerName: string;
  monthlyRent: number;
  securityDeposit: number;
  leaseStartDate: Date;
  leaseEndDate: Date;
  currency: 'AED' | 'INR';
  status: 'Active' | 'Expiring Soon' | 'Expired' | 'Terminated';
  ejariOrRegistrationNumber?: string;
  registrationRef?: string;
  managedAssetId?: string;
  lockInMonths?: number;
  monthlyRentPaymentStatus?: 'Paid' | 'Pending' | 'Overdue';
  lastRentPaidAt?: Date;
  rentPaymentFrequency: 'Monthly' | 'Quarterly' | 'Yearly';
  arrearsAmount: number;
  nextRentDueDate: Date;
  workOrdersCount: number;

  // ── Indian Leave & License 11-Month Engine ──
  agreementType?: 'Leave & License (11 Months)' | 'Standard Commercial Lease' | 'Residential Long Term';
  annualEscalationPercentage?: number;
  escalatedNewRent?: number;
  renewalStatus?: 'Not Due' | 'Renewal Reminder Sent' | 'Renewed' | 'Vacating';
  policeVerificationStatus?: 'Pending' | 'Completed' | 'Exempt';
  brokerRenewalCommission?: number;
  stampDutyRegistrationPaid?: boolean;
  renewalReminderSentAt?: Date;

  createdAt: Date;
  updatedAt: Date;
}

const RealEstateLeaseSchema = new Schema<IRealEstateLease>(
  {
    tenantId: { type: String, required: true, index: true },
    leaseNumber: { type: String, required: true, trim: true, index: true },
    propertyTitle: { type: String, required: true },
    tenantName: { type: String, required: true },
    tenantPhone: { type: String, required: true },
    tenantEmail: { type: String },
    ownerName: { type: String, required: true },
    monthlyRent: { type: Number, required: true },
    securityDeposit: { type: Number, required: true },
    leaseStartDate: { type: Date, required: true },
    leaseEndDate: { type: Date, required: true },
    currency: { type: String, enum: ['AED', 'INR'], default: 'INR' },
    status: {
      type: String,
      enum: ['Active', 'Expiring Soon', 'Expired', 'Terminated'],
      default: 'Active'
    },
    ejariOrRegistrationNumber: { type: String },
    registrationRef: { type: String, trim: true },
    managedAssetId: { type: String, trim: true, index: true },
    lockInMonths: { type: Number, default: 6, min: 0 },
    monthlyRentPaymentStatus: {
      type: String,
      enum: ['Paid', 'Pending', 'Overdue'],
      default: 'Paid'
    },
    lastRentPaidAt: { type: Date },
    rentPaymentFrequency: {
      type: String,
      enum: ['Monthly', 'Quarterly', 'Yearly'],
      default: 'Monthly'
    },
    arrearsAmount: { type: Number, default: 0 },
    nextRentDueDate: { type: Date, required: true },
    workOrdersCount: { type: Number, default: 0 },

    // Indian Leave & License Fields
    agreementType: {
      type: String,
      enum: ['Leave & License (11 Months)', 'Standard Commercial Lease', 'Residential Long Term'],
      default: 'Leave & License (11 Months)'
    },
    annualEscalationPercentage: { type: Number, default: 5 },
    escalatedNewRent: { type: Number, default: 0 },
    renewalStatus: {
      type: String,
      enum: ['Not Due', 'Renewal Reminder Sent', 'Renewed', 'Vacating'],
      default: 'Not Due'
    },
    policeVerificationStatus: {
      type: String,
      enum: ['Pending', 'Completed', 'Exempt'],
      default: 'Pending'
    },
    brokerRenewalCommission: { type: Number, default: 0 },
    stampDutyRegistrationPaid: { type: Boolean, default: false },
    renewalReminderSentAt: { type: Date }
  },
  { timestamps: true }
);

export default mongoose.models.RealEstateLease ||
  mongoose.model<IRealEstateLease>('RealEstateLease', RealEstateLeaseSchema);
