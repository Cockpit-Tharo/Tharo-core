import mongoose, { Schema, Document } from 'mongoose';

export interface ICommissionTranche {
  trancheNumber: number;
  name: string;
  percentage: number;
  amount: number;
  dueMilestone: string;
  status: 'Pending' | 'Due' | 'Overdue' | 'Received' | 'Clawed Back';
  dueDate?: Date;
  receivedDate?: Date;
  invoiceNumber?: string;
}

export interface IDealExpense {
  expenseId: string;
  category: 'Fuel/Travel' | 'Client Dining' | 'Site Branding' | 'Legal/Documentation' | 'Other';
  description: string;
  amount: number;
  receiptUrl?: string;
  date: Date;
}

export interface IRealEstateCommission extends Document {
  tenantId: string;
  vertical?: 'developer_os' | 'broker_os';
  dealId?: string;
  dealNumber: string;
  clientName: string;
  propertyTitle: string;
  developerName?: string;
  dealValue: number;
  commissionPercentage?: number;
  expectedAmount?: number;
  receivedAmount?: number;
  ledgerStatus?: 'Expected' | 'Invoiced' | 'Received';
  invoiceRef?: string;
  payoutRefNote?: string;
  agencyShareAmount?: number;
  advisorShareAmount?: number;
  subBrokerShareAmount?: number;
  grossCommission: number;
  agentName: string;
  agentSharePercentage: number;
  agentPayout: number;
  teamLeadOverride: number;
  brokerageRetention: number;
  tdsDeduction: number;
  currency: 'AED' | 'INR';
  payoutStatus: 'Pending Approval' | 'Approved' | 'Disbursed';
  disbursedAt?: Date;

  // ── Indian Brokerage ERP Enhancements ──
  tranches: ICommissionTranche[];
  gstDetails?: {
    gstType?: 'CGST+SGST' | 'IGST';
    gstRate: number;
    gstAmount: number;
    cgst?: number;
    sgst?: number;
    igst?: number;
    invoiceNumber?: string;
    invoiceUrl?: string;
  };
  tdsDetails?: {
    section: '194H' | '194M';
    rate: number;
    amount: number;
    form26asStatus: 'Matched' | 'Pending' | 'Disputed';
    tanNumber?: string;
  };
  expenses: IDealExpense[];
  netProfit: number;
  ancillary?: {
    homeLoanDsaPayout?: number;
    interiorReferralPayout?: number;
    legalRegistrationFee?: number;
    totalAncillaryRevenue?: number;
  };
  coBroker?: {
    partnerBrokerName?: string;
    partnerReraId?: string;
    splitPercentage?: number;
    payoutAmount?: number;
    agreementHash?: string;
  };
  subBrokerSplit?: {
    subBrokerId?: string;
    subBrokerName?: string;
    splitPercentage?: number;
    grossShare?: number;
    tdsDeducted?: number;
    netPayable?: number;
    status?: 'Pending' | 'Released';
  };

  createdAt: Date;
  updatedAt: Date;
}

const CommissionTrancheSchema = new Schema<ICommissionTranche>(
  {
    trancheNumber: { type: Number, required: true },
    name: { type: String, required: true },
    percentage: { type: Number, required: true },
    amount: { type: Number, required: true },
    dueMilestone: { type: String, required: true },
    status: {
      type: String,
      enum: ['Pending', 'Due', 'Overdue', 'Received', 'Clawed Back'],
      default: 'Pending'
    },
    dueDate: { type: Date },
    receivedDate: { type: Date },
    invoiceNumber: { type: String }
  },
  { _id: false }
);

const DealExpenseSchema = new Schema<IDealExpense>(
  {
    expenseId: { type: String, required: true },
    category: {
      type: String,
      enum: ['Fuel/Travel', 'Client Dining', 'Site Branding', 'Legal/Documentation', 'Other'],
      default: 'Fuel/Travel'
    },
    description: { type: String, required: true },
    amount: { type: Number, required: true },
    receiptUrl: { type: String },
    date: { type: Date, default: Date.now }
  },
  { _id: false }
);

