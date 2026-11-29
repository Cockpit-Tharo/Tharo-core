import mongoose, { Schema, Document } from 'mongoose';

export interface IRealEstateSnag extends Document {
  tenantId: string;
  vertical?: 'developer_os' | 'broker_os';
  managedAssetId?: string;
  reportedByName?: string;
  buyerSignedOffAt?: Date;
  projectId: string;
  projectName: string;
  tower: string;
  unitNumber: string;
  roomArea?: string;
  photoUrl?: string;
  title: string;
  category: 'MEP' | 'Civil & Masonry' | 'Painting & Finish' | 'Carpentry & Glazing' | 'Waterproofing' | 'RERA Compliance';
  severity: 'Critical' | 'Major' | 'Minor';
  status: 'Open' | 'In Remediation' | 'Verified Closed' | 'Reported' | 'Builder Assigned' | 'Fixed' | 'Verified';
  assignedContractor: string;
  dueDate?: Date;
  resolvedAt?: Date;
  notes?: string;
  createdAt: Date;
  updatedAt: Date;
}

const RealEstateSnagSchema = new Schema<IRealEstateSnag>(
  {
    tenantId: { type: String, required: true, index: true },
    vertical: { type: String, enum: ['developer_os', 'broker_os'], default: 'developer_os', index: true },
    managedAssetId: { type: String, trim: true, index: true },
    reportedByName: { type: String, trim: true },
    buyerSignedOffAt: { type: Date },
    projectId: { type: String, required: true, trim: true, index: true },
    projectName: { type: String, required: true, trim: true },
    tower: { type: String, required: true, trim: true, default: 'Tower A' },
    unitNumber: { type: String, required: true, trim: true },
    roomArea: { type: String, trim: true },
    photoUrl: { type: String, trim: true },
    title: { type: String, required: true, trim: true },
    category: {
      type: String,
      enum: ['MEP', 'Civil & Masonry', 'Painting & Finish', 'Carpentry & Glazing', 'Waterproofing', 'RERA Compliance'],
      default: 'Civil & Masonry'
    },
    severity: {
      type: String,
      enum: ['Critical', 'Major', 'Minor'],
      default: 'Major'
    },
    status: {
      type: String,
      enum: ['Open', 'In Remediation', 'Verified Closed', 'Reported', 'Builder Assigned', 'Fixed', 'Verified'],
      default: 'Open'
    },
    assignedContractor: { type: String, required: true, trim: true },
    dueDate: { type: Date },
    resolvedAt: { type: Date },
    notes: { type: String, trim: true }
  },
  { timestamps: true }
);

RealEstateSnagSchema.index({ tenantId: 1, projectName: 1, status: 1 });

export default mongoose.models.RealEstateSnag ||
  mongoose.model<IRealEstateSnag>('RealEstateSnag', RealEstateSnagSchema);
