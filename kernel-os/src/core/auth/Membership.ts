import mongoose, { Schema, Document } from 'mongoose';
import User, { UserRole } from './User';

export type MembershipRole =
  | 'owner'
  | 'super_admin'
  | 'manager'
  | 'sales_rep'
  | 'event_host'
  | 'agent'
  | 'viewer';

export type MembershipStatus = 'active' | 'revoked';

export interface IMembership extends Document {
  userId: mongoose.Types.ObjectId;
  tenantId: mongoose.Types.ObjectId;
  role: MembershipRole;
  status: MembershipStatus;
  branchId?: string;
  subEntityId?: string;
  assignedChannelIds?: string[];
  joinedAt: Date;
  revokedAt?: Date | null;
  revokedBy?: mongoose.Types.ObjectId | null;
  createdAt: Date;
  updatedAt: Date;
}

const MembershipSchema = new Schema<IMembership>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    tenantId: { type: Schema.Types.ObjectId, ref: 'Tenant', required: true },
    role: {
      type: String,
      enum: ['owner', 'super_admin', 'manager', 'sales_rep', 'event_host', 'agent', 'viewer'],
      required: true,
      default: 'agent',
    },
    status: {
      type: String,
      enum: ['active', 'revoked'],
      required: true,
      default: 'active',
    },
    branchId: { type: String, trim: true },
    subEntityId: { type: String, trim: true },
    assignedChannelIds: [{ type: String, trim: true }],
    joinedAt: { type: Date, default: Date.now },
    revokedAt: { type: Date, default: null },
    revokedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { timestamps: true }
);

// NOTE: Intentionally exempt from tenantQueryPlugin so cross-tenant Workspace Switcher
// (`userId` queries) and multi-workspace checks work seamlessly.
MembershipSchema.index({ userId: 1, tenantId: 1 }, { unique: true });
MembershipSchema.index({ tenantId: 1, status: 1 });
MembershipSchema.index({ userId: 1, status: 1 });

export const Membership = mongoose.model<IMembership>('Membership', MembershipSchema);
export default Membership;

export function mapMembershipRoleToLegacyRole(role: string): UserRole {
  const r = String(role || '').trim().toLowerCase();
  if (r === 'owner' || r === 'super_admin' || r === 'tenant_admin') {
    return 'TENANT_ADMIN';
  }
  if (r === 'manager' || r === 'supervisor') {
    return 'MANAGER';
  }
  if (r === 'viewer') return 'VIEWER';
  return 'AGENT';
}

export function mapLegacyRoleToMembershipRole(legacyRole?: string | null): MembershipRole {
  const r = String(legacyRole || '').trim().toUpperCase();
  if (r === 'SUPER_ADMIN') return 'owner';
  if (r === 'TENANT_ADMIN') return 'super_admin';
  if (r === 'MANAGER') return 'manager';
  if (r === 'VIEWER') return 'viewer';
  return 'agent';
}

export type SyncUserPointerMode = 'only_if_empty' | 'force_switch' | 'none';

/**
 * Creates or reactivates a Membership record cleanly with multi-workspace safe
 * dual-sync to User.tenantId / User.role:
 * - `'only_if_empty'` (default): only populates User.tenantId/role when User.tenantId is null,
 *   never clobbering an existing user's active primary workspace when joining a 2nd workspace.
 * - `'force_switch'`: updates User.tenantId/role explicitly (used by workspace switcher).
 */
