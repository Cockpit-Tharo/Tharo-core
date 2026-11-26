import mongoose, { Schema, Document } from 'mongoose';

export interface IRealEstateOffer {
  offeredBy: 'Buyer' | 'Developer' | 'Seller';
  amount: number;
  terms?: string;
  date: Date;
  status: 'Pending' | 'Accepted' | 'Rejected' | 'Countered';
}

export interface IRealEstateDeal extends Document {
  tenantId: string;
  vertical?: 'developer_os' | 'broker_os';
  dealNumber: string;
  allotmentNumber?: string;
  bbaStatus?: 'Draft' | 'Sent for Signature' | 'Executed';
  unitId?: string;
  projectId?: string;
  projectName?: string;
  unitNumber?: string;
  clientName: string;
  clientPhone: string;
  clientEmail?: string;
  agentName: string;
  channelPartnerName?: string;
  propertyOrUnitTitle: string;
  dealType: 'Sale' | 'Lease' | 'Off-Plan Booking';
  dealValue: number;
  totalPaid?: number;
  commissionPercentage: number;
  grossCommission: number;
  currency: 'AED' | 'INR';
  stage: 'Qualified' | 'Proposal' | 'Negotiation' | 'Token Received' | 'Agreement Executed' | 'Closed Won' | 'Closed Lost';
  country: 'AE' | 'IN' | 'GLOBAL';
  offers: IRealEstateOffer[];
  expectedCloseDate: Date;
  notes?: string;

  // ── Indian Brokerage ERP Fields ──
  dealCategory?: 'Primary Developer' | 'Resale' | 'Commercial' | 'Rental' | 'Plot / Land';
  tokenAmount?: number;
  tokenReceivedAt?: Date;
  tokenExpiresAt?: Date;
  preBbaCapOverrideApprovedBy?: string;
  circleRateValue?: number;
  legalClearanceSummary?: {
    totalRequired: number;
    verifiedCount: number;
    status: 'Incomplete' | 'Cleared' | 'Flagged';
  };
  legalChecklist?: Array<{
    docKey: string;
    label: string;
    status: 'Pending' | 'Verified' | 'Issue Flagged' | 'N/A';
    referenceNo?: string;
    verifiedAt?: Date;
    documentUrl?: string;
    notes?: string;
    required: boolean;
  }>;
  tenPointChecklist?: Array<{
    pointKey: string;
    title: string;
    verified: boolean;
    notes?: string;
  }>;
  coBroker?: {
    isCoBrokered?: boolean;
    partnerBrokerName?: string;
    partnerReraId?: string;
    splitRatio?: string;
    splitLockedAt?: Date;
    agreementHash?: string;
  };
  developerTaggingRecord?: {
    isDeveloperTagged?: boolean;
    developerName?: string;
    taggedAt?: Date;
    certificateHash?: string;
    proofDocumentUrl?: string;
  };
  tranches?: Array<{
    trancheNumber: number;
    name: string;
    percentage: number;
    amount: number;
    status: 'Pending' | 'Due' | 'Disbursed';
  }>;

  // ── Channel Partner Post-Booking & Asset Conversion Fields ──
  mandateId?: string;
  subBrokerId?: string;
  subBrokerName?: string;
  subBrokerSplitPct?: number;
  homeLoan?: {
    required?: boolean;
    bankName?: string;
    dsaName?: string;
    dsaPhone?: string;
    stage?: 'Not Started' | 'Docs Collected' | 'Bank Logged In' | 'Sanctioned' | 'Legal & Tech Done' | 'Disbursed';
    sanctionedAmount?: number;
    applicationRef?: string;
    updatedAt?: Date;
  };
  registrationMilestone?: {
    allotmentIssuedAt?: Date;
    bbaExecutedAt?: Date;
    stampDutyPaid?: boolean;
    stampDutyAmount?: number;
    subRegistrarSlotAt?: Date;
    registeredAt?: Date;
    registrationNumber?: string;
  };
  possessionStatus?:
    | 'Pre-Handover'
    | 'Snagging Scheduled'
    | 'Snagging Cleared'
    | 'Keys Handed Over'
    | 'Converted to Managed Asset';
  managedAssetId?: string;

  createdAt: Date;
  updatedAt: Date;
}

const RealEstateOfferSchema = new Schema<IRealEstateOffer>(
  {
    offeredBy: { type: String, enum: ['Buyer', 'Developer', 'Seller'], required: true },
    amount: { type: Number, required: true },
    terms: { type: String },
    date: { type: Date, default: Date.now },
    status: { type: String, enum: ['Pending', 'Accepted', 'Rejected', 'Countered'], default: 'Pending' }
  },
  { _id: false }
);

