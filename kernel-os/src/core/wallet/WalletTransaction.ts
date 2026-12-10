import mongoose, { Schema, Document } from 'mongoose';

export type WalletTransactionCategory =
  | 'template_send'
  | 'campaign_charge'
  | 'manual_recharge'
  | 'auto_recharge'
  | 'refund'
  | 'adjustment'
  | 'telephony_call'
  | 'pipo_credit_pack'
  | 'pipo_branch_allocate'
  | 'pipo_branch_reclaim'
  | 'pipo_text_cmd'
  | 'pipo_voice_cmd'
  | 'pipo_qa'
  | 'pipo_whatsapp_autoreply'
  | 'pipo_manual_mic'
  | 'call_recording_upload'
  | 'calling_credit_pack'
  | 'calling_did_rental';

export interface IWalletTransaction extends Document {
  tenantId: mongoose.Types.ObjectId;
  walletScope: 'inr' | 'pipo_credits' | 'calling_credits';
  type: 'credit' | 'debit';
  amount: number;           // INR or credits (always positive)
  creditsDelta?: number;
  packPriceInr?: number;
  balanceBefore: number;
  balanceAfter: number;
  
  // Description & Reference
  description: string;      // e.g. "Template sent to +91987..." or "Manual recharge by admin"
  reference?: string;       // Razorpay payment ID, campaign ID, message ID etc.
  category: WalletTransactionCategory;
  
  // Linking
  branchId?: string;
  campaignId?: mongoose.Types.ObjectId;
  messageId?: mongoose.Types.ObjectId;
  performedBy?: mongoose.Types.ObjectId; // User who triggered this

  createdAt: Date;
}

const WalletTransactionSchema = new Schema<IWalletTransaction>({
  tenantId: { type: Schema.Types.ObjectId, ref: 'Tenant', required: true, index: true },
  walletScope: {
    type: String,
    enum: ['inr', 'pipo_credits', 'calling_credits'],
    default: 'inr',
    index: true
  },
  type: { type: String, enum: ['credit', 'debit'], required: true },
  amount: { type: Number, required: true, min: 0 },
  creditsDelta: { type: Number },
  packPriceInr: { type: Number },
  balanceBefore: { type: Number, required: true },
  balanceAfter: { type: Number, required: true },
  
  description: { type: String, required: true },
  reference: { type: String, index: true },
  category: {
    type: String,
    enum: [
      'template_send',
      'campaign_charge',
      'manual_recharge',
      'auto_recharge',
      'refund',
      'adjustment',
      'telephony_call',
      'pipo_credit_pack',
      'pipo_branch_allocate',
      'pipo_branch_reclaim',
      'pipo_text_cmd',
      'pipo_voice_cmd',
      'pipo_qa',
      'pipo_whatsapp_autoreply',
      'pipo_manual_mic',
      'call_recording_upload',
      'calling_credit_pack',
      'calling_did_rental'
    ],
    required: true
  },
  
  branchId: { type: String, trim: true, index: true },
  campaignId: { type: Schema.Types.ObjectId, ref: 'BroadcastCampaign' },
  messageId: { type: Schema.Types.ObjectId, ref: 'Message' },
  performedBy: { type: Schema.Types.ObjectId, ref: 'User' }
}, { 
  timestamps: { createdAt: true, updatedAt: false } // Immutable :  never update a ledger entry
});

WalletTransactionSchema.index({ tenantId: 1, createdAt: -1 });
WalletTransactionSchema.index({ tenantId: 1, walletScope: 1, createdAt: -1 });
WalletTransactionSchema.index({ tenantId: 1, reference: 1 }, { sparse: true });
WalletTransactionSchema.index({ tenantId: 1, category: 1 });

export default mongoose.model<IWalletTransaction>('WalletTransaction', WalletTransactionSchema);
