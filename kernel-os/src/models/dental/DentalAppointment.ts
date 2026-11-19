import mongoose, { Schema, Document } from 'mongoose';

export type DentalAppointmentStatus = 
  | 'requested'
  | 'pending' 
  | 'confirmed'
  | 'booked'
  | 'checked_in' 
  | 'in_process' 
  | 'completed' 
  | 'cancelled' 
  | 'no_show';

export interface IDentalAppointment extends Document {
  tenantId: string;
  branchId: string; // 'branch_default' for solo clinics; 'branch_calicut', 'branch_kochi' for enterprise chains
  customerId: string;
  patientName: string;
  patientPhone: string;
  patientAge?: number;
  patientGender?: 'male' | 'female' | 'other';
  doctorId: string;
  doctorName: string;
  chairId: string; // 'chair_1' | 'chair_2' | 'chair_3'
  scheduledTime: Date;
  durationMinutes: number; // 15, 30, 45, 60, 90
  reasonForVisit: string; // 'Root Canal Stage 1', 'Teeth Cleaning', 'Severe Pain'
  toothNumbers?: number[]; // FDI notation: [16, 21, 36]
  status: DentalAppointmentStatus;
  preferredSlot?: 'morning' | 'afternoon' | 'evening';
  slotAssigned?: boolean;
  source?: 'whatsapp' | 'external' | 'website' | 'phone' | 'walkin';
  checkInTime?: Date;
  chairStartTime?: Date;
  chairEndTime?: Date;
  whatsappReminderSent: boolean;
  invoiceId?: string;
  consumablesDeducted?: boolean;
  notes?: string;
  createdAt: Date;
  updatedAt: Date;
}

const DentalAppointmentSchema = new Schema<IDentalAppointment>(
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
    chairId: { type: String, required: true, default: 'chair_1' },
    scheduledTime: { type: Date, required: true, index: true },
    durationMinutes: { type: Number, required: true, default: 30 },
    reasonForVisit: { type: String, required: true, trim: true },
    toothNumbers: [{ type: Number }],
    status: {
      type: String,
      enum: ['requested', 'pending', 'confirmed', 'booked', 'checked_in', 'in_process', 'completed', 'cancelled', 'no_show'],
      default: 'pending',
      index: true
    },
    preferredSlot: { type: String, enum: ['morning', 'afternoon', 'evening'] },
    slotAssigned: { type: Boolean, default: true },
    source: { type: String, default: 'whatsapp' },
    checkInTime: { type: Date },
    chairStartTime: { type: Date },
    chairEndTime: { type: Date },
    whatsappReminderSent: { type: Boolean, default: false },
    invoiceId: { type: String, trim: true, index: true },
    consumablesDeducted: { type: Boolean, default: false },
    notes: { type: String, trim: true }
  },
  { timestamps: true }
);

// Compound indexes for high-frequency queries
DentalAppointmentSchema.index({ tenantId: 1, branchId: 1, scheduledTime: 1 });
DentalAppointmentSchema.index({ tenantId: 1, status: 1 });
DentalAppointmentSchema.index({ tenantId: 1, doctorId: 1, scheduledTime: 1 });

export const DentalAppointment = 
  (mongoose.models.DentalAppointment as mongoose.Model<IDentalAppointment>) || 
  mongoose.model<IDentalAppointment>('DentalAppointment', DentalAppointmentSchema);

export default DentalAppointment;
