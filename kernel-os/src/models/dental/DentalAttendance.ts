import mongoose, { Schema, Document } from 'mongoose';

export type DentalAttendanceStatus = 
  | 'present' 
  | 'late' 
  | 'half_day' 
  | 'absent' 
  | 'on_leave';

export interface IDentalAttendance extends Document {
  tenantId: string;
  branchId: string;
  staffId: string;
  staffName: string;
  role: string;
  date: string; // YYYY-MM-DD
  checkInTime?: string; // HH:mm
  checkOutTime?: string; // HH:mm
  totalHours: number;
  status: DentalAttendanceStatus;
  notes?: string;
  createdAt: Date;
  updatedAt: Date;
}

const DentalAttendanceSchema = new Schema<IDentalAttendance>(
  {
    tenantId: { type: String, required: true, index: true },
    branchId: { type: String, required: true, default: 'branch_calicut', index: true },
    staffId: { type: String, required: true, index: true },
    staffName: { type: String, required: true, trim: true },
    role: { type: String, required: true, trim: true },
    date: { type: String, required: true, index: true },
    checkInTime: { type: String },
    checkOutTime: { type: String },
    totalHours: { type: Number, default: 0 },
    status: {
      type: String,
      enum: ['present', 'late', 'half_day', 'absent', 'on_leave'],
      default: 'present',
      index: true
    },
    notes: { type: String }
  },
  {
    timestamps: true
  }
);

DentalAttendanceSchema.index({ tenantId: 1, staffId: 1, date: 1 }, { unique: true });

export default mongoose.models.DentalAttendance ||
  mongoose.model<IDentalAttendance>('DentalAttendance', DentalAttendanceSchema);

