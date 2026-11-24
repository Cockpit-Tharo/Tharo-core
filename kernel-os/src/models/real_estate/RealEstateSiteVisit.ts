import mongoose, { Schema, Document } from 'mongoose';

export interface IRealEstateSiteVisit extends Document {
  tenantId: string;
  vertical?: 'developer_os' | 'broker_os';
  clientName: string;
  clientPhone: string;
  agentName: string;
  projectNameOrProperty: string;
  scheduledAt: Date;
  status: 'Scheduled' | 'Completed' | 'Cancelled' | 'No Show';
  driverAssigned?: string;
  cabPickupLocation?: string;
  feedbackRating?: number;
  feedbackNotes?: string;
  nextStep?: 'Send Cost Sheet' | 'Schedule 2nd Visit' | 'Make Offer' | 'Not Interested';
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
      enum: ['Scheduled', 'Completed', 'Cancelled', 'No Show'],
      default: 'Scheduled'
    },
    driverAssigned: { type: String },
    cabPickupLocation: { type: String },
    feedbackRating: { type: Number, min: 1, max: 5 },
    feedbackNotes: { type: String },
    nextStep: {
      type: String,
      enum: ['Send Cost Sheet', 'Schedule 2nd Visit', 'Make Offer', 'Not Interested']
    }
  },
  { timestamps: true }
);

export default mongoose.models.RealEstateSiteVisit ||
  mongoose.model<IRealEstateSiteVisit>('RealEstateSiteVisit', RealEstateSiteVisitSchema);