const RealEstateDealSchema = new Schema<IRealEstateDeal>(
  {
    tenantId: { type: String, required: true, index: true },
    vertical: { type: String, enum: ['developer_os', 'broker_os'], default: 'developer_os', index: true },
    dealNumber: { type: String, required: true, trim: true, index: true },
    allotmentNumber: { type: String, trim: true },
    bbaStatus: {
      type: String,
      enum: ['Draft', 'Sent for Signature', 'Executed'],
      default: 'Draft'
    },
    unitId: { type: String, trim: true },
    projectId: { type: String, trim: true },
    projectName: { type: String, trim: true },
    unitNumber: { type: String, trim: true },
    clientName: { type: String, required: true },
    clientPhone: { type: String, required: true },
    clientEmail: { type: String, trim: true },
    agentName: { type: String, required: true },
    channelPartnerName: { type: String, trim: true },
    propertyOrUnitTitle: { type: String, required: true },
    dealType: {
      type: String,
      enum: ['Sale', 'Lease', 'Off-Plan Booking'],
      default: 'Sale'
    },
    dealValue: { type: Number, required: true, min: 0 },
    totalPaid: { type: Number, default: 0, min: 0 },
    commissionPercentage: { type: Number, default: 2, min: 0, max: 25 },
    grossCommission: { type: Number, required: true, min: 0 },
    currency: { type: String, enum: ['AED', 'INR'], default: 'INR' },
    stage: {
      type: String,
      enum: ['Qualified', 'Proposal', 'Negotiation', 'Token Received', 'Agreement Executed', 'Closed Won', 'Closed Lost'],
      default: 'Qualified'
    },
    country: { type: String, enum: ['AE', 'IN', 'GLOBAL'], default: 'IN' },
    offers: [RealEstateOfferSchema],
    expectedCloseDate: { type: Date, required: true },
    notes: { type: String },

    dealCategory: {
      type: String,
      enum: ['Primary Developer', 'Resale', 'Commercial', 'Rental', 'Plot / Land'],
      default: 'Primary Developer'
    },
    tokenAmount: { type: Number, min: 0, default: 0 },
    tokenReceivedAt: { type: Date },
    tokenExpiresAt: { type: Date },
    preBbaCapOverrideApprovedBy: { type: String, trim: true },
    circleRateValue: { type: Number, min: 0 },
    legalClearanceSummary: {
      totalRequired: { type: Number, default: 0 },
      verifiedCount: { type: Number, default: 0 },
      status: {
        type: String,
        enum: ['Incomplete', 'Cleared', 'Flagged'],
        default: 'Incomplete'
      }
    },
    legalChecklist: [
      {
        docKey: { type: String, required: true, trim: true },
        label: { type: String, required: true, trim: true },
        status: {
          type: String,
          enum: ['Pending', 'Verified', 'Issue Flagged', 'N/A'],
          default: 'Pending'
        },
        referenceNo: { type: String, trim: true },
        verifiedAt: { type: Date },
        documentUrl: { type: String, trim: true },
        notes: { type: String, trim: true },
        required: { type: Boolean, default: true }
      }
    ],
    tenPointChecklist: [
      {
        pointKey: { type: String, required: true, trim: true },
        title: { type: String, required: true, trim: true },
        verified: { type: Boolean, default: false },
        notes: { type: String, trim: true }
      }
    ],
    coBroker: {
      isCoBrokered: { type: Boolean, default: false },
      partnerBrokerName: { type: String },
      partnerReraId: { type: String },
      splitRatio: { type: String, default: '50:50' },
      splitLockedAt: { type: Date },
      agreementHash: { type: String }
    },
    developerTaggingRecord: {
      isDeveloperTagged: { type: Boolean, default: false },
      developerName: { type: String },
      taggedAt: { type: Date },
      certificateHash: { type: String },
      proofDocumentUrl: { type: String }
    },
    tranches: [
      {
        trancheNumber: { type: Number },
        name: { type: String },
        percentage: { type: Number },
        amount: { type: Number },
        status: { type: String, enum: ['Pending', 'Due', 'Disbursed'], default: 'Pending' }
      }
    ],
    mandateId: { type: String, trim: true, index: true },
    subBrokerId: { type: String, trim: true, index: true },
    subBrokerName: { type: String, trim: true },
    subBrokerSplitPct: { type: Number, min: 0, max: 100 },
    homeLoan: {
      required: { type: Boolean, default: false },
      bankName: { type: String, trim: true },
      dsaName: { type: String, trim: true },
      dsaPhone: { type: String, trim: true },
      stage: {
        type: String,
        enum: ['Not Started', 'Docs Collected', 'Bank Logged In', 'Sanctioned', 'Legal & Tech Done', 'Disbursed'],
        default: 'Not Started'
      },
      sanctionedAmount: { type: Number, min: 0 },
      applicationRef: { type: String, trim: true },
      updatedAt: { type: Date }
    },
    registrationMilestone: {
      allotmentIssuedAt: { type: Date },
      bbaExecutedAt: { type: Date },
      stampDutyPaid: { type: Boolean, default: false },
      stampDutyAmount: { type: Number, min: 0 },
      subRegistrarSlotAt: { type: Date },
      registeredAt: { type: Date },
      registrationNumber: { type: String, trim: true }
    },
    possessionStatus: {
      type: String,
      enum: ['Pre-Handover', 'Snagging Scheduled', 'Snagging Cleared', 'Keys Handed Over', 'Converted to Managed Asset'],
      default: 'Pre-Handover'
    },
    managedAssetId: { type: String, trim: true }
  },
  { timestamps: true }
);

export default mongoose.models.RealEstateDeal ||
  mongoose.model<IRealEstateDeal>('RealEstateDeal', RealEstateDealSchema);
