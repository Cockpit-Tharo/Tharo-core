import mongoose, { Schema, Document } from 'mongoose';

export interface IRealEstatePhase {
  phaseName: string;
  towerName: string;
  totalFloors: number;
  unitsCount: number;
  completionTarget: string;
}

export interface IRealEstateProject extends Document {
  tenantId: string;
  name: string;
  projectCode: string;
  developerName: string;
  country: 'AE' | 'IN' | 'GLOBAL';
  city: string;
  location: string;
  reraNumber: string;
  projectType: 'Residential' | 'Commercial' | 'Mixed-Use' | 'Plotted';
  launchDate: Date;
  completionDate: Date;
  status: 'Pre-Launch' | 'Under Construction' | 'Ready to Move';
  totalUnits: number;
  availableUnits: number;
  totalLandAreaAcres?: number;
  grossDevelopmentValue: number;
  estimatedConstructionCost: number;
  projectedProfitMargin: number;
  phases: IRealEstatePhase[];
  heroImage?: string;
  createdAt: Date;
  updatedAt: Date;
}

const RealEstatePhaseSchema = new Schema<IRealEstatePhase>(
  {
    phaseName: { type: String, required: true },
    towerName: { type: String, required: true },
    totalFloors: { type: Number, default: 20 },
    unitsCount: { type: Number, default: 80 },
    completionTarget: { type: String, required: true }
  },
  { _id: false }
);

const RealEstateProjectSchema = new Schema<IRealEstateProject>(
  {
    tenantId: { type: String, required: true, index: true },
    name: { type: String, required: true, trim: true },
    projectCode: { type: String, required: true, trim: true, index: true },
    developerName: { type: String, required: true },
    country: { type: String, enum: ['AE', 'IN', 'GLOBAL'], default: 'IN' },
    city: { type: String, required: true },
    location: { type: String, required: true },
    reraNumber: { type: String, required: true },
    projectType: {
      type: String,
      enum: ['Residential', 'Commercial', 'Mixed-Use', 'Plotted'],
      default: 'Residential'
    },
    launchDate: { type: Date, required: true },
    completionDate: { type: Date, required: true },
    status: {
      type: String,
      enum: ['Pre-Launch', 'Under Construction', 'Ready to Move'],
      default: 'Under Construction'
    },
    totalUnits: { type: Number, required: true },
    availableUnits: { type: Number, required: true },
    totalLandAreaAcres: { type: Number },
    grossDevelopmentValue: { type: Number, required: true },
    estimatedConstructionCost: { type: Number, required: true },
    projectedProfitMargin: { type: Number, required: true },
    phases: [RealEstatePhaseSchema],
    heroImage: { type: String }
  },
  { timestamps: true }
);

export default mongoose.models.RealEstateProject ||
  mongoose.model<IRealEstateProject>('RealEstateProject', RealEstateProjectSchema);
