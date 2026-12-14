import mongoose, { Schema, Document } from 'mongoose';
import { tenantQueryPlugin } from '../../core/auth/tenantQueryPlugin';

export type SalonAttendanceStatus =
  | 'Present'
  | 'Absent'
  | 'Late'
  | 'Half_Day'
  | 'On_Leave'
  | 'Weekly_Off';

export type SalonLeaveType = 'EL' | 'SL' | 'CL' | 'LOP' | '';

export interface ISalonAttendance extends Document {
  tenantId: string;
  branchId?: string;
  staffId: string;
  staffName: string;
  staffRole?: string;
  date: string; // YYYY-MM-DD
  checkInTime?: Date;
  checkOutTime?: Date;
  shiftStart?: string;
  shiftEnd?: string;
  breakMinutes?: number;
  scheduledHours?: number;
  status: SalonAttendanceStatus;
  leaveType?: SalonLeaveType;
  notes?: string;
  workingHours?: number;
  overtimeHours?: number;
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
    shiftStart: { type: String, trim: true },
    shiftEnd: { type: String, trim: true },
    breakMinutes: { type: Number, default: 60, min: 0 },
    scheduledHours: { type: Number, default: 9, min: 0 },
    status: {
      type: String,
      enum: ['Present', 'Absent', 'Late', 'Half_Day', 'On_Leave', 'Weekly_Off'],
      default: 'Present',
      index: true
    },
    leaveType: {
      type: String,
      enum: ['EL', 'SL', 'CL', 'LOP', ''],
      default: ''
    },
    notes: { type: String, trim: true },
    workingHours: { type: Number, default: 0 },
    overtimeHours: { type: Number, default: 0 }
  },
  {
    timestamps: true
  }
);

SalonAttendanceSchema.index({ tenantId: 1, date: 1, staffId: 1 }, { unique: true });
SalonAttendanceSchema.plugin(tenantQueryPlugin);

const SalonAttendance =
  mongoose.models.SalonAttendance ||
  mongoose.model<ISalonAttendance>('SalonAttendance', SalonAttendanceSchema);

export default SalonAttendance;
