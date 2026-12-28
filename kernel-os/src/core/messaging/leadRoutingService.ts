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

/**
 * Resolves the reporting pod of a Team Lead via cycle-safe BFS traversal over `User.managerId`:
 * [self, ...directAndIndirectReports].
 * Admins and users without reports resolve to a single-entry (or empty) pod.
 */
export async function resolvePodUserIds(
  user?: { _id: any; role?: string } | null,
  tenantId?: mongoose.Types.ObjectId | string | null
): Promise<mongoose.Types.ObjectId[]> {
  if (!user || isAdminRole(user.role) || !tenantId) return [];
  const selfId = typeof user._id === 'string' ? new mongoose.Types.ObjectId(user._id) : user._id;
  try {
    const visited = new Set<string>([selfId.toString()]);
    const podIds: mongoose.Types.ObjectId[] = [selfId];
    let frontier: mongoose.Types.ObjectId[] = [selfId];
    const MAX_DEPTH = 25;

    for (let depth = 0; depth < MAX_DEPTH && frontier.length > 0; depth++) {
      const reports = await User.find({
        tenantId,
        managerId: { $in: frontier },
        isActive: true,
      })
        .select('_id')
        .lean();

      const nextFrontier: mongoose.Types.ObjectId[] = [];
      for (const r of reports) {
        const rid = r._id as mongoose.Types.ObjectId;
        const key = rid.toString();
        if (!visited.has(key)) {
          visited.add(key);
          podIds.push(rid);
          nextFrontier.push(rid);
        }
      }
      frontier = nextFrontier;
    }

    return podIds;
  } catch {
    return [selfId];
  }
}

const PII_CUSTOM_FIELD_KEYS = new Set([
  'aadhaar',
  'aadhaarnumber',
  'pan',
  'pannumber',
  'passport',
  'labreport',
  'medicalhistory',
]);

function maskPhoneValue(phone?: string | null): string | undefined | null {
  if (!phone) return phone;
  const digits = String(phone).replace(/\D/g, '');
  if (digits.length < 6) return '••••••';
  const last4 = digits.slice(-4);
  const prefix = digits.length > 10 ? `+${digits.slice(0, digits.length - 10)} ` : '';
  return `${prefix}••••• ${last4}`;
}

function maskEmailValue(email?: string | null): string | undefined | null {
  if (!email) return email;
  const [local, domain] = String(email).split('@');
  if (!domain) return '••••••';
  return `${local.slice(0, 1)}***@${domain}`;
}

const PII_TEXT_CONTEXT_REGEX = /\b(?:a\/c|acct|acc(?:ount)?|card|debit|credit|bank|ifsc|iban|account\s*(?:no|num|number))\b/i;
const PHONE_TEXT_CONTEXT_REGEX = /(?:tel|phone|mobile|call|whatsapp|wa|ph|mob|contact)[:\s-]*$/i;

/**
 * Pure zero-AI regex redaction for Aadhaar, PAN, and 9-18 digit bank/card numbers
 * while carefully preserving phone numbers and short codes (< 9 digits).
 */
