import mongoose, { Schema, Document } from 'mongoose';

export type DentalStockTransferStatus = 'requested' | 'in_transit' | 'received' | 'cancelled';

export interface IDentalStockTransferItem {
  inventoryItemId: string;
  itemName: string;
  sku?: string;
  batchNumber?: string;
  quantity: number;
  unit?: string;
}

export interface IDentalStockTransfer extends Document {
  tenantId: string;
  fromBranchId: string;
  toBranchId: string;
  items: IDentalStockTransferItem[];
  status: DentalStockTransferStatus;
  requestedBy?: string;
  dispatchedAt?: Date;
  receivedAt?: Date;
  notes?: string;
  createdAt: Date;
  updatedAt: Date;
}

const DentalStockTransferItemSchema = new Schema<IDentalStockTransferItem>(
  {
    inventoryItemId: { type: String, required: true, trim: true },
    itemName: { type: String, required: true, trim: true },
    sku: { type: String, trim: true },
    batchNumber: { type: String, trim: true },
    quantity: { type: Number, required: true, min: 1 },
    unit: { type: String, trim: true }
  },
  { _id: false }
);

const DentalStockTransferSchema = new Schema<IDentalStockTransfer>(
  {
    tenantId: { type: String, required: true, index: true },
    fromBranchId: { type: String, required: true, trim: true, index: true },
    toBranchId: { type: String, required: true, trim: true, index: true },
    items: { type: [DentalStockTransferItemSchema], default: [] },
    status: {
      type: String,
      enum: ['requested', 'in_transit', 'received', 'cancelled'],
      default: 'requested',
      index: true
    },
    requestedBy: { type: String, trim: true },
    dispatchedAt: { type: Date },
    receivedAt: { type: Date },
    notes: { type: String, trim: true }
  },
  { timestamps: true }
);

DentalStockTransferSchema.index({ tenantId: 1, status: 1, createdAt: -1 });

export const DentalStockTransfer =
  (mongoose.models.DentalStockTransfer as mongoose.Model<IDentalStockTransfer>) ||
  mongoose.model<IDentalStockTransfer>('DentalStockTransfer', DentalStockTransferSchema);

export default DentalStockTransfer;
