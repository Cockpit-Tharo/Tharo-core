import mongoose, { Schema, Document } from 'mongoose';

export type PortalIntegrationTarget =
  | '99acres'
  | 'MagicBricks'
  | 'Housing.com'
  | 'NoBroker'
  | 'Meta Lead Ads'
  | 'Google Ads';

export type PortalRequestStatus = 'Requested' | 'Discovery Scheduled' | 'Active';

export interface IRealEstatePortalRequest extends Document {
  tenantId: string;
  vertical: 'broker_os';
  portalName: PortalIntegrationTarget;
  city: string;
  monthlyLeadVolume: string;
  contactPerson: string;
  contactPhone: string;
  accountEmail?: string;
  notes?: string;
  status: PortalRequestStatus;
  requestedBy?: string;
  createdAt: Date;
  updatedAt: Date;
}

const RealEstatePortalRequestSchema = new Schema<IRealEstatePortalRequest>(
  {
    tenantId: { type: String, required: true, index: true },
    vertical: { type: String, enum: ['broker_os'], default: 'broker_os', index: true },
    portalName: {
      type: String,
      enum: ['99acres', 'MagicBricks', 'Housing.com', 'NoBroker', 'Meta Lead Ads', 'Google Ads'],
      required: true,
      index: true,
    },
    city: { type: String, default: 'Mumbai', trim: true },
    monthlyLeadVolume: { type: String, default: '100-500 / month', trim: true },
    contactPerson: { type: String, required: true, trim: true },
    contactPhone: { type: String, required: true, trim: true },
    accountEmail: { type: String, trim: true },
    notes: { type: String, trim: true },
    status: {
      type: String,
      enum: ['Requested', 'Discovery Scheduled', 'Active'],
      default: 'Requested',
    },
    requestedBy: { type: String, trim: true },
  },
  { timestamps: true }
);

RealEstatePortalRequestSchema.index({ tenantId: 1, vertical: 1, portalName: 1 });

export default mongoose.models.RealEstatePortalRequest ||
  mongoose.model<IRealEstatePortalRequest>(
    'RealEstatePortalRequest',
    RealEstatePortalRequestSchema
  );
