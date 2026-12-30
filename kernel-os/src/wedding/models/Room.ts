import { Schema, Document, Types } from 'mongoose';
import { getWeddingModel } from '../db/weddingConnection';

export type RoomVisibility = 'available' | 'draft_assigned' | 'published' | 'checked_in' | 'maintenance';
export type RoomUnitType = 'room' | 'villa' | 'cottage' | 'suite' | 'tent';
export type RoomPreferredSide = 'any' | 'bride' | 'groom' | 'vip';
export type HamperStatus = 'not_needed' | 'pending' | 'packed' | 'placed_in_room' | 'handed_over';

export interface IWeddingRoom extends Document {
  agencyId: Types.ObjectId;
  weddingId: Types.ObjectId;
  hotelName: string;
  wing: string;
  floor: string;
  unitType: RoomUnitType;
  roomNumber: string;
  roomType: 'standard' | 'deluxe' | 'suite';
  capacity: number;
  extraBedCount: number;
  isAccessible: boolean;
  elderFriendly: boolean;
  preferredSide: RoomPreferredSide;
  assignedHouseholdId?: Types.ObjectId | null;
  checkInDate?: Date;
  checkOutDate?: Date;
  earlyArrivalReserved?: boolean;
  lateCheckoutReserved?: boolean;
  visibility: RoomVisibility;
  keyHandedOver: boolean;
  keyHandedOverAt?: Date | null;
  hamperPlaced: boolean;
  hamperStatus?: HamperStatus;
  hamperTier?: string;
  hamperNotes?: string;
  hamperUpdatedBy?: string;
  hamperUpdatedAt?: Date | null;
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
    wing: { type: String, trim: true, default: 'Main Wing' },
    floor: { type: String, trim: true, default: '1' },
    unitType: {
      type: String,
      enum: ['room', 'villa', 'cottage', 'suite', 'tent'],
      default: 'room',
    },
    roomNumber: { type: String, required: true, trim: true },
    roomType: { type: String, enum: ['standard', 'deluxe', 'suite'], default: 'deluxe' },
    capacity: { type: Number, default: 2, min: 1 },
    extraBedCount: { type: Number, default: 0, min: 0 },
    isAccessible: { type: Boolean, default: false },
    elderFriendly: { type: Boolean, default: false },
    preferredSide: { type: String, enum: ['any', 'bride', 'groom', 'vip'], default: 'any' },
    assignedHouseholdId: { type: Schema.Types.ObjectId, default: null, index: true },
    checkInDate: { type: Date },
    checkOutDate: { type: Date },
    earlyArrivalReserved: { type: Boolean, default: false },
    lateCheckoutReserved: { type: Boolean, default: false },
    visibility: {
      type: String,
      enum: ['available', 'draft_assigned', 'published', 'checked_in', 'maintenance'],
      default: 'available',
    },
    keyHandedOver: { type: Boolean, default: false },
    keyHandedOverAt: { type: Date, default: null },
    hamperPlaced: { type: Boolean, default: false },
    hamperStatus: {
      type: String,
      enum: ['not_needed', 'pending', 'packed', 'placed_in_room', 'handed_over'],
      default: 'not_needed',
    },
    hamperTier: { type: String, trim: true, maxlength: 80 },
    hamperNotes: { type: String, trim: true, maxlength: 300 },
    hamperUpdatedBy: { type: String, trim: true, maxlength: 120 },
    hamperUpdatedAt: { type: Date, default: null },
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
