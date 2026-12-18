import mongoose, { Schema, Document } from 'mongoose';
import { tenantQueryPlugin } from '../../core/auth/tenantQueryPlugin';

export interface ISalonAppointmentServiceItem {
  serviceId?: string;
  serviceName: string;
  category?: string;
  stylistId?: string;
  stylistName: string;
  chairNumber?: string;
  durationMinutes: number;
  bufferMinutes?: number;
  price: number;
  gstRate?: number;
  taxInclusive?: boolean;
  startTime?: Date;
  endTime?: Date;
}

export interface ISalonAppointment extends Document {
  tenantId: string;
  branchId?: string;
  clientId?: string;
  clientName: string;
  clientPhone: string;
  serviceId?: string;
  serviceName: string;
  serviceCategory?: string;
  stylistId?: string;
  stylistName: string;
  chairNumber: string;
  scheduledTime: Date;
  endTime?: Date;
  durationMinutes: number;
  price: number;
  services?: ISalonAppointmentServiceItem[];
  status: 'pending' | 'booked' | 'confirmed' | 'checked_in' | 'in_chair' | 'completed' | 'cancelled' | 'no_show';
  completionProcessed?: boolean;
  crmRecordedByAppointment?: boolean;
  crmRecordedByInvoice?: boolean;
  backbarDeducted?: boolean;
  completionAction?:
    | 'complete_only'
    | 'thank_you_only'
    | 'review_and_thank_you'
    | 'schedule_followup'
    | 'followup_and_review'
    | 'complete_all_three';
  checkedInAt?: Date;
  chairStartedAt?: Date;
  completedAt?: Date;
  clientConfirmedAt?: Date;
  clientConfirmedVia?: 'whatsapp_reply' | 'whatsapp_button' | 'staff' | 'online';
  confirmationSentAt?: Date;
  reminderScheduledAt?: Date;
  reminderSkippedReason?: string;
  rescheduleRequestedAt?: Date;
  followUpAppointmentId?: string;
  source?: string;
  notes?: string;
  createdAt: Date;
  updatedAt: Date;
}

const SalonAppointmentSchema = new Schema<ISalonAppointment>(
  {
    tenantId: { type: String, required: true, index: true },
    branchId: { type: String, trim: true, default: 'main', index: true },
    clientId: { type: String, trim: true },
    clientName: { type: String, required: true, trim: true },
    clientPhone: { type: String, required: true, trim: true, index: true },
    serviceId: { type: String, trim: true },
    serviceName: { type: String, required: true, trim: true },
    serviceCategory: { type: String, trim: true },
    stylistId: { type: String, trim: true },
    stylistName: { type: String, required: true, trim: true },
    chairNumber: { type: String, required: true, trim: true, index: true },
    scheduledTime: { type: Date, required: true, index: true },
    endTime: { type: Date },
    durationMinutes: { type: Number, required: true, default: 45 },
    price: { type: Number, required: true, default: 0 },
    services: {
      type: [
        {
          serviceId: { type: String, trim: true },
          serviceName: { type: String, required: true, trim: true },
          category: { type: String, trim: true },
          stylistId: { type: String, trim: true },
          stylistName: { type: String, required: true, trim: true },
          chairNumber: { type: String, trim: true },
          durationMinutes: { type: Number, required: true, default: 30 },
          bufferMinutes: { type: Number, default: 0 },
          price: { type: Number, required: true, default: 0 },
          gstRate: { type: Number },
          taxInclusive: { type: Boolean },
          startTime: { type: Date },
          endTime: { type: Date },
          _id: false,
        },
      ],
      default: [],
    },
    status: {
      type: String,
      enum: ['pending', 'booked', 'confirmed', 'checked_in', 'in_chair', 'completed', 'cancelled', 'no_show'],
      default: 'confirmed',
      index: true
    },
    completionProcessed: { type: Boolean, default: false },
    crmRecordedByAppointment: { type: Boolean, default: false },
    crmRecordedByInvoice: { type: Boolean, default: false },
    backbarDeducted: { type: Boolean, default: false },
    completionAction: {
      type: String,
      enum: [
        'complete_only',
        'thank_you_only',
        'review_and_thank_you',
        'schedule_followup',
        'followup_and_review',
        'complete_all_three'
      ]
    },
    checkedInAt: { type: Date },
    chairStartedAt: { type: Date },
    completedAt: { type: Date },
    clientConfirmedAt: { type: Date },
    clientConfirmedVia: {
      type: String,
      enum: ['whatsapp_reply', 'whatsapp_button', 'staff', 'online']
    },
    confirmationSentAt: { type: Date },
    reminderScheduledAt: { type: Date },
    reminderSkippedReason: { type: String, trim: true },
    rescheduleRequestedAt: { type: Date },
    followUpAppointmentId: { type: String, trim: true },
    source: { type: String, trim: true },
    notes: { type: String, trim: true }
  },
  {
    timestamps: true
  }
);

SalonAppointmentSchema.index({ tenantId: 1, scheduledTime: 1, chairNumber: 1 });
SalonAppointmentSchema.index({ tenantId: 1, clientPhone: 1, status: 1, scheduledTime: 1 });
SalonAppointmentSchema.plugin(tenantQueryPlugin);

const SalonAppointment =
  mongoose.models.SalonAppointment ||
  mongoose.model<ISalonAppointment>('SalonAppointment', SalonAppointmentSchema);

export default SalonAppointment;
