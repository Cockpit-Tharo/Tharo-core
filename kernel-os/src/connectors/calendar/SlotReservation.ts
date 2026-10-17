import mongoose, { Schema, Document } from 'mongoose';

export type ReservationStatus = 'temporary_hold' | 'confirmed' | 'cancelled' | 'completed' | 'no_show';
export type ResourceType = 'staff' | 'room' | 'chair' | 'vehicle' | 'property';

export interface ISlotReservation extends Document {
  tenantId: mongoose.Types.ObjectId;
  customerId: mongoose.Types.ObjectId;
  customerPhone: string;
  resourceId: string;
  resourceType: ResourceType;
  resourceName: string;
  serviceName?: string;
  startTime: Date;
  endTime: Date;
  status: ReservationStatus;
  holdExpiresAt?: Date;
  notes?: string;
  metadata?: Record<string, any>;
  createdAt: Date;
  updatedAt: Date;
}

const SlotReservationSchema = new Schema<ISlotReservation>({
  tenantId: { type: Schema.Types.ObjectId, ref: 'Tenant', required: true, index: true },
  customerId: { type: Schema.Types.ObjectId, ref: 'Customer', required: true, index: true },
  customerPhone: { type: String, required: true },
  resourceId: { type: String, required: true, index: true },
  resourceType: {
    type: String,
    enum: ['staff', 'room', 'chair', 'vehicle', 'property'],
    default: 'staff'
  },
  resourceName: { type: String, required: true },
  serviceName: { type: String },
  startTime: { type: Date, required: true, index: true },
  endTime: { type: Date, required: true, index: true },
  status: {
    type: String,
    enum: ['temporary_hold', 'confirmed', 'cancelled', 'completed', 'no_show'],
    default: 'temporary_hold',
    index: true
  },
  holdExpiresAt: { type: Date },
  notes: { type: String },
  metadata: { type: Schema.Types.Mixed }
}, { timestamps: true });

// Compound index to quickly detect slot conflicts for a specific resource
SlotReservationSchema.index({ tenantId: 1, resourceId: 1, startTime: 1, endTime: 1, status: 1 });

// TTL index to automatically purge stale holds after 2 hours
SlotReservationSchema.index({ holdExpiresAt: 1 }, { expireAfterSeconds: 2 * 60 * 60 });

export default mongoose.model<ISlotReservation>('SlotReservation', SlotReservationSchema);