export function redactSensitiveText(text: string): { redacted: string; maskedCount: number } {
  if (!text || typeof text !== 'string') {
    return { redacted: text || '', maskedCount: 0 };
  }

  let maskedCount = 0;
  let result = text;

  // 1. PAN (\b[A-Z]{5}\d{4}[A-Z]\b)
  result = result.replace(/\b[A-Z]{5}\d{4}[A-Z]\b/g, (match) => {
    maskedCount += 1;
    return `•••••${match.slice(5)}`;
  });

  // 2. Grouped 13-19 digit card numbers before Aadhaar so 16-digit cards aren't split at 12 digits
  result = result.replace(
    /(?<![+\d])\b\d{4}(?:[\s-]\d{4}){2}[\s-]\d{1,4}(?:[\s-]\d{1,3})?\b(?![\s-]?\d)/g,
    (match) => {
      const digits = match.replace(/\D/g, '');
      if (digits.length < 13 || digits.length > 19) return match;
      maskedCount += 1;
      return `•••• •••• •••• ${digits.slice(-4)}`;
    }
  );

  // 3. Aadhaar (\b\d{4}[\s-]?\d{4}[\s-]?\d{4}\b)
  result = result.replace(/(?<![+\d])\b\d{4}[\s-]?\d{4}[\s-]?\d{4}\b(?![\s-]?\d)/g, (match, offset, fullStr) => {
    const digits = match.replace(/\D/g, '');
    const before = fullStr.slice(Math.max(0, offset - 32), offset);
    if (
      /^91[6-9]\d{9}$/.test(digits) &&
      PHONE_TEXT_CONTEXT_REGEX.test(before) &&
      !PII_TEXT_CONTEXT_REGEX.test(before)
    ) {
      return match;
    }
    maskedCount += 1;
    return `•••• •••• ${digits.slice(-4)}`;
  });

  // 4. Contiguous 9-18 digit bank/card numbers, preserving phone-like numbers & short codes
  result = result.replace(/(?<![+\d])\b\d{9,18}\b(?!\d)/g, (match, offset, fullStr) => {
    const before = fullStr.slice(Math.max(0, offset - 32), offset);
    const hasBankContext = PII_TEXT_CONTEXT_REGEX.test(before);
    const isLikelyPhone =
      (match.length === 10 && /^[6-9]\d{9}$/.test(match)) ||
      (match.length === 11 && /^0[6-9]\d{9}$/.test(match)) ||
      (match.length === 12 && /^91[6-9]\d{9}$/.test(match) && PHONE_TEXT_CONTEXT_REGEX.test(before));

    if (isLikelyPhone && !hasBankContext) {
      return match;
    }

    maskedCount += 1;
    return `${'•'.repeat(Math.max(5, match.length - 4))}${match.slice(-4)}`;
  });

  return { redacted: result, maskedCount };
}

/**
 * Applies phone / email / PII masking to a customer object (plain object or lean doc)
 * for non-admin users flagged with `maskPhoneNumbers` / `maskPiiFields`.
 */
export function applyCustomerPrivacyMask<T extends Record<string, any>>(
  customer: T,
  user?: Pick<IUser, 'role' | 'maskPhoneNumbers' | 'maskPiiFields'> | null
): T {
  if (!customer || !user || isAdminRole(user.role)) return customer;
  if (!user.maskPhoneNumbers && !user.maskPiiFields) return customer;

  const plain: Record<string, any> =
    typeof (customer as any).toObject === 'function' ? (customer as any).toObject() : { ...customer };

  if (user.maskPhoneNumbers) {
    if (plain.phone) plain.phone = maskPhoneValue(plain.phone);
    if (plain.email) plain.email = maskEmailValue(plain.email);
    plain.isPhoneMasked = true;
  }

  if (user.maskPiiFields && plain.customFields) {
    const cf = plain.customFields;
    if (cf instanceof Map) {
      const next: Record<string, any> = {};
      cf.forEach((v: any, k: string) => {
        next[k] = PII_CUSTOM_FIELD_KEYS.has(String(k).toLowerCase()) ? '••••••••' : v;
      });
      plain.customFields = next;
    } else if (typeof cf === 'object') {
      const next: Record<string, any> = {};
      for (const [k, v] of Object.entries(cf)) {
        next[k] = PII_CUSTOM_FIELD_KEYS.has(k.toLowerCase()) ? '••••••••' : v;
      }
      plain.customFields = next;
    }
  }

  return plain as T;
}

export function resolveBoundPhoneNumberIdsForUser(
  user?: (Pick<IUser, '_id' | 'assignedChannelId'> & { assignedChannelIds?: string[] }) | null,
  tenant?: Pick<ITenant, 'channels'> | null
): string[] {
  if (!user || !tenant?.channels?.length) return [];
  const ids = new Set<string>();
  const userIdStr = user._id?.toString();
  const explicitIds = new Set<string>(
    [user.assignedChannelId, ...(Array.isArray(user.assignedChannelIds) ? user.assignedChannelIds : [])]
      .filter((x): x is string => typeof x === 'string' && x.trim().length > 0)
  );

  for (const c of tenant.channels) {
    if (!c.phoneNumberId) continue;
    if (
      explicitIds.has(c.channelId) ||
      explicitIds.has(c.phoneNumberId) ||
      (userIdStr && c.assignedAgentId && c.assignedAgentId.toString() === userIdStr)
    ) {
      ids.add(c.phoneNumberId);
    }
  }
  return Array.from(ids);
}

