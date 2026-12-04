import mongoose from 'mongoose';
import Tenant, { ITenant, IWhatsAppChannel } from '../tenant/Tenant';
import Customer, { ICustomer } from './Customer';
import Message from './Message';
import User, { IUser } from '../auth/User';
import { broadcastRealtimeEvent } from '../events/pusherService';

export type EffectiveVisibilityMode =
  | 'all_team'
  | 'assigned_and_collaborating'
  | 'assigned_and_unassigned'
  | 'channel_only';

export function isAdminRole(role?: string | null): boolean {
  return role === 'SUPER_ADMIN' || role === 'TENANT_ADMIN';
}

export function resolveEffectiveVisibilityMode(
  user?: Pick<IUser, 'role' | 'chatVisibilityOverride'> | null,
  tenant?: Pick<ITenant, 'settings'> | null
): EffectiveVisibilityMode {
  if (!user || isAdminRole(user.role)) {
    return 'all_team';
  }
  const override = user.chatVisibilityOverride as IUser['chatVisibilityOverride'];
  if (override && override !== 'inherit') {
    return override;
  }
  return tenant?.settings?.chatVisibilityMode || 'all_team';
}

export function resolveBoundPhoneNumberIdForUser(
  user?: Pick<IUser, '_id' | 'assignedChannelId'> | null,
  tenant?: Pick<ITenant, 'channels'> | null
): string | null {
  if (!user || !tenant?.channels?.length) return null;
  if (user.assignedChannelId) {
    const byId = tenant.channels.find(
      (c) => c.channelId === user.assignedChannelId || c.phoneNumberId === user.assignedChannelId
    );
    if (byId?.phoneNumberId) return byId.phoneNumberId;
  }
  const userIdStr = user._id?.toString();
  if (userIdStr) {
    const byOwner = tenant.channels.find(
      (c) => c.assignedAgentId && c.assignedAgentId.toString() === userIdStr
    );
    if (byOwner?.phoneNumberId) return byOwner.phoneNumberId;
  }
  return null;
}

/**
 * Returns a MongoDB filter clause scoping non-admin users by Chat Visibility Mode.
 * SUPER_ADMIN and TENANT_ADMIN always receive `{}` (full workspace visibility).
 */
export function buildVisibilityFilterForUser({
  user,
  tenant,
}: {
  user?: (Pick<IUser, '_id' | 'role' | 'assignedChannelId' | 'chatVisibilityOverride'> & { _id: any }) | null;
  tenant?: Pick<ITenant, 'channels' | 'settings'> | null;
}): Record<string, any> {
  if (!user || isAdminRole(user.role)) {
    return {};
  }

  const mode = resolveEffectiveVisibilityMode(user, tenant);
  if (mode === 'all_team') {
    return {};
  }

  const userObjectId =
    typeof user._id === 'string' ? new mongoose.Types.ObjectId(user._id) : user._id;

  if (mode === 'assigned_and_collaborating') {
    return {
      $or: [{ assignedTo: userObjectId }, { collaborators: userObjectId }],
    };
  }

  if (mode === 'assigned_and_unassigned') {
    return {
      $or: [
        { assignedTo: userObjectId },
        { collaborators: userObjectId },
        { assignedTo: { $exists: false } },
        { assignedTo: null },
      ],
    };
  }

  if (mode === 'channel_only') {
    const boundPhoneId = resolveBoundPhoneNumberIdForUser(user, tenant);
    if (boundPhoneId) {
      return {
        $or: [
          { lastChannelPhoneNumberId: boundPhoneId },
          { assignedTo: userObjectId },
          { collaborators: userObjectId },
        ],
      };
    }
    return {
      $or: [{ assignedTo: userObjectId }, { collaborators: userObjectId }],
    };
  }

  return {};
}

/**
 * Synchronous in-memory scope check used for single-customer lookup (GET /api/customers/:id).
 */
