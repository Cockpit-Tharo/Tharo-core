import mongoose, { Schema, Document } from 'mongoose';

export interface IDentalServiceConsumable {
  inventoryItemId: string;
  itemName: string;
  quantityPerProcedure: number;
}

export interface IDentalService extends Document {
  tenantId: string;
  name: string;
  category: string;
  code?: string;
  description?: string;
  durationMinutes: number;
  price: number;
  costPrice?: number;
  commissionRate?: number;
  consumablesUsed?: IDentalServiceConsumable[];
  isActive: boolean;
  isPopular?: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const DentalServiceConsumableSchema = new Schema<IDentalServiceConsumable>(
  {
    inventoryItemId: { type: String, required: true, trim: true },
    itemName: { type: String, required: true, trim: true },
    quantityPerProcedure: { type: Number, required: true, min: 0.01, default: 1 }
  },
  { _id: false }
);

const DentalServiceSchema = new Schema<IDentalService>(
  {
    tenantId: { type: String, required: true, index: true },
    name: { type: String, required: true, trim: true },
    category: { type: String, required: true, default: 'General & Consultation', index: true },
    code: { type: String, trim: true },
    description: { type: String },
    durationMinutes: { type: Number, required: true, default: 30 },
    price: { type: Number, required: true, min: 0 },
    costPrice: { type: Number, default: 0, min: 0 },
    commissionRate: { type: Number, default: 15, min: 0, max: 100 },
    consumablesUsed: { type: [DentalServiceConsumableSchema], default: [] },
    isActive: { type: Boolean, default: true, index: true },
    isPopular: { type: Boolean, default: false }
  },
  {
    timestamps: true
  }
);

DentalServiceSchema.index({ tenantId: 1, isActive: 1, category: 1 });

export default (mongoose.models.DentalService as mongoose.Model<IDentalService>) ||
  mongoose.model<IDentalService>('DentalService', DentalServiceSchema);

