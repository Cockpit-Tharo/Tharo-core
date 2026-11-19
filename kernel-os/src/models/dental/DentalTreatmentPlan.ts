import mongoose, { Schema, Document } from 'mongoose';

export type TreatmentPhaseStatus = 'proposed' | 'approved' | 'in_progress' | 'completed';

export interface IDentalTreatmentPlanItem {
  _id?: mongoose.Types.ObjectId;
  toothNumber?: number;
  surfaces?: string[];
  serviceId?: string;
  procedureCode?: string;
  description: string;
  unitPrice: number;
  discount: number;
  phaseStatus: TreatmentPhaseStatus;
  invoiceId?: string;
}

export interface IDentalTreatmentPlan extends Document {
  tenantId: string;
  branchId: string;
  customerId: string;
  patientName: string;
  patientPhone: string;
  doctorId: string;
  doctorName: string;
  items: IDentalTreatmentPlanItem[];
  status: TreatmentPhaseStatus;
  totalEstimate: number;
  notes?: string;
  createdAt: Date;
  updatedAt: Date;
}

const DentalTreatmentPlanItemSchema = new Schema<IDentalTreatmentPlanItem>({
  toothNumber: { type: Number },
  surfaces: [{ type: String, trim: true }],
  serviceId: { type: String, trim: true },
  procedureCode: { type: String, trim: true },
  description: { type: String, required: true, trim: true },
  unitPrice: { type: Number, required: true, min: 0, default: 0 },
  discount: { type: Number, min: 0, default: 0 },
  phaseStatus: {
    type: String,
    enum: ['proposed', 'approved', 'in_progress', 'completed'],
    default: 'proposed'
  },
  invoiceId: { type: String, trim: true }
});

const DentalTreatmentPlanSchema = new Schema<IDentalTreatmentPlan>(
  {
    tenantId: { type: String, required: true, index: true },
    branchId: { type: String, required: true, default: 'branch_calicut', index: true },
    customerId: { type: String, required: true, index: true },
    patientName: { type: String, required: true, trim: true },
    patientPhone: { type: String, required: true, trim: true },
    doctorId: { type: String, default: 'doc_manoj', index: true },
    doctorName: { type: String, default: 'Dr. Manoj', trim: true },
    items: { type: [DentalTreatmentPlanItemSchema], default: [] },
    status: {
      type: String,
      enum: ['proposed', 'approved', 'in_progress', 'completed'],
      default: 'proposed',
      index: true
    },
    totalEstimate: { type: Number, required: true, min: 0, default: 0 },
    notes: { type: String, trim: true }
  },
  { timestamps: true }
);

DentalTreatmentPlanSchema.index({ tenantId: 1, customerId: 1, createdAt: -1 });
DentalTreatmentPlanSchema.index({ tenantId: 1, branchId: 1, status: 1 });

export const DentalTreatmentPlan =
  (mongoose.models.DentalTreatmentPlan as mongoose.Model<IDentalTreatmentPlan>) ||
  mongoose.model<IDentalTreatmentPlan>('DentalTreatmentPlan', DentalTreatmentPlanSchema);

export default DentalTreatmentPlan;
