import { Schema, Document, Types } from 'mongoose';
import { getWeddingModel } from '../db/weddingConnection';

export type TravelBatchStatus = 'scheduled' | 'en_route' | 'picked_up' | 'dropped';

export interface ITravelBatchStop {
  householdId: Types.ObjectId;
  memberId: Types.ObjectId;
  travelLegId: Types.ObjectId;
  memberName: string;
  householdName: string;
  paxCount: number;
  arrivalTime?: Date;
}

export interface ITravelBatch extends Document {
  agencyId: Types.ObjectId;
  weddingId: Types.ObjectId;
  batchLabel: string;
  direction: 'arrival' | 'departure';
  mode: 'flight' | 'train' | 'road';
  carrierCode?: string;
  windowStart: Date;
  windowEnd: Date;
  vehicleLabel: string;
  vehiclePlate?: string;
  driverName: string;
  driverPhoneE164: string;
  pickupGate?: string;
  assignedCrewPassId?: Types.ObjectId | null;
  memberStops: ITravelBatchStop[];
  status: TravelBatchStatus;
  version: number;
  createdAt: Date;
  updatedAt: Date;
}

const TravelBatchSchema = new Schema<ITravelBatch>(
  {
    agencyId: { type: Schema.Types.ObjectId, required: true, index: true },
    weddingId: { type: Schema.Types.ObjectId, required: true, index: true },
    batchLabel: { type: String, required: true, trim: true },
    direction: { type: String, enum: ['arrival', 'departure'], default: 'arrival' },
    mode: { type: String, enum: ['flight', 'train', 'road'], default: 'flight' },
    carrierCode: { type: String, trim: true },
    windowStart: { type: Date, required: true },
    windowEnd: { type: Date, required: true },
    vehicleLabel: { type: String, required: true, trim: true },
    vehiclePlate: { type: String, trim: true },
    driverName: { type: String, required: true, trim: true },
    driverPhoneE164: { type: String, required: true, trim: true },
    pickupGate: { type: String, trim: true },
    assignedCrewPassId: { type: Schema.Types.ObjectId, default: null },
    memberStops: [
      {
        _id: false,
        householdId: { type: Schema.Types.ObjectId, required: true },
        memberId: { type: Schema.Types.ObjectId, required: true },
        travelLegId: { type: Schema.Types.ObjectId, required: true },
        memberName: { type: String, required: true },
        householdName: { type: String, required: true },
        paxCount: { type: Number, default: 1 },
        arrivalTime: { type: Date },
      },
    ],
    status: {
      type: String,
      enum: ['scheduled', 'en_route', 'picked_up', 'dropped'],
      default: 'scheduled',
    },
    version: { type: Number, default: 1 },
  },
  { timestamps: true }
);

TravelBatchSchema.index({ agencyId: 1, weddingId: 1, windowStart: 1 });

export default function getTravelBatchModel() {
  return getWeddingModel<ITravelBatch>('WeddingTravelBatch', TravelBatchSchema, 'travelBatches');
}
