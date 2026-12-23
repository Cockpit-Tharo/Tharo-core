import { Router, Request, Response } from 'express';
import axios from 'axios';
import mongoose from 'mongoose';
import { requireAuth } from '../auth/authMiddleware';
import { enforceTenantScope } from '../auth/enforceTenantScope';
import Tenant, { IWhatsAppChannel } from '../tenant/Tenant';
import Customer from './Customer';
import Message from './Message';
import WhatsAppGroup from './WhatsAppGroup';
import { sendWhatsAppSmartMessage } from './smartInterceptor';
import { broadcastRealtimeEvent } from '../events/pusherService';
import { dispatchOutboundWebhook } from '../webhook/outboundWebhookService';
import { resolveTenantAiExecutionConfig, runGeminiJson } from '../ai/geminiService';
import { leakyBucketPacer } from '../resilience/rateLimiter';
import {
  checkChannelCircuitBreaker,
  executeWithMetaBackoff,
  resetCircuitBreaker,
  tripCircuitBreaker,
} from '../resilience/circuitBreaker';
import {
  PIPO_CREDIT_COSTS,
  debitPipoCredits,
  ensureTenantCreditWalletsInitialized,
} from '../wallet/walletService';
import { resolveChannelAccessToken } from '../security/secretCrypto';

const router = Router();
const GRAPH_URL = `https://graph.facebook.com/${(process.env.META_GRAPH_API_VERSION || 'v24.0').trim() || 'v24.0'}`;
const MAX_CLOUD_GROUP_PARTICIPANTS = 8;

router.use(requireAuth);
router.use(enforceTenantScope);

function resolveTenantId(req: Request): string {
  if (req.user?.role === 'SUPER_ADMIN') {
    const requested =
      (req.query?.tenantId as string) ||
      (req.body?.tenantId as string) ||
      (req.headers?.['x-tenant-id'] as string);
    if (requested && mongoose.Types.ObjectId.isValid(requested)) return requested;
  }
  return req.user?.tenantId || '';
}

function resolveChannel(tenant: any, channelId?: string): IWhatsAppChannel | undefined {
  if (channelId) {
    const found = tenant.channels?.find((c: IWhatsAppChannel) => c.channelId === channelId);
    if (found) return found;
  }
  return tenant.channels?.find((c: IWhatsAppChannel) => c.isDefault) || tenant.channels?.[0];
}

function isSimulatedChannel(channel?: IWhatsAppChannel): boolean {
  const token = resolveChannelAccessToken(channel);
  return (
    !token ||
    token.includes('Demo') ||
    token.startsWith('mock_')
  );
}

// ── 1. GET /api/groups : List WhatsApp Cloud API Groups ───────────────────────
router.get('/', async (req: Request, res: Response) => {
  try {
    const tenantId = resolveTenantId(req);
    const tId = new mongoose.Types.ObjectId(tenantId);

    const query: any = { tenantId: tId, isDeleted: { $ne: true } };
    if (req.query.search) {
      const escapedSearch = String(req.query.search)
        .trim()
        .slice(0, 80)
        .replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      if (escapedSearch) {
        const rx = new RegExp(escapedSearch, 'i');
        query.$or = [{ subject: rx }, { description: rx }, { segmentTag: rx }];
      }
    }

    const groups = await WhatsAppGroup.find(query)
      .sort({ lastInteraction: -1, createdAt: -1 })
      .lean();

    return res.status(200).json({ groups });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || 'Failed to load groups.' });
  }
});

