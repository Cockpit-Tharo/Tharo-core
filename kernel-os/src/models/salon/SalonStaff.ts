import mongoose, { Schema, Document } from 'mongoose';
import { tenantQueryPlugin } from '../../core/auth/tenantQueryPlugin';

export interface StaffDocAttachment {
  fileName: string;
  mimeType?: string;
  sizeBytes?: number;
  uploadedAt?: string;
  dataUrl?: string;
  verified?: boolean;
}

export interface ISalonStaffCommissionRule {
  targetType: 'category' | 'service';
  targetId?: string;
  targetName: string;
  rate: number;
}

export interface ISalonStaff extends Document {
  tenantId: string;
  branchId?: string;
  userId?: string;
  employeeCode?: string;
  name: string;
  phone: string;
  email?: string;
  role: string;
  roleId?: string;
  chairNumber: string;
  specialties: string[];
  commissionRate?: number | null;
  commissionRules?: ISalonStaffCommissionRule[];
  productCommissionRate?: number | null;
  salaryBase: number;
  status: 'available' | 'in_chair' | 'break' | 'off_duty';
  isActive: boolean;
  rating?: number;
  avatarColor?: string;
  hireDate?: Date;
  joiningDate?: string;
  employmentType?: 'Full-Time' | 'Part-Time' | 'Consultant';
  weeklyOffDay?: 'Monday' | 'Tuesday' | 'Wednesday' | 'Thursday' | 'Friday' | 'Saturday' | 'Sunday';
  breakMinutesDefault?: number;
  shiftHours?: {
    start: string;
    end: string;
  };
  // 1. Personal & Statutory Register (Indian Labour Law)
  fatherOrSpouseName?: string;
  dateOfBirth?: string;
  gender?: 'Female' | 'Male' | 'Other';
  bloodGroup?: string;
  maritalStatus?: 'Single' | 'Married' | 'Divorced' | 'Widowed';
  currentAddress?: string;
  permanentAddress?: string;
  emergencyContact?: {
    name?: string;
    relation?: string;
    phone?: string;
  };
  // 2. Government KYC & Document Uploads
  aadhaarNumber?: string;
  panNumber?: string;
  photoUrl?: string;
  documents?: {
    aadhaarCard?: StaffDocAttachment;
    panCard?: StaffDocAttachment;
    appointmentLetter?: StaffDocAttachment;
    policeVerification?: StaffDocAttachment;
    certificates?: StaffDocAttachment;
    profilePhoto?: StaffDocAttachment;
  };
  // 3. Education & Past Work Experience
  education?: {
    highestDegree?: string;
    passingYear?: string;
    academyName?: string;
    certifications?: string;
    licenseNumber?: string;
  };
  experience?: {
    totalYears?: number;
    previousSalonName?: string;
    lastRole?: string;
  };
  // 4. Leave Ledger & Indian Payroll Configuration
  leaveLedger?: {
    earnedTotal: number;
    earnedUsed: number;
    sickTotal: number;
    sickUsed: number;
    casualTotal: number;
    casualUsed: number;
    lopDays: number;
  };
  bankDetails?: {
    bankName?: string;
    accountNumber?: string;
    ifscCode?: string;
    upiId?: string;
  };
  salaryStructure?: {
    basicWage: number;
    hraAllowance: number;
    otherAllowance: number;
    professionalTax: number;
    tdsRate: number;
    epfEnabled: boolean;
    esicEnabled: boolean;
  };
  createdAt: Date;
  updatedAt: Date;
}

const StaffDocAttachmentSchema = new Schema<StaffDocAttachment>(
  {
    fileName: { type: String, trim: true },
    mimeType: { type: String, trim: true },
    sizeBytes: { type: Number },
    uploadedAt: { type: String, trim: true },
    dataUrl: { type: String },
    verified: { type: Boolean, default: false }
  },
  { _id: false }
);

const StaffCommissionRuleSchema = new Schema<ISalonStaffCommissionRule>(
  {
    targetType: { type: String, enum: ['category', 'service'], required: true },
    targetId: { type: String, trim: true },
    targetName: { type: String, required: true, trim: true },
    rate: { type: Number, required: true, min: 0, max: 100 }
  },
  { _id: false }
);