export function canUserViewCustomer({
  user,
  tenant,
  customer,
}: {
  user?: (Pick<IUser, '_id' | 'role' | 'assignedChannelId' | 'chatVisibilityOverride' | 'assignedQueues'> & { _id: any }) | null;
  tenant?: Pick<ITenant, 'channels' | 'settings'> | null;
  customer: Pick<ICustomer, 'assignedTo' | 'collaborators' | 'lastChannelPhoneNumberId' | 'chatQueue'>;
}): boolean {
  if (!user || isAdminRole(user.role)) {
    return true;
  }

  const userIdStr = user._id?.toString();
  const assignedToId = (customer.assignedTo as any)?._id
    ? (customer.assignedTo as any)._id.toString()
    : customer.assignedTo?.toString() || null;

  const isAssignedToMe = Boolean(userIdStr && assignedToId === userIdStr);
  const isCollaborator = Boolean(
    userIdStr &&
      Array.isArray(customer.collaborators) &&
      customer.collaborators.some((c: any) => {
        const cid = c?._id ? c._id.toString() : c?.toString();
        return cid === userIdStr;
      })
  );

  // Queue restriction also applies unless assigned/collaborating
  if (
    Array.isArray(user.assignedQueues) &&
    user.assignedQueues.length > 0 &&
    !isAssignedToMe &&
    !isCollaborator
  ) {
    if (!user.assignedQueues.includes(customer.chatQueue || 'General')) {
      return false;
    }
  }

  const mode = resolveEffectiveVisibilityMode(user, tenant);
  if (mode === 'all_team') return true;
  if (mode === 'assigned_and_collaborating') {
    return isAssignedToMe || isCollaborator;
  }
  if (mode === 'assigned_and_unassigned') {
    return isAssignedToMe || isCollaborator || !assignedToId;
  }
  if (mode === 'channel_only') {
    const boundPhoneId = resolveBoundPhoneNumberIdForUser(user, tenant);
    if (boundPhoneId && customer.lastChannelPhoneNumberId === boundPhoneId) {
      return true;
    }
    return isAssignedToMe || isCollaborator;
  }

  return true;
}

export async function createSystemTimelineEvent({
  tenantId,
  customerId,
  phoneNumberId,
  channelLabel,
  content,
  interactiveData,
  customerSummary,
}: {
  tenantId: mongoose.Types.ObjectId | string;
  customerId: mongoose.Types.ObjectId | string;
  phoneNumberId?: string;
  channelLabel?: string;
  content: string;
  interactiveData?: Record<string, any>;
  customerSummary?: Record<string, any>;
}) {
  try {
    const msg = await Message.create({
      tenantId,
      customerId,
      phoneNumberId: phoneNumberId || 'system',
      channelLabel: channelLabel || undefined,
      senderType: 'system',
      senderName: 'System',
      direction: 'outbound',
      contentType: 'text',
      content,
      status: 'read',
      interactiveData: {
        actionTitle: content,
        ...(interactiveData || {}),
        rawPayload: interactiveData || {},
      },
    });

    await broadcastRealtimeEvent(tenantId.toString(), 'message:new', {
      customer: {
        id: customerId,
        ...(customerSummary || {}),
      },
      message: msg,
    });

    return msg;
  } catch (err) {
    console.error('[LeadRouting] Failed to record system timeline event:', err);
    return null;
  }
}

/**
 * Automatically assigns an inbound customer lead based on:
 * 1. Channel Owner (`channel.assignedAgentId`) — e.g. agent CoEx number
 * 2. Tenant Policy (`manual` | `round_robin` | `skill_based`) when `leadAssignmentEnabled` is active
 */