// ── 2. POST /api/groups : Create Cloud API Group (Normal or Segment <= 8) ────
router.post('/', async (req: Request, res: Response) => {
  if (req.user?.role === 'VIEWER') {
    return res.status(403).json({ error: 'Read-only accounts cannot create groups.' });
  }

  try {
    const tenantId = resolveTenantId(req);
    const tId = new mongoose.Types.ObjectId(tenantId);
    const tenant = await Tenant.findById(tId);
    if (!tenant) return res.status(404).json({ error: 'Tenant not found.' });

    const subject = String(req.body?.subject || '').trim().slice(0, 128);
    const description = String(req.body?.description || '').trim().slice(0, 512);
    const segmentTag = String(req.body?.segmentTag || '').trim();
    const rawJoinMode = req.body?.joinApprovalMode ?? req.body?.join_approval_mode;
    const joinApprovalMode: 'auto_approve' | 'approval_required' =
      rawJoinMode === 'approval_required' ? 'approval_required' : 'auto_approve';
    const clientCustomGroupId =
      typeof (req.body?.clientCustomGroupId ?? req.body?.client_custom_group_id) === 'string'
        ? String(req.body?.clientCustomGroupId ?? req.body?.client_custom_group_id).trim() || undefined
        : undefined;
    const sendInvitesNow = req.body?.sendInvitesNow !== false;
    const requestedCustomerIds: string[] = Array.isArray(req.body?.customerIds)
      ? req.body.customerIds.filter((id: any) => mongoose.Types.ObjectId.isValid(String(id)))
      : [];

    if (!subject) {
      return res.status(400).json({ error: 'Group subject / name is required.' });
    }

    const channel = resolveChannel(tenant, req.body?.channelId);
    if (!channel) {
      return res.status(400).json({ error: 'No active WhatsApp channel configured.' });
    }

    // Resolve target contacts (either explicit customerIds or segment tag)
    let selectedCustomers: any[] = [];
    if (requestedCustomerIds.length > 0) {
      selectedCustomers = await Customer.find({
        _id: { $in: requestedCustomerIds.map((id) => new mongoose.Types.ObjectId(id)) },
        tenantId: tId,
        isDeleted: { $ne: true },
        optOut: { $ne: true },
      }).lean();
    } else if (segmentTag) {
      selectedCustomers = await Customer.find({
        tenantId: tId,
        tags: segmentTag,
        isDeleted: { $ne: true },
        optOut: { $ne: true },
      }).lean();
    }

    if (selectedCustomers.length > MAX_CLOUD_GROUP_PARTICIPANTS) {
      return res.status(400).json({
        error: `Meta WhatsApp Cloud API allows at most ${MAX_CLOUD_GROUP_PARTICIPANTS} participants per group (${selectedCustomers.length} matched). Select up to 8 contacts or use Broadcasts for larger segments.`,
      });
    }

    let metaGroupId = `grp.sim_${Date.now()}_${Math.floor(Math.random() * 1000)}`;
    let inviteLink = `https://chat.whatsapp.com/Sim${Math.random().toString(36).slice(2, 12).toUpperCase()}`;

    if (!isSimulatedChannel(channel)) {
      try {
        const metaGroupPayload: Record<string, any> = {
          messaging_product: 'whatsapp',
          subject,
          ...(description ? { description } : {}),
          ...(rawJoinMode !== undefined ? { join_approval_mode: joinApprovalMode } : {}),
        };
        const metaRes = await axios.post(
          `${GRAPH_URL}/${channel.phoneNumberId}/groups`,
          metaGroupPayload,
          {
            headers: {
              Authorization: `Bearer ${resolveChannelAccessToken(channel)}`,
              'Content-Type': 'application/json',
            },
            timeout: 12000,
          }
        );
        if (metaRes.data?.id) metaGroupId = metaRes.data.id;
        if (metaRes.data?.invite_link) inviteLink = metaRes.data.invite_link;
      } catch (metaErr: any) {
        const msg =
          metaErr?.response?.data?.error?.message ||
          metaErr.message ||
          'Meta Groups API rejected group creation.';
        return res.status(400).json({ error: msg });
      }
    }

    const now = new Date();
    const participants = selectedCustomers.map((c) => ({
      customerId: c._id,
      phone: c.phone,
      name: c.name || c.phone,
      status: 'invited' as const,
      invitedAt: now,
    }));

    const group = await WhatsAppGroup.create({
      tenantId: tId,
      channelId: channel.channelId,
      phoneNumberId: channel.phoneNumberId,
      channelLabel: channel.label,
      metaGroupId,
      subject,
      description: description || undefined,
      inviteLink,
      segmentTag: segmentTag || undefined,
      joinApprovalMode,
      clientCustomGroupId,
      creationStatus: 'SUCCESS',
      status: 'active',
      maxParticipants: MAX_CLOUD_GROUP_PARTICIPANTS,
      participants,
      lastInteraction: now,
      lastMessageReceivedAt: now, // Open group window immediately on creation
      unreadCount: 0,
      lastMessagePreview: {
        content: `Group created (${participants.length} invited)`,
        senderName: 'System',
        direction: 'outbound',
        createdAt: now,
      },
    });

    await Message.create({
      tenantId: tId,
      groupId: group._id,
      phoneNumberId: channel.phoneNumberId,
      channelLabel: channel.label,
      senderType: 'system',
      senderName: 'System',
      direction: 'outbound',
      isInternalNote: false,
      messageType: 'text',
      status: 'sent',
      content: `WhatsApp group "${subject}" created. Invite link: ${inviteLink}`,
    });

    // Optionally dispatch invite link to each selected customer via 1:1 WhatsApp
    let invitedCount = 0;
    const inviteFailures: string[] = [];
    if (sendInvitesNow && selectedCustomers.length > 0) {
      const inviteCopy = `You're invited to join "${subject}" on WhatsApp${description ? ` — ${description}` : ''}.\n\nJoin here: ${inviteLink}`;
      for (const cust of selectedCustomers) {
        try {
          await sendWhatsAppSmartMessage({
            tenantId,
            customerId: String(cust._id),
            channelId: channel.channelId,
            customText: inviteCopy,
            senderRole: 'agent',
          });
          invitedCount += 1;
        } catch (invErr: any) {
          inviteFailures.push(`${cust.name || cust.phone}: ${invErr.message}`);
        }
      }
    }

    await broadcastRealtimeEvent(tenantId, 'group:created', { group });
    void dispatchOutboundWebhook(tenantId, 'GROUP_CREATED', {
      groupId: group._id.toString(),
      metaGroupId: group.metaGroupId,
      subject: group.subject,
      description: group.description,
      inviteLink: group.inviteLink,
      channelId: group.channelId,
      phoneNumberId: group.phoneNumberId,
      participants: group.participants,
      invitedCount,
      group,
    }).catch(() => {});

    return res.status(201).json({
      group,
      invitedCount,
      inviteFailures,
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || 'Failed to create group.' });
  }
});