export function resolveEffectiveVisibilityMode(
  user?: (Pick<IUser, '_id' | 'role' | 'assignedChannelId' | 'chatVisibilityOverride'> & {
    membershipRole?: string | null;
    assignedChannelIds?: string[];
  }) | null,
  tenant?: Pick<ITenant, 'channels' | 'settings'> | null
): EffectiveVisibilityMode {
  if (!user || isAdminRole(user.role)) {
    return 'all_team';
  }
  const override = user.chatVisibilityOverride as IUser['chatVisibilityOverride'];
  if (override && override !== 'inherit') {
    return override;
  }
  const baseMode = tenant?.settings?.chatVisibilityMode || 'all_team';
  if (
    user.membershipRole === 'sales_rep' ||
    user.membershipRole === 'event_host' ||
    (baseMode === 'all_team' && resolveBoundPhoneNumberIdsForUser(user, tenant).length > 0)
  ) {
    return baseMode === 'assigned_and_collaborating' ? 'assigned_and_collaborating' : 'channel_only';
  }
  return baseMode;
}

export function resolveBoundPhoneNumberIdForUser(
  user?: (Pick<IUser, '_id' | 'assignedChannelId'> & { assignedChannelIds?: string[] }) | null,
  tenant?: Pick<ITenant, 'channels'> | null
): string | null {
  return resolveBoundPhoneNumberIdsForUser(user, tenant)[0] || null;
}

/**
 * Returns a MongoDB filter clause scoping non-admin users by Chat Visibility Mode.
 * SUPER_ADMIN and TENANT_ADMIN always receive `{}` (full workspace visibility).
 */
