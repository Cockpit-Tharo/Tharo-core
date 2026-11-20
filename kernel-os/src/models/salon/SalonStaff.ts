import mongoose, { Schema, Document } from 'mongoose';

export interface ISalonStaff extends Document {
  tenantId: string;
  branchId?: string;
  name: string;
  phone: string;
  email?: string;
  role: string;
  chairNumber: string;
  specialties: string[];
  commissionRate: number;
  salaryBase: number;
  status: 'available' | 'in_chair' | 'break' | 'off_duty';
  isActive: boolean;
  rating?: number;
  avatarColor?: string;
  hireDate?: Date;
  shiftHours?: {
    start: string;
    end: string;
  };
  createdAt: Date;
  updatedAt: Date;
}

const SalonStaffSchema = new Schema<ISalonStaff>(
  {
    tenantId: { type: String, required: true, index: true },
    branchId: { type: String, trim: true, default: 'main', index: true },
    name: { type: String, required: true, trim: true },
    phone: { type: String, required: true, trim: true },
    email: { type: String, trim: true, lowercase: true },
    role: { type: String, required: true, trim: true, default: 'Stylist' },
    chairNumber: { type: String, required: true, trim: true, default: 'Station 1' },
    specialties: [{ type: String, trim: true }],
    commissionRate: { type: Number, required: true, default: 15, min: 0, max: 100 },
    salaryBase: { type: Number, default: 22000 },
    status: {
      type: String,
      enum: ['available', 'in_chair', 'break', 'off_duty'],
      default: 'available',
      index: true
    },
    isActive: { type: Boolean, default: true, index: true },
    rating: { type: Number, default: 4.8 },
    avatarColor: { type: String, default: 'teal' },
    hireDate: { type: Date, default: Date.now },
    shiftHours: {
      start: { type: String, default: '09:30' },
      end: { type: String, default: '19:30' }
    }
  },
  {
    timestamps: true
  }
);

SalonStaffSchema.index({ tenantId: 1, role: 1, isActive: 1 });
SalonStaffSchema.index({ tenantId: 1, phone: 1 });

const SalonStaff =
  mongoose.models.SalonStaff ||
  mongoose.model<ISalonStaff>('SalonStaff', SalonStaffSchema);

export default SalonStaff;