export async function upsertMembershipWithSafeUserSync(params: {
  userId: string | mongoose.Types.ObjectId;
  tenantId: string | mongoose.Types.ObjectId;
  role: MembershipRole;
  branchId?: string;
  subEntityId?: string;
  assignedChannelIds?: string[];
  syncUserPointerMode?: SyncUserPointerMode;
}): Promise<IMembership> {
  const userObjId =
    params.userId instanceof mongoose.Types.ObjectId
      ? params.userId
      : new mongoose.Types.ObjectId(String(params.userId));
  const tenantObjId =
    params.tenantId instanceof mongoose.Types.ObjectId
      ? params.tenantId
      : new mongoose.Types.ObjectId(String(params.tenantId));

  const setPatch: Record<string, any> = {
    role: params.role,
    status: 'active',
    revokedAt: null,
    revokedBy: null,
  };
  if (params.branchId !== undefined) setPatch.branchId = params.branchId;
  if (params.subEntityId !== undefined) setPatch.subEntityId = params.subEntityId;
  if (Array.isArray(params.assignedChannelIds)) {
    setPatch.assignedChannelIds = params.assignedChannelIds;
  }

  const membership = await Membership.findOneAndUpdate(
    { userId: userObjId, tenantId: tenantObjId },
    {
      $set: setPatch,
      $setOnInsert: { joinedAt: new Date() },
    },
    { upsert: true, new: true }
  );

  const syncMode = params.syncUserPointerMode || 'only_if_empty';
  if (syncMode !== 'none') {
    const legacyRole = mapMembershipRoleToLegacyRole(params.role);
    const isAdminLegacy = legacyRole === 'TENANT_ADMIN' || legacyRole === 'SUPER_ADMIN';
    if (syncMode === 'only_if_empty') {
      await User.updateOne(
        { _id: userObjId, tenantId: null },
        {
          $set: {
            tenantId: tenantObjId,
            ...(legacyRole
              ? {
                  role: legacyRole,
                  maskPhoneNumbers: !isAdminLegacy,
                  canExportCsv: isAdminLegacy,
                }
              : {}),
          },
        }
      );
    } else if (syncMode === 'force_switch') {
      await User.updateOne(
        { _id: userObjId, role: { $ne: 'SUPER_ADMIN' } },
        {
          $set: {
            tenantId: tenantObjId,
            role: legacyRole,
          },
        }
      );
      await User.updateOne(
        { _id: userObjId, role: 'SUPER_ADMIN' },
        { $set: { tenantId: tenantObjId } }
      );
    }
  }

  return membership!;
}

let usersMembershipBackfillCompleted = false;

/**
 * Idempotent startup backfill ensuring every existing User with a non-null `tenantId`
 * (including seeded Salon and `tharo-demo` users) has a corresponding active `Membership`.
 */
export async function backfillExistingUsersMemberships(options: { force?: boolean } = {}): Promise<{
  scanned: number;
  upserted: number;
}> {
  if (usersMembershipBackfillCompleted && !options.force) {
    return { scanned: 0, upserted: 0 };
  }
  if (mongoose.connection.readyState !== 1) {
    return { scanned: 0, upserted: 0 };
  }

  try {
    const users = await User.find({ tenantId: { $ne: null } })
      .select('_id tenantId role isActive createdAt')
      .lean();

    if (users.length === 0) {
      usersMembershipBackfillCompleted = true;
      return { scanned: 0, upserted: 0 };
    }

    const ops = users
      .filter((u: any) => u._id && u.tenantId)
      .map((u: any) => ({
        updateOne: {
          filter: { userId: u._id, tenantId: u.tenantId },
          update: {
            $setOnInsert: {
              userId: u._id,
              tenantId: u.tenantId,
              role: mapLegacyRoleToMembershipRole(u.role),
              status: (u.isActive === false ? 'revoked' : 'active') as MembershipStatus,
              joinedAt: u.createdAt || new Date(),
              ...(u.isActive === false ? { revokedAt: new Date() } : {}),
            },
          },
          upsert: true,
        },
      }));

    let upserted = 0;
    if (ops.length > 0) {
      const bulkRes = await Membership.bulkWrite(ops, { ordered: false });
      upserted = Number(bulkRes.upsertedCount || 0);
    }

    usersMembershipBackfillCompleted = true;
    if (upserted > 0) {
      console.log(`[Membership Backfill] Scanned ${users.length} tenant users, backfilled ${upserted} memberships.`);
    }
    return { scanned: users.length, upserted };
  } catch (err: any) {
    console.warn('[Membership Backfill] Non-fatal warning:', err?.message || err);
    return { scanned: 0, upserted: 0 };
  }
}
