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

export type StructuredVisitFeedback =
  | 'Interested'
  | 'Price Issue'
  | 'Layout Issue'
  | 'Location Issue'
  | 'Ready for Offer';

export interface IRealEstateSiteVisit extends Document {
  tenantId: string;
  vertical?: 'developer_os' | 'broker_os';
  leadId?: string;
  propertyId?: string;
  dealId?: string;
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
  structuredFeedback?: StructuredVisitFeedback;
  nextStep?: 'Send Cost Sheet' | 'Schedule 2nd Visit' | 'Make Offer' | 'Not Interested';
  completionAction?: 'complete_only' | 'thank_you_only' | 'review_and_thank_you' | 'schedule_followup';
  checkInTime?: Date;
  checkInLocationNote?: string;
  checkInGps?: {
    lat?: number;
    lng?: number;
  };
  tourStartTime?: Date;
  completedAt?: Date;
  followUpVisitId?: string;
  visitProofOtp?: string;
  otpVerifiedAt?: Date;
  otpVerifiedBy?: string;
  otpVerificationStatus?: 'Pending' | 'Verified' | 'Bypassed';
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
    leadId: { type: String, trim: true, index: true },
    propertyId: { type: String, trim: true, index: true },
    dealId: { type: String, trim: true, index: true },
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
    structuredFeedback: {
      type: String,
      enum: ['Interested', 'Price Issue', 'Layout Issue', 'Location Issue', 'Ready for Offer']
    },
    nextStep: {
      type: String,
      enum: ['Send Cost Sheet', 'Schedule 2nd Visit', 'Make Offer', 'Not Interested']
    },
    completionAction: {
      type: String,
      enum: ['complete_only', 'thank_you_only', 'review_and_thank_you', 'schedule_followup']
    },
    checkInTime: { type: Date },
    checkInLocationNote: { type: String, trim: true },
    checkInGps: {
      lat: { type: Number },
      lng: { type: Number }
    },
    tourStartTime: { type: Date },
    completedAt: { type: Date },
    followUpVisitId: { type: String },
    visitProofOtp: { type: String, trim: true },
    otpVerifiedAt: { type: Date },
    otpVerifiedBy: { type: String, trim: true },
    otpVerificationStatus: {
      type: String,
      enum: ['Pending', 'Verified', 'Bypassed'],
      default: 'Pending'
    },
    channelPartnerName: { type: String, trim: true },
    registrationCode: { type: String, trim: true },
    notes: { type: String }
  },
  { timestamps: true }
);

export default mongoose.models.RealEstateSiteVisit ||
  mongoose.model<IRealEstateSiteVisit>('RealEstateSiteVisit', RealEstateSiteVisitSchema);
