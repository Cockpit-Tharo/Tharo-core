import mongoose, { Schema, Document } from 'mongoose';

export interface IRealEstateUnit extends Document {
  tenantId: string;
  projectId: string;
  projectName: string;
  unitNumber: string;
  tower: string;
  floor: number;
  unitType: '1BHK' | '2BHK' | '3BHK' | '4BHK' | 'Penthouse' | 'Office Suite' | 'Retail Shop';
  carpetAreaSqFt: number;
  superBuiltUpSqFt: number;
  facing: 'North' | 'East' | 'West' | 'South' | 'Park Facing' | 'Sea View' | 'Burj Khalifa View';
  baseRatePerSqFt: number;
  floorRisePerSqFt: number;
  plcCharge: number;
  carParkingCost: number;
  totalAgreementValue: number;
  currency: 'AED' | 'INR';
  status: 'Available' | 'Held' | 'Reserved' | 'Booked' | 'Sold';
  heldByBuyerName?: string;
  heldByAgentName?: string;
  holdExpiresAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const RealEstateUnitSchema = new Schema<IRealEstateUnit>(
  {
    tenantId: { type: String, required: true, index: true },
    projectId: { type: String, required: true, index: true },
    projectName: { type: String, required: true },
    unitNumber: { type: String, required: true, trim: true },
    tower: { type: String, required: true },
    floor: { type: Number, required: true },
    unitType: {
      type: String,
      enum: ['1BHK', '2BHK', '3BHK', '4BHK', 'Penthouse', 'Office Suite', 'Retail Shop'],
      default: '2BHK'
    },
    carpetAreaSqFt: { type: Number, required: true },
    superBuiltUpSqFt: { type: Number, required: true },
    facing: {
      type: String,
      enum: ['North', 'East', 'West', 'South', 'Park Facing', 'Sea View', 'Burj Khalifa View'],
      default: 'East'
    },
    baseRatePerSqFt: { type: Number, required: true },
    floorRisePerSqFt: { type: Number, default: 0 },
    plcCharge: { type: Number, default: 0 },
    carParkingCost: { type: Number, default: 0 },
    totalAgreementValue: { type: Number, required: true },
    currency: { type: String, enum: ['AED', 'INR'], default: 'INR' },
    status: {
      type: String,
      enum: ['Available', 'Held', 'Reserved', 'Booked', 'Sold'],
      default: 'Available'
    },
    heldByBuyerName: { type: String },
    heldByAgentName: { type: String },
    holdExpiresAt: { type: Date }
  },
  { timestamps: true }
);

export default mongoose.models.RealEstateUnit ||
  mongoose.model<IRealEstateUnit>('RealEstateUnit', RealEstateUnitSchema);
