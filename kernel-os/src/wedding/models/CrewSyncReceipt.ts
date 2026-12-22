import { Schema, Document, Types } from 'mongoose';
import { getWeddingModel } from '../db/weddingConnection';

export interface ICrewSyncReceipt extends Document {
  agencyId: Types.ObjectId;
  weddingId: Types.ObjectId;
  crewPassId: Types.ObjectId;
  clientActionId: string;
  actionType:
    | 'pickup_picked_up'
    | 'pickup_dropped'
    | 'room_checked_in'
    | 'hamper_placed'
    | 'room_published'
    | 'gate_checked_in'
    | 'driver_waiting_ping';
  targetId: Types.ObjectId;
  clientTimestamp: Date;
  resultStatus: 'applied' | 'conflict';
  responseSnapshot: Record<string, any>;
  createdAt: Date;
}

const CrewSyncReceiptSchema = new Schema<ICrewSyncReceipt>(
  {
    agencyId: { type: Schema.Types.ObjectId, required: true },
    weddingId: { type: Schema.Types.ObjectId, required: true },
    crewPassId: { type: Schema.Types.ObjectId, required: true },
    clientActionId: { type: String, required: true },
    actionType: {
      type: String,
      enum: [
        'pickup_picked_up',
        'pickup_dropped',
        'room_checked_in',
        'hamper_placed',
        'room_published',
        'gate_checked_in',
        'driver_waiting_ping',
      ],
      required: true,
    },
    targetId: { type: Schema.Types.ObjectId, required: true },
    clientTimestamp: { type: Date, required: true },
    resultStatus: { type: String, enum: ['applied', 'conflict'], required: true },
    responseSnapshot: { type: Schema.Types.Mixed, default: {} },
  },
  { timestamps: true }
);

CrewSyncReceiptSchema.index({ weddingId: 1, clientActionId: 1 }, { unique: true });
CrewSyncReceiptSchema.index({ createdAt: 1 }, { expireAfterSeconds: 30 * 24 * 60 * 60 });

export default function getCrewSyncReceiptModel() {
  return getWeddingModel<ICrewSyncReceipt>(
    'WeddingCrewSyncReceipt',
    CrewSyncReceiptSchema,
    'crewSyncReceipts'
  );
}
