import mongoose, { Schema, Document } from 'mongoose';

export interface ISalonAttendance extends Document {
  tenantId: string;
  branchId?: string;
  staffId: string;
  staffName: string;
  staffRole?: string;
  date: string; // YYYY-MM-DD
  checkInTime?: Date;
  checkOutTime?: Date;
  status: 'Present' | 'Absent' | 'Late' | 'Half_Day' | 'On_Leave';
  notes?: string;
  workingHours?: number;
  createdAt: Date;
  updatedAt: Date;
}

const SalonAttendanceSchema = new Schema<ISalonAttendance>(
  {
    tenantId: { type: String, required: true, index: true },
    branchId: { type: String, trim: true, default: 'main', index: true },
    staffId: { type: String, required: true, index: true },
    staffName: { type: String, required: true, trim: true },
    staffRole: { type: String, trim: true },
    date: { type: String, required: true, index: true },
    checkInTime: { type: Date },
    checkOutTime: { type: Date },
    status: {
      type: String,
      enum: ['Present', 'Absent', 'Late', 'Half_Day', 'On_Leave'],
      default: 'Present',
      index: true
    },
    notes: { type: String, trim: true },
    workingHours: { type: Number, default: 0 }
  },
  {
    timestamps: true
  }
);

SalonAttendanceSchema.index({ tenantId: 1, date: 1, staffId: 1 }, { unique: true });

const SalonAttendance =
  mongoose.models.SalonAttendance ||
  mongoose.model<ISalonAttendance>('SalonAttendance', SalonAttendanceSchema);

export default SalonAttendance;
