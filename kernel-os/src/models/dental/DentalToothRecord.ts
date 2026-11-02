import mongoose, { Schema, Document } from 'mongoose';

export type ToothSurfaceState = 
  | 'sound' 
  | 'caries' 
  | 'restoration_composite' 
  | 'restoration_amalgam' 
  | 'fracture';

export type ToothClinicalCondition = 
  | 'healthy' 
  | 'caries' 
  | 'rct_active' 
  | 'rct_done' 
  | 'crown' 
  | 'bridge_abutment' 
  | 'implant' 
  | 'missing' 
  | 'impacted';

export interface IDentalToothRecord extends Document {
  tenantId: string;
  customerId: string;
  toothNumber: number; // FDI 11-48 (Permanent) or 51-85 (Primary/Pediatric)
  surfaces: {
    mesial: ToothSurfaceState;
    distal: ToothSurfaceState;
    occlusal: ToothSurfaceState;
    buccal: ToothSurfaceState;
    lingual: ToothSurfaceState;
  };
  condition: ToothClinicalCondition;
  notes?: string;
  updatedByDoctorId?: string;
  createdAt: Date;
  updatedAt: Date;
}

const DentalToothRecordSchema = new Schema<IDentalToothRecord>(
  {
    tenantId: { type: String, required: true, index: true },
    customerId: { type: String, required: true, index: true },
    toothNumber: { type: Number, required: true },
    surfaces: {
      mesial: { 
        type: String, 
        enum: ['sound', 'caries', 'restoration_composite', 'restoration_amalgam', 'fracture'], 
        default: 'sound' 
      },
      distal: { 
        type: String, 
        enum: ['sound', 'caries', 'restoration_composite', 'restoration_amalgam', 'fracture'], 
        default: 'sound' 
      },
      occlusal: { 
        type: String, 
        enum: ['sound', 'caries', 'restoration_composite', 'restoration_amalgam', 'fracture'], 
        default: 'sound' 
      },
      buccal: { 
        type: String, 
        enum: ['sound', 'caries', 'restoration_composite', 'restoration_amalgam', 'fracture'], 
        default: 'sound' 
      },
      lingual: { 
        type: String, 
        enum: ['sound', 'caries', 'restoration_composite', 'restoration_amalgam', 'fracture'], 
        default: 'sound' 
      }
    },
    condition: {
      type: String,
      enum: ['healthy', 'caries', 'rct_active', 'rct_done', 'crown', 'bridge_abutment', 'implant', 'missing', 'impacted'],
      default: 'healthy'
    },
    notes: { type: String, trim: true },
    updatedByDoctorId: { type: String, trim: true }
  },
  { timestamps: true }
);

// Unique compound index: One record per tooth per customer per tenant
DentalToothRecordSchema.index({ tenantId: 1, customerId: 1, toothNumber: 1 }, { unique: true });

export const DentalToothRecord = 
  (mongoose.models.DentalToothRecord as mongoose.Model<IDentalToothRecord>) || 
  mongoose.model<IDentalToothRecord>('DentalToothRecord', DentalToothRecordSchema);

export default DentalToothRecord;
