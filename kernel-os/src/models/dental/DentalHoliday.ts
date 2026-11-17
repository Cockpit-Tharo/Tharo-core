import mongoose, { Schema, Document } from 'mongoose';

export type DentalHolidayType = 'clinic_holiday' | 'doctor_leave' | 'emergency_closure';

export interface IDentalHoliday extends Document {
  tenantId: string;
  branchId: string;
  date: string; // YYYY-MM-DD
  name: string;
  type: DentalHolidayType;
  doctorId?: string;
  doctorName?: string;
  isRecurringAnnual: boolean;
  notes?: string;
  createdAt: Date;
  updatedAt: Date;
}

const DentalHolidaySchema = new Schema<IDentalHoliday>(
  {
    tenantId: { type: String, required: true, index: true },
    branchId: { type: String, required: true, default: 'all', index: true },
    date: { type: String, required: true, trim: true, index: true },
    name: { type: String, required: true, trim: true },
    type: {
      type: String,
      enum: ['clinic_holiday', 'doctor_leave', 'emergency_closure'],
      default: 'clinic_holiday'
    },
    doctorId: { type: String, trim: true },
    doctorName: { type: String, trim: true },
    isRecurringAnnual: { type: Boolean, default: false },
    notes: { type: String, trim: true }
  },
  { timestamps: true }
);

DentalHolidaySchema.index({ tenantId: 1, branchId: 1, date: 1 });

export default mongoose.models.DentalHoliday ||
  mongoose.model<IDentalHoliday>('DentalHoliday', DentalHolidaySchema);
