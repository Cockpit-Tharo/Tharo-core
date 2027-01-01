import { Schema, Document, Types } from 'mongoose';
import { getWeddingModel } from '../db/weddingConnection';

export type TravelBatchStatus = 'scheduled' | 'en_route' | 'picked_up' | 'dropped';
export type TravelVehicleType = 'sedan' | 'suv' | 'tempo_traveller' | 'bus' | 'coach' | 'other';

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
  mode: 'flight' | 'train' | 'bus' | 'road';
  carrierCode?: string;
  windowStart: Date;
  windowEnd: Date;
  vehicleType?: TravelVehicleType;
  vehicleLabel: string;
  vehiclePlate?: string;
  capacity?: number;
  driverName: string;
  driverPhoneE164: string;
  pickupGate?: string;
  notes?: string;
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
    mode: { type: String, enum: ['flight', 'train', 'bus', 'road'], default: 'flight' },
    carrierCode: { type: String, trim: true },
    windowStart: { type: Date, required: true },
    windowEnd: { type: Date, required: true },
    vehicleType: {
      type: String,
      enum: ['sedan', 'suv', 'tempo_traveller', 'bus', 'coach', 'other'],
      default: 'suv',
    },
    vehicleLabel: { type: String, required: true, trim: true },
    vehiclePlate: { type: String, trim: true },
    capacity: { type: Number, default: 6, min: 1, max: 100 },
    driverName: { type: String, default: 'Unassigned Driver', trim: true },
    driverPhoneE164: { type: String, default: '', trim: true },
    pickupGate: { type: String, trim: true },
    notes: { type: String, trim: true, maxlength: 300 },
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
