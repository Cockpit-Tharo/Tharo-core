import mongoose, { Schema, Document } from 'mongoose';

export type DentalInventoryCategory = 
  | 'restorative'
  | 'endodontic'
  | 'surgical'
  | 'hygiene'
  | 'impression'
  | 'orthodontic'
  | 'anesthetic'
  | 'ppe_disposable';

export interface IDentalInventoryItem extends Document {
  tenantId: string;
  branchId: string;
  name: string;
  category: DentalInventoryCategory;
  sku?: string;
  currentStock: number;
  minAlertThreshold: number;
  unit: string;
  costPerUnit: number;
  isSellable?: boolean;
  sellingPrice?: number;
  supplierName?: string;
  batchNumber?: string;
  expiryDate?: Date;
  location?: string;
  lastRestockedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const DentalInventoryItemSchema = new Schema<IDentalInventoryItem>(
  {
    tenantId: { type: String, required: true, index: true },
    branchId: { type: String, required: true, default: 'branch_calicut', index: true },
    name: { type: String, required: true, trim: true },
    category: {
      type: String,
      enum: ['restorative', 'endodontic', 'surgical', 'hygiene', 'impression', 'orthodontic', 'anesthetic', 'ppe_disposable'],
      default: 'restorative',
      index: true
    },
    sku: { type: String, trim: true },
    currentStock: { type: Number, required: true, default: 0, min: 0 },
    minAlertThreshold: { type: Number, required: true, default: 5, min: 0 },
    unit: { type: String, required: true, default: 'boxes' },
    costPerUnit: { type: Number, required: true, min: 0 },
    isSellable: { type: Boolean, default: false, index: true },
    sellingPrice: { type: Number, min: 0 },
    supplierName: { type: String },
    batchNumber: { type: String },
    expiryDate: { type: Date },
    location: { type: String },
    lastRestockedAt: { type: Date, default: Date.now }
  },
  {
    timestamps: true
  }
);

DentalInventoryItemSchema.index({ tenantId: 1, branchId: 1, category: 1 });

export default mongoose.models.DentalInventoryItem ||
  mongoose.model<IDentalInventoryItem>('DentalInventoryItem', DentalInventoryItemSchema);