export async function autoAssignInboundLead({
  tenant,
  customer,
  channel,
}: {
  tenant: ITenant;
  customer: ICustomer;
  channel?: IWhatsAppChannel | null;
}) {
  const leadAssignmentEnabled = Boolean(tenant.settings?.leadAssignmentEnabled);
  const hasChannelOwner = Boolean(channel?.assignedAgentId);

  if (!leadAssignmentEnabled && !hasChannelOwner) {
    return null;
  }

  // Keep existing assignment if the assigned agent is still active in the tenant
  if (customer.assignedTo) {
    const stillActive = await User.exists({
      _id: customer.assignedTo,
      tenantId: tenant._id,
      isActive: true,
    });
    if (stillActive) {
      return null;
    }
  }

  let selectedAgent: any = null;

  // 1. Channel Owner precedence (CoEx / dedicated agent line)
  if (channel?.assignedAgentId) {
    selectedAgent = await User.findOne({
      _id: channel.assignedAgentId,
      tenantId: tenant._id,
      isActive: true,
    })
      .select('_id name email avatarBadge assignedChannelId isOnline presenceStatus')
      .lean();
  }

  // 2. Tenant Auto-Assign Policy
  if (!selectedAgent && leadAssignmentEnabled) {
    const policy = tenant.settings?.autoAssignPolicy || 'round_robin';
    if (policy === 'manual') {
      return null;
    }

    const activeAgents = await User.find({
      tenantId: tenant._id,
      isActive: true,
      role: { $in: ['TENANT_ADMIN', 'AGENT'] },
    })
      .sort({ createdAt: 1, _id: 1 })
      .select('_id name email avatarBadge assignedQueues isOnline presenceStatus')
      .lean();

    if (activeAgents.length === 0) {
      return null;
    }

    let pool = activeAgents;
    if (tenant.settings?.roundRobinOnlineOnly) {
      const onlinePool = activeAgents.filter(
        (a) => a.isOnline || a.presenceStatus === 'online' || a.presenceStatus === 'inclinic'
      );
      if (onlinePool.length === 0) {
        return null;
      }
      pool = onlinePool;
    }

    if (policy === 'skill_based') {
      const targetQueue = (customer.chatQueue || 'General').trim().toLowerCase();
      const skillMatched = pool.filter(
        (a) =>
          Array.isArray(a.assignedQueues) &&
          a.assignedQueues.some((q) => q.trim().toLowerCase() === targetQueue)
      );
      const candidates = skillMatched.length > 0 ? skillMatched : pool;
      const candidateIds = candidates.map((c) => c._id);

      const loadRows = await Customer.aggregate([
        {
          $match: {
            tenantId: tenant._id,
            chatStatus: { $in: ['open', 'awaiting_reply'] },
            assignedTo: { $in: candidateIds },
          },
        },
        { $group: { _id: '$assignedTo', count: { $sum: 1 } } },
      ]);
      const loadMap = new Map<string, number>();
      for (const row of loadRows) {
        loadMap.set(String(row._id), Number(row.count || 0));
      }

      selectedAgent = [...candidates].sort((a, b) => {
        const loadDiff = (loadMap.get(String(a._id)) || 0) - (loadMap.get(String(b._id)) || 0);
        if (loadDiff !== 0) return loadDiff;
        return String(a._id).localeCompare(String(b._id));
      })[0];
    } else {
      // 'round_robin'
      const updatedTenant = await Tenant.findOneAndUpdate(
        { _id: tenant._id },
        { $inc: { 'settings.leadRoundRobinCursor': 1 } },
        { new: true }
      )
        .select('settings.leadRoundRobinCursor')
        .lean();

      const cursor = Math.max(0, (updatedTenant?.settings?.leadRoundRobinCursor || 1) - 1);
      selectedAgent = pool[cursor % pool.length];
    }
  }

  if (!selectedAgent) {
    return null;
  }

  customer.assignedTo = selectedAgent._id;
  await customer.save();

  const queueSuffix =
    customer.chatQueue && customer.chatQueue !== 'General' ? ` · ${customer.chatQueue}` : '';
  const timelineText = `Chat assigned to ${selectedAgent.name}${queueSuffix}`;

  await createSystemTimelineEvent({
    tenantId: tenant._id,
    customerId: customer._id,
    phoneNumberId: channel?.phoneNumberId || customer.lastChannelPhoneNumberId || 'system',
    channelLabel: channel?.label || customer.channelLabel,
    content: timelineText,
    interactiveData: {
      kind: 'assignment',
      assigneeId: String(selectedAgent._id),
      assigneeName: selectedAgent.name,
      queueName: customer.chatQueue || 'General',
    },
    customerSummary: {
      name: customer.name,
      phone: customer.phone,
      chatStatus: customer.chatStatus,
      channelLabel: customer.channelLabel,
      lastChannelPhoneNumberId: customer.lastChannelPhoneNumberId,
      assignedTo: selectedAgent._id,
      collaborators: customer.collaborators,
    },
  });

  await broadcastRealtimeEvent(tenant._id.toString(), 'customer:assigned', {
    customerId: customer._id,
    assignedTo: {
      _id: selectedAgent._id,
      id: selectedAgent._id,
      name: selectedAgent.name,
      email: selectedAgent.email,
      avatarBadge: selectedAgent.avatarBadge,
    },
  });

  return selectedAgent;
}
