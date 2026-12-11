import crypto from 'node:crypto';
import mongoose, { Schema, Document } from 'mongoose';
import { MembershipRole } from './Membership';

export type InviteStatus = 'pending' | 'accepted' | 'expired' | 'revoked';

export interface IInvite extends Document {
  tenantId: mongoose.Types.ObjectId;
  email: string;
  name?: string;
  role: MembershipRole;
  tokenHash: string;
  status: InviteStatus;
  expiresAt: Date;
  subEntityId?: string;
  branchId?: string;
  invitedBy?: mongoose.Types.ObjectId | null;
  acceptedByUserId?: mongoose.Types.ObjectId | null;
  acceptedAt?: Date | null;
  revokedAt?: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const InviteSchema = new Schema<IInvite>(
  {
    tenantId: { type: Schema.Types.ObjectId, ref: 'Tenant', required: true },
    email: { type: String, required: true, lowercase: true, trim: true },
    name: { type: String, trim: true },
    role: {
      type: String,
      enum: ['owner', 'super_admin', 'manager', 'sales_rep', 'event_host', 'agent', 'viewer'],
      required: true,
      default: 'agent',
    },
    tokenHash: { type: String, required: true },
    status: {
      type: String,
      enum: ['pending', 'accepted', 'expired', 'revoked'],
      required: true,
      default: 'pending',
    },
    expiresAt: { type: Date, required: true },
    subEntityId: { type: String, trim: true },
    branchId: { type: String, trim: true },
    invitedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    acceptedByUserId: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    acceptedAt: { type: Date, default: null },
    revokedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

// NOTE: Intentionally exempt from tenantQueryPlugin so Smart Matching (`email`)
// and token lookups work across tenants before Membership is created.
InviteSchema.index({ tokenHash: 1 }, { unique: true });
// Guarantees at most one active `pending` invite per (tenantId, email) while allowing historical rows
InviteSchema.index(
  { tenantId: 1, email: 1 },
  { unique: true, partialFilterExpression: { status: 'pending' } }
);
InviteSchema.index({ email: 1, status: 1 });
// M0 storage protection: automatically purge unaccepted/stale invites 30 days past expiresAt
InviteSchema.index(
  { expiresAt: 1 },
  {
    expireAfterSeconds: 30 * 24 * 60 * 60,
    partialFilterExpression: { status: { $in: ['pending', 'expired', 'revoked'] } },
  }
);

export const Invite = mongoose.model<IInvite>('Invite', InviteSchema);
export default Invite;

export function normalizeInviteEmail(email: string): string {
  return String(email || '').trim().toLowerCase();
}

export function hashInviteToken(rawToken: string): string {
  return crypto.createHash('sha256').update(String(rawToken || '')).digest('hex');
}

/**
 * Revokes any prior `pending` invites for the same `(tenantId, email)` and creates a fresh
 * `pending` invite with a single-use SHA-256 hashed token, returning `{ invite, rawToken }`.
 */
export async function createOrReplacePendingInvite(params: {
  tenantId: string | mongoose.Types.ObjectId;
  email: string;
  role: MembershipRole;
  name?: string;
  branchId?: string;
  subEntityId?: string;
  invitedBy?: string | mongoose.Types.ObjectId | null;
  expiresInHours?: number;
}): Promise<{ invite: IInvite; rawToken: string; replacedCount: number }> {
  const tenantObjId =
    params.tenantId instanceof mongoose.Types.ObjectId
      ? params.tenantId
      : new mongoose.Types.ObjectId(String(params.tenantId));
  const cleanEmail = normalizeInviteEmail(params.email);
  if (!cleanEmail) {
    throw new Error('Invite email is required.');
  }

  const revokeRes = await Invite.updateMany(
    { tenantId: tenantObjId, email: cleanEmail, status: 'pending' },
    { $set: { status: 'revoked', revokedAt: new Date() } }
  );

  const rawToken = crypto.randomBytes(24).toString('hex');
  const tokenHash = hashInviteToken(rawToken);
  const ttlHours = Math.max(1, Math.min(24 * 30, Number(params.expiresInHours || 72)));
  const expiresAt = new Date(Date.now() + ttlHours * 60 * 60 * 1000);

  const invitedByObjId =
    params.invitedBy && mongoose.Types.ObjectId.isValid(String(params.invitedBy))
      ? new mongoose.Types.ObjectId(String(params.invitedBy))
      : null;

  const invite = await Invite.create({
    tenantId: tenantObjId,
    email: cleanEmail,
    ...(params.name ? { name: String(params.name).trim() } : {}),
    role: params.role,
    tokenHash,
    status: 'pending',
    expiresAt,
    ...(params.branchId ? { branchId: String(params.branchId).trim() } : {}),
    ...(params.subEntityId ? { subEntityId: String(params.subEntityId).trim() } : {}),
    invitedBy: invitedByObjId,
  });

  return {
    invite,
    rawToken,
    replacedCount: Number(revokeRes.modifiedCount || 0),
  };
}