// ── 3. GET /api/groups/:id/messages : Fetch Group Thread Messages ────────────
router.get('/:id/messages', async (req: Request, res: Response) => {
  try {
    const tenantId = resolveTenantId(req);
    const tId = new mongoose.Types.ObjectId(tenantId);
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ error: 'Invalid group ID.' });
    }
    const gId = new mongoose.Types.ObjectId(req.params.id);

    const group = await WhatsAppGroup.findOne({ _id: gId, tenantId: tId, isDeleted: { $ne: true } });
    if (!group) return res.status(404).json({ error: 'Group not found.' });

    const messages = await Message.find({
      tenantId: tId,
      groupId: gId,
      isDeleted: { $ne: true },
    })
      .sort({ createdAt: 1 })
      .lean();

    if (group.unreadCount > 0) {
      group.unreadCount = 0;
      await group.save();
    }

    return res.status(200).json({ group, messages });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || 'Failed to load group messages.' });
  }
});

// ── 4. POST /api/groups/:id/messages : Send Message to Group ─────────────────
router.post('/:id/messages', async (req: Request, res: Response) => {
  if (req.user?.role === 'VIEWER') {
    return res.status(403).json({ error: 'Read-only accounts cannot send messages.' });
  }

  try {
    const tenantId = resolveTenantId(req);
    const tId = new mongoose.Types.ObjectId(tenantId);
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ error: 'Invalid group ID.' });
    }
    const gId = new mongoose.Types.ObjectId(req.params.id);

    const group = await WhatsAppGroup.findOne({ _id: gId, tenantId: tId, isDeleted: { $ne: true } });
    if (!group) return res.status(404).json({ error: 'Group not found.' });

    const text = String(req.body?.text || '').trim();
    const mediaUrl = typeof req.body?.mediaUrl === 'string' ? req.body.mediaUrl.trim() : '';
    const rawMediaType = String(req.body?.mediaType || '').toLowerCase();
    const mediaType: 'image' | 'video' | 'document' | 'audio' | undefined = (
      ['image', 'video', 'document', 'audio'] as const
    ).includes(rawMediaType as any)
      ? (rawMediaType as 'image' | 'video' | 'document' | 'audio')
      : mediaUrl
      ? 'document'
      : undefined;
    const mimeType = typeof req.body?.mimeType === 'string' ? req.body.mimeType.trim() : undefined;
    const fileName = typeof req.body?.fileName === 'string' ? req.body.fileName.trim() : undefined;

    if (!text && !mediaUrl) {
      return res.status(400).json({ error: 'Message text or media attachment is required.' });
    }

    const tenant = await Tenant.findById(tId);
    if (!tenant) return res.status(404).json({ error: 'Tenant not found.' });
    const channel = resolveChannel(tenant, group.channelId);
    if (!channel) return res.status(400).json({ error: 'No active WhatsApp channel configured.' });

    const breaker = checkChannelCircuitBreaker(channel);
    if (!breaker.canProceed) {
      return res.status(400).json({
        error: `Outbound messaging halted on channel ${channel.displayPhoneNumber}: ${breaker.reason}`,
      });
    }

    const graphPayload: Record<string, any> = {
      messaging_product: 'whatsapp',
      recipient_type: 'group',
      to: group.metaGroupId,
    };
    const resolvedMessageType: 'text' | 'image' | 'video' | 'document' | 'audio' =
      mediaUrl && mediaType ? mediaType : 'text';

    if (mediaUrl && mediaType) {
      graphPayload.type = mediaType;
      graphPayload[mediaType] = {
        link: mediaUrl,
        ...(mediaType !== 'audio' && text ? { caption: text } : {}),
        ...(mediaType === 'document' && fileName ? { filename: fileName } : {}),
      };
    } else {
      graphPayload.type = 'text';
      graphPayload.text = { body: text };
    }

    let wamid = `wamid.grp_sim_${Date.now()}_${Math.floor(Math.random() * 1000)}`;
    if (!isSimulatedChannel(channel)) {
      try {
        await leakyBucketPacer.acquireToken(channel.phoneNumberId, channel.messagingLimitTier || 'TIER_10K');
        const resGraph = await executeWithMetaBackoff(() =>
          axios.post(`${GRAPH_URL}/${channel.phoneNumberId}/messages`, graphPayload, {
            headers: {
              Authorization: `Bearer ${resolveChannelAccessToken(channel)}`,
              'Content-Type': 'application/json',
            },
            timeout: 12000,
          })
        );
        wamid = resGraph.data?.messages?.[0]?.id || wamid;
        if (breaker.isHalfOpenProbe) {
          await resetCircuitBreaker(tenant._id.toString(), channel.phoneNumberId);
        }
      } catch (metaErr: any) {
        const errData = metaErr?.response?.data?.error;
        if (errData?.code === 131042 || errData?.code === 131031) {
          await tripCircuitBreaker(
            tenant._id.toString(),
            channel.phoneNumberId,
            errData?.message || 'Meta account restriction or payment block',
            'PAYMENT_ISSUE'
          ).catch(() => {});
        }
        const msg =
          errData?.message ||
          metaErr.message ||
          'Failed to dispatch message to WhatsApp group.';
        return res.status(400).json({ error: msg });
      }
    }

    const now = new Date();
    const senderName = req.user?.email ? req.user.email.split('@')[0] : 'Agent';
    const displayContent = text || `[${resolvedMessageType.toUpperCase()}]`;

    const savedMsg = await Message.create({
      tenantId: tId,
      groupId: group._id,
      phoneNumberId: channel.phoneNumberId,
      channelLabel: channel.label,
      senderId: req.user?.userId ? new mongoose.Types.ObjectId(req.user.userId) : undefined,
      senderName,
      senderType: 'agent',
      direction: 'outbound',
      isInternalNote: false,
      messageType: resolvedMessageType,
      status: 'sent',
      content: displayContent,
      mediaUrl: mediaUrl || undefined,
      mimeType,
      fileName,
      whatsappMessageId: wamid,
    });

    group.lastInteraction = now;
    group.lastMessagePreview = {
      content: displayContent,
      senderName,
      direction: 'outbound',
      createdAt: now,
    };
    await group.save();

    await broadcastRealtimeEvent(tenantId, 'group:message', {
      groupId: group._id.toString(),
      message: savedMsg,
    });

    return res.status(200).json({ message: savedMsg, group });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || 'Failed to send group message.' });
  }
});

