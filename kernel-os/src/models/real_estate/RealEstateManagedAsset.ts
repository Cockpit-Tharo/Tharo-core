import mongoose, { Schema, Document } from 'mongoose';

export interface IManagedAssetRentEntry {
  monthKey: string;
  rentDue: number;
  maintenanceDue: number;
  collectedAmount: number;
  managementFeeDeducted: number;
  netOwnerPayout: number;
  status: 'Due' | 'Collected' | 'Disbursed to Owner' | 'Overdue';
  collectedAt?: Date;
  payoutRef?: string;
}

export interface IManagedAssetTicket {
  ticketId: string;
  title: string;
  category: 'Plumbing' | 'Electrical' | 'AC & Appliances' | 'Painting & Civil' | 'Society & Common Area';
  reportedBy: 'Tenant' | 'Owner' | 'CP Inspector';
  vendorName?: string;
  estimatedCost: number;
  ownerApproved: boolean;
  status: 'Open' | 'Awaiting Owner Approval' | 'In Progress' | 'Completed';
  createdAt: Date;
  resolvedAt?: Date;
}

export interface IRealEstateManagedAsset extends Document {
  tenantId: string;
  vertical: 'broker_os';
  assetCode: string;
  sourceDealId?: string;
  projectId?: string;
  projectName?: string;
  tower?: string;
  unitNumber: string;
  propertyTitle: string;
  ownerName: string;
  ownerPhone: string;
  ownerEmail?: string;
  ownerType: 'End-User' | 'Domestic Investor' | 'NRI Investor';
  nriFlag?: boolean;
  ownerTimezone?: string;
  ownerWhatsapp?: string;
  handoverStatus?: 'Pending Inspection' | 'Snagging Active' | 'Handed Over' | 'Leased';
  resaleOpportunityFlag?: boolean;
  mandateStatus:
    | 'Handover In Progress'
    | 'Ready to Occupy'
    | 'Managed Leasing'
    | 'Self-Occupied'
    | 'Resale Watch';
  leaseId?: string;
  managementFeePct: number;
  keyCustody: {
    status?: 'With Office' | 'With Owner' | 'With Tenant';
    keysHeldCount: number;
    accessCardsCount: number;
    parkingStickersCount: number;
    lockerSlot?: string;
    custodianName?: string;
    handedOverToOwnerAt?: Date;
  };
  snagClearanceStatus: 'Not Started' | 'Inspection Pending' | 'Open Snags' | 'Cleared';
  societyNocStatus: 'Not Applicable' | 'Pending Developer NOC' | 'Society Formed' | 'Share Certificate Issued';
  rentLedger: IManagedAssetRentEntry[];
  maintenanceTickets: IManagedAssetTicket[];
  resaleWatch?: {
    purchasePrice?: number;
    targetExitPrice?: number;
    holdSinceDate?: Date;
    targetExitDate?: Date;
    resaleMandateSigned?: boolean;
  };
  notes?: string;
  createdAt: Date;
  updatedAt: Date;
}

const ManagedAssetRentEntrySchema = new Schema<IManagedAssetRentEntry>(
  {
    monthKey: { type: String, required: true, trim: true },
    rentDue: { type: Number, default: 0, min: 0 },
    maintenanceDue: { type: Number, default: 0, min: 0 },
    collectedAmount: { type: Number, default: 0, min: 0 },
    managementFeeDeducted: { type: Number, default: 0, min: 0 },
    netOwnerPayout: { type: Number, default: 0, min: 0 },
    status: {
      type: String,
      enum: ['Due', 'Collected', 'Disbursed to Owner', 'Overdue'],
      default: 'Due'
    },
    collectedAt: { type: Date },
    payoutRef: { type: String, trim: true }
  },
  { _id: false }
);

