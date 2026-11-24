import mongoose, { Schema, Document } from 'mongoose';

export interface ISalonAppointment extends Document {
  tenantId: string;
  branchId?: string;
  clientName: string;
  clientPhone: string;
  serviceId?: string;
  serviceName: string;
  stylistId?: string;
  stylistName: string;
  chairNumber: string;
  scheduledTime: Date;
  durationMinutes: number;
  price: number;
  status: 'pending' | 'booked' | 'confirmed' | 'checked_in' | 'in_chair' | 'completed' | 'cancelled' | 'no_show';
  completionProcessed?: boolean;
  completionAction?: 'complete_only' | 'thank_you_only' | 'review_and_thank_you' | 'schedule_followup';
  checkedInAt?: Date;
  chairStartedAt?: Date;
  completedAt?: Date;
  followUpAppointmentId?: string;
  notes?: string;
  createdAt: Date;
  updatedAt: Date;
}

const SalonAppointmentSchema = new Schema<ISalonAppointment>(
  {
    tenantId: { type: String, required: true, index: true },
    branchId: { type: String, trim: true, default: 'main', index: true },
    clientName: { type: String, required: true, trim: true },
    clientPhone: { type: String, required: true, trim: true, index: true },
    serviceId: { type: String, trim: true },
    serviceName: { type: String, required: true, trim: true },
    stylistId: { type: String, trim: true },
    stylistName: { type: String, required: true, trim: true },
    chairNumber: { type: String, required: true, trim: true, index: true },
    scheduledTime: { type: Date, required: true, index: true },
    durationMinutes: { type: Number, required: true, default: 45 },
    price: { type: Number, required: true, default: 0 },
    status: {
      type: String,
      enum: ['pending', 'booked', 'confirmed', 'checked_in', 'in_chair', 'completed', 'cancelled', 'no_show'],
      default: 'confirmed',
      index: true
    },
    completionProcessed: { type: Boolean, default: false },
    completionAction: {
      type: String,
      enum: ['complete_only', 'thank_you_only', 'review_and_thank_you', 'schedule_followup']
    },
    checkedInAt: { type: Date },
    chairStartedAt: { type: Date },
    completedAt: { type: Date },
    followUpAppointmentId: { type: String, trim: true },
    notes: { type: String, trim: true }
  },
  {
    timestamps: true
  }
);

SalonAppointmentSchema.index({ tenantId: 1, scheduledTime: 1, chairNumber: 1 });

const SalonAppointment =
  mongoose.models.SalonAppointment ||
  mongoose.model<ISalonAppointment>('SalonAppointment', SalonAppointmentSchema);

export default SalonAppointment;