// ── 5. POST /api/groups/:id/invite : Invite Contacts via WhatsApp Link ───────
router.post('/:id/invite', async (req: Request, res: Response) => {
  if (req.user?.role === 'VIEWER') {
    return res.status(403).json({ error: 'Read-only accounts cannot invite contacts.' });
  }

  try {
    const tenantId = resolveTenantId(req);
    const tId = new mongoose.Types.ObjectId(tenantId);
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ error: 'Invalid group ID.' });
    }
    const gId = new mongoose.Types.ObjectId(req.params.id);

    const group = await WhatsAppGroup.findOne({ _id: gId, tenantId: tId, isDeleted: { $ne: true } });
    if (!group) return res.status(404).json({ error: 'Group not found.' });

    const customerIds: string[] = Array.isArray(req.body?.customerIds)
      ? req.body.customerIds.filter((id: any) => mongoose.Types.ObjectId.isValid(String(id)))
      : [];
    if (customerIds.length === 0) {
      return res.status(400).json({ error: 'Select at least one contact to invite.' });
    }

    const activeCount = group.participants.filter((p: any) => p.status !== 'left').length;
    const existingPhones = new Set(group.participants.map((p: any) => p.phone));

    const customers = await Customer.find({
      _id: { $in: customerIds.map((id) => new mongoose.Types.ObjectId(id)) },
      tenantId: tId,
      isDeleted: { $ne: true },
      optOut: { $ne: true },
    }).lean();

    const newCustomers = customers.filter((c) => !existingPhones.has(c.phone));
    if (activeCount + newCustomers.length > group.maxParticipants) {
      return res.status(400).json({
        error: `Meta Cloud API groups are capped at ${group.maxParticipants} participants (${activeCount} already in group).`,
      });
    }

    const now = new Date();
    const inviteCopy = `You're invited to join "${group.subject}" on WhatsApp${group.description ? ` — ${group.description}` : ''}.\n\nJoin here: ${group.inviteLink}`;
    let invitedCount = 0;

    for (const cust of newCustomers) {
      group.participants.push({
        customerId: cust._id,
        phone: cust.phone,
        name: cust.name || cust.phone,
        status: 'invited',
        invitedAt: now,
      });
      try {
        await sendWhatsAppSmartMessage({
          tenantId,
          customerId: String(cust._id),
          channelId: group.channelId,
          customText: inviteCopy,
          senderRole: 'agent',
        });
        invitedCount += 1;
      } catch {
        // Still record invite attempt even if 24h window closed
      }
    }

    await group.save();
    await broadcastRealtimeEvent(tenantId, 'group:updated', { group });
    for (const cust of newCustomers) {
      void dispatchOutboundWebhook(tenantId, 'GROUP_PARTICIPANT_JOINED', {
        groupId: group._id.toString(),
        metaGroupId: group.metaGroupId,
        subject: group.subject,
        source: 'invite',
        participant: {
          customerId: String(cust._id),
          phone: cust.phone,
          name: cust.name || cust.phone,
          status: 'invited',
        },
      }).catch(() => {});
    }

    return res.status(200).json({ group, invitedCount });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || 'Failed to invite contacts.' });
  }
});

