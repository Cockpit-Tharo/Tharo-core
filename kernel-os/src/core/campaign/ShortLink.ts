import mongoose, { Schema, Document } from 'mongoose';
import { tenantQueryPlugin } from '../auth/tenantQueryPlugin';

export interface IShortLink extends Document {
  shortCode: string;
  tenantId: mongoose.Types.ObjectId;
  campaignId?: mongoose.Types.ObjectId;
  customerId?: mongoose.Types.ObjectId;
  targetUrl: string;
  clickCount: number;
  clickedAtList: Date[];
  lastClickedAt?: Date;
  expiresAt?: Date;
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
    expiresAt: { type: Date, default: () => new Date(Date.now() + 180 * 24 * 60 * 60 * 1000) },
  },
  { timestamps: true }
);

ShortLinkSchema.index({ tenantId: 1, campaignId: 1 });
ShortLinkSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
ShortLinkSchema.pre('save', function (next) {
  if (Array.isArray(this.clickedAtList) && this.clickedAtList.length > 500) {
    this.clickedAtList = this.clickedAtList.slice(-500);
  }
  next();
});
ShortLinkSchema.plugin(tenantQueryPlugin);

export default mongoose.model<IShortLink>('ShortLink', ShortLinkSchema);