const RealEstateCommissionSchema = new Schema<IRealEstateCommission>(
  {
    tenantId: { type: String, required: true, index: true },
    vertical: { type: String, enum: ['developer_os', 'broker_os'], default: 'broker_os', index: true },
    dealId: { type: String, trim: true, index: true },
    dealNumber: { type: String, required: true, trim: true, index: true },
    clientName: { type: String, required: true },
    propertyTitle: { type: String, required: true },
    developerName: { type: String, trim: true },
    dealValue: { type: Number, required: true },
    commissionPercentage: { type: Number, default: 2 },
    expectedAmount: { type: Number, default: 0 },
    receivedAmount: { type: Number, default: 0 },
    ledgerStatus: {
      type: String,
      enum: ['Expected', 'Invoiced', 'Received'],
      default: 'Expected'
    },
    invoiceRef: { type: String, trim: true },
    payoutRefNote: { type: String, trim: true },
    agencyShareAmount: { type: Number, default: 0 },
    advisorShareAmount: { type: Number, default: 0 },
    subBrokerShareAmount: { type: Number, default: 0 },
    grossCommission: { type: Number, required: true },
    agentName: { type: String, required: true },
    agentSharePercentage: { type: Number, required: true },
    agentPayout: { type: Number, required: true },
    teamLeadOverride: { type: Number, default: 0 },
    brokerageRetention: { type: Number, required: true },
    tdsDeduction: { type: Number, default: 0 },
    currency: { type: String, enum: ['AED', 'INR'], default: 'INR' },
    payoutStatus: {
      type: String,
      enum: ['Pending Approval', 'Approved', 'Disbursed'],
      default: 'Pending Approval'
    },
    disbursedAt: { type: Date },

    // ERP Fields
    tranches: { type: [CommissionTrancheSchema], default: [] },
    gstDetails: {
      gstType: { type: String, enum: ['CGST+SGST', 'IGST'], default: 'CGST+SGST' },
      gstRate: { type: Number, default: 18 },
      gstAmount: { type: Number, default: 0 },
      cgst: { type: Number, default: 0 },
      sgst: { type: Number, default: 0 },
      igst: { type: Number, default: 0 },
      invoiceNumber: { type: String },
      invoiceUrl: { type: String }
    },
    tdsDetails: {
      section: { type: String, enum: ['194H', '194M'], default: '194H' },
      rate: { type: Number, default: 5 },
      amount: { type: Number, default: 0 },
      form26asStatus: {
        type: String,
        enum: ['Matched', 'Pending', 'Disputed'],
        default: 'Pending'
      },
      tanNumber: { type: String }
    },
    expenses: { type: [DealExpenseSchema], default: [] },
    netProfit: { type: Number, default: 0 },
    ancillary: {
      homeLoanDsaPayout: { type: Number, default: 0 },
      interiorReferralPayout: { type: Number, default: 0 },
      legalRegistrationFee: { type: Number, default: 0 },
      totalAncillaryRevenue: { type: Number, default: 0 }
    },
    coBroker: {
      partnerBrokerName: { type: String },
      partnerReraId: { type: String },
      splitPercentage: { type: Number, default: 0 },
      payoutAmount: { type: Number, default: 0 },
      agreementHash: { type: String }
    },
    subBrokerSplit: {
      subBrokerId: { type: String, trim: true },
      subBrokerName: { type: String, trim: true },
      splitPercentage: { type: Number, default: 0 },
      grossShare: { type: Number, default: 0 },
      tdsDeducted: { type: Number, default: 0 },
      netPayable: { type: Number, default: 0 },
      status: { type: String, enum: ['Pending', 'Released'], default: 'Pending' }
    }
  },
  { timestamps: true }
);

export default mongoose.models.RealEstateCommission ||
  mongoose.model<IRealEstateCommission>('RealEstateCommission', RealEstateCommissionSchema);