// ── 6. DELETE /api/groups/:id : Archive / Remove Group ───────────────────────
router.delete('/:id', async (req: Request, res: Response) => {
  if (req.user?.role === 'VIEWER') {
    return res.status(403).json({ error: 'Read-only accounts cannot delete groups.' });
  }

  try {
    const tenantId = resolveTenantId(req);
    const tId = new mongoose.Types.ObjectId(tenantId);
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ error: 'Invalid group ID.' });
    }
    const gId = new mongoose.Types.ObjectId(req.params.id);

    const group = await WhatsAppGroup.findOne({ _id: gId, tenantId: tId, isDeleted: { $ne: true } });
    if (!group) return res.status(404).json({ error: 'Group not found.' });

    if (group.metaGroupId && !String(group.metaGroupId).startsWith('grp.sim_')) {
      const tenant = await Tenant.findById(tId).select('channels').lean();
      const channel = resolveChannel(tenant, group.channelId);
      if (channel && !isSimulatedChannel(channel)) {
        try {
          await axios.delete(`${GRAPH_URL}/${encodeURIComponent(group.metaGroupId)}`, {
            headers: { Authorization: `Bearer ${resolveChannelAccessToken(channel)}` },
            timeout: 10000,
          });
        } catch (metaErr: any) {
          console.warn(
            `[Groups] Meta group delete skipped for ${group.metaGroupId}:`,
            metaErr?.response?.data?.error?.message || metaErr.message
          );
        }
      }
    }

    group.isDeleted = true;
    group.status = 'closed';
    await group.save();

    await broadcastRealtimeEvent(tenantId, 'group:deleted', { groupId: gId.toString() });
    return res.status(200).json({ success: true });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || 'Failed to remove group.' });
  }
});

