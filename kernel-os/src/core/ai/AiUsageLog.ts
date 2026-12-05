import mongoose, { Schema } from 'mongoose';

export type AiUsageMode =
  | 'auto_reply'
  | 'summary'
  | 'polish'
  | 'suggest_reply'
  | 'playground'
  | 'group_summary'
  | 'pipo_copilot'
  | 'voice_analysis';

export type AiKeySource = 'default_pipo' | 'byok';

export interface IAiUsageLog {
  tenantId: mongoose.Types.ObjectId;
  mode: AiUsageMode;
  keySource: AiKeySource;
  provider: string;
  model: string;
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
  creditsCharged: number;
  customerId?: mongoose.Types.ObjectId;
  handoffTriggered?: boolean;
  latencyMs?: number;
  createdAt: Date;
}

const AiUsageLogSchema = new Schema<IAiUsageLog>(
  {
    tenantId: { type: Schema.Types.ObjectId, ref: 'Tenant', required: true, index: true },
    mode: {
      type: String,
      enum: [
        'auto_reply',
        'summary',
        'polish',
        'suggest_reply',
        'playground',
        'group_summary',
        'pipo_copilot',
        'voice_analysis',
      ],
      required: true,
    },
    keySource: {
      type: String,
      enum: ['default_pipo', 'byok'],
      required: true,
    },
    provider: { type: String, required: true, trim: true },
    model: { type: String, required: true, trim: true },
    promptTokens: { type: Number, default: 0 },
    completionTokens: { type: Number, default: 0 },
    totalTokens: { type: Number, default: 0 },
    creditsCharged: { type: Number, default: 0 },
    customerId: { type: Schema.Types.ObjectId, ref: 'Customer' },
    handoffTriggered: { type: Boolean, default: false },
    latencyMs: { type: Number },
  },
  {
    timestamps: { createdAt: true, updatedAt: false },
  }
);

AiUsageLogSchema.index({ tenantId: 1, createdAt: -1 });

export const AiUsageLog = mongoose.model<IAiUsageLog>('AiUsageLog', AiUsageLogSchema);
export default AiUsageLog;
