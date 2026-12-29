import { Schema, Document, Types } from 'mongoose';
import { getWeddingModel } from '../db/weddingConnection';

export type WeddingAiFeature =
  | 'ocr'
  | 'pipo_copilot'
  | 'pipo_guest_concierge'
  | 'contact_cleaner';

export interface IWeddingAiUsageLedger extends Document {
  agencyId?: Types.ObjectId | null;
  weddingId?: Types.ObjectId | null;
  feature: WeddingAiFeature;
  modelName: string;
  promptTokens: number;
  candidatesTokens: number;
  totalTokens: number;
  estimatedCostUsd: number;
  estimatedCostInr: number;
  isMock: boolean;
  status: 'ok' | 'error';
  errorMessage?: string;
  createdAt: Date;
}

const WeddingAiUsageLedgerSchema = new Schema<IWeddingAiUsageLedger>(
  {
    agencyId: { type: Schema.Types.ObjectId, index: true, default: null },
    weddingId: { type: Schema.Types.ObjectId, index: true, default: null },
    feature: {
      type: String,
      enum: ['ocr', 'pipo_copilot', 'pipo_guest_concierge', 'contact_cleaner'],
      required: true,
      index: true,
    },
    modelName: { type: String, required: true, trim: true },
    promptTokens: { type: Number, default: 0, min: 0 },
    candidatesTokens: { type: Number, default: 0, min: 0 },
    totalTokens: { type: Number, default: 0, min: 0 },
    estimatedCostUsd: { type: Number, default: 0, min: 0 },
    estimatedCostInr: { type: Number, default: 0, min: 0 },
    isMock: { type: Boolean, default: false },
    status: { type: String, enum: ['ok', 'error'], default: 'ok' },
    errorMessage: { type: String, trim: true },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

WeddingAiUsageLedgerSchema.index({ agencyId: 1, createdAt: -1 });
WeddingAiUsageLedgerSchema.index({ createdAt: 1 }, { expireAfterSeconds: 365 * 24 * 60 * 60 });

export default function getWeddingAiUsageLedgerModel() {
  return getWeddingModel<IWeddingAiUsageLedger>(
    'WeddingAiUsageLedger',
    WeddingAiUsageLedgerSchema,
    'aiUsageLedger'
  );
}

/**
 * Computes conservative USD/INR cost estimates from Gemini `usageMetadata`
 * (Flash-Lite rates: ~$0.10/1M input tokens, ~$0.40/1M output tokens, INR ₹85/$).
 */
export async function recordWeddingAiUsage(input: {
  agencyId?: string | null;
  weddingId?: string | null;
  feature: WeddingAiFeature;
  model: string;
  usageMetadata?: {
    promptTokenCount?: number;
    candidatesTokenCount?: number;
    totalTokenCount?: number;
  } | null;
  isMock?: boolean;
  status?: 'ok' | 'error';
  errorMessage?: string;
}): Promise<void> {
  try {
    const promptTokens = Math.max(0, Number(input.usageMetadata?.promptTokenCount || 0));
    const candidatesTokens = Math.max(0, Number(input.usageMetadata?.candidatesTokenCount || 0));
    const totalTokens = Math.max(
      promptTokens + candidatesTokens,
      Number(input.usageMetadata?.totalTokenCount || 0)
    );
    const estimatedCostUsd = Number(
      ((promptTokens / 1_000_000) * 0.1 + (candidatesTokens / 1_000_000) * 0.4).toFixed(6)
    );
    const estimatedCostInr = Number((estimatedCostUsd * 85).toFixed(4));
    const Ledger = getWeddingAiUsageLedgerModel();
    await Ledger.create({
      agencyId: input.agencyId && Types.ObjectId.isValid(input.agencyId) ? input.agencyId : null,
      weddingId: input.weddingId && Types.ObjectId.isValid(input.weddingId) ? input.weddingId : null,
      feature: input.feature,
      modelName: String(input.model || 'gemini-3.1-flash-lite-preview').slice(0, 80),
      promptTokens,
      candidatesTokens,
      totalTokens,
      estimatedCostUsd,
      estimatedCostInr,
      isMock: Boolean(input.isMock),
      status: input.status || 'ok',
      errorMessage: input.errorMessage ? String(input.errorMessage).slice(0, 240) : undefined,
    });
  } catch {
    // Telemetry ledger writes must never break the user-facing AI flow
  }
}
