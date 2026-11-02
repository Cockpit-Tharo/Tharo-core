import mongoose, { Schema, Document } from 'mongoose';

export type DentalBranchType = 'Flagship' | 'Satellite' | 'Specialist' | 'Express';

export interface IDentalBranch extends Document {
  tenantId: string;
  branchId: string;
  name: string;
  code?: string;
  type?: DentalBranchType;
  address: string;
  addressLine2?: string;
  city?: string;
  state?: string;
  pincode?: string;
  country?: string;
  phone?: string;
  alternatePhone?: string;
  email?: string;
  branchManager?: string;
  assignedDoctors?: string[];
  assignedEmployees?: string[];
  chairsCount: number;
  workingHours?: string;
  weeklyHolidays?: string;
  emergencyContact?: string;
  logo?: string;
  icon?: string;
  emoji?: string;
  isPrimary: boolean;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const DentalBranchSchema = new Schema<IDentalBranch>(
  {
    tenantId: { type: String, required: true, index: true },
    branchId: { type: String, required: true, index: true },
    name: { type: String, required: true, trim: true },
    code: { type: String, trim: true },
    type: { type: String, enum: ['Flagship', 'Satellite', 'Specialist', 'Express'], default: 'Satellite' },
    address: { type: String, required: true, trim: true },
    addressLine2: { type: String, trim: true },
    city: { type: String, trim: true },
    state: { type: String, trim: true },
    pincode: { type: String, trim: true },
    country: { type: String, default: 'India', trim: true },
    phone: { type: String, trim: true },
    alternatePhone: { type: String, trim: true },
    email: { type: String, trim: true },
    branchManager: { type: String, trim: true },
    assignedDoctors: [{ type: String, trim: true }],
    assignedEmployees: [{ type: String, trim: true }],
    chairsCount: { type: Number, required: true, default: 3 },
    workingHours: { type: String, default: 'Mon-Sat: 09:00 AM - 08:00 PM' },
    weeklyHolidays: { type: String, default: 'Sunday' },
    emergencyContact: { type: String, trim: true },
    logo: { type: String },
    icon: { type: String, default: 'Building2' },
    emoji: { type: String, default: '🏥' },
    isPrimary: { type: Boolean, default: false },
    isActive: { type: Boolean, default: true }
  },
  { timestamps: true }
);

DentalBranchSchema.index({ tenantId: 1, branchId: 1 }, { unique: true });
DentalBranchSchema.index({ tenantId: 1, isActive: 1 });

export default mongoose.models.DentalBranch || mongoose.model<IDentalBranch>('DentalBranch', DentalBranchSchema);

