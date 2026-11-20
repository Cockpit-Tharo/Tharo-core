import mongoose, { Schema, Document } from 'mongoose';

export type DentalConsentFormType = 
  | 'rct_consent' 
  | 'surgical_extraction' 
  | 'implant_consent' 
  | 'ortho_agreement' 
  | 'general_intake' 
  | 'post_op_care';

export interface IDentalConsentForm extends Document {
  tenantId: string;
  branchId?: string;
  patientId?: string;
  patientName: string;
  patientPhone: string;
  formType: DentalConsentFormType;
  title: string;
  doctorName: string;
  content: string;
  status: 'pending_signature' | 'signed' | 'declined';
  signedAt?: Date;
  signatureDataUrl?: string;
  dispatchedViaWhatsApp: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const DentalConsentFormSchema = new Schema<IDentalConsentForm>(
  {
    tenantId: { type: String, required: true, index: true },
    branchId: { type: String, trim: true, index: true },
    patientId: { type: String },
    patientName: { type: String, required: true, trim: true },
    patientPhone: { type: String, required: true, trim: true },
    formType: {
      type: String,
      enum: ['rct_consent', 'surgical_extraction', 'implant_consent', 'ortho_agreement', 'general_intake', 'post_op_care'],
      default: 'general_intake',
      index: true
    },
    title: { type: String, required: true },
    doctorName: { type: String, required: true },
    content: { type: String, required: true },
    status: {
      type: String,
      enum: ['pending_signature', 'signed', 'declined'],
      default: 'pending_signature',
      index: true
    },
    signedAt: { type: Date },
    signatureDataUrl: { type: String },
    dispatchedViaWhatsApp: { type: Boolean, default: false }
  },
  {
    timestamps: true
  }
);

DentalConsentFormSchema.index({ tenantId: 1, status: 1, createdAt: -1 });

export default mongoose.models.DentalConsentForm ||
  mongoose.model<IDentalConsentForm>('DentalConsentForm', DentalConsentFormSchema);

