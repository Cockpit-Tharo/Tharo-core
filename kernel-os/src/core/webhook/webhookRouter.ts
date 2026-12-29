import { Request, Response } from 'express';
import crypto from 'crypto';
import Tenant, { getTenantByPhoneNumberIdCached } from '../tenant/Tenant';
import Customer from '../messaging/Customer';
import Message from '../messaging/Message';
import WhatsAppGroup from '../messaging/WhatsAppGroup';
import WhatsAppFlow from '../messaging/WhatsAppFlow';
import ScheduledMessage from '../queue/ScheduledMessage';
import BroadcastCampaign from '../campaign/BroadcastCampaign';
import WebhookDeadLetter from './WebhookDeadLetter';
import {
  enqueueWebhookInbox,
  processWebhookInboxById,
} from './webhookDurabilityService';
import {
  enqueueInboundWebhookJob,
  isBullMqActive,
  removeBullMqJobsByScheduledIds,
} from '../queue/bullmqQueues';
import { transcribeAudioResilient, transcribeAudioStream } from '../voice/whisperService';
import { estimateAudioDurationSeconds } from '../voice/sonioxService';
import { streamMediaToR2 } from '../media/r2StorageService';
import { broadcastRealtimeEvent } from '../events/pusherService';
import { getAdapterForVertical } from '../../adapters';
import { scheduleAIAutoReply } from '../ai/aiReplyEngine';
import MetaTemplate from '../templates/MetaTemplate';
import SalonStaff from '../../models/salon/SalonStaff';
import { handleInboundSalonStaffCommand } from '../salon/salonStaffWhatsAppBot';
import CallRecord from '../../models/telephony/CallRecord';
import { analyzeCallTranscript } from '../../connectors/telephony/callProcessor';
import { appendCallToLeadAndChat } from '../real_estate/developerClientSyncService';
import { getActiveSession, advanceSessionStep, completeSession } from '../session/sessionService';
import { classifyMessageIntent } from '../messaging/intentClassifier';
import { autoAssignInboundLead } from '../messaging/leadRoutingService';
import { tripCircuitBreaker, resetCircuitBreaker } from '../resilience/circuitBreaker';
import { fetchAndCachePortfolioMessagingLimit, normalizePortfolioMessagingLimit } from '../messaging/channelRouter';
import { checkAudioTranscriptionRate } from '../resilience/rateLimiter';
import WalletTransaction from '../wallet/WalletTransaction';
import {
  PIPO_CREDIT_COSTS,
  PIPO_HARD_CAPS,
  debitPipoCredits,
  ensureTenantCreditWalletsInitialized
} from '../wallet/walletService';
import {
  recordMetaWebhookPaymentIssue,
  recordMetaWebhookPricing
} from '../messaging/metaBillingService';
import { sendWhatsAppSmartMessage } from '../messaging/smartInterceptor';
import { isWorkspaceBillingActive } from '../billing/subscriptionGuard';
import { dispatchOutboundWebhook } from './outboundWebhookService';
import { triggerWorkflowsForEvent, resumeWaitingWorkflows } from '../automation/workflowEngine';
import { handleInboundNumericMenuOrSalonReply } from '../messaging/numericMenuHandler';
import {
  isClosingAcknowledgement,
  evaluateCxSurveillance,
  extractAndMergeCrmFields,
} from '../ai/aiCopilotService';
import { processEndedCall } from '../../connectors/telephony/callProcessor';
import { fetchMetaCallTranscript } from '../../connectors/telephony/whatsAppCallingService';
import { resolveChannelAccessToken } from '../security/secretCrypto';
import { invalidateTenantCache, isCoexConnectionMode } from '../tenant/Tenant';
import { updateChannelHealthState } from '../messaging/coexOnboardingHelper';

const VALID_MESSAGE_TYPES = new Set([
  'text',
  'image',
  'document',
  'audio',
  'video',
  'location',
  'template',
  'interactive',
  'button',
  'reaction',
  'contacts',
  'sticker',
]);

function normalizeWaMessageType(
  rawType?: string
): 'text' | 'image' | 'document' | 'audio' | 'video' | 'location' | 'template' | 'interactive' | 'button' | 'reaction' | 'contacts' | 'sticker' {
  const t = String(rawType || 'text').toLowerCase();
  if (t === 'order') return 'interactive';
  return VALID_MESSAGE_TYPES.has(t) ? (t as any) : 'text';
}