// ── 7. GET /api/groups/:id/ai-summary : Group AI Conversation Summary ───────
export async function generateGroupAiSummary(
  groupId: string,
  tenantId: string,
  daysRaw: number = 7
) {
  if (!mongoose.Types.ObjectId.isValid(groupId)) {
    throw new Error('Invalid group ID.');
  }
  const tId = new mongoose.Types.ObjectId(tenantId);
  const gId = new mongoose.Types.ObjectId(groupId);
  const days = Math.max(1, Math.min(7, Number(daysRaw) || 7));

  const group = await WhatsAppGroup.findOne({ _id: gId, tenantId: tId, isDeleted: { $ne: true } }).lean();
  if (!group) throw new Error('Group not found.');

  const cutoff = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
  const messages = await Message.find({
    tenantId: tId,
    groupId: gId,
    isDeleted: { $ne: true },
    senderType: { $ne: 'system' },
    createdAt: { $gte: cutoff },
  })
    .sort({ createdAt: 1 })
    .limit(250)
    .lean();

  const participantMap = new Map<string, { name: string; phone?: string; messageCount: number; lastMessageAt: Date }>();
  for (const m of messages) {
    const label = m.direction === 'outbound' ? (m.senderName || 'Team Agent') : (m.senderName || m.senderPhone || 'Member');
    const key = `${m.direction}:${m.senderPhone || label}`;
    const existing = participantMap.get(key);
    if (existing) {
      existing.messageCount += 1;
      existing.lastMessageAt = new Date(m.createdAt);
    } else {
      participantMap.set(key, {
        name: label,
        phone: m.senderPhone || undefined,
        messageCount: 1,
        lastMessageAt: new Date(m.createdAt),
      });
    }
  }

  const activeParticipants = Array.from(participantMap.values())
    .sort((a, b) => b.messageCount - a.messageCount)
    .slice(0, 8);

  if (messages.length === 0) {
    return {
      groupId,
      groupSubject: (group as any).subject,
      timeframeDays: days,
      messageCount: 0,
      overview: `No member or team messages recorded in "${(group as any).subject}" over the last ${days} day(s).`,
      topics: [],
      actionItems: [],
      activeParticipants: [],
      provider: 'deterministic',
      generatedAt: new Date().toISOString(),
    };
  }

  const transcript = messages
    .map((m) => {
      const who = m.direction === 'outbound' ? `[Team] ${m.senderName || 'Agent'}` : (m.senderName || m.senderPhone || 'Member');
      return `${who}: ${String(m.content || '').slice(0, 280)}`;
    })
    .join('\n');

  const deterministicFallback = () => {
    const recentHighlights = messages
      .slice(-4)
      .map((m) => `${m.senderName || (m.direction === 'outbound' ? 'Team' : 'Member')}: ${String(m.content || '').slice(0, 90)}`);
    const questionMsgs = messages.filter((m) => String(m.content || '').includes('?'));
    return {
      overview: `${messages.length} message(s) exchanged across ${activeParticipants.length} active participant(s) in "${(group as any).subject}" over the past ${days} day(s).`,
      topics: [
        {
          title: 'Recent Group Activity',
          summary: recentHighlights.join(' | ') || 'Active group discussion.',
        },
      ],
      actionItems:
        questionMsgs.length > 0
          ? questionMsgs.slice(-3).map((q) => `Follow up on ${q.senderName || 'member'}'s question: "${String(q.content || '').slice(0, 80)}"`)
          : ['Review recent group messages and confirm next steps with participants.'],
    };
  };

  const tenantDoc = await Tenant.findById(tId).select('aiConfig').lean();
  const execCfg = resolveTenantAiExecutionConfig(tenantDoc?.aiConfig);
  const isByok = execCfg.keySource === 'byok';

  let w1Avail = 0;
  if (!isByok) {
    const freshTenant = await ensureTenantCreditWalletsInitialized(tId).catch(() => null);
    w1Avail = freshTenant
      ? Math.max(0, Number(freshTenant.pipoCredits?.monthlyRemaining || 0)) +
        Math.max(0, Number(freshTenant.pipoCredits?.topUpBalance || 0))
      : 0;
  }

  let aiRes: {
    data: { overview: string; topics: Array<{ title: string; summary: string }>; actionItems: string[] };
    provider: string;
  };
  if (!isByok && w1Avail < PIPO_CREDIT_COSTS.STRICT_DB_QA_OR_ADVICE) {
    aiRes = { data: deterministicFallback(), provider: 'deterministic' };
  } else {
    const expectedCredits = isByok ? 0 : PIPO_CREDIT_COSTS.STRICT_DB_QA_OR_ADVICE;
    aiRes = await runGeminiJson<{
      overview: string;
      topics: Array<{ title: string; summary: string }>;
      actionItems: string[];
    }>({
      systemInstruction:
        'You summarize WhatsApp business group threads concisely. Return strictly JSON with keys: overview (1-2 crisp sentences), topics (array of up to 3 {title, summary}), actionItems (array of up to 4 clear follow-ups). Never invent facts not in the transcript.',
      userPrompt: `Group: "${(group as any).subject}"\nTimeframe: Last ${days} day(s)\nMessages (${messages.length}):\n${transcript}`,
      temperature: 0.1,
      maxOutputTokens: 700,
      fallbackFn: deterministicFallback,
      aiOverride: {
        keySource: execCfg.keySource,
        provider: execCfg.provider,
        model: execCfg.model,
        customApiKey: execCfg.apiKey,
        customEndpoint: execCfg.customEndpoint,
      },
      usageTracking: {
        tenantId,
        mode: 'group_summary',
        creditsCharged: expectedCredits,
      },
    });
  }

  let creditsCharged = 0;
  if (!isByok && aiRes.provider !== 'fallback' && aiRes.provider !== 'deterministic') {
    try {
      await debitPipoCredits({
        tenantId: tId,
        credits: PIPO_CREDIT_COSTS.STRICT_DB_QA_OR_ADVICE,
        category: 'pipo_qa',
        description: `WhatsApp group AI summary for "${(group as any).subject}" (${days}d)`,
      });
      creditsCharged = PIPO_CREDIT_COSTS.STRICT_DB_QA_OR_ADVICE;
    } catch {
      // Non-fatal if concurrent credit conflict
    }
  }

  return {
    groupId,
    groupSubject: (group as any).subject,
    timeframeDays: days,
    messageCount: messages.length,
    overview: aiRes.data?.overview || deterministicFallback().overview,
    topics: Array.isArray(aiRes.data?.topics) ? aiRes.data.topics.slice(0, 3) : [],
    actionItems: Array.isArray(aiRes.data?.actionItems) ? aiRes.data.actionItems.slice(0, 5) : [],
    activeParticipants,
    provider: aiRes.provider,
    creditsCharged,
    generatedAt: new Date().toISOString(),
  };
}

router.get('/:id/ai-summary', async (req: Request, res: Response) => {
  try {
    const tenantId = resolveTenantId(req);
    const days = Number(req.query.days) || 7;
    const summary = await generateGroupAiSummary(req.params.id, tenantId, days);
    return res.status(200).json(summary);
  } catch (err: any) {
    const status = err.message === 'Group not found.' ? 404 : 400;
    return res.status(status).json({ error: err.message || 'Failed to generate group AI summary.' });
  }
});

export default router;
