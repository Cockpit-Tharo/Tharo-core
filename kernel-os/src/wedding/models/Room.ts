import { Schema, Document, Types } from 'mongoose';
import { getWeddingModel } from '../db/weddingConnection';

export type RoomVisibility = 'available' | 'draft_assigned' | 'published' | 'checked_in';

export interface IWeddingRoom extends Document {
  agencyId: Types.ObjectId;
  weddingId: Types.ObjectId;
  hotelName: string;
  wing: 'bride' | 'groom' | 'shared' | 'vip';
  floor: number;
  roomNumber: string;
  roomType: 'standard' | 'deluxe' | 'suite';
  capacity: number;
  extraBedCount: number;
  isAccessible: boolean;
  assignedHouseholdId?: Types.ObjectId | null;
  checkInDate?: Date;
  checkOutDate?: Date;
  visibility: RoomVisibility;
  hamperPlaced: boolean;
  hostPreferenceNote?: string;
  version: number;
  createdAt: Date;
  updatedAt: Date;
}

const RoomSchema = new Schema<IWeddingRoom>(
  {
    agencyId: { type: Schema.Types.ObjectId, required: true, index: true },
    weddingId: { type: Schema.Types.ObjectId, required: true, index: true },
    hotelName: { type: String, required: true, trim: true },
    wing: { type: String, enum: ['bride', 'groom', 'shared', 'vip'], default: 'shared' },
    floor: { type: Number, default: 1 },
    roomNumber: { type: String, required: true, trim: true },
    roomType: { type: String, enum: ['standard', 'deluxe', 'suite'], default: 'deluxe' },
    capacity: { type: Number, default: 2, min: 1 },
    extraBedCount: { type: Number, default: 0, min: 0 },
    isAccessible: { type: Boolean, default: false },
    assignedHouseholdId: { type: Schema.Types.ObjectId, default: null, index: true },
    checkInDate: { type: Date },
    checkOutDate: { type: Date },
    visibility: {
      type: String,
      enum: ['available', 'draft_assigned', 'published', 'checked_in'],
      default: 'available',
    },
    hamperPlaced: { type: Boolean, default: false },
    hostPreferenceNote: { type: String, trim: true },
    version: { type: Number, default: 1 },
  },
  { timestamps: true }
);

RoomSchema.index({ weddingId: 1, hotelName: 1, roomNumber: 1 }, { unique: true });
RoomSchema.index({ agencyId: 1, weddingId: 1, visibility: 1 });

export default function getRoomModel() {
  return getWeddingModel<IWeddingRoom>('WeddingRoom', RoomSchema, 'rooms');
}