export function buildVisibilityFilterForUser({
  user,
  tenant,
  podUserIds,
}: {
  user?: (Pick<IUser, '_id' | 'role' | 'assignedChannelId' | 'chatVisibilityOverride'> & {
    _id: any;
    membershipRole?: string | null;
    assignedChannelIds?: string[];
  }) | null;
  tenant?: Pick<ITenant, 'channels' | 'settings'> | null;
  podUserIds?: mongoose.Types.ObjectId[];
}): Record<string, any> {
  if (!user || isAdminRole(user.role)) {
    return {};
  }

  const mode = resolveEffectiveVisibilityMode(user, tenant);
  if (mode === 'all_team') {
    return {};
  }

  const selfObjectId =
    typeof user._id === 'string' ? new mongoose.Types.ObjectId(user._id) : user._id;
  // Team Leads see their whole reporting pod; everyone else sees only themselves
  const userObjectId: any =
    podUserIds && podUserIds.length > 1 ? { $in: podUserIds } : selfObjectId;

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
    const boundPhoneIds = resolveBoundPhoneNumberIdsForUser(user, tenant);
    if (boundPhoneIds.length === 1) {
      return {
        $or: [
          { lastChannelPhoneNumberId: boundPhoneIds[0] },
          { assignedTo: userObjectId },
          { collaborators: userObjectId },
        ],
      };
    }
    if (boundPhoneIds.length > 1) {
      return {
        $or: [
          { lastChannelPhoneNumberId: { $in: boundPhoneIds } },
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
  podUserIds,
}: {
  user?: (Pick<IUser, '_id' | 'role' | 'assignedChannelId' | 'chatVisibilityOverride' | 'assignedQueues'> & {
    _id: any;
    membershipRole?: string | null;
    assignedChannelIds?: string[];
  }) | null;
  tenant?: Pick<ITenant, 'channels' | 'settings'> | null;
  customer: Pick<ICustomer, 'assignedTo' | 'collaborators' | 'lastChannelPhoneNumberId' | 'chatQueue'>;
  podUserIds?: mongoose.Types.ObjectId[];
}): boolean {
  if (!user || isAdminRole(user.role)) {
    return true;
  }

  const userIdStr = user._id?.toString();
  const podIdStrs = new Set<string>(
    (podUserIds && podUserIds.length > 0 ? podUserIds : []).map((p) => p.toString())
  );
  if (userIdStr) podIdStrs.add(userIdStr);
  const assignedToId = (customer.assignedTo as any)?._id
    ? (customer.assignedTo as any)._id.toString()
    : customer.assignedTo?.toString() || null;

  const isAssignedToMe = Boolean(assignedToId && podIdStrs.has(assignedToId));
  const isCollaborator = Boolean(
    Array.isArray(customer.collaborators) &&
      customer.collaborators.some((c: any) => {
        const cid = c?._id ? c._id.toString() : c?.toString();
        return Boolean(cid && podIdStrs.has(cid));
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
    const boundPhoneIds = resolveBoundPhoneNumberIdsForUser(user, tenant);
    if (customer.lastChannelPhoneNumberId && boundPhoneIds.includes(customer.lastChannelPhoneNumberId)) {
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
      messageType: 'text',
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

  // 1b. Language / Project routing rules
  if (!selectedAgent && leadAssignmentEnabled && Array.isArray(tenant.settings?.routingRules)) {
    const cf: any = customer.customFields;
    const readCf = (key: string): string =>
      String((cf instanceof Map ? cf.get(key) : cf?.[key]) || '').trim().toLowerCase();
    const lang = readCf('preferredLanguage') || readCf('language');
    const project = readCf('project') || readCf('interestedProject');
    const matchedRule = tenant.settings!.routingRules!.find((rule) => {
      const ruleLang = String(rule.language || '').trim().toLowerCase();
      const ruleProject = String(rule.project || '').trim().toLowerCase();
      if (!ruleLang && !ruleProject) return false;
      if (ruleLang && ruleLang !== lang) return false;
      if (ruleProject && ruleProject !== project) return false;
      return true;
    });
    if (matchedRule?.agentId) {
      selectedAgent = await User.findOne({
        _id: matchedRule.agentId,
        tenantId: tenant._id,
        isActive: true,
      })
        .select('_id name email avatarBadge assignedChannelId isOnline presenceStatus')
        .lean();
    }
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
      role: { $in: ['TENANT_ADMIN', 'MANAGER', 'AGENT'] },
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

  import('../automation/workflowEngine')
    .then(({ triggerWorkflowsForEvent }) =>
      triggerWorkflowsForEvent(tenant._id.toString(), 'conversation_assigned', customer, {
        assignedTo: String(selectedAgent!._id),
        chatQueue: customer.chatQueue || 'General',
      })
    )
    .catch((err) =>
      console.error('[Workflow Engine Auto-Assign Trigger Error]:', err?.message || err)
    );

  return selectedAgent;
}

/**
 * Selects the next active staff member via atomic tenant Round-Robin cursor
 * for AI human handoff escalation.
 */
export async function pickRoundRobinHandoffAgent(
  tenant: Pick<ITenant, '_id' | 'settings'>
): Promise<{ _id: mongoose.Types.ObjectId; name: string } | null> {
  let activeAgents = await User.find({
    tenantId: tenant._id,
    isActive: true,
    role: { $in: ['TENANT_ADMIN', 'MANAGER', 'AGENT'] },
  })
    .sort({ createdAt: 1, _id: 1 })
    .select('_id name isOnline')
    .lean();

  if (activeAgents.length === 0) {
    activeAgents = await User.find({
      tenantId: tenant._id,
      isActive: true,
      role: 'SUPER_ADMIN',
    })
      .sort({ createdAt: 1, _id: 1 })
      .select('_id name isOnline')
      .lean();
  }

  if (activeAgents.length === 0) return null;

  let pool = activeAgents;
  if (tenant.settings?.roundRobinOnlineOnly) {
    const online = activeAgents.filter((a: any) => Boolean(a.isOnline));
    if (online.length > 0) pool = online;
  }

  const updatedTenant = await Tenant.findOneAndUpdate(
    { _id: tenant._id },
    { $inc: { 'settings.leadRoundRobinCursor': 1 } },
    { new: true }
  )
    .select('settings.leadRoundRobinCursor')
    .lean();

  const cursor = Math.max(0, (updatedTenant?.settings?.leadRoundRobinCursor || 1) - 1);
  const picked = pool[cursor % pool.length];
  if (!picked?._id) return null;
  return { _id: picked._id as mongoose.Types.ObjectId, name: String(picked.name || 'Staff') };
}
