import mongoose, { Schema, Document } from 'mongoose';

export interface IShortLink extends Document {
  shortCode: string;
  tenantId: mongoose.Types.ObjectId;
  campaignId?: mongoose.Types.ObjectId;
  customerId?: mongoose.Types.ObjectId;
  targetUrl: string;
  clickCount: number;
  clickedAtList: Date[];
  lastClickedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const ShortLinkSchema = new Schema<IShortLink>(
  {
    shortCode: { type: String, required: true, unique: true, index: true },
    tenantId: { type: Schema.Types.ObjectId, ref: 'Tenant', required: true, index: true },
    campaignId: { type: Schema.Types.ObjectId, ref: 'BroadcastCampaign', index: true },
    customerId: { type: Schema.Types.ObjectId, ref: 'Customer' },
    targetUrl: { type: String, required: true },
    clickCount: { type: Number, default: 0 },
    clickedAtList: { type: [Date], default: [] },
    lastClickedAt: { type: Date },
  },
  { timestamps: true }
);

export default mongoose.model<IShortLink>('ShortLink', ShortLinkSchema);