function evaluateWhatsAppOptKeyword(
  rawText: string,
  interactiveData?: any
): 'opt_out' | 'opt_in' | null {
  const actionId = String(interactiveData?.actionId || '').trim().toLowerCase();
  if (['opt_out', 'unsubscribe', 'stop_promotions', 'stop_promos'].includes(actionId)) {
    return 'opt_out';
  }
  if (['opt_in', 'subscribe', 'resubscribe', 'start_promotions'].includes(actionId)) {
    return 'opt_in';
  }

  // Strip trailing punctuation/whitespace so "STOP!", "stop.", "Unsubscribe" match
  // without false-matching normal sentences like "don't stop my booking".
  const normalized = String(rawText || '')
    .trim()
    .toLowerCase()
    .replace(/[.!?,;:'"]+$/g, '')
    .replace(/\s+/g, ' ');

  if (!normalized) return null;
  if (/^(stop|stop all|unsubscribe|opt out|opt-out|optout|cancel promos)$/.test(normalized)) {
    return 'opt_out';
  }
  if (/^(start|unstop|subscribe|resubscribe|re-subscribe)$/.test(normalized)) {
    return 'opt_in';
  }
  return null;
}
import { scheduleSalonTemplatesAutoSubmissionForConnectedTenants } from '../templates/templateSyncService';
import { systemLogService } from '../logging';

function getMetaAppSecret(): string {
  return (process.env.META_APP_SECRET || '').trim();
}

function getMetaWebhookVerifyToken(): string {
  const configured = (process.env.META_WEBHOOK_VERIFY_TOKEN || '').trim();
  if (configured) return configured;
  return process.env.NODE_ENV === 'production' ? '' : 'kernel_verify_token';
}

/**
 * 1. Meta Webhook Subscription Challenge Verification (GET /api/webhook)
 */
export const verifyWebhook = (req: Request, res: Response) => {
  const mode = req.query['hub.mode'];
  const token = req.query['hub.verify_token'];
  const challenge = req.query['hub.challenge'];
  const expectedToken = getMetaWebhookVerifyToken();

  if (expectedToken && mode === 'subscribe' && token === expectedToken) {
    console.log('[Meta Webhook] Successfully verified webhook challenge.');
    scheduleSalonTemplatesAutoSubmissionForConnectedTenants('webhook_challenge_verified');
    return res.status(200).send(challenge);
  }

  return res.status(403).json({ error: 'Webhook verification token mismatch' });
};

/**
 * 2. HMAC-SHA256 Security Verification Middleware
 */
export const verifyMetaSignature = (req: Request, res: Response, next: Function) => {
  const appSecret = getMetaAppSecret();
  if (!appSecret) {
    if (process.env.NODE_ENV === 'test' && process.env.ALLOW_UNSIGNED_TEST_WEBHOOKS === 'true') {
      return next();
    }
    console.warn('[Security Block] META_APP_SECRET not configured. Rejecting unsigned Meta webhook.');
    return res.status(401).json({ error: 'META_APP_SECRET not configured.' });
  }

  const signatureHeader = String(req.headers['x-hub-signature-256'] || '').trim();
  if (!signatureHeader || !signatureHeader.startsWith('sha256=')) {
    return res.status(401).json({ error: 'Missing or malformed X-Hub-Signature-256 header' });
  }

  const rawBody = (req as any).rawBody;
  if (!Buffer.isBuffer(rawBody) || rawBody.length === 0) {
    return res.status(400).json({ error: 'Raw webhook payload missing.' });
  }
  const expectedHash = crypto
    .createHmac('sha256', appSecret)
    .update(rawBody)
    .digest('hex');

  const receivedHash = signatureHeader.slice('sha256='.length);
  const expectedBuf = Buffer.from(expectedHash, 'hex');
  const receivedBuf = /^[0-9a-fA-F]+$/.test(receivedHash)
    ? Buffer.from(receivedHash, 'hex')
    : Buffer.alloc(0);

  if (expectedBuf.length === 0 || expectedBuf.length !== receivedBuf.length || !crypto.timingSafeEqual(expectedBuf, receivedBuf)) {
    console.error('[Security Alert] Invalid Webhook HMAC-SHA256 Signature detected!');
    return res.status(401).json({ error: 'Invalid HMAC signature' });
  }

  next();
};

const COEX_MEDIA_CONCURRENCY = 2;
const coexMediaQueue: Array<() => Promise<void>> = [];
let activeCoexMediaWorkers = 0;

function runNextCoexMediaTask(): void {
  if (activeCoexMediaWorkers >= COEX_MEDIA_CONCURRENCY || coexMediaQueue.length === 0) return;
  const task = coexMediaQueue.shift();
  if (!task) return;
  activeCoexMediaWorkers += 1;
  task()
    .catch((err) => console.warn('[CoEx Media Mirror Warning]', err?.message || err))
    .finally(() => {
      activeCoexMediaWorkers = Math.max(0, activeCoexMediaWorkers - 1);
      runNextCoexMediaTask();
    });
}

function enqueueCoexMediaDownload(params: {
  tenantId: string;
  messageId: any;
  accessToken: string;
  mediaId?: string;
  mimeType?: string;
}): void {
  if (!params.mediaId || !params.accessToken || coexMediaQueue.length >= 500) return;
  coexMediaQueue.push(async () => {
    const r2Res = await streamMediaToR2(
      params.tenantId,
      params.accessToken,
      params.mediaId!,
      params.mimeType || 'application/octet-stream'
    );
    if (r2Res?.publicUrl || r2Res?.r2Key) {
      await Message.updateOne(
        { _id: params.messageId, tenantId: params.tenantId },
        {
          $set: {
            ...(r2Res.publicUrl ? { mediaUrl: r2Res.publicUrl } : {}),
            ...(r2Res.r2Key ? { r2Key: r2Res.r2Key } : {}),
          },
        }
      );
    }
  });
  runNextCoexMediaTask();
}

async function isPhoneExcludedByCoexPrivacy(
  tenant: any,
  channel: any,
  rawPhone?: string
): Promise<boolean> {
  if (!tenant || !channel || !rawPhone) return false;
  const digits = String(rawPhone).replace(/\D/g, '');
  if (!digits) return false;
  const normPhone = String(rawPhone).trim().startsWith('+') ? String(rawPhone).trim() : `+${digits}`;

  const excludedPhones: string[] = Array.isArray(channel.coexExcludedPhones)
    ? channel.coexExcludedPhones
    : [];
  for (const ex of excludedPhones) {
    const exTrim = String(ex || '').trim();
    const exDigits = exTrim.replace(/\D/g, '');
    if (exTrim === normPhone || (exDigits && exDigits === digits)) {
      return true;
    }
  }

  if (channel.coexSyncMode === 'existing_customers_only') {
    const exists = await Customer.exists({
      tenantId: tenant._id,
      isDeleted: { $ne: true },
      $or: [{ phone: normPhone }, { phone: digits }, { phone: `+${digits}` }],
    });
    if (!exists) {
      return true;
    }
  }

  return false;
}

async function ingestSmbStateSync(
  tenant: any,
  stateSyncItems: any[],
  channel?: any
): Promise<void> {
  if (!tenant || !Array.isArray(stateSyncItems)) return;
  for (const item of stateSyncItems) {
    if (item?.type === 'contact' && item.contact?.phone_number) {
      const rawP = String(item.contact.phone_number).trim();
      const digits = rawP.replace(/\D/g, '');
      if (!digits) continue;
      const normP = rawP.startsWith('+') ? rawP : `+${digits}`;
      if (await isPhoneExcludedByCoexPrivacy(tenant, channel, normP)) {
        continue;
      }
      const action = String(item.action || 'add').trim().toLowerCase();

      if (action === 'remove' || action === 'delete') {
        await Customer.updateOne(
          { tenantId: tenant._id, phone: normP },
          { $unset: { whatsappName: 1 } }
        ).catch(() => {});
        continue;
      }

      const displayName = String(
        item.contact.full_name ||
          item.contact.first_name ||
          item.contact.push_name ||
          normP
      ).trim();

      const existingCust = await Customer.findOne({ tenantId: tenant._id, phone: normP })
        .select('_id name')
        .lean();

      if (!existingCust) {
        await Customer.create({
          tenantId: tenant._id,
          phone: normP,
          name: displayName,
          whatsappName: displayName,
          chatStatus: 'open',
          lastInteraction: new Date(),
        }).catch(() => {});
      } else {
        const currentName = String(existingCust.name || '').trim();
        const isBarePhoneName =
          !currentName || currentName === normP || currentName.replace(/\D/g, '') === digits;
        await Customer.updateOne(
          { _id: existingCust._id, tenantId: tenant._id },
          {
            $set: {
              whatsappName: displayName,
              ...(isBarePhoneName && displayName ? { name: displayName } : {}),
            },
          }
        ).catch(() => {});
      }
    }
  }
}

async function ingestCoExHistoryChunks(
  tenant: any,
  channel: any,
  phoneId: string,
  valOrChunks: any
): Promise<void> {
  if (!tenant || !channel) return;
  const resolvedPhoneId = phoneId || channel.phoneNumberId;
  const rawList = Array.isArray(valOrChunks)
    ? valOrChunks
    : Array.isArray(valOrChunks?.history)
    ? valOrChunks.history
    : valOrChunks && typeof valOrChunks === 'object'
    ? [valOrChunks]
    : [];
  if (rawList.length === 0) return;

  const rootErrors = Array.isArray(valOrChunks?.errors) ? valOrChunks.errors : [];
  const hasDeclinedError = (errs: any[]): boolean =>
    errs.some((er) => Number(er?.code) === 2593109 || Number(er?.error_subcode) === 2593109);

  if (hasDeclinedError(rootErrors)) {
    await Tenant.updateOne(
      { _id: tenant._id, 'channels.phoneNumberId': resolvedPhoneId },
      { $set: { 'channels.$.historySyncStatus': 'declined' } }
    );
    await invalidateTenantCache(tenant).catch(() => {});
    await broadcastRealtimeEvent(tenant._id.toString(), 'channel:health_updated', {
      channelId: channel.channelId,
      phoneNumberId: resolvedPhoneId,
      historySyncStatus: 'declined',
    }).catch(() => {});
    return;
  }

  const chToken = resolveChannelAccessToken(channel);
  const channelDigits = String(channel.displayPhoneNumber || '').replace(/\D/g, '');
  let completedFinalPhase = false;

  for (const chunk of rawList) {
    if (!chunk || typeof chunk !== 'object') continue;
    const chunkErrors = Array.isArray(chunk.errors) ? chunk.errors : [];
    if (hasDeclinedError(chunkErrors)) {
      await Tenant.updateOne(
        { _id: tenant._id, 'channels.phoneNumberId': resolvedPhoneId },
        { $set: { 'channels.$.historySyncStatus': 'declined' } }
      );
      await invalidateTenantCache(tenant).catch(() => {});
      await broadcastRealtimeEvent(tenant._id.toString(), 'channel:health_updated', {
        channelId: channel.channelId,
        phoneNumberId: resolvedPhoneId,
        historySyncStatus: 'declined',
      }).catch(() => {});
      return;
    }

    const phase = chunk.metadata?.phase ?? valOrChunks?.metadata?.phase;
    const progress = chunk.metadata?.progress ?? valOrChunks?.metadata?.progress;
    if (Number(phase) === 2 && Number(progress) === 100) {
      completedFinalPhase = true;
    }

    const threads = Array.isArray(chunk.threads)
      ? chunk.threads
      : Array.isArray(chunk.messages) || Array.isArray(chunk.message_echoes)
      ? [{ id: '', messages: chunk.messages || [], message_echoes: chunk.message_echoes || [] }]
      : [];

    for (const thread of threads) {
      const threadMsgs = [
        ...(Array.isArray(thread?.messages) ? thread.messages : []),
        ...(Array.isArray(thread?.message_echoes)
          ? thread.message_echoes.map((m: any) => ({ ...m, is_echo: true, from_me: true }))
          : []),
      ];

      for (const hm of threadMsgs) {
        if (!hm?.id) continue;
        const dup = await Message.findOne({ tenantId: tenant._id, whatsappMessageId: hm.id })
          .select('_id')
          .lean();
        if (dup) continue;

        const fromDigits = String(hm.from || '').replace(/\D/g, '');
        const isOut = Boolean(hm.from_me || hm.is_echo || (channelDigits && fromDigits === channelDigits));
        const peerRaw = isOut ? hm.to || thread.id || hm.from : hm.from || thread.id;
        if (!peerRaw) continue;
        const peerDigits = String(peerRaw).replace(/\D/g, '');
        if (!peerDigits) continue;
        const peerPhone = String(peerRaw).startsWith('+') ? String(peerRaw) : `+${peerDigits}`;
        if (await isPhoneExcludedByCoexPrivacy(tenant, channel, peerPhone)) {
          continue;
        }
        const msgDate = hm.timestamp ? new Date(Number(hm.timestamp) * 1000) : new Date();

        let histCustomer = await Customer.findOne({ tenantId: tenant._id, phone: peerPhone });
        if (!histCustomer) {
          histCustomer = await Customer.create({
            tenantId: tenant._id,
            name: peerPhone,
            phone: peerPhone,
            lastChannelPhoneNumberId: resolvedPhoneId,
            channelLabel: channel.label,
            lastInteraction: msgDate,
            // Only anchor 24h window on real inbound customer message timestamps (never echoes!)
            ...(!isOut ? { lastMessageReceivedAt: msgDate } : {}),
            chatStatus: 'open',
          });
        } else {
          let dirty = false;
          if (!histCustomer.lastInteraction || msgDate > histCustomer.lastInteraction) {
            histCustomer.lastInteraction = msgDate;
            dirty = true;
          }
          if (!isOut && (!histCustomer.lastMessageReceivedAt || msgDate > histCustomer.lastMessageReceivedAt)) {
            histCustomer.lastMessageReceivedAt = msgDate;
            dirty = true;
          }
          if (dirty) await histCustomer.save();
        }

        const histType = normalizeWaMessageType(hm.type);
        const histBody = hm.text?.body || hm[histType]?.caption || `[${histType.toUpperCase()}]`;
        const histMediaObj = hm[histType] || hm[String(hm.type || '').toLowerCase()];
        const histMediaId = histMediaObj?.id;
        const histMime = histMediaObj?.mime_type;

        try {
          const createdHist = await Message.create({
            tenantId: tenant._id,
            customerId: histCustomer._id,
            phoneNumberId: resolvedPhoneId,
            channelLabel: channel.label,
            senderType: isOut ? 'coex_mobile_app' : 'customer',
            senderName: isOut ? 'Owner (History Sync)' : histCustomer.name,
            direction: isOut ? 'outbound' : 'inbound',
            messageType: histType,
            status: isOut ? 'sent' : 'received',
            content: histBody,
            mediaId: histMediaId,
            mimeType: histMime,
            whatsappMessageId: hm.id,
            createdAt: msgDate,
          });

          if (histMediaId && chToken && ['image', 'document', 'video', 'audio', 'sticker'].includes(histType)) {
            enqueueCoexMediaDownload({
              tenantId: tenant._id.toString(),
              messageId: createdHist._id,
              accessToken: chToken,
              mediaId: histMediaId,
              mimeType: histMime,
            });
          }
        } catch (histErr: any) {
          if (histErr?.code !== 11000) {
            console.warn('[CoEx History Insert Warning]', histErr?.message || histErr);
          }
        }
      }
    }
  }

  await Tenant.updateOne(
    { _id: tenant._id, 'channels.phoneNumberId': resolvedPhoneId },
    {
      $set: {
        'channels.$.lastAppActivityAt': new Date(),
        'channels.$.historySyncStatus': completedFinalPhase ? 'completed' : 'in_progress',
      },
    }
  ).catch(() => {});

  if (completedFinalPhase) {
    await invalidateTenantCache(tenant).catch(() => {});
    await broadcastRealtimeEvent(tenant._id.toString(), 'channel:health_updated', {
      channelId: channel.channelId,
      phoneNumberId: resolvedPhoneId,
      historySyncStatus: 'completed',
    }).catch(() => {});
  }
}

/**
 * Core Payload Processor: Decoupled for standard webhook ingestion AND dead-letter replay
 */
export async function processWebhookPayload(payload: any) {
  const { object, entry } = payload;
  if (object !== 'whatsapp_business_account' || !entry || !entry[0]) return;

  for (const e of entry) {
    const entryWabaId = e.id ? String(e.id) : undefined;
    const wabaTenant = entryWabaId
      ? await Tenant.findOne({ 'channels.wabaId': entryWabaId }).select('_id').lean()
      : null;

    for (const change of (e.changes || [])) {
      // ── WHATSAPP CLOUD API GROUP LIFECYCLE & PARTICIPANT WEBHOOKS ───────────
      if (change.field === 'group_lifecycle_update' || change.field === 'group_participants_update') {
        const val = change.value || {};
        const metaGroupId = val.group_id || val.id;
        if (metaGroupId) {
          const groupQuery = WhatsAppGroup.findOne({
            metaGroupId: String(metaGroupId),
            ...(wabaTenant?._id ? { tenantId: wabaTenant._id } : {}),
          });
          if (!wabaTenant?._id) {
            groupQuery.setOptions({ controlPlaneBypass: true } as any);
          }
          const groupDoc = await groupQuery;
          if (groupDoc) {
            if (val.invite_link) groupDoc.inviteLink = String(val.invite_link);
            if (val.subject) groupDoc.subject = String(val.subject);

            const updates = Array.isArray(val.participants) ? val.participants : val.wa_id ? [val] : [];
            const joinedParticipants: Array<{ phone: string; name: string; action: string }> = [];
            const leftParticipants: Array<{ phone: string; name: string; action: string }> = [];

            for (const p of updates) {
              const rawPhone = String(p.wa_id || p.phone || '');
              if (!rawPhone) continue;
              const normPhone = rawPhone.startsWith('+') ? rawPhone : `+${rawPhone}`;
              const action = String(p.action || val.event || '').toLowerCase();
              const isLeaveOrRemove = action.includes('leave') || action.includes('remove');
              const existing = groupDoc.participants.find((item: any) => item.phone === normPhone);
              if (isLeaveOrRemove) {
                if (existing) {
                  existing.status = 'left';
                }
                leftParticipants.push({
                  phone: normPhone,
                  name: existing?.name || p.profile_name || normPhone,
                  action: action || 'left',
                });
              } else if (existing) {
                const prevStatus = existing.status;
                existing.status = 'joined';
                if (!existing.joinedAt) existing.joinedAt = new Date();
                if (prevStatus !== 'joined') {
                  joinedParticipants.push({
                    phone: normPhone,
                    name: existing.name || p.profile_name || normPhone,
                    action: action || 'joined',
                  });
                }
              } else {
                const displayName = p.profile_name || normPhone;
                groupDoc.participants.push({
                  phone: normPhone,
                  name: displayName,
                  status: 'joined',
                  joinedAt: new Date(),
                });
                joinedParticipants.push({
                  phone: normPhone,
                  name: displayName,
                  action: action || 'joined',
                });
              }
            }

            await groupDoc.save();
            const grpTenantId = groupDoc.tenantId.toString();
            await broadcastRealtimeEvent(grpTenantId, 'group:updated', { group: groupDoc });

            const lifecycleEvent = String(val.event || val.type || '').toLowerCase();
            if (change.field === 'group_lifecycle_update' && lifecycleEvent.includes('create')) {
              void dispatchOutboundWebhook(grpTenantId, 'GROUP_CREATED', {
                groupId: groupDoc._id.toString(),
                metaGroupId: groupDoc.metaGroupId,
                subject: groupDoc.subject,
                inviteLink: groupDoc.inviteLink,
                source: 'webhook',
                group: groupDoc,
              }).catch(() => {});
            }

            for (const jp of joinedParticipants) {
              void dispatchOutboundWebhook(grpTenantId, 'GROUP_PARTICIPANT_JOINED', {
                groupId: groupDoc._id.toString(),
                metaGroupId: groupDoc.metaGroupId,
                subject: groupDoc.subject,
                source: 'webhook',
                participant: jp,
              }).catch(() => {});
            }

            for (const lp of leftParticipants) {
              void dispatchOutboundWebhook(grpTenantId, 'GROUP_PARTICIPANT_LEFT', {
                groupId: groupDoc._id.toString(),
                metaGroupId: groupDoc.metaGroupId,
                subject: groupDoc.subject,
                source: 'webhook',
                participant: lp,
              }).catch(() => {});
            }
          }
        }
        continue;
      }

      // ── QUALITY RATING UPDATE WEBHOOK ──────────────────────────────────────
      if (change.field === 'phone_number_quality_update') {
        const val = change.value || {};
        const rawPhone = String(val.display_phone_number || val.phone_number || '').trim();
        const digitsOnly = rawPhone.replace(/\D/g, '');
        const cleanPhone = digitsOnly ? `+${digitsOnly}` : '';
        const phoneCandidates = Array.from(new Set([rawPhone, cleanPhone, digitsOnly].filter(Boolean)));

        let tenant =
          phoneCandidates.length > 0
            ? await Tenant.findOne({ 'channels.displayPhoneNumber': { $in: phoneCandidates } })
            : null;
        if (!tenant && wabaTenant?._id) {
          tenant = await Tenant.findById(wabaTenant._id);
        }

        if (tenant) {
          const channel =
            (phoneCandidates.length > 0
              ? tenant.channels.find((c) => {
                  const chDigits = String(c.displayPhoneNumber || '').replace(/\D/g, '');
                  return (
                    phoneCandidates.includes(c.displayPhoneNumber) ||
                    (digitsOnly && chDigits === digitsOnly)
                  );
                })
              : undefined) ||
            tenant.channels.find((c) => c.wabaId === entryWabaId && c.isDefault) ||
            tenant.channels.find((c) => c.wabaId === entryWabaId);

          if (channel) {
            const eventUpper = String(val.event || '').toUpperCase();
            const quality =
              eventUpper.includes('RED') ||
              eventUpper === 'DOWNGRADE' ||
              eventUpper === 'RESTRICTED' ||
              eventUpper === 'BANNED'
                ? 'RED'
                : eventUpper === 'FLAGGED' || eventUpper.includes('YELLOW')
                ? 'YELLOW'
                : eventUpper.includes('GREEN') || eventUpper === 'UPGRADE' || val.current_limit
                ? 'GREEN'
                : 'UNKNOWN';

            channel.qualityRating = quality as any;
            if (val.current_limit) {
              channel.messagingLimitTier = String(val.current_limit) as any;
            }
            await tenant.save();
            await invalidateTenantCache(tenant).catch(() => {});

            if (quality === 'RED') {
              systemLogService.logError(
                'CHANNELS',
                'META_CHANNEL_QUALITY_RED',
                `WhatsApp channel ${channel.displayPhoneNumber} dropped to RED quality (${eventUpper || 'DOWNGRADE'}). Running broadcasts paused.`,
                new Error(`Quality RED: ${eventUpper || 'DOWNGRADE'}`),
                { tenantId: tenant._id, tenantSlug: tenant.slug }
              );
              await BroadcastCampaign.updateMany(
                {
                  tenantId: tenant._id,
                  status: 'running',
                  $or: [{ channelPhoneNumberId: channel.phoneNumberId }, { channelPhoneNumberId: { $exists: false } }],
                },
                { $set: { status: 'paused', failureReason: 'Auto-paused: Meta channel quality dropped to RED.' } }
              ).catch(() => {});
            }

            await broadcastRealtimeEvent(tenant._id.toString(), 'channel:quality_updated', {
              channelId: channel.channelId,
              phoneNumberId: channel.phoneNumberId,
              displayPhoneNumber: channel.displayPhoneNumber,
              qualityRating: channel.qualityRating,
              messagingLimitTier: channel.messagingLimitTier,
              event: eventUpper || null,
            });
            console.log(`[Meta Quality Guard] Updated quality for ${channel.displayPhoneNumber} to ${quality}`);
          }
        }
        continue;
      }

      // ── TEMPLATE APPROVAL STATUS UPDATE WEBHOOK ────────────────────────────
      if (change.field === 'message_template_status_update') {
        const val = change.value;
        if (val && val.message_template_id) {
          const eventStatus = String(val.event || '').toUpperCase();
          const submissionStatus =
            eventStatus === 'APPROVED'
              ? 'approved'
              : eventStatus === 'REJECTED'
              ? 'rejected'
              : undefined;
          const updatedTpl = await MetaTemplate.findOneAndUpdate(
            {
              ...(wabaTenant ? { tenantId: wabaTenant._id } : {}),
              ...(entryWabaId ? { wabaId: entryWabaId } : {}),
              $or: [
                { metaTemplateId: String(val.message_template_id) },
                ...(val.message_template_name ? [{ name: val.message_template_name }] : [])
              ]
            },
            {
              status: eventStatus,
              rejectionReason: val.reason,
              ...(submissionStatus ? { metaSubmissionStatus: submissionStatus } : {}),
              syncedAt: new Date()
            },
            { new: true }
          ).setOptions(wabaTenant ? {} : ({ controlPlaneBypass: true } as any));
          if (updatedTpl?.tenantId) {
            await broadcastRealtimeEvent(updatedTpl.tenantId.toString(), 'template:status_updated', {
              templateName: updatedTpl.name,
              status: eventStatus,
              reason: val.reason
            });
          }
          console.log(`[Meta Template Guard] Template ${val.message_template_name} updated to ${val.event}`);
        }
        continue;
      }

      // ── TEMPLATE CATEGORY RECLASSIFICATION WEBHOOK ─────────────────────────
      if (change.field === 'template_category_update') {
        const val = change.value;
        if (val) {
          const targetCategory = String(val.new_category || val.correct_category || 'MARKETING').toUpperCase();
          const prevCategory = val.previous_category ? String(val.previous_category).toUpperCase() : 'UTILITY';
          const notice = val.new_category
            ? `Meta Category Reclassification: Template "${val.message_template_name || val.message_template_id}" was automatically changed from ${prevCategory} to ${targetCategory} by Meta.`
            : `Meta Upcoming Category Change: Meta flagged "${val.message_template_name || val.message_template_id}" to move from ${prevCategory} to ${targetCategory}.`;

          const updatedTpl = await MetaTemplate.findOneAndUpdate(
            {
              ...(wabaTenant ? { tenantId: wabaTenant._id } : {}),
              ...(entryWabaId ? { wabaId: entryWabaId } : {}),
              $or: [
                ...(val.message_template_id ? [{ metaTemplateId: String(val.message_template_id) }] : []),
                ...(val.message_template_name ? [{ name: val.message_template_name }] : [])
              ]
            },
            {
              $set: {
                category: targetCategory,
                previousCategory: prevCategory,
                categoryAutoAdjusted: true,
                categoryWarning: notice,
                metaSubmissionStatus: 'reclassified',
                syncedAt: new Date()
              }
            },
            { new: true }
          ).setOptions(wabaTenant ? {} : ({ controlPlaneBypass: true } as any));

          systemLogService.logWarn(
            'CHANNELS',
            'META_TEMPLATE_CATEGORY_RECLASSIFIED',
            notice,
            {
              tenantId: updatedTpl?.tenantId || null,
              details: {
                messageTemplateId: val.message_template_id,
                messageTemplateName: val.message_template_name,
                previousCategory: prevCategory,
                newCategory: val.new_category,
                correctCategory: val.correct_category
              }
            }
          );

          if (updatedTpl?.tenantId) {
            await broadcastRealtimeEvent(updatedTpl.tenantId.toString(), 'template:category_updated', {
              templateName: updatedTpl.name,
              previousCategory: prevCategory,
              newCategory: targetCategory,
              notice
            });
          }
          console.warn(`[Meta Template Category Update] ${notice}`);
        }
        continue;
      }

      // ── ACCOUNT UPDATE WEBHOOK (Tier Upgrades & Restrictions) ───────────────
      if (change.field === 'account_update') {
        const val = change.value;
        if (val) {
          console.log(`[Meta Account Webhook] Received account_update:`, val);
          const rawPhone = String(val.phone_number || val.display_phone_number || '').trim();
          const digitsOnly = rawPhone.replace(/\D/g, '');
          const phoneCandidates = Array.from(
            new Set([rawPhone, digitsOnly ? `+${digitsOnly}` : '', digitsOnly].filter(Boolean))
          );

          let tenant =
            phoneCandidates.length > 0
              ? await Tenant.findOne({ 'channels.displayPhoneNumber': { $in: phoneCandidates } })
              : null;
          if (!tenant && wabaTenant?._id) {
            tenant = await Tenant.findById(wabaTenant._id);
          }

          if (tenant) {
            const matchingChannels =
              phoneCandidates.length > 0
                ? tenant.channels.filter((c) => {
                    const chDigits = String(c.displayPhoneNumber || '').replace(/\D/g, '');
                    return phoneCandidates.includes(c.displayPhoneNumber) || (digitsOnly && chDigits === digitsOnly);
                  })
                : tenant.channels.filter((c) => !entryWabaId || c.wabaId === entryWabaId);
            const targetChannels = matchingChannels.length > 0 ? matchingChannels : tenant.channels.slice(0, 1);

            for (const channel of targetChannels) {
              if (val.event === 'PAYMENT_ISSUE') {
                await tripCircuitBreaker(tenant._id.toString(), channel.phoneNumberId, 'Meta WABA payment issue reported', 'PAYMENT_ISSUE');
                await recordMetaWebhookPaymentIssue({
                  tenantId: tenant._id,
                  code: 131042,
                  message: 'Meta Business Manager reported a WABA payment issue. Update your card in Meta Billing Hub.'
                });
                await broadcastRealtimeEvent(tenant._id.toString(), 'channel:quality_updated', {
                  channelId: channel.channelId,
                  displayPhoneNumber: channel.displayPhoneNumber,
                  status: 'PAYMENT_ISSUE',
                });
              } else if (
                val.event === 'DISABLED' ||
                val.event === 'RESTRICTED' ||
                val.event === 'ACCOUNT_VIOLATION' ||
                val.event === 'ACCOUNT_RESTRICTION' ||
                val.event === 'ACCOUNT_DELETED'
              ) {
                channel.qualityRating = 'RED';
                channel.healthStatus = 'disconnected';
                if (isCoexConnectionMode(channel.connectionMode)) {
                  channel.coexStatus = 'disconnected';
                }
                await tenant.save();
                await invalidateTenantCache(tenant).catch(() => {});
                await tripCircuitBreaker(tenant._id.toString(), channel.phoneNumberId, `WABA account status: ${val.event}`, 'RESTRICTED');
                await broadcastRealtimeEvent(tenant._id.toString(), 'channel:quality_updated', {
                  channelId: channel.channelId,
                  displayPhoneNumber: channel.displayPhoneNumber,
                  qualityRating: 'RED',
                  status: 'RESTRICTED',
                  healthStatus: channel.healthStatus,
                });
              } else if (val.event === 'ACCOUNT_OFFBOARDED') {
                const nowOff = new Date();
                channel.status = 'offboarded_reconnecting';
                channel.offboardedAt = nowOff;
                channel.healthStatus = 'disconnected';
                if (isCoexConnectionMode(channel.connectionMode)) {
                  channel.coexStatus = 'disconnected';
                }
                tenant.markModified('channels');
                await tenant.save();
                await invalidateTenantCache(tenant).catch(() => {});
                await tripCircuitBreaker(
                  tenant._id.toString(),
                  channel.phoneNumberId,
                  'WhatsApp Business number offboarded (ACCOUNT_OFFBOARDED) — awaiting reconnection',
                  'offboarded_reconnecting'
                );

                const pauseFilter: Record<string, any> = {
                  tenantId: tenant._id,
                  status: 'pending',
                  $or: [
                    { channelPhoneNumberId: channel.phoneNumberId },
                    { 'payload.channelId': channel.channelId },
                    ...(channel.isDefault ? [{ channelPhoneNumberId: { $in: [null, ''] } }] : []),
                  ],
                };
                const pausedRes = await ScheduledMessage.updateMany(pauseFilter, {
                  $set: {
                    status: 'paused',
                    pausedReason: 'ACCOUNT_OFFBOARDED',
                    pausedAt: nowOff,
                  },
                }).catch(() => ({ modifiedCount: 0 }));

                systemLogService.logError(
                  'CHANNELS',
                  'CHANNEL_OFFBOARDED',
                  `WhatsApp channel ${channel.displayPhoneNumber} received ACCOUNT_OFFBOARDED. Paused ${pausedRes.modifiedCount || 0} queued outbound jobs.`,
                  new Error('ACCOUNT_OFFBOARDED'),
                  {
                    tenantId: tenant._id,
                    tenantSlug: tenant.slug,
                    details: {
                      channelId: channel.channelId,
                      phoneNumberId: channel.phoneNumberId,
                      pausedJobs: pausedRes.modifiedCount || 0,
                    },
                  }
                );
                await broadcastRealtimeEvent(tenant._id.toString(), 'channel:offboarded', {
                  channelId: channel.channelId,
                  phoneNumberId: channel.phoneNumberId,
                  displayPhoneNumber: channel.displayPhoneNumber,
                  status: 'offboarded_reconnecting',
                  offboardedAt: nowOff,
                  pausedJobs: pausedRes.modifiedCount || 0,
                });
                await broadcastRealtimeEvent(tenant._id.toString(), 'channel:quality_updated', {
                  channelId: channel.channelId,
                  phoneNumberId: channel.phoneNumberId,
                  displayPhoneNumber: channel.displayPhoneNumber,
                  status: 'offboarded_reconnecting',
                  healthStatus: 'disconnected',
                });
              } else if (val.event === 'ACCOUNT_RECONNECTED') {
                const nowRe = new Date();
                channel.status = 'CONNECTED';
                channel.offboardedAt = undefined;
                channel.circuitBreakerOpen = false;
                channel.circuitBreakerReason = undefined;
                channel.healthStatus = 'active';
                if (isCoexConnectionMode(channel.connectionMode)) {
                  channel.coexStatus = 'active';
                }
                tenant.markModified('channels');
                await tenant.save();
                await resetCircuitBreaker(tenant._id.toString(), channel.phoneNumberId).catch(() => {});
                await invalidateTenantCache(tenant).catch(() => {});

                const resumeFilter: Record<string, any> = {
                  tenantId: tenant._id,
                  status: 'paused',
                  pausedReason: 'ACCOUNT_OFFBOARDED',
                  $or: [
                    { channelPhoneNumberId: channel.phoneNumberId },
                    { 'payload.channelId': channel.channelId },
                    ...(channel.isDefault ? [{ channelPhoneNumberId: { $in: [null, ''] } }] : []),
                  ],
                };
                const resumedRes = await ScheduledMessage.updateMany(resumeFilter, {
                  $set: { status: 'pending', scheduledAt: nowRe },
                  $unset: { pausedReason: 1, pausedAt: 1 },
                }).catch(() => ({ modifiedCount: 0 }));

                systemLogService.logInfo(
                  'CHANNELS',
                  'CHANNEL_RECONNECTED',
                  `WhatsApp channel ${channel.displayPhoneNumber} reconnected (ACCOUNT_RECONNECTED). Resumed ${resumedRes.modifiedCount || 0} paused jobs.`,
                  { tenantId: tenant._id, tenantSlug: tenant.slug }
                );
                await broadcastRealtimeEvent(tenant._id.toString(), 'channel:reconnected', {
                  channelId: channel.channelId,
                  phoneNumberId: channel.phoneNumberId,
                  displayPhoneNumber: channel.displayPhoneNumber,
                  status: 'CONNECTED',
                  resumedJobs: resumedRes.modifiedCount || 0,
                });
                await broadcastRealtimeEvent(tenant._id.toString(), 'channel:quality_updated', {
                  channelId: channel.channelId,
                  phoneNumberId: channel.phoneNumberId,
                  displayPhoneNumber: channel.displayPhoneNumber,
                  status: 'CONNECTED',
                  healthStatus: 'active',
                });
              } else if (
                val.event === 'SMB_APP_DISCONNECTED' ||
                val.event === 'PARTNER_REMOVED' ||
                val.event === 'UNLINKED'
              ) {
                await updateChannelHealthState(tenant._id.toString(), channel.phoneNumberId, {
                  healthStatus: 'disconnected',
                  coexStatus: 'disconnected',
                });
              } else if (val.event === 'CALLING_VOICEMAIL_AUTO_ENABLED') {
                systemLogService.logInfo(
                  'CHANNELS',
                  'CALLING_VOICEMAIL_AUTO_ENABLED',
                  `Meta automatically enabled voicemail for ${channel.displayPhoneNumber} due to low call pickup rates.`,
                  {
                    tenantId: tenant._id,
                    tenantSlug: tenant.slug,
                    details: {
                      channelId: channel.channelId,
                      phoneNumberId: channel.phoneNumberId,
                      event: val.event,
                    },
                  }
                );
                await broadcastRealtimeEvent(tenant._id.toString(), 'channel:settings_updated', {
                  channelId: channel.channelId,
                  phoneNumberId: channel.phoneNumberId,
                  displayPhoneNumber: channel.displayPhoneNumber,
                  event: 'CALLING_VOICEMAIL_AUTO_ENABLED',
                  voicemailAutoEnabled: true,
                }).catch(() => {});
              } else if (val.current_limit) {
                channel.messagingLimitTier = val.current_limit;
                await tenant.save();
                await invalidateTenantCache(tenant).catch(() => {});
                await broadcastRealtimeEvent(tenant._id.toString(), 'channel:quality_updated', {
                  channelId: channel.channelId,
                  displayPhoneNumber: channel.displayPhoneNumber,
                  messagingLimitTier: channel.messagingLimitTier,
                });
                console.log(`[Tier Upgrade] Channel ${channel.displayPhoneNumber} upgraded to ${val.current_limit}`);
              }
            }
          }
        }
        continue;
      }

      // ── ACCOUNT SETTINGS UPDATE WEBHOOK (v26/v27 Calling Voicemail, Encryption, Storage) ──
      if (change.field === 'account_settings_update') {
        const val = change.value || {};
        const metadataPhoneId = String(val.metadata?.phone_number_id || '').trim();
        const rawPhone = String(val.phone_number || val.display_phone_number || '').trim();
        const digitsOnly = rawPhone.replace(/\D/g, '');
        const phoneCandidates = Array.from(
          new Set([rawPhone, digitsOnly ? `+${digitsOnly}` : '', digitsOnly].filter(Boolean))
        );

        let settingsTenant = metadataPhoneId
          ? await getTenantByPhoneNumberIdCached(metadataPhoneId)
          : null;
        if (!settingsTenant && phoneCandidates.length > 0) {
          settingsTenant = await Tenant.findOne({ 'channels.displayPhoneNumber': { $in: phoneCandidates } });
        }
        if (!settingsTenant && wabaTenant?._id) {
          settingsTenant = await Tenant.findById(wabaTenant._id);
        }

        const matchedChannel = settingsTenant
          ? metadataPhoneId
            ? settingsTenant.channels.find((c) => c.phoneNumberId === metadataPhoneId)
            : phoneCandidates.length > 0
            ? settingsTenant.channels.find((c) => {
                const chDigits = String(c.displayPhoneNumber || '').replace(/\D/g, '');
                return phoneCandidates.includes(c.displayPhoneNumber) || (digitsOnly && chDigits === digitsOnly);
              })
            : settingsTenant.channels.find((c) => !entryWabaId || c.wabaId === entryWabaId)
          : undefined;

        systemLogService.logInfo(
          'CHANNELS',
          'META_ACCOUNT_SETTINGS_UPDATED',
          `Received Meta account_settings_update webhook${matchedChannel ? ` for ${matchedChannel.displayPhoneNumber}` : entryWabaId ? ` (WABA ${entryWabaId})` : ''}.`,
          {
            ...(settingsTenant ? { tenantId: settingsTenant._id, tenantSlug: settingsTenant.slug } : {}),
            details: {
              wabaId: entryWabaId || undefined,
              phoneNumberId: matchedChannel?.phoneNumberId || metadataPhoneId || undefined,
              payload: val,
            },
          }
        );

        if (settingsTenant) {
          await broadcastRealtimeEvent(settingsTenant._id.toString(), 'channel:settings_updated', {
            channelId: matchedChannel?.channelId,
            phoneNumberId: matchedChannel?.phoneNumberId || metadataPhoneId || undefined,
            displayPhoneNumber: matchedChannel?.displayPhoneNumber,
            field: 'account_settings_update',
            settings: val,
          }).catch(() => {});
        }
        continue;
      }

      if (change.field === 'business_capability_update' && change.value) {
        const val = change.value;
        const phoneId = String(val.metadata?.phone_number_id || '').trim();
        const capTenant = phoneId
          ? await getTenantByPhoneNumberIdCached(phoneId)
          : wabaTenant
          ? await Tenant.findById(wabaTenant._id)
          : null;
        if (capTenant) {
          const targetChannels = phoneId
            ? capTenant.channels.filter((c) => c.phoneNumberId === phoneId)
            : capTenant.channels.filter((c) => !entryWabaId || c.wabaId === entryWabaId);
          const rawLimit =
            val.whatsapp_business_manager_messaging_limit ??
            val.max_daily_conversations_per_business ??
            val.current_limit;
          for (const ch of targetChannels) {
            if (rawLimit !== undefined && rawLimit !== null) {
              const normLimit =
                typeof rawLimit === 'number'
                  ? rawLimit >= 100000
                    ? 'TIER_100K'
                    : rawLimit >= 10000
                    ? 'TIER_10K'
                    : rawLimit >= 2000
                    ? 'TIER_2K'
                    : rawLimit >= 1000
                    ? 'TIER_1K'
                    : 'TIER_250'
                  : normalizePortfolioMessagingLimit(rawLimit, ch.messagingLimitTier || 'TIER_250');
              ch.portfolioMessagingLimit = normLimit;
              ch.messagingLimitTier = normLimit as any;
              ch.portfolioMessagingLimitUpdatedAt = new Date();
            } else {
              await fetchAndCachePortfolioMessagingLimit(capTenant, ch, { force: true }).catch(() => {});
            }
            await broadcastRealtimeEvent(capTenant._id.toString(), 'channel:quality_updated', {
              channelId: ch.channelId,
              phoneNumberId: ch.phoneNumberId,
              portfolioMessagingLimit: ch.portfolioMessagingLimit,
              messagingLimitTier: ch.messagingLimitTier,
            }).catch(() => {});
          }
          capTenant.markModified('channels');
          await capTenant.save();
          await invalidateTenantCache(capTenant).catch(() => {});
        }
        continue;
      }

      if (change.field === 'phone_number_name_update' && change.value) {
        const val = change.value;
        const phoneId = String(val.metadata?.phone_number_id || '').trim();
        const rawPhone = String(val.display_phone_number || '').trim();
        const digitsOnly = rawPhone.replace(/\D/g, '');
        let nameTenant = phoneId
          ? await getTenantByPhoneNumberIdCached(phoneId)
          : wabaTenant
          ? await Tenant.findById(wabaTenant._id)
          : null;
        if (!nameTenant && digitsOnly) {
          nameTenant = await Tenant.findOne({
            'channels.displayPhoneNumber': { $in: [rawPhone, `+${digitsOnly}`, digitsOnly] },
          });
        }
        if (nameTenant) {
          const matchedChannels = phoneId
            ? nameTenant.channels.filter((c) => c.phoneNumberId === phoneId)
            : digitsOnly
            ? nameTenant.channels.filter(
                (c) => String(c.displayPhoneNumber || '').replace(/\D/g, '') === digitsOnly
              )
            : nameTenant.channels.filter((c) => !entryWabaId || c.wabaId === entryWabaId);
          const decision = String(val.decision || '').trim().toUpperCase();
          const requestedName = String(val.requested_verified_name || '').trim();
          for (const ch of matchedChannels) {
            if (requestedName) ch.pendingDisplayName = requestedName;
            if (decision === 'APPROVED') {
              ch.nameStatus = 'APPROVED';
              ch.newNameStatus = 'APPROVED';
              ch.displayNameApprovedAt = new Date();
            } else if (decision) {
              ch.nameStatus = decision;
              ch.newNameStatus = decision;
            }
            await broadcastRealtimeEvent(nameTenant._id.toString(), 'channel:name_updated', {
              channelId: ch.channelId,
              phoneNumberId: ch.phoneNumberId,
              decision,
              requestedVerifiedName: requestedName || ch.pendingDisplayName,
              nameStatus: ch.nameStatus,
              newNameStatus: ch.newNameStatus,
            }).catch(() => {});
          }
          nameTenant.markModified('channels');
          await nameTenant.save();
          await invalidateTenantCache(nameTenant).catch(() => {});
        }
        continue;
      }

      // ── SMB APP STATE SYNC & HISTORY BACKFILL (WhatsApp CoEx) ─────────────
      if (change.field === 'smb_app_state_sync' && change.value) {
        const val = change.value;
        const phoneId = val.metadata?.phone_number_id;
        const syncTenant = phoneId
          ? await getTenantByPhoneNumberIdCached(phoneId)
          : wabaTenant
          ? await Tenant.findById(wabaTenant._id)
          : null;
        const syncChannel =
          syncTenant?.channels?.find((c) => phoneId && c.phoneNumberId === phoneId) ||
          syncTenant?.channels?.find((c) => !entryWabaId || c.wabaId === entryWabaId);
        await ingestSmbStateSync(syncTenant, val.state_sync || val.smb_app_state_sync, syncChannel);
        continue;
      }

      if (change.field === 'history' && change.value) {
        const val = change.value;
        const phoneId = val.metadata?.phone_number_id;
        const histTenant = phoneId
          ? await getTenantByPhoneNumberIdCached(phoneId)
          : wabaTenant
          ? await Tenant.findById(wabaTenant._id)
          : null;
        const histChannel =
          histTenant?.channels?.find((c) => phoneId && c.phoneNumberId === phoneId) ||
          histTenant?.channels?.find((c) => !entryWabaId || c.wabaId === entryWabaId);
        await ingestCoExHistoryChunks(
          histTenant,
          histChannel,
          phoneId || histChannel?.phoneNumberId || '',
          val
        );
        continue;
      }

      if (change.field === 'user_id_update' && change.value) {
        const val = change.value;
        const targetPhoneId = String(val.metadata?.phone_number_id || '').trim();
        const targetTenant = targetPhoneId
          ? await getTenantByPhoneNumberIdCached(targetPhoneId)
          : wabaTenant
          ? await Tenant.findById(wabaTenant._id)
          : null;
        const prevBsuid = String(
          val.user_id?.previous || val.previous_user_id || ''
        ).trim();
        const newBsuid = String(
          typeof val.user_id === 'string'
            ? val.user_id
            : val.user_id?.current || val.new_user_id || ''
        ).trim();
        if (targetTenant && prevBsuid && newBsuid && prevBsuid !== newBsuid) {
          await Customer.updateOne(
            { tenantId: targetTenant._id, bsuid: prevBsuid },
            { $set: { bsuid: newBsuid } }
          ).catch(() => {});
        }
        continue;
      }

      const isWeddingField = change.field === 'messages' || change.field === 'smb_message_echoes';
      if (!isWeddingField || !change.value) continue;

      const value = change.value;
      const metadata = value.metadata;
      if (!metadata || !metadata.phone_number_id) continue;

      const incomingPhoneNumberId = metadata.phone_number_id;

      // WEDDING OS ISOLATION HOOK: Route registered Wedding WABA numbers directly to
      // Wedding OS (strictly zero audio downloads, zero CRM Tenant/Customer/AI contamination).
      try {
        const { isWeddingPhoneNumberId, processWeddingInboundWebhook } = await import('../../wedding/services/inboundReplyService');
        if (await isWeddingPhoneNumberId(incomingPhoneNumberId)) {
          await processWeddingInboundWebhook({
            object: 'whatsapp_business_account',
            entry: [{ id: e.id, changes: [change] }]
          });
          continue;
        }
      } catch (wedHookErr: any) {
        console.warn('[Wedding Webhook Hook Warning]', wedHookErr.message);
      }

      // MULTI-TENANT RESOLUTION: Find tenant and specific channel by phoneNumberId (Redis-cached <1ms)
      const tenant = await getTenantByPhoneNumberIdCached(incomingPhoneNumberId);
      if (!tenant) {
        console.warn(`[Router] No tenant registered for Meta Phone Number ID: ${incomingPhoneNumberId}`);
        continue;
      }

      const channel = tenant.channels.find(c => c.phoneNumberId === incomingPhoneNumberId);
      if (!channel) continue;

      if (Array.isArray(value.state_sync) || Array.isArray(value.smb_app_state_sync)) {
        await ingestSmbStateSync(tenant, value.state_sync || value.smb_app_state_sync, channel);
      }
      if (Array.isArray(value.history)) {
        await ingestCoExHistoryChunks(tenant, channel, incomingPhoneNumberId, value.history);
      }

      // ── A. HANDLE STATUS UPDATES (sent, delivered, read, failed) ────────────────
      if (Array.isArray(value.statuses) && value.statuses.length > 0) {
        const MONOTONIC_ALLOWED_PREV: Record<string, string[]> = {
          sent: ['queued'],
          delivered: ['queued', 'sent'],
          read: ['queued', 'sent', 'delivered'],
          played: ['queued', 'sent', 'delivered', 'read'],
          failed: ['queued', 'sent'],
        };

        for (const statusObj of value.statuses) {
          const wamid = statusObj?.id;
          const newStatus = statusObj?.status;

          if (wamid && newStatus) {
            const updateFields: any = { status: newStatus };

            // Extract detailed Meta error code & description on delivery failure
            if (newStatus === 'failed' && statusObj.errors?.[0]) {
              const err = statusObj.errors[0];
              updateFields.errorCode = err.code;
              updateFields.errorDetails = err.message || err.title || err.error_data?.details || 'Meta delivery failed';
              console.warn(`[Webhook Delivery Alert] Message ${wamid} failed with Meta code ${err.code}: ${updateFields.errorDetails}`);

              if (err.code === 190) {
                await updateChannelHealthState(tenant._id.toString(), incomingPhoneNumberId, {
                  healthStatus: 'needs_reauth',
                });
              }

              if (err.code === 131049 || err.code === 131066) {
                console.warn(
                  `[Webhook Marketing Cap] Message ${wamid} suppressed by Meta recipient quality/frequency caps (${err.code}); channel circuit breaker left intact and contact opt-out unchanged.`
                );
              }

              if (err.code === 131042) {
                await tripCircuitBreaker(
                  tenant._id.toString(),
                  incomingPhoneNumberId,
                  updateFields.errorDetails,
                  'PAYMENT_ISSUE'
                );
                await recordMetaWebhookPaymentIssue({
                  tenantId: tenant._id,
                  code: err.code,
                  message: updateFields.errorDetails
                });
              }
            }

            const allowedPrev = MONOTONIC_ALLOWED_PREV[newStatus];
            const msgFilter: Record<string, any> = {
              whatsappMessageId: wamid,
              tenantId: tenant._id,
              ...(allowedPrev ? { status: { $in: allowedPrev } } : {}),
            };
            const updated = await Message.findOneAndUpdate(
              msgFilter,
              { $set: updateFields },
              { new: true }
            );

            if (updated) {
              // Track Meta's real-time `pricing` webhook block (billed directly by Meta to the business WABA)
              if (statusObj.pricing && (newStatus === 'delivered' || newStatus === 'read' || newStatus === 'sent')) {
                try {
                  await recordMetaWebhookPricing({
                    tenantId: tenant._id,
                    messageId: updated._id,
                    pricing: statusObj.pricing,
                    conversation: statusObj.conversation
                  });
                } catch (pricingErr: any) {
                  console.warn(`[Meta Pricing Webhook] Failed to record pricing telemetry for ${wamid}:`, pricingErr.message);
                }
              }

              await broadcastRealtimeEvent(tenant._id.toString(), 'message:status_updated', {
                messageId: updated._id,
                whatsappMessageId: wamid,
                status: newStatus,
                metaPricing: statusObj.pricing || undefined,
                errorCode: updated.errorCode,
                errorDetails: updated.errorDetails
              });

              // Sync broadcast ScheduledMessage & campaign funnel counters atomically (no double-counting or regression)
              if (['delivered', 'read', 'failed'].includes(newStatus)) {
                const allowedSchedPrev: Record<string, any[]> = {
                  delivered: [null, '', 'pending', 'sent'],
                  read: [null, '', 'pending', 'sent', 'delivered'],
                  failed: [null, '', 'pending', 'sent'],
                };
                const schedUpdate: Record<string, any> = {
                  deliveryStatus: newStatus,
                  ...(newStatus === 'delivered' ? { deliveredAt: new Date() } : {}),
                  ...(newStatus === 'read' ? { readAt: new Date() } : {}),
                  ...(newStatus === 'failed' && updateFields.errorDetails ? { lastError: updateFields.errorDetails } : {}),
                };
                const prevSched = await ScheduledMessage.findOneAndUpdate(
                  {
                    whatsappMessageId: wamid,
                    tenantId: tenant._id,
                    jobType: 'broadcast',
                    $or: [
                      { deliveryStatus: { $exists: false } },
                      { deliveryStatus: { $in: allowedSchedPrev[newStatus] } },
                    ],
                  },
                  { $set: schedUpdate },
                  { new: false }
                ).lean();
                if (prevSched && (prevSched as any).campaignId) {
                  const prevDelivery = (prevSched as any).deliveryStatus || '';
                  const incPatch: Record<string, number> = {};
                  if (newStatus === 'delivered' && !['delivered', 'read'].includes(prevDelivery)) {
                    incPatch.deliveredCount = 1;
                  } else if (newStatus === 'read' && prevDelivery !== 'read') {
                    incPatch.readCount = 1;
                    if (prevDelivery !== 'delivered') {
                      incPatch.deliveredCount = 1;
                    }
                  } else if (newStatus === 'failed' && prevDelivery !== 'failed') {
                    incPatch.failedCount = 1;
                  }
                  if (Object.keys(incPatch).length > 0) {
                    await BroadcastCampaign.updateOne(
                      { _id: (prevSched as any).campaignId, tenantId: tenant._id },
                      { $inc: incPatch }
                    ).catch(() => {});
                  }
                }
              }
            }
          }
        }
      }

      // ── A2. HANDLE WHATSAPP BUSINESS CALLING WEBHOOKS (SSE + CallRecord sync) ──
      if (Array.isArray(value?.calls) && value.calls[0]) {
        for (const callObj of value.calls) {
          const waCallId = String(callObj.id || '').trim();
          const callerRaw = String(callObj.from || callObj.to || '').trim();
          const digits = callerRaw.replace(/\D/g, '');
          const normalizedPhone = digits.length === 10 ? `+91${digits}` : digits ? `+${digits}` : callerRaw;
          const callStatusRaw = String(callObj.event || callObj.status || 'ringing').toLowerCase();
          const dur = callObj.duration ? parseInt(String(callObj.duration), 10) : 0;
          const direction: 'inbound' | 'outbound' =
            callObj.direction === 'USER_INITIATED' || callObj.direction === 'inbound' ? 'inbound' : 'outbound';

          const matchedCallCustomer = normalizedPhone
            ? await Customer.findOne({ tenantId: tenant._id, phone: normalizedPhone, isDeleted: { $ne: true } })
                .select('_id name phone')
                .lean()
            : null;

          const callSsePayload = {
            callId: waCallId,
            from: callObj.from || normalizedPhone,
            to: callObj.to || channel.displayPhoneNumber || '',
            status: callStatusRaw,
            direction,
            durationSeconds: dur,
            phoneNumberId: incomingPhoneNumberId,
            customerId: matchedCallCustomer?._id ? String(matchedCallCustomer._id) : null,
            customerName: matchedCallCustomer?.name || null,
            sdp: callObj.session?.sdp || undefined,
          };

          if (callStatusRaw === 'ringing' || callStatusRaw === 'connected' || callStatusRaw === 'connect') {
            if (direction === 'inbound' && callStatusRaw === 'ringing') {
              await broadcastRealtimeEvent(tenant._id.toString(), 'whatsapp:incoming_call', callSsePayload);
            }
            await broadcastRealtimeEvent(tenant._id.toString(), 'whatsapp:call_status', callSsePayload);
          }

          if (callStatusRaw === 'terminate' || callStatusRaw === 'ended' || callStatusRaw === 'missed' || callStatusRaw === 'rejected') {
            const mappedStatus: any =
              callStatusRaw === 'missed'
                ? 'no-answer'
                : callStatusRaw === 'rejected'
                ? 'busy'
                : 'completed';

            let transcriptOverride: string | undefined = callObj.transcription?.text;
            const callChToken = resolveChannelAccessToken(channel);
            if (!transcriptOverride && callObj.transcription?.id && callChToken) {
              transcriptOverride = await fetchMetaCallTranscript(
                String(callObj.transcription.id),
                callChToken
              ).catch(() => undefined);
            }

            await processEndedCall({
              tenantId: tenant._id.toString(),
              callSid: waCallId || `wa_call_${Date.now()}`,
              from: callObj.from || normalizedPhone,
              to: callObj.to || channel.displayPhoneNumber || '',
              durationSeconds: dur,
              channel: 'WHATSAPP_CALLING',
              direction,
              status: mappedStatus,
              ...(transcriptOverride ? { transcriptOverride } : {}),
            }).catch((callErr: any) => {
              console.warn('[WA Call Webhook Sync Warning]', callErr.message);
            });
            if (waCallId) {
              await CallRecord.updateOne(
                { tenantId: tenant._id, callSid: waCallId },
                { $set: { mode: 'whatsapp_voip' } }
              ).catch(() => {});
            }
            await broadcastRealtimeEvent(tenant._id.toString(), 'whatsapp:call_status', callSsePayload);
          }
        }
      }

      // ── B. HANDLE INCOMING MESSAGES (Customer or Coex Mobile App Echo) ─────────
      const incomingMessages: any[] = [
        ...(Array.isArray(value.messages)
          ? value.messages.map((m: any) =>
              change.field === 'smb_message_echoes' ? { ...m, is_echo: true } : m
            )
          : []),
        ...(Array.isArray(value.message_echoes)
          ? value.message_echoes.map((m: any) => ({ ...m, is_echo: true }))
          : []),
      ];

      if (incomingMessages.length > 0) {
        for (const messageObj of incomingMessages) {
        // 1. DEDUPLICATION: Prevent duplicate database records on Meta retries
        const existing = await Message.findOne({ tenantId: tenant._id, whatsappMessageId: messageObj.id });
        if (existing) {
          console.log(`[Router] Duplicate message ${messageObj.id} ignored.`);
          continue;
        }

        const isCoExEcho = Boolean((messageObj as any).is_echo || value.is_echo);
        const rawFromId = String(messageObj.from || '').trim();
        const contactsArr = Array.isArray(value.contacts) ? value.contacts : [];
        const contactMeta =
          contactsArr.find(
            (c: any) =>
              ((messageObj as any).from_user_id && c?.user_id === (messageObj as any).from_user_id) ||
              (rawFromId && (c?.wa_id === rawFromId || c?.user_id === rawFromId))
          ) || contactsArr[0];

        const rawBsuidCandidate = String(
          (messageObj as any).from_user_id ||
            (!/^[+]?\d{7,16}$/.test(rawFromId) && rawFromId ? rawFromId : '') ||
            contactMeta?.user_id ||
            ''
        ).trim();
        const incomingBsuid = rawBsuidCandidate || undefined;
        const incomingParentBsuid =
          String((messageObj as any).from_parent_user_id || contactMeta?.parent_user_id || '').trim() ||
          undefined;
        const incomingUsername =
          String(contactMeta?.profile?.username || messageObj.profile?.username || '')
            .trim()
            .replace(/^@/, '') || undefined;

        const rawPhoneCandidate = /^[+]?\d{7,16}$/.test(rawFromId)
          ? rawFromId
          : /^[+]?\d{7,16}$/.test(String(contactMeta?.wa_id || '').trim())
          ? String(contactMeta.wa_id).trim()
          : '';
        const fromPhone = rawPhoneCandidate
          ? rawPhoneCandidate.startsWith('+')
            ? rawPhoneCandidate
            : `+${rawPhoneCandidate}`
          : undefined;
        const senderDisplayId =
          fromPhone || (incomingUsername ? `@${incomingUsername}` : incomingBsuid) || 'WhatsApp User';

        if (!fromPhone && !incomingBsuid && !isCoExEcho) {
          console.warn(`[Router] Skipping message ${messageObj.id} with neither phone nor BSUID.`);
          continue;
        }

        const now = new Date();

        // 1B. INBOUND WHATSAPP CLOUD API GROUP MESSAGE
        const inboundGroupId = (messageObj as any).group_id || value.group_id;
        if (inboundGroupId) {
          const groupDoc = await WhatsAppGroup.findOne({
            tenantId: tenant._id,
            metaGroupId: String(inboundGroupId),
            isDeleted: { $ne: true },
          });
          if (groupDoc) {
            const senderName =
              messageObj.profile?.name ||
              contactMeta?.profile?.name ||
              senderDisplayId;
            const bodyText =
              messageObj.text?.body ||
              messageObj.caption ||
              `[${String(messageObj.type || 'message').toUpperCase()}]`;

            const grpMsgType = normalizeWaMessageType(messageObj.type);
            let grpMediaUrl: string | undefined;
            const grpMediaId = messageObj[grpMsgType]?.id;
            const grpChToken = resolveChannelAccessToken(channel);
            if (['image', 'document', 'video', 'audio'].includes(grpMsgType) && grpMediaId && grpChToken) {
              const r2Res = await streamMediaToR2(
                tenant._id.toString(),
                grpChToken,
                grpMediaId,
                messageObj[grpMsgType]?.mime_type || 'application/octet-stream'
              ).catch(() => null);
              grpMediaUrl = r2Res?.publicUrl;
            }

            const grpMsg = await Message.create({
              tenantId: tenant._id,
              groupId: groupDoc._id,
              phoneNumberId: incomingPhoneNumberId,
              channelLabel: channel.label,
              senderType: 'customer',
              senderName,
              senderPhone: fromPhone || incomingBsuid || senderDisplayId,
              direction: 'inbound',
              isInternalNote: false,
              messageType: grpMsgType,
              status: 'received',
              content: bodyText,
              mediaUrl: grpMediaUrl,
              mediaId: grpMediaId,
              whatsappMessageId: messageObj.id,
            });

            groupDoc.lastMessageReceivedAt = now;
            groupDoc.lastInteraction = now;
            groupDoc.unreadCount = (groupDoc.unreadCount || 0) + 1;
            groupDoc.lastMessagePreview = {
              content: bodyText,
              senderName,
              senderPhone: fromPhone || incomingBsuid || senderDisplayId,
              direction: 'inbound',
              createdAt: now,
            };
            await groupDoc.save();

            await broadcastRealtimeEvent(tenant._id.toString(), 'group:message', {
              groupId: groupDoc._id.toString(),
              message: grpMsg,
              group: groupDoc,
            });
          }
          continue;
        }

        // 2. COEX DETECTION BEFORE CUSTOMER UPSERT (Outbound mobile echoes must NOT mutate lastMessageReceivedAt)
        if (isCoExEcho) {
          const rawRecipient = String(
            (messageObj as any).to ||
              (messageObj as any).to_user_id ||
              contactMeta?.wa_id ||
              contactMeta?.user_id ||
              messageObj.from ||
              ''
          ).trim();
          const hasEchoPhone = /^[+]?\d{7,16}$/.test(rawRecipient);
          const recipientPhone = hasEchoPhone
            ? rawRecipient.startsWith('+')
              ? rawRecipient
              : `+${rawRecipient}`
            : fromPhone;
          const recipientBsuid =
            String((messageObj as any).to_user_id || (!hasEchoPhone ? rawRecipient : '') || contactMeta?.user_id || '').trim() ||
            undefined;

          if (!recipientPhone && !recipientBsuid) {
            continue;
          }
          if (recipientPhone && (await isPhoneExcludedByCoexPrivacy(tenant, channel, recipientPhone))) {
            continue;
          }

          let echoCustomer = recipientPhone
            ? await Customer.findOne({ tenantId: tenant._id, phone: recipientPhone })
            : null;
          if (!echoCustomer && recipientBsuid) {
            echoCustomer = await Customer.findOne({ tenantId: tenant._id, bsuid: recipientBsuid });
          }
          if (!echoCustomer && channel?.coexSyncMode === 'existing_customers_only') {
            continue;
          }
          if (!echoCustomer) {
            const echoDisplayName =
              contactMeta?.profile?.name ||
              (incomingUsername ? `@${incomingUsername}` : undefined) ||
              recipientPhone ||
              recipientBsuid ||
              'WhatsApp User';
            echoCustomer = await Customer.create({
              tenantId: tenant._id,
              name: echoDisplayName,
              whatsappName: contactMeta?.profile?.name,
              ...(recipientPhone ? { phone: recipientPhone } : {}),
              ...(recipientBsuid ? { bsuid: recipientBsuid } : {}),
              ...(incomingUsername ? { whatsappUsername: incomingUsername } : {}),
              lastChannelPhoneNumberId: incomingPhoneNumberId,
              channelLabel: channel.label,
              lastMessageSentAt: now,
              lastInteraction: now,
              needsReply: false,
              chatStatus: 'open',
            });
          } else {
            if (recipientPhone && !echoCustomer.phone) echoCustomer.phone = recipientPhone;
            if (recipientBsuid && !echoCustomer.bsuid) echoCustomer.bsuid = recipientBsuid;
            if (incomingUsername && echoCustomer.whatsappUsername !== incomingUsername) {
              echoCustomer.whatsappUsername = incomingUsername;
            }
            echoCustomer.lastMessageSentAt = now;
            echoCustomer.lastInteraction = now;
            echoCustomer.lastChannelPhoneNumberId = incomingPhoneNumberId;
            echoCustomer.channelLabel = channel.label;
            echoCustomer.needsReply = false;
            echoCustomer.chatStatus = 'open';
          }

          if (tenant.aiConfig?.humanProxyEnabled !== false) {
            const rawMute = tenant.settings?.humanTakeoverMuteMinutes;
            if (rawMute === 0) {
              echoCustomer.botMode = 'human';
              echoCustomer.botMutedUntil = undefined;
            } else {
              const muteMins = Number(rawMute) || 45;
              console.log(`[CoEx] Outbound echo detected from mobile app for ${recipientPhone || recipientBsuid}. Activating ${muteMins}-min human proxy snooze.`);
              echoCustomer.botMutedUntil = new Date(now.getTime() + muteMins * 60 * 1000);
            }
          }
          await echoCustomer.save();

          const echoMsgType = normalizeWaMessageType(messageObj.type);
          const echoMediaObj = messageObj[echoMsgType] || messageObj[String(messageObj.type || '').toLowerCase()];
          const echoMediaId = echoMediaObj?.id;
          const echoMimeType = echoMediaObj?.mime_type;
          const echoContent =
            messageObj.text?.body ||
            echoMediaObj?.caption ||
            `[${echoMsgType.toUpperCase()} sent from phone]`;

          const savedEcho = await Message.create({
            tenantId: tenant._id,
            customerId: echoCustomer._id,
            phoneNumberId: incomingPhoneNumberId,
            channelLabel: channel.label,
            senderType: 'coex_mobile_app',
            senderName: 'Owner (Mobile App)',
            direction: 'outbound',
            messageType: echoMsgType,
            status: 'sent',
            content: echoContent,
            mediaId: echoMediaId,
            mimeType: echoMimeType,
            whatsappMessageId: messageObj.id
          });

          if (echoMediaId && ['image', 'video', 'audio', 'document', 'sticker'].includes(echoMsgType)) {
            const echoChToken = resolveChannelAccessToken(channel);
            if (echoChToken) {
              enqueueCoexMediaDownload({
                tenantId: tenant._id.toString(),
                messageId: savedEcho._id,
                accessToken: echoChToken,
                mediaId: echoMediaId,
                mimeType: echoMimeType,
              });
            }
          }

          await Tenant.updateOne(
            { _id: tenant._id, 'channels.phoneNumberId': incomingPhoneNumberId },
            { $set: { 'channels.$.lastAppActivityAt': now } }
          ).catch(() => {});

          await broadcastRealtimeEvent(tenant._id.toString(), 'message:new', {
            customer: {
              id: echoCustomer._id,
              name: echoCustomer.name,
              phone: echoCustomer.phone,
              bsuid: echoCustomer.bsuid,
              whatsappUsername: echoCustomer.whatsappUsername,
              chatStatus: echoCustomer.chatStatus,
              channelLabel: echoCustomer.channelLabel,
              lastChannelPhoneNumberId: echoCustomer.lastChannelPhoneNumberId,
              assignedTo: echoCustomer.assignedTo,
              collaborators: echoCustomer.collaborators,
              needsReply: echoCustomer.needsReply,
              sourceChannel: echoCustomer.sourceChannel || 'whatsapp',
            },
            message: savedEcho,
          });
          continue;
        }

        // 3. FIND OR UPSERT INBOUND CUSTOMER IDENTITY (Phone or Optional BSUID)
        const ctwaExpiry = messageObj.referral
          ? new Date(now.getTime() + 72 * 60 * 60 * 1000)
          : undefined;
        let isFirstInboundCustomer = false;
        let customer = fromPhone
          ? await Customer.findOne({ tenantId: tenant._id, phone: fromPhone })
          : null;
        if (!customer && incomingBsuid) {
          customer = await Customer.findOne({ tenantId: tenant._id, bsuid: incomingBsuid });
        }
        const resolvedProfileName =
          messageObj.profile?.name ||
          contactMeta?.profile?.name ||
          (incomingUsername ? `@${incomingUsername}` : undefined) ||
          fromPhone ||
          incomingBsuid ||
          'WhatsApp User';

        if (!customer) {
          isFirstInboundCustomer = true;
          customer = await Customer.create({
            tenantId: tenant._id,
            name: resolvedProfileName,
            whatsappName: messageObj.profile?.name || contactMeta?.profile?.name,
            ...(fromPhone ? { phone: fromPhone } : {}),
            ...(incomingBsuid ? { bsuid: incomingBsuid } : {}),
            ...(incomingParentBsuid ? { parentBsuid: incomingParentBsuid } : {}),
            ...(incomingUsername ? { whatsappUsername: incomingUsername } : {}),
            lastChannelPhoneNumberId: incomingPhoneNumberId,
            channelLabel: channel.label,
            lastMessageReceivedAt: now,
            lastInteraction: now,
            ...(ctwaExpiry ? { ctwaFreeEntryPointExpiresAt: ctwaExpiry } : {}),
            chatStatus: 'open'
          });
        } else {
          if (fromPhone && !customer.phone) {
            customer.phone = fromPhone;
          }
          if (incomingBsuid && customer.bsuid !== incomingBsuid) {
            const conflicting = await Customer.findOne({
              tenantId: tenant._id,
              bsuid: incomingBsuid,
              _id: { $ne: customer._id },
            })
              .select('_id')
              .lean();
            if (!conflicting) {
              customer.bsuid = incomingBsuid;
            }
          }
          if (incomingParentBsuid) customer.parentBsuid = incomingParentBsuid;
          if (incomingUsername) customer.whatsappUsername = incomingUsername;
          if ((messageObj.profile?.name || contactMeta?.profile?.name) && customer.name === customer.bsuid) {
            customer.name = messageObj.profile?.name || contactMeta?.profile?.name;
          }
          customer.lastMessageReceivedAt = now;
          customer.lastInteraction = now;
          customer.lastChannelPhoneNumberId = incomingPhoneNumberId;
          customer.channelLabel = channel.label;
          if (ctwaExpiry) {
            customer.ctwaFreeEntryPointExpiresAt = ctwaExpiry;
          }
          if (customer.chatStatus === 'resolved' || customer.chatStatus === 'expired') {
            customer.chatStatus = 'open';
          }
          await customer.save();
        }
        const customerLogLabel =
          customer.phone ||
          (customer.whatsappUsername ? `@${customer.whatsappUsername}` : customer.bsuid) ||
          customer._id.toString();

        // 3.1 AUTO-ASSIGN INBOUND LEAD (Channel Owner / Round-Robin / Skill-Based)
        await autoAssignInboundLead({ tenant, customer, channel }).catch((err) =>
          console.error('[Webhook] Auto-assign failed:', err)
        );

        // 3.5 PROCESS INBOUND MESSAGE REACTIONS (WhatsApp Cloud API)
        if (messageObj.type === 'reaction') {
          const targetWamid = messageObj.reaction?.message_id;
          const rawEmoji = messageObj.reaction?.emoji;

          console.log(`[Webhook] Inbound reaction from ${customerLogLabel} on message ${targetWamid}: "${rawEmoji}"`);

          if (targetWamid) {
            let mappedReaction: string | null = null;
            if (rawEmoji && rawEmoji.length > 0) {
              if (rawEmoji.includes('\u{1F44D}')) mappedReaction = 'thumbs_up';
              else if (rawEmoji.includes('\u{2764}')) mappedReaction = 'heart';
              else if (rawEmoji.includes('\u{1F602}') || rawEmoji.includes('\u{1F600}') || rawEmoji.includes('\u{1F604}')) mappedReaction = 'laugh';
              else if (rawEmoji.includes('\u{1F62E}') || rawEmoji.includes('\u{1F632}')) mappedReaction = 'surprised';
              else if (rawEmoji.includes('\u{1F622}') || rawEmoji.includes('\u{1F62D}')) mappedReaction = 'sad';
              else if (rawEmoji.includes('\u{1F64F}')) mappedReaction = 'praying';
              else mappedReaction = 'thumbs_up';
            }

            const updated = await Message.findOneAndUpdate(
              { tenantId: tenant._id, whatsappMessageId: targetWamid },
              { $set: { customerReaction: mappedReaction } },
              { new: true }
            );

            if (updated) {
              await broadcastRealtimeEvent(tenant._id.toString(), 'message:reaction', {
                customerId: customer._id,
                messageId: updated._id,
                customerReaction: updated.customerReaction,
                assignedTo: customer.assignedTo,
                collaborators: customer.collaborators,
                lastChannelPhoneNumberId: customer.lastChannelPhoneNumberId,
                chatQueue: customer.chatQueue,
              });
            }
          }
          continue;
        }

        // 4. PROCESS MESSAGE CONTENT & MEDIA PRESERVATION (Cloudflare R2)
        let content = '';
        let mediaUrl: string | undefined;
        let mediaR2Key: string | undefined;
        let transcription: string | undefined;
        let interactiveData: any = undefined;
        let locationData: { latitude: number; longitude: number; name?: string; address?: string } | undefined;

        if (messageObj.type === 'text') {
          content = messageObj.text?.body || '';
        } else if (messageObj.type === 'location' && messageObj.location) {
          const lat = Number(messageObj.location.latitude);
          const lng = Number(messageObj.location.longitude);
          if (Number.isFinite(lat) && Number.isFinite(lng)) {
            locationData = {
              latitude: lat,
              longitude: lng,
              ...(messageObj.location.name ? { name: String(messageObj.location.name) } : {}),
              ...(messageObj.location.address ? { address: String(messageObj.location.address) } : {}),
            };
          }
          const locLabel = [messageObj.location.name, messageObj.location.address].filter(Boolean).join(' — ');
          content = locLabel
            ? `[Location] ${locLabel} (${lat}, ${lng})`
            : `[Location] ${lat}, ${lng}`;
        } else if (messageObj.type === 'audio') {
          const mediaId = messageObj.audio?.id;
          content = '[Voice Note]';

          // Stream to Cloudflare R2 Vault and Transcribe (Soniox Primary + Groq Whisper Backup)
          if (mediaId) {
            const r2Result = await streamMediaToR2(tenant._id.toString(), resolveChannelAccessToken(channel), mediaId, 'audio/ogg');
            mediaUrl = r2Result.publicUrl;
            mediaR2Key = r2Result.r2Key;

            const estSeconds = estimateAudioDurationSeconds(r2Result.fileBuffer, 'voice_note.ogg');
            const senderDigits = (fromPhone || '').replace(/[^0-9]/g, '').slice(-10);
            const matchedStaff = senderDigits
              ? await SalonStaff.findOne({ tenantId: tenant._id, phone: { $regex: `${senderDigits}$` } }).lean()
              : null;
            const isStaffForwardedRecording =
              Boolean(matchedStaff) ||
              Boolean((messageObj as any).audio?.voice === false && estSeconds > 45);

            if (isStaffForwardedRecording) {
              const billedMinutes = Math.min(
                PIPO_HARD_CAPS.MAX_UPLOAD_RECORDING_MINUTES,
                Math.max(1, Math.ceil(estSeconds / 60))
              );
              const creditsRequired = billedMinutes * PIPO_CREDIT_COSTS.UPLOADED_RECORDING_PER_MIN;

              try {
                const freshTenant = await ensureTenantCreditWalletsInitialized(tenant._id);
                const w1Avail =
                  Math.max(0, Number(freshTenant.pipoCredits?.monthlyRemaining || 0)) +
                  Math.max(0, Number(freshTenant.pipoCredits?.topUpBalance || 0));
                if (w1Avail < creditsRequired) {
                  content = `[Forwarded Call Recording - Needs ${creditsRequired} Pipo Cr in Wallet 1]`;
                } else {
                  const stt = await transcribeAudioResilient(r2Result.fileBuffer, 'wa_call_recording.ogg', {
                    diarize: true,
                    languageHints: ['en', 'hi']
                  });
                  transcription = stt.text;

                  if (transcription) {
                    await debitPipoCredits({
                      tenantId: tenant._id,
                      credits: creditsRequired,
                      category: 'call_recording_upload',
                      description: `WhatsApp forwarded call recording (${billedMinutes} min @ 3 Cr/min)`,
                      minutes: billedMinutes
                    });

                    const analysis = await analyzeCallTranscript(transcription, {
                      contactName: customer.name,
                      resolveSpeakers: true
                    });

                    const callRecord = await CallRecord.create({
                      tenantId: tenant._id,
                      customerId: customer._id,
                      phone: customer.phone,
                      contactName: customer.name,
                      agentName: (matchedStaff as any)?.name || 'Staff',
                      direction: 'outbound',
                      channel: 'MANUAL_UPLOAD',
                      status: 'completed',
                      durationSeconds: stt.durationSeconds || estSeconds,
                      recordingUrl: mediaUrl,
                      transcript: analysis.transcript,
                      summary: analysis.summaryParagraph,
                      summaryBullets: analysis.summaryBullets,
                      sentiment: analysis.sentiment,
                      suggestedSegments: analysis.suggestedSegments,
                      actionItems: analysis.actionItems,
                      creditsCharged: creditsRequired,
                      walletScope: 'pipo_credits',
                      aiProcessedAt: new Date()
                    });

                    await appendCallToLeadAndChat({
                      tenantId: tenant._id.toString(),
                      callRecord,
                      customer
                    });

                    content = `Forwarded Call Recording (${billedMinutes}m · -${creditsRequired} Cr): ${analysis.summaryParagraph}`;
                  }
                }
              } catch (recErr: any) {
                console.warn('[WA Forwarded Recording Error]:', recErr.message);
                content = '[Forwarded Call Recording - Could not process cleanly]';
              }
            } else {
              const rateCheck = await checkAudioTranscriptionRate(customer.phone || customer.bsuid || customer._id.toString());
              if (rateCheck.allowed) {
                transcription = await transcribeAudioStream(r2Result.fileBuffer, 'voice_note.ogg');
                content = transcription ? `Audio note: "${transcription}"` : '[Voice Note]';
              } else {
                console.warn(`[Whisper Guard] Audio transcription throttled for ${customerLogLabel}`);
                content = '[Voice Note - Transcription throttled]';
              }
            }
          }
        } else if (['image', 'document', 'video'].includes(messageObj.type)) {
          const mediaMeta = messageObj[messageObj.type];
          content = mediaMeta?.caption || `[${messageObj.type.toUpperCase()}]`;

          if (mediaMeta?.id) {
            const r2Result = await streamMediaToR2(tenant._id.toString(), resolveChannelAccessToken(channel), mediaMeta.id, mediaMeta.mime_type || 'image/jpeg');
            mediaUrl = r2Result.publicUrl;
            mediaR2Key = r2Result.r2Key;
          }
        } else if (messageObj.type === 'interactive') {
          const inter = messageObj.interactive;
          if (inter?.type === 'button_reply') {
            content = inter.button_reply?.title || '[Button Clicked]';
            interactiveData = {
              actionId: inter.button_reply?.id,
              actionTitle: inter.button_reply?.title,
              rawPayload: inter
            };
          } else if (inter?.type === 'list_reply') {
            content = inter.list_reply?.title || '[Menu Selected]';
            interactiveData = {
              actionId: inter.list_reply?.id,
              actionTitle: inter.list_reply?.title,
              description: inter.list_reply?.description,
              rawPayload: inter
            };
          } else if (inter?.type === 'nfm_reply') {
            content = '[WhatsApp Flow Completed]';
            try {
              const flowData = JSON.parse(inter.nfm_reply?.response_json || '{}');
              const flowToken = String(flowData?.flow_token || '');
              const flowMatch = flowToken.match(/^tharo_flow_([a-f0-9]{24})_/i);
              const matchedFlowId = flowMatch ? flowMatch[1] : undefined;
              const summaryPairs = Object.entries(flowData || {})
                .filter(([k, v]) => k !== 'flow_token' && v !== undefined && v !== null && String(v).trim() !== '')
                .map(([k, v]) => `${k.replace(/_/g, ' ')}: ${Array.isArray(v) ? v.join(', ') : String(v)}`);
              if (summaryPairs.length > 0) {
                content = `[Flow Submission] ${summaryPairs.join(' · ')}`;
              }
              interactiveData = {
                actionId: 'flow_submission',
                actionTitle: 'WhatsApp Flow Completed',
                flowId: matchedFlowId,
                flowResponse: flowData,
                rawPayload: inter
              };
              if (!customer.customFields) customer.customFields = new Map();
              for (const [k, v] of Object.entries(flowData || {})) {
                if (k !== 'flow_token' && v !== undefined && v !== null && String(v).trim() !== '') {
                  customer.customFields.set(k, v);
                }
              }
              await customer.save();
              void triggerWorkflowsForEvent(tenant._id.toString(), 'flow_submitted', customer, {
                flowId: matchedFlowId,
                flowToken,
                flowResponse: flowData,
              }).catch(() => {});
              void broadcastRealtimeEvent(tenant._id.toString(), 'flow:submitted', {
                customerId: customer._id.toString(),
                flowId: matchedFlowId,
                assignedTo: customer.assignedTo,
                collaborators: customer.collaborators,
                lastChannelPhoneNumberId: customer.lastChannelPhoneNumberId,
                chatQueue: customer.chatQueue,
              });
              if (matchedFlowId) {
                await WhatsAppFlow.findOneAndUpdate(
                  { _id: matchedFlowId, tenantId: tenant._id },
                  { $inc: { submissionCount: 1 }, $set: { lastSubmissionAt: new Date() } }
                ).catch(() => {});
              }
              await broadcastRealtimeEvent(tenant._id.toString(), 'flow:submitted', {
                flowId: matchedFlowId,
                customerId: customer._id.toString(),
                customerName: customer.name,
                phone: customer.phone,
                responses: flowData,
                assignedTo: customer.assignedTo,
                collaborators: customer.collaborators,
                lastChannelPhoneNumberId: customer.lastChannelPhoneNumberId,
                chatQueue: customer.chatQueue,
              });
            } catch {
              interactiveData = { rawPayload: inter };
            }
          } else if (inter?.type === 'call_permission_reply') {
            const resp = String(inter.call_permission_reply?.response || '').toLowerCase();
            const granted = resp === 'accept' || resp === 'accepted' || resp === 'allow';
            customer.callPermissionGranted = granted;
            customer.callPermissionUpdatedAt = now;
            await customer.save();
            await broadcastRealtimeEvent(tenant._id.toString(), 'customer:updated', {
              customerId: customer._id.toString(),
              callPermissionGranted: granted,
              callPermissionUpdatedAt: customer.callPermissionUpdatedAt,
            });
            content = granted ? '[Call Permission Granted]' : '[Call Permission Declined]';
            interactiveData = {
              actionId: granted ? 'call_permission_granted' : 'call_permission_declined',
              actionTitle: content,
              rawPayload: inter,
            };
          } else {
            content = '[Interactive Selection]';
          }
        } else if (messageObj.type === 'sticker' && messageObj.sticker) {
          content = '[Sticker]';
          if (messageObj.sticker.id && channel.accessToken) {
            const r2Result = await streamMediaToR2(
              tenant._id.toString(),
              resolveChannelAccessToken(channel),
              messageObj.sticker.id,
              messageObj.sticker.mime_type || 'image/webp'
            ).catch(() => null);
            mediaUrl = r2Result?.publicUrl;
            mediaR2Key = r2Result?.r2Key;
          }
        } else if (messageObj.type === 'contacts' && Array.isArray(messageObj.contacts)) {
          const names = messageObj.contacts.map((c: any) => c?.name?.formatted_name || c?.phones?.[0]?.phone || 'Contact');
          content = `[Contact Card] ${names.join(', ')}`;
          interactiveData = {
            kind: 'contacts',
            actionTitle: names[0] || 'Contact',
            rawPayload: { contacts: messageObj.contacts },
          };
        } else if (messageObj.type === 'order' && messageObj.order) {
          const items = Array.isArray(messageObj.order.product_items) ? messageObj.order.product_items : [];
          content = `[WhatsApp Catalog Order] ${items.length} item(s)${messageObj.order.text ? ` — ${messageObj.order.text}` : ''}`;
          interactiveData = {
            kind: 'whatsapp_order',
            actionId: 'order_received',
            actionTitle: `${items.length} Catalog Item(s)`,
            rawPayload: messageObj.order,
          };
          void triggerWorkflowsForEvent(tenant._id.toString(), 'order_received', customer, {
            catalogId: messageObj.order.catalog_id,
            productItems: items,
            orderText: messageObj.order.text || '',
          }).catch(() => {});
        } else if (messageObj.type === 'button') {
          content = messageObj.button?.text || messageObj.button?.payload || '[Button Reply]';
          interactiveData = {
            actionId: messageObj.button?.payload || messageObj.button?.text,
            actionTitle: messageObj.button?.text,
            rawPayload: messageObj.button
          };
        }

        // Industry-standard STOP / UNSUBSCRIBE opt-out & START / UNSTOP opt-in handling
        const optAction = evaluateWhatsAppOptKeyword(content, interactiveData);
        let optTransition: 'opted_out' | 'opted_in' | null = null;
        if (optAction === 'opt_out' && !customer.optOut) {
          if (isWorkspaceBillingActive(tenant)) {
            try {
              await sendWhatsAppSmartMessage({
                tenantId: tenant._id.toString(),
                customerId: customer._id.toString(),
                customText:
                  'You have been unsubscribed from WhatsApp updates. Reply START anytime to re-subscribe.',
                senderRole: 'ai',
              });
            } catch (ackErr: any) {
              console.warn('[Webhook Opt-Out Ack Warning]', ackErr.message);
            }
          }

          customer.optOut = true;
          customer.slaBreached = false;
          customer.leadStage = 'unsubscribed';
          const existingTags = Array.isArray(customer.tags) ? customer.tags : [];
          if (!existingTags.includes('opt_out')) {
            customer.tags = [...existingTags, 'opt_out'];
          }
          await customer.save();
          optTransition = 'opted_out';

          const optOutFilter = {
            tenantId: tenant._id,
            customerId: customer._id,
            status: 'pending',
            jobType: { $in: ['broadcast', 'workflow_delay', 'cron_drip'] },
          };
          if (isBullMqActive()) {
            const pendingJobs = await ScheduledMessage.find(optOutFilter).select('_id').lean();
            if (pendingJobs.length > 0) {
              await removeBullMqJobsByScheduledIds(pendingJobs.map((j) => String(j._id))).catch(() => {});
            }
          }
          await ScheduledMessage.updateMany(
            optOutFilter,
            { $set: { status: 'cancelled', lastError: 'Cancelled due to customer STOP opt-out', executedAt: new Date() } }
          ).catch(() => {});

          systemLogService.logInfo(
            'CHANNELS',
            'WHATSAPP_OPT_OUT',
            `Customer ${customerLogLabel} opted out via "${content.trim()}"`,
            {
              tenantId: tenant._id,
              tenantSlug: tenant.slug,
              target: { type: 'customer', id: customer._id.toString(), name: customer.name },
              details: { keyword: content.trim(), phone: customer.phone, bsuid: customer.bsuid },
            }
          );

          await broadcastRealtimeEvent(tenant._id.toString(), 'customer:updated', {
            customerId: customer._id.toString(),
            optOut: true,
            leadStage: customer.leadStage,
          });
        } else if (optAction === 'opt_in' && customer.optOut) {
          customer.optOut = false;
          customer.chatStatus = 'open';
          if (customer.leadStage === 'unsubscribed') {
            customer.leadStage = 're_subscribed';
          }
          if (Array.isArray(customer.tags)) {
            customer.tags = customer.tags.filter((t: string) => t !== 'opt_out');
          }
          await customer.save();
          optTransition = 'opted_in';

          systemLogService.logInfo(
            'CHANNELS',
            'WHATSAPP_OPT_IN',
            `Customer ${customerLogLabel} re-subscribed via "${content.trim()}"`,
            {
              tenantId: tenant._id,
              tenantSlug: tenant.slug,
              target: { type: 'customer', id: customer._id.toString(), name: customer.name },
              details: { keyword: content.trim(), phone: customer.phone, bsuid: customer.bsuid },
            }
          );

          if (isWorkspaceBillingActive(tenant)) {
            try {
              await sendWhatsAppSmartMessage({
                tenantId: tenant._id.toString(),
                customerId: customer._id.toString(),
                customText:
                  'You are now re-subscribed to WhatsApp updates. Reply STOP anytime to opt out.',
                senderRole: 'ai',
              });
            } catch (ackErr: any) {
              console.warn('[Webhook Opt-In Ack Warning]', ackErr.message);
            }
          }

          await broadcastRealtimeEvent(tenant._id.toString(), 'customer:updated', {
            customerId: customer._id.toString(),
            optOut: false,
            leadStage: customer.leadStage,
          });
        }

        // Intent Classification & Automatic Tagging + Semantic Awaiting Reply & CX Surveillance
        const effectiveInboundText = transcription || content;
        const intentResult = classifyMessageIntent(effectiveInboundText);
        let customerDirty = false;

        if (intentResult.autoTags && intentResult.autoTags.length > 0) {
          const existingTags = customer.tags || [];
          for (const t of intentResult.autoTags) {
            if (!existingTags.includes(t)) {
              existingTags.push(t);
              customerDirty = true;
            }
          }
          if (customerDirty) {
            customer.tags = existingTags;
          }
        }

        const isAckOnly = messageObj.type === 'text' && isClosingAcknowledgement(effectiveInboundText);
        if (customer.needsReply !== !isAckOnly) {
          customer.needsReply = !isAckOnly;
          customerDirty = true;
        }

        const cxEval = evaluateCxSurveillance({ text: effectiveInboundText, direction: 'inbound' });
        if (cxEval.flagged) {
          customer.cxRisk = {
            flagged: true,
            reason: cxEval.reason,
            severity: cxEval.severity || 'high',
            flaggedAt: now,
          };
          customerDirty = true;
        }

        if (customerDirty) {
          await customer.save();
          if (cxEval.flagged) {
            await broadcastRealtimeEvent(tenant._id.toString(), 'cx:risk_flagged', {
              customerId: customer._id.toString(),
              name: customer.name,
              phone: customer.phone,
              cxRisk: customer.cxRisk,
            });
          }
        }

        // 4.5 RESOLVE QUOTED REPLY CONTEXT (WhatsApp Cloud API)
        let replyToData: any = undefined;
        if (messageObj.context?.id) {
          const parentMsg = await Message.findOne({
            tenantId: tenant._id,
            whatsappMessageId: messageObj.context.id
          });
          if (parentMsg) {
            replyToData = {
              messageId: parentMsg._id.toString(),
              content: parentMsg.content,
              senderName: parentMsg.senderName || (parentMsg.direction === 'outbound' ? 'You' : customer.name),
              direction: parentMsg.direction
            };
          }
        }

        // 5. SAVE MESSAGE RECORD
        const finalInteractiveData =
          interactiveData || messageObj.referral
            ? {
                ...(interactiveData || {}),
                ...(messageObj.referral ? { referral: messageObj.referral } : {}),
              }
            : undefined;

        let savedMsg: any;
        try {
          savedMsg = await Message.create({
            tenantId: tenant._id,
            customerId: customer._id,
            phoneNumberId: incomingPhoneNumberId,
            channelLabel: channel.label,
            senderType: 'customer',
            senderName: customer.name,
            direction: 'inbound',
            messageType: messageObj.type,
            status: 'received',
            content,
            ...(locationData ? { location: locationData } : {}),
            transcription,
            mediaUrl,
            ...(mediaR2Key ? { r2Key: mediaR2Key } : {}),
            mediaId: messageObj[messageObj.type]?.id,
            interactiveData: finalInteractiveData,
            intentData: {
              intent: intentResult.intent,
              label: intentResult.label,
              confidence: intentResult.confidence,
              priority: intentResult.priority
            },
            whatsappMessageId: messageObj.id,
            contextMessageId: messageObj.context?.id,
            replyTo: replyToData
          });
        } catch (createErr: any) {
          if (createErr?.code === 11000) {
            console.log(`[Router] Atomic E11000 dedup ignored duplicate message ${messageObj.id}.`);
            continue;
          }
          throw createErr;
        }

        // 6. BROADCAST REAL-TIME EVENT TO UI
        await broadcastRealtimeEvent(tenant._id.toString(), 'message:new', {
          customer: {
            id: customer._id,
            name: customer.name,
            phone: customer.phone,
            bsuid: customer.bsuid,
            whatsappUsername: customer.whatsappUsername,
            chatStatus: customer.chatStatus,
            channelLabel: customer.channelLabel,
            lastChannelPhoneNumberId: customer.lastChannelPhoneNumberId,
            assignedTo: customer.assignedTo,
            collaborators: customer.collaborators,
            needsReply: customer.needsReply,
            cxRisk: customer.cxRisk,
            sourceChannel: customer.sourceChannel || 'whatsapp',
          },
          message: savedMsg
        });

        // Non-blocking background CRM field extraction (Budget, BHK, Target Date, Treatment, Email)
        if (effectiveInboundText && !isAckOnly) {
          void extractAndMergeCrmFields({ tenant, customer, text: effectiveInboundText }).catch(() => {});
        }

        console.log(`[Router] Successfully processed message ${messageObj.id} for Tenant: ${tenant.slug}`);

        // Attribute reply to the most recent broadcast campaign received by this customer (7d attribution window)
        try {
          const sevenDaysAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
          const recentBroadcast = await ScheduledMessage.findOneAndUpdate(
            {
              tenantId: tenant._id,
              customerId: customer._id,
              jobType: 'broadcast',
              status: 'sent',
              repliedAt: { $exists: false },
              executedAt: { $gte: sevenDaysAgo },
            },
            { $set: { repliedAt: now } },
            { sort: { executedAt: -1 }, new: true }
          ).lean();
          if (recentBroadcast && (recentBroadcast as any).campaignId) {
            await BroadcastCampaign.updateOne(
              { _id: (recentBroadcast as any).campaignId, tenantId: tenant._id },
              { $inc: { repliedCount: 1 } }
            ).catch(() => {});
          }
        } catch {
          // Non-fatal retarget attribution
        }

        // 6.0 SALON STAFF WHATSAPP SELF-SERVICE BOT (Salon OS ONLY, ₹0 Meta cost, 0 Pipo Cr)
        // Exact-word locked triggers + optional month args. Keeps thread visible & tagged `staff_self_service` for Owner oversight.
        let staffBotHandled = false;
        if (
          String(tenant.vertical || '').trim().toLowerCase() === 'salon' &&
          !customer.optOut &&
          optTransition === null &&
          (content || interactiveData?.actionId)
        ) {
          try {
            const staffBotResult = await handleInboundSalonStaffCommand({
              tenant,
              customer,
              fromPhone,
              content,
              interactiveData,
              now,
            });
            if (staffBotResult.handled) {
              staffBotHandled = true;
            }
          } catch (staffBotErr: any) {
            console.warn('[SalonStaffBot Webhook Warning]', staffBotErr?.message || staffBotErr);
          }
        }

        // 6A. NUMERIC MENU & SALON QUICK-REPLY INTERCEPTOR ("1", "2", "3", "YES", Template Buttons)
        const isBotMuted =
          staffBotHandled ||
          Boolean(customer.optOut) ||
          customer.botMode === 'human' ||
          Boolean(customer.aiAutoReplyDisabled) ||
          optTransition !== null ||
          (tenant.aiConfig?.humanProxyEnabled !== false && Boolean(customer.botMutedUntil && new Date(customer.botMutedUntil) > now));
        let numericMenuHandled = staffBotHandled;
        if (!isBotMuted && (content || interactiveData?.actionId)) {
          try {
            const menuResult = await handleInboundNumericMenuOrSalonReply({
              tenant,
              customer,
              content,
              interactiveData,
              messageDoc: savedMsg
            });
            if (menuResult.resolvedInteractiveData) {
              interactiveData = { ...(interactiveData || {}), ...menuResult.resolvedInteractiveData };
            }
            if (menuResult.handled) {
              numericMenuHandled = true;
            }
          } catch (menuErr: any) {
            console.warn('[Numeric Menu Handler Warning]', menuErr.message);
          }
        }

        // 6B. CUSTOM WORKFLOW ENGINE ORCHESTRATION
        let workflowHandledReply = numericMenuHandled;
        if (!isBotMuted && !numericMenuHandled && (content || interactiveData?.actionId || messageObj.referral)) {
          try {
            const resumed = await resumeWaitingWorkflows(
              tenant._id.toString(),
              customer,
              content,
              interactiveData?.actionId
            );
            if (resumed) {
              workflowHandledReply = true;
            } else {
              let triggeredCount = 0;
              if (isFirstInboundCustomer) {
                triggeredCount += await triggerWorkflowsForEvent(
                  tenant._id.toString(),
                  'new_contact_created',
                  customer,
                  {
                    sourceChannel: 'whatsapp',
                    incomingText: content,
                  }
                );
              }
              if (messageObj.referral) {
                triggeredCount += await triggerWorkflowsForEvent(tenant._id.toString(), 'ctwa_lead', customer, {
                  incomingText: content,
                  interactiveId: interactiveData?.actionId,
                  interactiveTitle: interactiveData?.actionTitle,
                  campaignName: messageObj.referral.headline || messageObj.referral.source_id || ''
                });
              }
              if (interactiveData?.actionId || interactiveData?.actionTitle) {
                triggeredCount += await triggerWorkflowsForEvent(
                  tenant._id.toString(),
                  'interactive_reply',
                  customer,
                  {
                    incomingText: content,
                    interactiveId: interactiveData?.actionId,
                    interactiveTitle: interactiveData?.actionTitle,
                  }
                );
              }
              if (isFirstInboundCustomer) {
                triggeredCount += await triggerWorkflowsForEvent(tenant._id.toString(), 'first_message', customer, {
                  incomingText: content,
                  interactiveId: interactiveData?.actionId,
                  interactiveTitle: interactiveData?.actionTitle
                });
              }
              triggeredCount += await triggerWorkflowsForEvent(tenant._id.toString(), 'keyword_match', customer, {
                incomingText: content,
                interactiveId: interactiveData?.actionId,
                interactiveTitle: interactiveData?.actionTitle
              });
              if (triggeredCount === 0 && content.trim()) {
                triggeredCount += await triggerWorkflowsForEvent(tenant._id.toString(), 'no_keyword_match', customer, {
                  incomingText: content,
                });
              }
              if (triggeredCount > 0) {
                workflowHandledReply = true;
              }
            }
          } catch (wfErr: any) {
            console.error('[Workflow Engine Webhook Error]', wfErr.message);
          }
        }

        // 7. MULTI-STEP SESSION & DOMAIN ADAPTER ORCHESTRATION
        let adapterAutoReplied = workflowHandledReply;
        if (!isBotMuted && !workflowHandledReply && content) {
          try {
            const adapter = getAdapterForVertical(tenant.vertical);

            // A. Check for Active Conversational Session
            const activeSession = await getActiveSession(tenant._id.toString(), customer._id.toString());
            let sessionHandled = false;

            if (activeSession && adapter.onSessionStep) {
              const stepResult = await adapter.onSessionStep({
                session: activeSession,
                input: {
                  text: content,
                  actionId: interactiveData?.actionId,
                  payload: interactiveData
                },
                customer,
                tenant
              });

              if (stepResult) {
                sessionHandled = true;
                if (stepResult.complete) {
                  await completeSession(activeSession._id.toString(), { lastInput: content });
                } else if (stepResult.nextStep) {
                  await advanceSessionStep(activeSession._id.toString(), stepResult.nextStep, {
                    lastInput: content
                  });
                }
                if (stepResult.reply?.text && !isBotMuted && isWorkspaceBillingActive(tenant)) {
                  await sendWhatsAppSmartMessage({
                    tenantId: tenant._id.toString(),
                    customerId: customer._id.toString(),
                    customText: stepResult.reply.text,
                    senderRole: 'ai'
                  });
                  adapterAutoReplied = true;
                }
                console.log(`[Session Engine] Advanced session ${activeSession._id} for customer ${customer.phone}`);
              }
            }

            // B. Interactive Reply Hook (Buttons / Lists / Flows)
            if (interactiveData && adapter.onInteractiveReply) {
              const interactiveResult = await adapter.onInteractiveReply({
                tenantId: tenant._id.toString(),
                customerId: customer._id.toString(),
                actionId: interactiveData.actionId || '',
                title: interactiveData.actionTitle || '',
                payload: interactiveData,
                session: activeSession
              });

              if (interactiveResult) {
                if (interactiveResult.targetStage && customer.leadStage !== interactiveResult.targetStage) {
                  const prevStage = customer.leadStage;
                  customer.leadStage = interactiveResult.targetStage;
                  await customer.save();
                  if (adapter.onStageChanged) {
                    await adapter.onStageChanged({
                      tenantId: tenant._id.toString(),
                      customerId: customer._id.toString(),
                      fromStage: prevStage,
                      toStage: interactiveResult.targetStage
                    });
                  }
                }
                if (interactiveResult.suggestedReply && !isBotMuted && isWorkspaceBillingActive(tenant)) {
                  await sendWhatsAppSmartMessage({
                    tenantId: tenant._id.toString(),
                    customerId: customer._id.toString(),
                    customText: interactiveResult.suggestedReply,
                    senderRole: 'ai'
                  });
                  adapterAutoReplied = true;
                }
              }
            }

            // C. Inbound Media Hook (Images, Floor Plans, Prescriptions, PDFs)
            if (['image', 'document', 'video'].includes(messageObj.type) && mediaUrl && adapter.onMediaReceived) {
              await adapter.onMediaReceived({
                tenantId: tenant._id.toString(),
                customerId: customer._id.toString(),
                mediaType: messageObj.type,
                mediaUrl,
                mimeType: messageObj[messageObj.type]?.mime_type,
                caption: messageObj[messageObj.type]?.caption
              });
            }

            // D. Contextual NLP Intent Parsing (if not already handled by an active session step)
            if (!sessionHandled) {
              const recentMessages = await Message.find({
                customerId: customer._id,
                tenantId: tenant._id,
                isDeleted: { $ne: true }
              })
                .sort({ createdAt: -1 })
                .limit(5)
                .lean();

              const parsedIntent = await adapter.parseInboundIntent(content, {
                customer,
                recentMessages: recentMessages.reverse(),
                tenant
              });

              if (parsedIntent && parsedIntent.intent && parsedIntent.intent !== 'general_query') {
                console.log(`[Domain Adapter] Parsed intent "${parsedIntent.intent}" (confidence: ${parsedIntent.confidence}) for customer ${customerLogLabel}`);
                
                let modifiedCustomer = false;
                if (parsedIntent.extractedEntities && Object.keys(parsedIntent.extractedEntities).length > 0) {
                  if (!customer.customFields) customer.customFields = new Map();
                  for (const [key, val] of Object.entries(parsedIntent.extractedEntities)) {
                    customer.customFields.set(key, val);
                  }
                  modifiedCustomer = true;
                }

                // Dynamic pipeline stage transition driven by adapter (Domain-Agnostic Core)
                if (parsedIntent.targetStage && customer.leadStage !== parsedIntent.targetStage) {
                  const previousStage = customer.leadStage;
                  customer.leadStage = parsedIntent.targetStage;
                  modifiedCustomer = true;

                  if (adapter.onStageChanged) {
                    await adapter.onStageChanged({
                      tenantId: tenant._id.toString(),
                      customerId: customer._id.toString(),
                      fromStage: previousStage,
                      toStage: parsedIntent.targetStage
                    });
                  }
                }

                if (modifiedCustomer) {
                  await customer.save();
                }

                // Broadcast intent event to UI
                await broadcastRealtimeEvent(tenant._id.toString(), 'customer:intent_parsed', {
                  customerId: customer._id,
                  intent: parsedIntent.intent,
                  confidence: parsedIntent.confidence,
                  entities: parsedIntent.extractedEntities
                });

                // Automated Domain Dispatch: If adapter produced an immediate menu / booking link reply, send directly
                if (parsedIntent.suggestedReply && !isBotMuted && isWorkspaceBillingActive(tenant)) {
                  try {
                    await sendWhatsAppSmartMessage({
                      tenantId: tenant._id.toString(),
                      customerId: customer._id.toString(),
                      customText: parsedIntent.suggestedReply
                    });
                    adapterAutoReplied = true;
                    console.log(`[Domain Adapter] Dispatched intent auto-reply for "${parsedIntent.intent}" to ${customerLogLabel}`);
                  } catch (replyErr: any) {
                    console.warn('[Domain Adapter] Warning dispatching intent auto-reply:', replyErr.message);
                  }
                }
              }
            }
          } catch (adapterErr: any) {
            console.error('[Adapter Intent Parsing Error]', adapterErr.message);
          }
        }

        // 8. AUTOMATED AI RECEPTIONIST DISPATCH (Respects Human Proxy lock, Wait Time debounce & tenant aiConfig)
        if (
          isWorkspaceBillingActive(tenant) &&
          !isBotMuted &&
          !adapterAutoReplied &&
          content &&
          (tenant.aiConfig?.enabled || tenant.settings?.afterHoursAutoReplyEnabled)
        ) {
          scheduleAIAutoReply({ tenant, customer, incomingText: content });
        }
        }
      }
    }
  }
}

export async function processInboundWebhookInboxById(webhookInboxId: string): Promise<void> {
  await processWebhookInboxById(webhookInboxId, async (doc) => {
    await processWebhookPayload(doc.rawPayload);
  });
}

/**
 * 3. Multi-Tenant Inbound Webhook Endpoint (POST /api/webhook)
 * Write-ahead durable persistence into WebhookInbox BEFORE returning 200 OK.
 * Offloads processing to `tharo_inbound_webhooks` BullMQ worker when `BULLMQ_ENABLED=true`.
 */
export const handleIncomingWebhook = async (req: Request, res: Response) => {
  const incomingPhoneNumberId = req.body?.entry?.[0]?.changes?.[0]?.value?.metadata?.phone_number_id;
  let inboxDoc: any = null;
  try {
    inboxDoc = await enqueueWebhookInbox({
      source: 'meta_whatsapp',
      rawPayload: req.body,
      headers: {
        signature: (req.headers['x-hub-signature-256'] as string) || '',
        contentType: (req.headers['content-type'] as string) || '',
      },
      incomingPhoneNumberId,
    });
  } catch (inboxErr: any) {
    console.error('[Router] WebhookInbox write-ahead warning:', inboxErr?.message || inboxErr);
  }

  // Acknowledge Meta with 200 OK immediately after durable write-ahead persistence
  res.status(200).send('EVENT_RECEIVED');

  if (inboxDoc?._id) {
    const inboxId = inboxDoc._id.toString();
    const enqueuedBull = await enqueueInboundWebhookJob(inboxId).catch(() => false);
    if (enqueuedBull) return;

    void processInboundWebhookInboxById(inboxId).catch((err: any) => {
      console.error('[Router Error] Inbox background processing error:', err?.message || err);
    });
    return;
  }

  try {
    await processWebhookPayload(req.body);
  } catch (err: any) {
    console.error('[Router Error] Failed to process incoming webhook:', err.message);

    // Capture to WebhookDeadLetter for manual/automated replay
    try {
      await WebhookDeadLetter.create({
        source: 'meta_whatsapp',
        rawPayload: req.body,
        headers: {
          signature: (req.headers['x-hub-signature-256'] as string) || '',
          contentType: (req.headers['content-type'] as string) || ''
        },
        incomingPhoneNumberId,
        status: 'pending_replay',
        errorMessage: err.message || 'Webhook processing failed'
      });
      console.log('[Router] Inbound payload preserved in WebhookDeadLetter collection.');
    } catch (deadLetterErr: any) {
      console.error('[Router Fatal] Failed to persist dead letter:', deadLetterErr.message);
    }
  }
};

/**
 * Replay Failed Webhook from Dead-Letter Queue
 */
export async function replayDeadLetter(deadLetterId: string) {
  const record = await WebhookDeadLetter.findById(deadLetterId);
  if (!record) throw new Error(`Dead letter record not found: ${deadLetterId}`);

  try {
    await processWebhookPayload(record.rawPayload);
    record.status = 'replayed';
    record.resolvedAt = new Date();
    record.retryCount += 1;
    record.lastRetryAt = new Date();
    await record.save();
    return { success: true, status: 'replayed' };
  } catch (err: any) {
    record.retryCount += 1;
    record.lastRetryAt = new Date();
    record.errorMessage = err.message;
    if (record.retryCount >= record.maxRetries) {
      record.status = 'unresolvable';
    }
    await record.save();
    throw err;
  }
}
