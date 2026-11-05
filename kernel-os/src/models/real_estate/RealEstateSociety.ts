import mongoose, { Schema, Document } from 'mongoose';

export interface IRealEstateSocietyMember {
  flatNumber: string;
  memberName: string;
  existingCarpetSqFt: number;
  entitledCarpetSqFt: number;
  hasConsented: boolean;
  transitRentPaidTill?: Date;
}

export interface IRealEstateSociety extends Document {
  tenantId: string;
  societyName: string;
  societyRegistrationNumber: string;
  location: string;
  city: string;
  totalMembers: number;
  consentedMembers: number;
  consentPercentage: number;
  plotAreaSqMtrs: number;
  existingBuiltUpSqFt: number;
  baseFSI: number;
  sanctionableFSI: number;
  totalSaleableComponentSqFt: number;
  minimumCarpetEntitlementPct: number;
  hardshipAllowancePerSqFtMonth: number;
  corpusFundPerMember: number;
  status: 'Feasibility' | 'Tender Issued' | 'DA Executed' | 'Vacation & Demolition' | 'Construction' | 'Handover';
  members: IRealEstateSocietyMember[];
  createdAt: Date;
  updatedAt: Date;
}

const RealEstateSocietyMemberSchema = new Schema<IRealEstateSocietyMember>(
  {
    flatNumber: { type: String, required: true },
    memberName: { type: String, required: true },
    existingCarpetSqFt: { type: Number, required: true },
    entitledCarpetSqFt: { type: Number, required: true },
    hasConsented: { type: Boolean, default: false },
    transitRentPaidTill: { type: Date }
  },
  { _id: false }
);

const RealEstateSocietySchema = new Schema<IRealEstateSociety>(
  {
    tenantId: { type: String, required: true, index: true },
    societyName: { type: String, required: true, trim: true },
    societyRegistrationNumber: { type: String, required: true, trim: true, index: true },
    location: { type: String, required: true },
    city: { type: String, required: true },
    totalMembers: { type: Number, required: true },
    consentedMembers: { type: Number, required: true },
    consentPercentage: { type: Number, required: true },
    plotAreaSqMtrs: { type: Number, required: true },
    existingBuiltUpSqFt: { type: Number, required: true },
    baseFSI: { type: Number, required: true },
    sanctionableFSI: { type: Number, required: true },
    totalSaleableComponentSqFt: { type: Number, required: true },
    minimumCarpetEntitlementPct: { type: Number, default: 25 },
    hardshipAllowancePerSqFtMonth: { type: Number, default: 60 },
    corpusFundPerMember: { type: Number, default: 1500000 },
    status: {
      type: String,
      enum: ['Feasibility', 'Tender Issued', 'DA Executed', 'Vacation & Demolition', 'Construction', 'Handover'],
      default: 'Feasibility'
    },
    members: [RealEstateSocietyMemberSchema]
  },
  { timestamps: true }
);

export default mongoose.models.RealEstateSociety ||
  mongoose.model<IRealEstateSociety>('RealEstateSociety', RealEstateSocietySchema);
