import mongoose, { Schema, Document } from 'mongoose';
import { tenantQueryPlugin } from '../../core/auth/tenantQueryPlugin';

export type CallSentiment =
  | 'POSITIVE'
  | 'NEUTRAL'
  | 'FRUSTRATED'
  | 'HIGH_BUYING_INTENT'
  | 'URGENT_ESCALATION';

export type CallMode = 'twilio' | 'plivo' | 'manual' | 'whatsapp_voip';
export type CallChannel = 'TWILIO_PSTN' | 'PLIVO_WEBRTC' | 'PLIVO_SIM_BRIDGE' | 'WHATSAPP_CALLING' | 'MANUAL_PHONE' | 'MANUAL_UPLOAD';
export type CallTranscriptionStatus = 'none' | 'pending' | 'processing' | 'completed' | 'failed';
export type CallOutcome =
  | 'Connected'
  | 'Callback Requested'
  | 'Site Visit Booked'
  | 'Interested'
  | 'No Answer'
  | 'Busy'
  | 'Not Interested'
  | 'Wrong Number'
  | 'Voicemail';

export interface ICallRecord extends Document {
  tenantId: mongoose.Types.ObjectId;
  vertical: 'developer_os' | 'broker_os' | 'salon' | 'dental' | 'general';
  leadId?: mongoose.Types.ObjectId;
  customerId?: mongoose.Types.ObjectId;
  phone: string;
  contactName?: string;
  mode: CallMode;
  channel: CallChannel;
  direction: 'inbound' | 'outbound';
  callSid?: string;
  recordingSid?: string;
  recordingUrl?: string;
  status: 'initiated' | 'ringing' | 'in-progress' | 'completed' | 'busy' | 'no-answer' | 'failed' | 'canceled';
  outcome?: CallOutcome | string;
  durationSeconds: number;
  billedMinutes: number;
  cost: number;
  creditsCharged?: number;
  walletScope?: 'inr' | 'calling_credits' | 'pipo_credits';
  walletDebited: boolean;
  transcriptionStatus: CallTranscriptionStatus;
  transcript?: string;
  summary?: string;
  summaryBullets: string[];
  sentiment: CallSentiment;
  suggestedStage?: string;
  suggestedSegments: string[];
  detectedBudget?: string;
  detectedProject?: string;
  actionItems: string[];
  notes?: string;
  nextFollowUpAt?: Date;
  agentId?: string;
  agentName?: string;
  chatMessageId?: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const CallRecordSchema = new Schema<ICallRecord>(
  {
    tenantId: { type: Schema.Types.ObjectId, ref: 'Tenant', required: true, index: true },
    vertical: {
      type: String,
      enum: ['developer_os', 'broker_os', 'salon', 'dental', 'general'],
      default: 'developer_os',
      index: true
    },
    leadId: { type: Schema.Types.ObjectId, ref: 'RealEstateLead', index: true },
    customerId: { type: Schema.Types.ObjectId, ref: 'Customer', index: true },
    phone: { type: String, required: true, trim: true, index: true },
    contactName: { type: String, trim: true },
    mode: { type: String, enum: ['twilio', 'plivo', 'manual', 'whatsapp_voip'], required: true, index: true },
    channel: {
      type: String,
      enum: ['TWILIO_PSTN', 'PLIVO_WEBRTC', 'PLIVO_SIM_BRIDGE', 'WHATSAPP_CALLING', 'MANUAL_PHONE', 'MANUAL_UPLOAD'],
      default: 'PLIVO_WEBRTC'
    },
    direction: { type: String, enum: ['inbound', 'outbound'], default: 'outbound' },
    callSid: { type: String, trim: true },
    recordingSid: { type: String, trim: true },
    recordingUrl: { type: String, trim: true },
    status: {
      type: String,
      enum: ['initiated', 'ringing', 'in-progress', 'completed', 'busy', 'no-answer', 'failed', 'canceled'],
      default: 'completed'
    },
    outcome: { type: String, trim: true },
    durationSeconds: { type: Number, default: 0, min: 0 },
    billedMinutes: { type: Number, default: 0, min: 0 },
    cost: { type: Number, default: 0, min: 0 },
    creditsCharged: { type: Number, default: 0, min: 0 },
    walletScope: { type: String, enum: ['inr', 'calling_credits', 'pipo_credits'], default: 'calling_credits' },
    walletDebited: { type: Boolean, default: false },
    transcriptionStatus: {
      type: String,
      enum: ['none', 'pending', 'processing', 'completed', 'failed'],
      default: 'none'
    },
    transcript: { type: String },
    summary: { type: String },
    summaryBullets: [{ type: String }],
    sentiment: {
      type: String,
      enum: ['POSITIVE', 'NEUTRAL', 'FRUSTRATED', 'HIGH_BUYING_INTENT', 'URGENT_ESCALATION'],
      default: 'NEUTRAL'
    },
    suggestedStage: { type: String, trim: true },
    suggestedSegments: [{ type: String, trim: true }],
    detectedBudget: { type: String, trim: true },
    detectedProject: { type: String, trim: true },
    actionItems: [{ type: String, trim: true }],
    notes: { type: String },
    nextFollowUpAt: { type: Date },
    agentId: { type: String, trim: true },
    agentName: { type: String, trim: true },
    chatMessageId: { type: Schema.Types.ObjectId, ref: 'Message' }
  },
  { timestamps: true }
);

CallRecordSchema.index({ tenantId: 1, callSid: 1 }, { sparse: true });
CallRecordSchema.index({ tenantId: 1, createdAt: -1 });
CallRecordSchema.index({ tenantId: 1, vertical: 1, createdAt: -1 });
CallRecordSchema.index({ tenantId: 1, leadId: 1, createdAt: -1 });
CallRecordSchema.index({ tenantId: 1, customerId: 1, createdAt: -1 });
CallRecordSchema.index({ tenantId: 1, phone: 1, createdAt: -1 });
CallRecordSchema.plugin(tenantQueryPlugin);

export default mongoose.models.CallRecord ||
  mongoose.model<ICallRecord>('CallRecord', CallRecordSchema);
