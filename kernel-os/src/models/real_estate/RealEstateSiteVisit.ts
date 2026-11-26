import mongoose, { Schema, Document } from 'mongoose';

export type SiteVisitStatus =
  | 'Scheduled'
  | 'Booked'
  | 'Confirmed'
  | 'On Site'
  | 'In Chair'
  | 'Completed'
  | 'Cancelled'
  | 'No Show';

export interface IRealEstateSiteVisit extends Document {
  tenantId: string;
  vertical?: 'developer_os' | 'broker_os';
  clientName: string;
  clientPhone: string;
  agentName: string;
  projectNameOrProperty: string;
  scheduledAt: Date;
  status: SiteVisitStatus;
  driverAssigned?: string;
  cabPickupLocation?: string;
  feedbackRating?: number;
  feedbackNotes?: string;
  nextStep?: 'Send Cost Sheet' | 'Schedule 2nd Visit' | 'Make Offer' | 'Not Interested';
  completionAction?: 'complete_only' | 'thank_you_only' | 'review_and_thank_you' | 'schedule_followup';
  checkInTime?: Date;
  tourStartTime?: Date;
  completedAt?: Date;
  followUpVisitId?: string;
  visitProofOtp?: string;
  otpVerifiedAt?: Date;
  otpVerifiedBy?: string;
  channelPartnerName?: string;
  registrationCode?: string;
  notes?: string;
  createdAt: Date;
  updatedAt: Date;
}

const RealEstateSiteVisitSchema = new Schema<IRealEstateSiteVisit>(
  {
    tenantId: { type: String, required: true, index: true },
    vertical: { type: String, enum: ['developer_os', 'broker_os'], default: 'developer_os', index: true },
    clientName: { type: String, required: true },
    clientPhone: { type: String, required: true },
    agentName: { type: String, required: true },
    projectNameOrProperty: { type: String, required: true },
    scheduledAt: { type: Date, required: true },
    status: {
      type: String,
      enum: ['Scheduled', 'Booked', 'Confirmed', 'On Site', 'In Chair', 'Completed', 'Cancelled', 'No Show'],
      default: 'Booked'
    },
    driverAssigned: { type: String },
    cabPickupLocation: { type: String },
    feedbackRating: { type: Number, min: 1, max: 5 },
    feedbackNotes: { type: String },
    nextStep: {
      type: String,
      enum: ['Send Cost Sheet', 'Schedule 2nd Visit', 'Make Offer', 'Not Interested']
    },
    completionAction: {
      type: String,
      enum: ['complete_only', 'thank_you_only', 'review_and_thank_you', 'schedule_followup']
    },
    checkInTime: { type: Date },
    tourStartTime: { type: Date },
    completedAt: { type: Date },
    followUpVisitId: { type: String },
    visitProofOtp: { type: String, trim: true },
    otpVerifiedAt: { type: Date },
    otpVerifiedBy: { type: String, trim: true },
    channelPartnerName: { type: String, trim: true },
    registrationCode: { type: String, trim: true },
    notes: { type: String }
  },
  { timestamps: true }
);

export default mongoose.models.RealEstateSiteVisit ||
  mongoose.model<IRealEstateSiteVisit>('RealEstateSiteVisit', RealEstateSiteVisitSchema);