const ManagedAssetTicketSchema = new Schema<IManagedAssetTicket>(
  {
    ticketId: { type: String, required: true, trim: true },
    title: { type: String, required: true, trim: true },
    category: {
      type: String,
      enum: ['Plumbing', 'Electrical', 'AC & Appliances', 'Painting & Civil', 'Society & Common Area'],
      default: 'Plumbing'
    },
    reportedBy: {
      type: String,
      enum: ['Tenant', 'Owner', 'CP Inspector'],
      default: 'Tenant'
    },
    vendorName: { type: String, trim: true },
    estimatedCost: { type: Number, default: 0, min: 0 },
    ownerApproved: { type: Boolean, default: false },
    status: {
      type: String,
      enum: ['Open', 'Awaiting Owner Approval', 'In Progress', 'Completed'],
      default: 'Open'
    },
    createdAt: { type: Date, default: Date.now },
    resolvedAt: { type: Date }
  },
  { _id: false }
);

const RealEstateManagedAssetSchema = new Schema<IRealEstateManagedAsset>(
  {
    tenantId: { type: String, required: true, index: true },
    vertical: { type: String, enum: ['broker_os'], default: 'broker_os', index: true },
    assetCode: { type: String, required: true, trim: true, index: true },
    sourceDealId: { type: String, trim: true, index: true, sparse: true },
    projectId: { type: String, trim: true },
    projectName: { type: String, trim: true },
    tower: { type: String, trim: true },
    unitNumber: { type: String, required: true, trim: true },
    propertyTitle: { type: String, required: true, trim: true },
    ownerName: { type: String, required: true, trim: true },
    ownerPhone: { type: String, required: true, trim: true },
    ownerEmail: { type: String, trim: true },
    ownerType: {
      type: String,
      enum: ['End-User', 'Domestic Investor', 'NRI Investor'],
      default: 'Domestic Investor'
    },
    nriFlag: { type: Boolean, default: false },
    ownerTimezone: { type: String, trim: true, default: 'IST (UTC+05:30)' },
    ownerWhatsapp: { type: String, trim: true },
    handoverStatus: {
      type: String,
      enum: ['Pending Inspection', 'Snagging Active', 'Handed Over', 'Leased'],
      default: 'Pending Inspection'
    },
    resaleOpportunityFlag: { type: Boolean, default: false },
    mandateStatus: {
      type: String,
      enum: ['Handover In Progress', 'Ready to Occupy', 'Managed Leasing', 'Self-Occupied', 'Resale Watch'],
      default: 'Handover In Progress'
    },
    leaseId: { type: String, trim: true },
    managementFeePct: { type: Number, default: 8, min: 0, max: 50 },
    keyCustody: {
      status: { type: String, enum: ['With Office', 'With Owner', 'With Tenant'], default: 'With Office' },
      keysHeldCount: { type: Number, default: 2, min: 0 },
      accessCardsCount: { type: Number, default: 2, min: 0 },
      parkingStickersCount: { type: Number, default: 1, min: 0 },
      lockerSlot: { type: String, trim: true },
      custodianName: { type: String, trim: true },
      handedOverToOwnerAt: { type: Date }
    },
    snagClearanceStatus: {
      type: String,
      enum: ['Not Started', 'Inspection Pending', 'Open Snags', 'Cleared'],
      default: 'Not Started'
    },
    societyNocStatus: {
      type: String,
      enum: ['Not Applicable', 'Pending Developer NOC', 'Society Formed', 'Share Certificate Issued'],
      default: 'Pending Developer NOC'
    },
    rentLedger: { type: [ManagedAssetRentEntrySchema], default: [] },
    maintenanceTickets: { type: [ManagedAssetTicketSchema], default: [] },
    resaleWatch: {
      purchasePrice: { type: Number, min: 0 },
      targetExitPrice: { type: Number, min: 0 },
      holdSinceDate: { type: Date },
      targetExitDate: { type: Date },
      resaleMandateSigned: { type: Boolean, default: false }
    },
    notes: { type: String, trim: true }
  },
  { timestamps: true }
);

RealEstateManagedAssetSchema.index({ tenantId: 1, vertical: 1, mandateStatus: 1 });

export default mongoose.models.RealEstateManagedAsset ||
  mongoose.model<IRealEstateManagedAsset>('RealEstateManagedAsset', RealEstateManagedAssetSchema);
