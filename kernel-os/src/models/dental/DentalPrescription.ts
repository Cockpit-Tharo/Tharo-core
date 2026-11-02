import mongoose, { Schema, Document } from 'mongoose';

export interface IDentalPrescriptionItem {
  medicineName: string;
  genericComposition?: string;
  dosage: string; // e.g. "1-0-1 (After Meals)"
  duration: string; // e.g. "5 Days"
  instructions?: string; // e.g. "Take with full glass of water, do not skip dose"
}

export interface IDentalPrescription extends Document {
  tenantId: string;
  branchId: string;
  customerId: string;
  patientName: string;
  patientPhone: string;
  patientAge?: number;
  patientGender?: 'male' | 'female' | 'other';
  doctorId: string;
  doctorName: string;
  doctorRegNo: string;
  diagnosis: string;
  clinicalFindings?: string;
  items: IDentalPrescriptionItem[];
  allergiesNoted: string[];
  date: Date;
  createdAt: Date;
  updatedAt: Date;
}

const DentalPrescriptionSchema = new Schema<IDentalPrescription>(
  {
    tenantId: { type: String, required: true, index: true },
    branchId: { type: String, required: true, default: 'branch_default', index: true },
    customerId: { type: String, required: true, index: true },
    patientName: { type: String, required: true, trim: true },
    patientPhone: { type: String, required: true, trim: true },
    patientAge: { type: Number },
    patientGender: { type: String, enum: ['male', 'female', 'other'] },
    doctorId: { type: String, required: true, index: true },
    doctorName: { type: String, required: true, trim: true },
    doctorRegNo: { type: String, required: true, trim: true },
    diagnosis: { type: String, required: true, trim: true },
    clinicalFindings: { type: String, trim: true },
    items: [
      {
        medicineName: { type: String, required: true, trim: true },
        genericComposition: { type: String, trim: true },
        dosage: { type: String, required: true, trim: true },
        duration: { type: String, required: true, trim: true },
        instructions: { type: String, trim: true }
      }
    ],
    allergiesNoted: [{ type: String }],
    date: { type: Date, required: true, default: Date.now, index: true }
  },
  {
    timestamps: true
  }
);

DentalPrescriptionSchema.index({ tenantId: 1, customerId: 1, date: -1 });

export default mongoose.models.DentalPrescription ||
  mongoose.model<IDentalPrescription>('DentalPrescription', DentalPrescriptionSchema);

