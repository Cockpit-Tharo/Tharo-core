import mongoose, { Schema, Document } from 'mongoose';

export interface IWalletTransaction extends Document {
  tenantId: mongoose.Types.ObjectId;
  type: 'credit' | 'debit';
  amount: number;           // INR, always positive
  balanceBefore: number;
  balanceAfter: number;
  
  // Description & Reference
  description: string;      // e.g. "Template sent to +91987..." or "Manual recharge by admin"
  reference?: string;       // Razorpay payment ID, campaign ID, message ID etc.
  category: 'template_send' | 'campaign_charge' | 'manual_recharge' | 'auto_recharge' | 'refund' | 'adjustment' | 'telephony_call';
  
  // Linking
  campaignId?: mongoose.Types.ObjectId;
  messageId?: mongoose.Types.ObjectId;
  performedBy?: mongoose.Types.ObjectId; // User who triggered this

  createdAt: Date;
}

const WalletTransactionSchema = new Schema<IWalletTransaction>({
  tenantId: { type: Schema.Types.ObjectId, ref: 'Tenant', required: true, index: true },
  type: { type: String, enum: ['credit', 'debit'], required: true },
  amount: { type: Number, required: true, min: 0 },
  balanceBefore: { type: Number, required: true },
  balanceAfter: { type: Number, required: true },
  
  description: { type: String, required: true },
  reference: { type: String, index: true },
  category: {
    type: String,
    enum: ['template_send', 'campaign_charge', 'manual_recharge', 'auto_recharge', 'refund', 'adjustment', 'telephony_call'],
    required: true
  },
  
  campaignId: { type: Schema.Types.ObjectId, ref: 'BroadcastCampaign' },
  messageId: { type: Schema.Types.ObjectId, ref: 'Message' },
  performedBy: { type: Schema.Types.ObjectId, ref: 'User' }
}, { 
  timestamps: { createdAt: true, updatedAt: false } // Immutable :  never update a ledger entry
});

WalletTransactionSchema.index({ tenantId: 1, createdAt: -1 });
WalletTransactionSchema.index({ tenantId: 1, category: 1 });

export default mongoose.model<IWalletTransaction>('WalletTransaction', WalletTransactionSchema);
