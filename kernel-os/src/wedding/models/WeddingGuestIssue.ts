import { Schema, Document, Types } from 'mongoose';
import { getWeddingModel } from '../db/weddingConnection';

export type GuestIssueCategory =
  | 'room_housekeeping'
  | 'airport_delay'
  | 'dietary_meal'
  | 'elder_medical'
  | 'rsvp_pass'
  | 'other';

export type GuestIssuePriority = 'normal' | 'urgent';
export type GuestIssueStatus = 'open' | 'in_progress' | 'resolved';

export interface IWeddingGuestIssue extends Document {
  agencyId: Types.ObjectId;
  weddingId: Types.ObjectId;
  householdId?: Types.ObjectId | null;
  roomId?: Types.ObjectId | null;
  pickupBatchId?: Types.ObjectId | null;
  category: GuestIssueCategory;
  priority: GuestIssuePriority;
  title: string;
  notes?: string;
  status: GuestIssueStatus;
  loggedByRole: 'planner' | 'host';
  loggedByName?: string;
  assignedToName?: string;
  resolvedNote?: string;
  resolvedAt?: Date | null;
  side: 'bride' | 'groom' | 'both';
  createdAt: Date;
  updatedAt: Date;
}

const WeddingGuestIssueSchema = new Schema<IWeddingGuestIssue>(
  {
    agencyId: { type: Schema.Types.ObjectId, required: true, index: true },
    weddingId: { type: Schema.Types.ObjectId, required: true, index: true },
    householdId: { type: Schema.Types.ObjectId, default: null, index: true },
    roomId: { type: Schema.Types.ObjectId, default: null },
    pickupBatchId: { type: Schema.Types.ObjectId, default: null },
    category: {
      type: String,
      enum: ['room_housekeeping', 'airport_delay', 'dietary_meal', 'elder_medical', 'rsvp_pass', 'other'],
      default: 'other',
    },
    priority: { type: String, enum: ['normal', 'urgent'], default: 'normal' },
    title: { type: String, required: true, trim: true, maxlength: 180 },
    notes: { type: String, trim: true, maxlength: 1000 },
    status: { type: String, enum: ['open', 'in_progress', 'resolved'], default: 'open', index: true },
    loggedByRole: { type: String, enum: ['planner', 'host'], default: 'planner' },
    loggedByName: { type: String, trim: true, maxlength: 120 },
    assignedToName: { type: String, trim: true, maxlength: 120 },
    resolvedNote: { type: String, trim: true, maxlength: 600 },
    resolvedAt: { type: Date, default: null },
    side: { type: String, enum: ['bride', 'groom', 'both'], default: 'both', index: true },
  },
  { timestamps: true }
);

WeddingGuestIssueSchema.index({ weddingId: 1, status: 1, priority: 1, createdAt: -1 });
WeddingGuestIssueSchema.index({ weddingId: 1, side: 1, status: 1 });

export default function getWeddingGuestIssueModel() {
  return getWeddingModel<IWeddingGuestIssue>(
    'WeddingGuestIssue',
    WeddingGuestIssueSchema,
    'guestIssues'
  );
}
