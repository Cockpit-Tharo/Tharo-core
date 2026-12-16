import mongoose, { Schema, Document } from 'mongoose';
import { tenantQueryPlugin } from '../../core/auth/tenantQueryPlugin';

export interface ISalonWaitlist extends Document {
  tenantId: string;
  branchId?: string;
  clientName: string;
  clientPhone: string;
  clientId?: string;
  serviceId?: string;
  serviceName: string;
  stylistId?: string;
  stylistName: string;
  requestedDate: string; // YYYY-MM-DD
  preferredTime: string; // 'Morning (10:00 AM - 1:00 PM)', 'Afternoon (1:00 PM - 5:00 PM)', 'Evening (5:00 PM - 8:30 PM)', or specific time string
  notes?: string;
  status: 'Waiting' | 'Notified' | 'Booked' | 'Cancelled';
  notifiedAt?: Date;
  notifiedMessage?: string;
  holdMinutes?: number;
  offerExpiresAt?: Date;
  bookedAppointmentId?: string;
  createdAt: Date;
  updatedAt: Date;
}

const SalonWaitlistSchema = new Schema<ISalonWaitlist>(
  {
    tenantId: { type: String, required: true, index: true },
    branchId: { type: String, trim: true, default: 'main', index: true },
    clientName: { type: String, required: true },
    clientPhone: { type: String, required: true },
    clientId: { type: String },
    serviceId: { type: String },
    serviceName: { type: String, default: 'Precision Layer Cut & Blow Dry' },
    stylistId: { type: String },
    stylistName: { type: String, default: 'Any Senior Stylist' },
    requestedDate: { type: String, required: true },
    preferredTime: { type: String, default: 'Morning (10:00 AM - 1:00 PM)' },
    notes: { type: String, default: '' },
    status: {
      type: String,
      enum: ['Waiting', 'Notified', 'Booked', 'Cancelled'],
      default: 'Waiting',
      index: true
    },
    notifiedAt: { type: Date },
    notifiedMessage: { type: String },
    holdMinutes: { type: Number, default: 30, min: 5, max: 1440 },
    offerExpiresAt: { type: Date, index: true },
    bookedAppointmentId: { type: String }
  },
  { timestamps: true }
);
SalonWaitlistSchema.plugin(tenantQueryPlugin);

export default mongoose.models.SalonWaitlist ||
  mongoose.model<ISalonWaitlist>('SalonWaitlist', SalonWaitlistSchema);

