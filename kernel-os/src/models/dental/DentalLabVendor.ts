import mongoose, { Schema, Document } from 'mongoose';

export type DentalLabVendorCategory = 'dental_lab' | 'dental_materials' | 'pharma' | 'equipment';

export interface IDentalVendorPayment {
  amount: number;
  mode: string;
  reference?: string;
  paidAt: Date;
  notes?: string;
}

export interface IDentalLabVendor extends Document {
  tenantId: string;
  name: string;
  category: DentalLabVendorCategory;
  contactPerson?: string;
  phone?: string;
  city?: string;
  turnaroundDays: number;
  specialties: string[];
  outstandingPayables: number;
  rating: number;
  payments: IDentalVendorPayment[];
  createdAt: Date;
  updatedAt: Date;
}

const DentalVendorPaymentSchema = new Schema<IDentalVendorPayment>(
  {
    amount: { type: Number, required: true, min: 0 },
    mode: { type: String, default: 'bank_transfer', trim: true },
    reference: { type: String, trim: true },
    paidAt: { type: Date, default: Date.now },
    notes: { type: String, trim: true }
  },
  { _id: false }
);

const DentalLabVendorSchema = new Schema<IDentalLabVendor>(
  {
    tenantId: { type: String, required: true, index: true },
    name: { type: String, required: true, trim: true },
    category: {
      type: String,
      enum: ['dental_lab', 'dental_materials', 'pharma', 'equipment'],
      default: 'dental_lab',
      index: true
    },
    contactPerson: { type: String, trim: true },
    phone: { type: String, trim: true },
    city: { type: String, trim: true },
    turnaroundDays: { type: Number, default: 3, min: 0 },
    specialties: [{ type: String, trim: true }],
    outstandingPayables: { type: Number, default: 0, min: 0 },
    rating: { type: Number, default: 4.8, min: 0, max: 5 },
    payments: { type: [DentalVendorPaymentSchema], default: [] }
  },
  { timestamps: true }
);

DentalLabVendorSchema.index({ tenantId: 1, category: 1 });

export const DentalLabVendor =
  (mongoose.models.DentalLabVendor as mongoose.Model<IDentalLabVendor>) ||
  mongoose.model<IDentalLabVendor>('DentalLabVendor', DentalLabVendorSchema);

export default DentalLabVendor;
