import mongoose, { Schema, Document } from 'mongoose';

export interface IDentalSterilizationCycle extends Document {
  tenantId: string;
  branchId: string;
  cycleNumber: string;
  autoclaveUnit: string;
  cassetteIds: string[];
  temperatureCelsius: number;
  pressurePsi: number;
  durationMinutes: number;
  chemicalIndicatorResult: 'pass' | 'fail';
  sporeTestResult: 'pass' | 'fail' | 'pending';
  operatorStaffId?: string;
  operatorName: string;
  signedOffAt: Date;
  notes?: string;
  createdAt: Date;
  updatedAt: Date;
}

const DentalSterilizationCycleSchema = new Schema<IDentalSterilizationCycle>(
  {
    tenantId: { type: String, required: true, index: true },
    branchId: { type: String, required: true, default: 'branch_calicut', index: true },
    cycleNumber: { type: String, required: true, trim: true },
    autoclaveUnit: { type: String, required: true, trim: true },
    cassetteIds: [{ type: String, trim: true }],
    temperatureCelsius: { type: Number, required: true, default: 134 },
    pressurePsi: { type: Number, required: true, default: 30 },
    durationMinutes: { type: Number, required: true, default: 18 },
    chemicalIndicatorResult: {
      type: String,
      enum: ['pass', 'fail'],
      default: 'pass',
      required: true
    },
    sporeTestResult: {
      type: String,
      enum: ['pass', 'fail', 'pending'],
      default: 'pending'
    },
    operatorStaffId: { type: String, trim: true },
    operatorName: { type: String, required: true, trim: true },
    signedOffAt: { type: Date, default: Date.now, index: true },
    notes: { type: String, trim: true }
  },
  { timestamps: true }
);

DentalSterilizationCycleSchema.index({ tenantId: 1, branchId: 1, signedOffAt: -1 });

export const DentalSterilizationCycle =
  (mongoose.models.DentalSterilizationCycle as mongoose.Model<IDentalSterilizationCycle>) ||
  mongoose.model<IDentalSterilizationCycle>('DentalSterilizationCycle', DentalSterilizationCycleSchema);

export default DentalSterilizationCycle;