const SalonStaffSchema = new Schema<ISalonStaff>(
  {
    tenantId: { type: String, required: true, index: true },
    branchId: { type: String, trim: true, default: 'main', index: true },
    userId: { type: String, trim: true, index: true },
    employeeCode: { type: String, trim: true },
    name: { type: String, required: true, trim: true },
    phone: { type: String, required: true, trim: true },
    email: { type: String, trim: true, lowercase: true },
    role: { type: String, required: true, trim: true, default: 'Stylist' },
    roleId: { type: String, trim: true, index: true },
    chairNumber: { type: String, required: true, trim: true, default: 'Station 1' },
    specialties: [{ type: String, trim: true }],
    commissionRate: { type: Number, default: null, min: 0, max: 100 },
    commissionRules: { type: [StaffCommissionRuleSchema], default: [] },
    productCommissionRate: { type: Number, default: null, min: 0, max: 100 },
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
    joiningDate: { type: String, trim: true },
    employmentType: {
      type: String,
      enum: ['Full-Time', 'Part-Time', 'Consultant'],
      default: 'Full-Time'
    },
    weeklyOffDay: {
      type: String,
      enum: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'],
      default: 'Wednesday'
    },
    breakMinutesDefault: { type: Number, default: 60, min: 0, max: 180 },
    shiftHours: {
      start: { type: String, default: '09:30' },
      end: { type: String, default: '19:30' }
    },
    fatherOrSpouseName: { type: String, trim: true },
    dateOfBirth: { type: String, trim: true },
    gender: {
      type: String,
      enum: ['Female', 'Male', 'Other'],
      default: 'Female'
    },
    bloodGroup: { type: String, trim: true },
    maritalStatus: {
      type: String,
      enum: ['Single', 'Married', 'Divorced', 'Widowed'],
      default: 'Single'
    },
    currentAddress: { type: String, trim: true },
    permanentAddress: { type: String, trim: true },
    emergencyContact: {
      name: { type: String, trim: true },
      relation: { type: String, trim: true },
      phone: { type: String, trim: true }
    },
    aadhaarNumber: { type: String, trim: true },
    panNumber: { type: String, trim: true, uppercase: true },
    photoUrl: { type: String },
    documents: {
      aadhaarCard: StaffDocAttachmentSchema,
      panCard: StaffDocAttachmentSchema,
      appointmentLetter: StaffDocAttachmentSchema,
      policeVerification: StaffDocAttachmentSchema,
      certificates: StaffDocAttachmentSchema,
      profilePhoto: StaffDocAttachmentSchema
    },
    education: {
      highestDegree: { type: String, trim: true },
      passingYear: { type: String, trim: true },
      academyName: { type: String, trim: true },
      certifications: { type: String, trim: true },
      licenseNumber: { type: String, trim: true }
    },
    experience: {
      totalYears: { type: Number, default: 2, min: 0 },
      previousSalonName: { type: String, trim: true },
      lastRole: { type: String, trim: true }
    },
    leaveLedger: {
      earnedTotal: { type: Number, default: 15 },
      earnedUsed: { type: Number, default: 0 },
      sickTotal: { type: Number, default: 12 },
      sickUsed: { type: Number, default: 0 },
      casualTotal: { type: Number, default: 12 },
      casualUsed: { type: Number, default: 0 },
      lopDays: { type: Number, default: 0 }
    },
    bankDetails: {
      bankName: { type: String, trim: true },
      accountNumber: { type: String, trim: true },
      ifscCode: { type: String, trim: true, uppercase: true },
      upiId: { type: String, trim: true }
    },
    salaryStructure: {
      basicWage: { type: Number },
      hraAllowance: { type: Number },
      otherAllowance: { type: Number },
      professionalTax: { type: Number, default: 200 },
      tdsRate: { type: Number, default: 0 },
      epfEnabled: { type: Boolean, default: true },
      esicEnabled: { type: Boolean }
    }
  },
  {
    timestamps: true
  }
);

SalonStaffSchema.index({ tenantId: 1, role: 1, isActive: 1 });
SalonStaffSchema.index({ tenantId: 1, phone: 1 });
SalonStaffSchema.plugin(tenantQueryPlugin);

const SalonStaff =
  mongoose.models.SalonStaff ||
  mongoose.model<ISalonStaff>('SalonStaff', SalonStaffSchema);

export default SalonStaff;
