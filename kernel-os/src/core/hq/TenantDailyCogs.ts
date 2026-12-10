import mongoose, { Schema, Document } from 'mongoose';

export interface ITenantDailyCogs extends Document {
  tenantId: mongoose.Types.ObjectId;
  dateKey: string; // YYYY-MM-DD (UTC)
  vertical: string;
  aiLlmCostUsd: number;
  aiLlmCostInr: number;
  aiLlmRequests: number;
  aiTotalTokens: number;
  sttCostUsd: number;
  sttCostInr: number;
  sttMinutes: number;
  telephonyCostInr: number;
  telephonyMinutes: number;
  telephonyCalls: number;
  whatsappCostInr: number;
  whatsappMessages: number;
  r2StorageBytesSnapshot: number;
  r2CostInr: number;
  totalVariableCogsInr: number;
  revenueSubscriptionInr: number;
  revenueWalletTopupInr: number;
  totalRevenueInr: number;
  grossMarginInr: number;
  grossMarginPct: number;
  fxRateSnapshot: number;
  computedAt: Date;
  createdAt: Date;
  updatedAt: Date;
}

const TenantDailyCogsSchema = new Schema<ITenantDailyCogs>(
  {
    tenantId: { type: Schema.Types.ObjectId, ref: 'Tenant', required: true, index: true },
    dateKey: { type: String, required: true, match: /^\d{4}-\d{2}-\d{2}$/ },
    vertical: { type: String, default: 'general', index: true },
    aiLlmCostUsd: { type: Number, default: 0 },
    aiLlmCostInr: { type: Number, default: 0 },
    aiLlmRequests: { type: Number, default: 0 },
    aiTotalTokens: { type: Number, default: 0 },
    sttCostUsd: { type: Number, default: 0 },
    sttCostInr: { type: Number, default: 0 },
    sttMinutes: { type: Number, default: 0 },
    telephonyCostInr: { type: Number, default: 0 },
    telephonyMinutes: { type: Number, default: 0 },
    telephonyCalls: { type: Number, default: 0 },
    whatsappCostInr: { type: Number, default: 0 },
    whatsappMessages: { type: Number, default: 0 },
    r2StorageBytesSnapshot: { type: Number, default: 0 },
    r2CostInr: { type: Number, default: 0 },
    totalVariableCogsInr: { type: Number, default: 0 },
    revenueSubscriptionInr: { type: Number, default: 0 },
    revenueWalletTopupInr: { type: Number, default: 0 },
    totalRevenueInr: { type: Number, default: 0 },
    grossMarginInr: { type: Number, default: 0 },
    grossMarginPct: { type: Number, default: 0 },
    fxRateSnapshot: { type: Number, default: 85 },
    computedAt: { type: Date, default: Date.now },
  },
  { timestamps: true }
);

TenantDailyCogsSchema.index({ tenantId: 1, dateKey: 1 }, { unique: true });
TenantDailyCogsSchema.index({ dateKey: -1, grossMarginInr: 1 });

export default mongoose.model<ITenantDailyCogs>('TenantDailyCogs', TenantDailyCogsSchema);
