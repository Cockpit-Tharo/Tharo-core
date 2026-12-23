import { Router, Request, Response } from 'express';
import crypto from 'crypto';
import axios from 'axios';
import mongoose from 'mongoose';
import Tenant from '../tenant/Tenant';
import User from '../auth/User';
import Customer from '../messaging/Customer';
import Message from '../messaging/Message';
import { broadcastRealtimeEvent } from '../events/pusherService';
import { autoAssignInboundLead, pickRoundRobinHandoffAgent } from '../messaging/leadRoutingService';
import { sendWhatsAppSmartMessage } from '../messaging/smartInterceptor';
import {
  isClosingAcknowledgement,
  evaluateCxSurveillance,
  extractAndMergeCrmFields,
} from '../ai/aiCopilotService';
import { buildPipoBrainSystemPrompt } from '../ai/aiReplyEngine';
import {
  isGeminiConfigured,
  parseHandoffSentinel,
  resolveTenantAiExecutionConfig,
  runGeminiAdvisorOrChat,
} from '../ai/geminiService';
import {
  PIPO_CREDIT_COSTS,
  debitPipoCredits,
  ensureTenantCreditWalletsInitialized,
} from '../wallet/walletService';
import { verifyAccessToken } from '../auth/authService';
import { enqueueWebhookInbox, processWebhookInboxById } from './webhookDurabilityService';

const router = Router();
const GRAPH_URL = `https://graph.facebook.com/${(process.env.META_GRAPH_API_VERSION || 'v24.0').trim() || 'v24.0'}`;

function normalizePortalPhone(raw: string): string {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return '';
  const digits = trimmed.replace(/[^0-9]/g, '');
  if (!digits) return trimmed;
  if (digits.length === 10) return `+91${digits}`;
  return `+${digits}`;
}

function isOutsideIgBusinessHours(settings?: any): boolean {
  if (!settings?.businessHours) return false;
  const tz = settings.businessHours.timezone || 'Asia/Kolkata';
  try {
    const now = new Date();
    const fmt = new Intl.DateTimeFormat('en-CA', {
      timeZone: tz,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      weekday: 'short',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    });
    const parts = Object.fromEntries(fmt.formatToParts(now).map((p) => [p.type, p.value]));
    const dateIso = `${parts.year}-${parts.month}-${parts.day}`;
    const weekdayMap: Record<string, number> = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
    const dayIdx = weekdayMap[parts.weekday] ?? now.getDay();
    if (Array.isArray(settings.weeklyOffDays) && settings.weeklyOffDays.includes(dayIdx)) return true;
    if (Array.isArray(settings.holidays) && settings.holidays.some((h: any) => h.date === dateIso)) return true;

    const [sH, sM] = String(settings.businessHours.start || '09:00').split(':').map(Number);
    const [eH, eM] = String(settings.businessHours.end || '20:00').split(':').map(Number);
    const currentMin = (Number(parts.hour) % 24) * 60 + Number(parts.minute);
    const startMin = (Number.isFinite(sH) ? sH : 9) * 60 + (Number.isFinite(sM) ? sM : 0);
    const endMin = (Number.isFinite(eH) ? eH : 20) * 60 + (Number.isFinite(eM) ? eM : 0);
    return currentMin < startMin || currentMin > endMin;
  } catch {
    return false;
  }
}

export async function dispatchInstagramReply(params: {
  tenant: any;
  customer: any;
  text?: string;
  mediaUrl?: string;
  mediaType?: 'image' | 'video' | 'document' | 'audio' | 'file';
  senderName?: string;
  senderId?: string;
  senderRole?: 'agent' | 'ai';
}) {
  const { tenant, customer, text = '', mediaUrl, mediaType, senderName, senderId, senderRole = 'agent' } = params;
  const igScopedId =
    customer.instagramScopedId ||
    (String(customer.phone || '').startsWith('ig_') ? String(customer.phone).slice(3) : '');

  if (!igScopedId) {
    throw Object.assign(new Error('Customer does not have a valid Instagram Scoped ID (IGSID).'), {
      status: 400,
    });
  }

  const cleanText = String(text || '').trim();
  const cleanMediaUrl = typeof mediaUrl === 'string' && mediaUrl.trim() ? mediaUrl.trim() : '';
  if (!cleanText && !cleanMediaUrl) {
    throw Object.assign(new Error('Message text or mediaUrl is required for Instagram DM.'), { status: 400 });
  }

  const accessToken = process.env.META_INSTAGRAM_ACCESS_TOKEN || '';

  if (!accessToken) {
    throw Object.assign(
      new Error('Instagram Messaging token is not configured on this tenant. Configure META_INSTAGRAM_ACCESS_TOKEN or connect an IG channel.'),
      { status: 400 }
    );
  }

  let externalMsgId = `ig_${Date.now()}`;
  let savedMessageType: 'text' | 'image' | 'video' | 'document' | 'audio' = 'text';

  if (cleanMediaUrl) {
    const rawType = String(mediaType || 'image').toLowerCase();
    const igAttachmentType =
      rawType === 'document' || rawType === 'file' || rawType === 'pdf'
        ? 'file'
        : rawType === 'video'
        ? 'video'
        : rawType === 'audio'
        ? 'audio'
        : 'image';
    savedMessageType = igAttachmentType === 'file' ? 'document' : (igAttachmentType as any);

    const mediaRes = await axios.post(
      `${GRAPH_URL}/me/messages`,
      {
        recipient: { id: igScopedId },
        messaging_type: 'RESPONSE',
        message: {
          attachment: {
            type: igAttachmentType,
            payload: { url: cleanMediaUrl, is_reusable: true },
          },
        },
      },
      {
        headers: { Authorization: `Bearer ${accessToken}` },
        timeout: 12000,
      }
    );
    externalMsgId = mediaRes.data?.message_id || externalMsgId;
  }

  if (cleanText) {
    const igRes = await axios.post(
      `${GRAPH_URL}/me/messages`,
      {
        recipient: { id: igScopedId },
        messaging_type: 'RESPONSE',
        message: { text: cleanText },
      },
      {
        headers: { Authorization: `Bearer ${accessToken}` },
        timeout: 10000,
      }
    );
    externalMsgId = igRes.data?.message_id || externalMsgId;
  }

  const savedMsg = await Message.create({
    tenantId: tenant._id,
    customerId: customer._id,
    channelLabel: 'Instagram DM',
    senderId: senderId && mongoose.Types.ObjectId.isValid(senderId) ? new mongoose.Types.ObjectId(senderId) : undefined,
    senderType: senderRole === 'ai' ? 'ai' : 'agent',
    senderName: senderName || (senderRole === 'ai' ? 'Pipo Assist' : 'Agent'),
    direction: 'outbound',
    messageType: savedMessageType,
    status: 'sent',
    content: cleanText || `[Instagram ${savedMessageType.toUpperCase()}]`,
    ...(cleanMediaUrl ? { mediaUrl: cleanMediaUrl } : {}),
    whatsappMessageId: externalMsgId,
  });

  customer.lastMessageSentAt = new Date();
  customer.lastInteraction = new Date();
  customer.needsReply = false;
  customer.slaBreached = false;
  customer.slaReassignedAt = undefined;
  await customer.save();

  await broadcastRealtimeEvent(tenant._id.toString(), 'message:new', {
    customer: {
      id: customer._id,
      name: customer.name,
      phone: customer.phone,
      sourceChannel: 'instagram',
      needsReply: false,
    },
    message: savedMsg,
  });

  return {
    success: true,
    channel: 'instagram',
    messageId: savedMsg._id.toString(),
    externalMessageId: externalMsgId,
  };
}

// ── 1. GET /api/webhook/instagram : Meta IG Webhook Verification ────────────
router.get('/instagram', (req: Request, res: Response) => {
  const mode = req.query['hub.mode'];
  const token = req.query['hub.verify_token'];
  const challenge = req.query['hub.challenge'];

  const expectedToken =
    (process.env.META_WEBHOOK_VERIFY_TOKEN || process.env.META_VERIFY_TOKEN || '').trim() ||
    (process.env.NODE_ENV === 'production' ? '' : 'kernel_verify_token');
  if (expectedToken && mode === 'subscribe' && token === expectedToken) {
    return res.status(200).send(String(challenge || ''));
  }
  return res.status(403).send('Forbidden');
});

// ── 2. POST /api/webhook/instagram : IG DM, Story Reply & Comment Ingestion ─
router.post('/instagram', async (req: Request, res: Response) => {
  const appSecret = (process.env.META_APP_SECRET || '').trim();
  const sigHeader = req.header('x-hub-signature-256') || '';
  const host = String(req.hostname || req.header('host') || '').toLowerCase();
  const isLocalhost = host.startsWith('localhost') || host.startsWith('127.0.0.1') || host === '::1';
  const requireSignature =
    process.env.NODE_ENV === 'production' ||
    (process.env.NODE_ENV !== 'test' && !isLocalhost);
  if (!appSecret) {
    if (requireSignature) {
      return res.status(401).json({ error: 'META_APP_SECRET not configured.' });
    }
  } else {
    const rawBody = (req as any).rawBody;
    if (!Buffer.isBuffer(rawBody) || rawBody.length === 0) {
      return res.status(400).json({ error: 'Raw webhook payload missing.' });
    }
    const expected = `sha256=${crypto.createHmac('sha256', appSecret).update(rawBody).digest('hex')}`;
    const expectedBuf = Buffer.from(expected);
    const sigBuf = Buffer.from(sigHeader);
    if (!sigHeader || expectedBuf.length !== sigBuf.length || !crypto.timingSafeEqual(expectedBuf, sigBuf)) {
      return res.status(401).json({ error: 'Invalid Meta signature.' });
    }
  }

  let inboxDoc: any = null;
  try {
    inboxDoc = await enqueueWebhookInbox({
      source: 'meta_instagram',
      rawPayload: req.body,
      headers: { signature: sigHeader },
    });
  } catch {
    // Best-effort write-ahead
  }

  res.status(200).send('EVENT_RECEIVED');

  const runInstagramIngestion = async (payload: any) => {
    const entries = Array.isArray(payload?.entry) ? payload.entry : [];
    const now = new Date();

    for (const entry of entries) {
      const igPageId = String(entry.id || '');
      const tenant = igPageId
        ? await Tenant.findOne({
            active: { $ne: false },
            'channels.phoneNumberId': igPageId,
          })
        : null;

      if (!tenant) continue;

      const events: Array<{
        senderIgsid: string;
        recipientIgsid?: string;
        senderName?: string;
        text: string;
        externalId: string;
        isEcho?: boolean;
      }> = [];

      // Messenger / IG Direct Messaging format
      for (const mEvt of entry.messaging || []) {
        const isEcho = Boolean(mEvt.message?.is_echo);
        const senderIgsid = String(mEvt.sender?.id || '').trim();
        const recipientIgsid = String(mEvt.recipient?.id || '').trim();
        const text =
          mEvt.message?.text ||
          (mEvt.message?.attachments?.[0]?.type ? `[Instagram ${mEvt.message.attachments[0].type}]` : '');
        const peerIgsid = isEcho ? recipientIgsid : senderIgsid;
        if (peerIgsid && text) {
          events.push({
            senderIgsid: peerIgsid,
            recipientIgsid,
            text,
            externalId: mEvt.message?.mid || `ig_dm_${Date.now()}`,
            isEcho,
          });
        }
      }

      // Comment-to-DM / Story Reply changes format
      for (const ch of entry.changes || []) {
        const val = ch.value || {};
        if (ch.field === 'comments' && val.from?.id && val.text) {
          events.push({
            senderIgsid: String(val.from.id),
            senderName: val.from.username ? `@${val.from.username}` : undefined,
            text: `IG Comment: ${val.text}`,
            externalId: val.id || `ig_cmt_${Date.now()}`,
          });
        }
      }

      for (const evt of events) {
        if (evt.externalId) {
          const dup = await Message.findOne({ tenantId: tenant._id, whatsappMessageId: evt.externalId })
            .select('_id')
            .lean();
          if (dup) continue;
        }

        if (evt.isEcho) {
          let echoCustomer = await Customer.findOne({
            tenantId: tenant._id,
            instagramScopedId: evt.senderIgsid,
            isDeleted: { $ne: true },
          });
          if (!echoCustomer) {
            echoCustomer = await Customer.create({
              tenantId: tenant._id,
              name: evt.senderName || `IG User ${evt.senderIgsid.slice(-4)}`,
              phone: `ig_${evt.senderIgsid}`,
              sourceChannel: 'instagram',
              instagramScopedId: evt.senderIgsid,
              channelLabel: 'Instagram DM',
              lastMessageSentAt: now,
              lastInteraction: now,
              needsReply: false,
              chatStatus: 'open',
            });
          } else {
            echoCustomer.lastMessageSentAt = now;
            echoCustomer.lastInteraction = now;
            echoCustomer.needsReply = false;
            if (tenant.aiConfig?.humanProxyEnabled !== false) {
              const rawMute = tenant.settings?.humanTakeoverMuteMinutes;
              if (rawMute === 0) {
                echoCustomer.botMode = 'human';
                echoCustomer.botMutedUntil = undefined;
              } else {
                const muteMins = Math.max(5, Number(rawMute ?? 45));
                echoCustomer.botMutedUntil = new Date(now.getTime() + muteMins * 60 * 1000);
              }
            }
            await echoCustomer.save();
          }

          const savedEcho = await Message.create({
            tenantId: tenant._id,
            customerId: echoCustomer._id,
            channelLabel: 'Instagram DM',
            senderType: 'coex_mobile_app',
            senderName: 'Owner (Instagram App)',
            direction: 'outbound',
            messageType: 'text',
            status: 'sent',
            content: evt.text,
            whatsappMessageId: evt.externalId,
          });

          await broadcastRealtimeEvent(tenant._id.toString(), 'message:new', {
            customer: {
              id: echoCustomer._id,
              name: echoCustomer.name,
              phone: echoCustomer.phone,
              sourceChannel: 'instagram',
              needsReply: false,
            },
            message: savedEcho,
          });
          continue;
        }

        const isAckOnly = isClosingAcknowledgement(evt.text);
        let isNew = false;
        let customer = await Customer.findOne({
          tenantId: tenant._id,
          instagramScopedId: evt.senderIgsid,
          isDeleted: { $ne: true },
        });

        if (!customer) {
          isNew = true;
          customer = await Customer.create({
            tenantId: tenant._id,
            name: evt.senderName || `IG User ${evt.senderIgsid.slice(-4)}`,
            phone: `ig_${evt.senderIgsid}`,
            sourceChannel: 'instagram',
            instagramScopedId: evt.senderIgsid,
            channelLabel: 'Instagram DM',
            lastMessageReceivedAt: now,
            lastInteraction: now,
            needsReply: !isAckOnly,
            chatStatus: 'open',
          });
          await autoAssignInboundLead({
            tenant,
            customer,
          }).catch(() => {});
        } else {
          customer.lastMessageReceivedAt = now;
          customer.lastInteraction = now;
          customer.needsReply = !isAckOnly;
          if (customer.chatStatus === 'resolved' || customer.chatStatus === 'expired') {
            customer.chatStatus = 'open';
          }
        }

        const cxEval = evaluateCxSurveillance({ text: evt.text, direction: 'inbound' });
        if (cxEval.flagged) {
          customer.cxRisk = {
            flagged: true,
            reason: cxEval.reason,
            severity: cxEval.severity || 'high',
            flaggedAt: now,
          };
        }
        await customer.save();

        const savedMsg = await Message.create({
          tenantId: tenant._id,
          customerId: customer._id,
          channelLabel: 'Instagram DM',
          senderType: 'customer',
          senderName: customer.name,
          direction: 'inbound',
          messageType: 'text',
          status: 'received',
          content: evt.text,
          whatsappMessageId: evt.externalId,
        });

        await broadcastRealtimeEvent(tenant._id.toString(), 'message:new', {
          customer: {
            id: customer._id,
            name: customer.name,
            phone: customer.phone,
            sourceChannel: 'instagram',
            needsReply: customer.needsReply,
            cxRisk: customer.cxRisk,
          },
          message: savedMsg,
        });

        if (isNew) {
          await broadcastRealtimeEvent(tenant._id.toString(), 'customer:created', { customer });
        }
        if (cxEval.flagged) {
          await broadcastRealtimeEvent(tenant._id.toString(), 'cx:risk_flagged', {
            customerId: customer._id.toString(),
            name: customer.name,
            cxRisk: customer.cxRisk,
          });
        }

        if (!isAckOnly) {
          void extractAndMergeCrmFields({ tenant, customer, text: evt.text });
        }

        // Business-hours / Pipo AI auto-reply for Instagram DM
        const isMuted =
          Boolean(customer.optOut) ||
          customer.botMode === 'human' ||
          Boolean(customer.aiAutoReplyDisabled) ||
          (tenant.aiConfig?.humanProxyEnabled !== false &&
            Boolean(customer.botMutedUntil && new Date(customer.botMutedUntil) > now));
        if (!isMuted && !isAckOnly) {
          if (tenant.settings?.afterHoursAutoReplyEnabled && isOutsideIgBusinessHours(tenant.settings)) {
            const start = tenant.settings.businessHours?.start || '09:00';
            const end = tenant.settings.businessHours?.end || '20:00';
            const afterHoursCopy =
              tenant.settings.afterHoursMessage?.trim() ||
              `Hello! Thanks for reaching out to ${tenant.name}. Our team is currently offline (hours: ${start}–${end}). Leave your message here and we will respond first thing when we open.`;
            await dispatchInstagramReply({
              tenant,
              customer,
              text: afterHoursCopy,
              senderName: 'Pipo Assist',
              senderRole: 'ai',
            }).catch(() => {});
          } else if (tenant.aiConfig?.enabled && !customer.aiAutoReplyDisabled) {
            try {
              const maxReplies = Math.max(0, Number(tenant.aiConfig.autoReplyMaxPerConversation || 0));
              const underCap = maxReplies === 0 || Number(customer.aiReplyCount || 0) < maxReplies;
              if (underCap) {
                const execCfg = resolveTenantAiExecutionConfig(tenant.aiConfig);
                const isByok = execCfg.keySource === 'byok';
                let hasCredits = isByok;
                if (!isByok) {
                  const freshTenant = await ensureTenantCreditWalletsInitialized(tenant._id);
                  const w1Avail =
                    Math.max(0, Number(freshTenant.pipoCredits?.monthlyRemaining || 0)) +
                    Math.max(0, Number(freshTenant.pipoCredits?.topUpBalance || 0));
                  hasCredits = w1Avail >= PIPO_CREDIT_COSTS.WHATSAPP_AUTOREPLY;
                }
                const hasKey =
                  isByok ||
                  isGeminiConfigured() ||
                  Boolean(process.env.GROQ_API_KEY) ||
                  Boolean(process.env.OPENAI_API_KEY);
                if (hasCredits && hasKey) {
                  const { systemPrompt, maxOutputTokens } = buildPipoBrainSystemPrompt(
                    tenant,
                    '',
                    customer.name
                  );
                  const expectedCredits = isByok ? 0 : PIPO_CREDIT_COSTS.WHATSAPP_AUTOREPLY;
                  const llmRes = await runGeminiAdvisorOrChat({
                    systemInstruction: systemPrompt,
                    history: [],
                    userPrompt: evt.text,
                    temperature: tenant.aiConfig.temperature ?? 0.2,
                    maxOutputTokens,
                    aiOverride: {
                      keySource: execCfg.keySource,
                      provider: execCfg.provider,
                      model: execCfg.model,
                      customApiKey: execCfg.apiKey,
                      customEndpoint: execCfg.customEndpoint,
                    },
                    usageTracking: {
                      tenantId: tenant._id.toString(),
                      mode: 'auto_reply',
                      customerId: customer._id.toString(),
                      creditsCharged: expectedCredits,
                    },
                  });
                  const { cleanText, handoff } = parseHandoffSentinel(llmRes.text || '');
                  const replyText =
                    cleanText ||
                    (handoff
                      ? 'Let me connect you with one of our team specialists right away — they will assist you shortly.'
                      : '');
                  if (replyText) {
                    const igSend = await dispatchInstagramReply({
                      tenant,
                      customer,
                      text: replyText,
                      senderName: 'Pipo Assist',
                      senderRole: 'ai',
                    });
                    if (!isByok) {
                      await debitPipoCredits({
                        tenantId: tenant._id,
                        credits: PIPO_CREDIT_COSTS.WHATSAPP_AUTOREPLY,
                        category: 'pipo_whatsapp_autoreply',
                        reference: igSend.externalMessageId,
                        description: `Instagram DM AI auto-reply (${llmRes.model}) to ${customer.name}`,
                      }).catch(() => {});
                    }
                    const updateSet: Record<string, any> = {};
                    if (handoff) {
                      updateSet.aiAutoReplyDisabled = true;
                      updateSet.botMutedUntil = new Date(Date.now() + 24 * 60 * 60 * 1000);
                      updateSet.needsReply = true;
                      const hTarget = String(tenant.aiConfig?.handoffAgentId || '').trim();
                      if (hTarget === 'round_robin') {
                        const rrUser = await pickRoundRobinHandoffAgent(tenant);
                        if (rrUser) updateSet.assignedTo = rrUser._id;
                      } else if (hTarget && mongoose.Types.ObjectId.isValid(hTarget)) {
                        const specificUser = await User.findOne({
                          _id: new mongoose.Types.ObjectId(hTarget),
                          tenantId: tenant._id,
                          isActive: { $ne: false },
                        })
                          .select('_id')
                          .lean();
                        if (specificUser) updateSet.assignedTo = specificUser._id;
                      }
                    }
                    await Customer.updateOne(
                      { _id: customer._id, tenantId: tenant._id },
                      {
                        $inc: { aiReplyCount: 1 },
                        ...(Object.keys(updateSet).length > 0 ? { $set: updateSet } : {}),
                      }
                    ).catch(() => {});
                  }
                }
              }
            } catch (igAiErr: any) {
              console.warn('[IG AI Auto-Reply Warning]', igAiErr.message);
            }
          }
        }
      }
    }
  };

  if (inboxDoc?._id) {
    void processWebhookInboxById(inboxDoc._id.toString(), async (doc) => {
      await runInstagramIngestion(doc.rawPayload);
    }).catch((err: any) => {
      console.error('[Instagram Webhook Error]', err?.message || err);
    });
  } else {
    void runInstagramIngestion(req.body).catch((err: any) => {
      console.error('[Instagram Webhook Error]', err?.message || err);
    });
  }
});

// ── 3. POST /api/omnichannel/portal-lead : RE Portals & Ad Lead Ingestion ──
router.post('/portal-lead', async (req: Request, res: Response) => {
  try {
    // Allow either authenticated session OR matching ingestion secret
    const authHeader = req.header('authorization') || '';
    const ingestSecret = req.header('x-webhook-secret') || req.header('x-portal-secret') || '';
    let resolvedTenantId: string | undefined;

    if (authHeader.startsWith('Bearer ')) {
      try {
        const claims = verifyAccessToken(authHeader.slice(7).trim());
        resolvedTenantId = claims?.tenantId || undefined;
      } catch {
        return res.status(401).json({ error: 'Invalid Bearer token.' });
      }
    } else {
      const configuredSecret =
        (process.env.OMNICHANNEL_INGEST_SECRET || process.env.CRON_SECRET || '').trim() ||
        (process.env.NODE_ENV === 'production' ? '' : 'kernel_cron_secret_123');
      const providedBuf = Buffer.from(ingestSecret, 'utf8');
      const expectedBuf = Buffer.from(configuredSecret, 'utf8');
      if (
        !configuredSecret ||
        !ingestSecret ||
        providedBuf.length !== expectedBuf.length ||
        !crypto.timingSafeEqual(providedBuf, expectedBuf)
      ) {
        return res.status(401).json({ error: 'Unauthorized portal webhook secret.' });
      }
    }

    const tenant = resolvedTenantId
      ? await Tenant.findById(resolvedTenantId)
      : req.body.tenantId && mongoose.Types.ObjectId.isValid(String(req.body.tenantId))
      ? await Tenant.findById(req.body.tenantId)
      : req.body.tenantSlug
      ? await Tenant.findOne({ slug: String(req.body.tenantSlug).toLowerCase() })
      : null;

    if (!tenant) {
      return res.status(404).json({ error: 'Target tenant not found.' });
    }

    const rawPhone = String(req.body.phone || req.body.mobile || '').trim();
    const phone = normalizePortalPhone(rawPhone);
    if (!phone || phone.replace(/\D/g, '').length < 8) {
      return res.status(400).json({ error: 'Valid phone number is required.' });
    }

    const allowedSources = ['99acres', 'magicbricks', 'housing', 'google_ads', 'meta_ads', 'instagram', 'manual'] as const;
    const rawSource = String(req.body.sourceChannel || req.body.source || '99acres').toLowerCase().trim();
    const sourceChannel = (allowedSources as readonly string[]).includes(rawSource)
      ? (rawSource as (typeof allowedSources)[number])
      : 'manual';

    const now = new Date();
    const inquiryParts = [
      req.body.project ? `Project/Service: ${req.body.project}` : '',
      req.body.configuration ? `Config: ${req.body.configuration}` : '',
      req.body.budget ? `Budget: ${req.body.budget}` : '',
      req.body.notes ? String(req.body.notes) : '',
    ].filter(Boolean);
    const summaryText =
      inquiryParts.length > 0
        ? `[${sourceChannel.toUpperCase()} Lead] ${inquiryParts.join(' · ')}`
        : `[${sourceChannel.toUpperCase()} Lead] New inbound property/service inquiry`;

    let customer = await Customer.findOne({
      tenantId: tenant._id,
      phone,
      isDeleted: { $ne: true },
    });

    const isNew = !customer;
    if (!customer) {
      customer = await Customer.create({
        tenantId: tenant._id,
        name: String(req.body.name || phone).trim(),
        phone,
        email: typeof req.body.email === 'string' ? req.body.email.trim().toLowerCase() : undefined,
        sourceChannel,
        channelLabel: sourceChannel.toUpperCase(),
        lastMessageReceivedAt: now,
        lastInteraction: now,
        needsReply: true,
        chatStatus: 'open',
        leadStage: 'new_lead',
        tags: [sourceChannel],
        customFields: new Map(
          Object.entries({
            source: sourceChannel,
            ...(req.body.project ? { interestedProject: String(req.body.project) } : {}),
            ...(req.body.budget ? { budgetRange: String(req.body.budget) } : {}),
            ...(req.body.configuration ? { configuration: String(req.body.configuration) } : {}),
          })
        ),
      });
    } else {
      customer.lastInteraction = now;
      customer.needsReply = true;
      if (!customer.customFields) customer.customFields = new Map();
      if (req.body.project) customer.customFields.set('interestedProject', String(req.body.project));
      if (req.body.budget) customer.customFields.set('budgetRange', String(req.body.budget));
      if (req.body.configuration) customer.customFields.set('configuration', String(req.body.configuration));
      if (req.body.email && !customer.email) customer.email = String(req.body.email).trim().toLowerCase();
      await customer.save();
    }

    if (!customer.assignedTo && tenant.settings?.leadAssignmentEnabled) {
      await autoAssignInboundLead({
        tenant,
        customer,
      }).catch(() => {});
    }

    const msg = await Message.create({
      tenantId: tenant._id,
      customerId: customer._id,
      channelLabel: sourceChannel.toUpperCase(),
      senderType: 'customer',
      senderName: customer.name,
      direction: 'inbound',
      messageType: 'text',
      status: 'received',
      content: summaryText,
    });

    await broadcastRealtimeEvent(tenant._id.toString(), 'message:new', {
      customer: {
        id: customer._id,
        name: customer.name,
        phone: customer.phone,
        sourceChannel,
        needsReply: true,
      },
      message: msg,
    });

    // Optional instant WhatsApp welcome trigger when portal lead enters
    let whatsappTriggered = false;
    if (req.body.sendInstantWhatsapp !== false && !customer.optOut) {
      const firstName = customer.name.split(' ')[0] || 'there';
      const welcomeText = req.body.project
        ? `Hi ${firstName}, thanks for your inquiry via ${sourceChannel} regarding ${req.body.project}! Our advisor from ${tenant.name} will assist you right here on WhatsApp.`
        : `Hi ${firstName}, thanks for connecting with ${tenant.name} via ${sourceChannel}! How can our team help you today?`;
      await sendWhatsAppSmartMessage({
        tenantId: tenant._id.toString(),
        customerId: customer._id.toString(),
        customText: welcomeText,
        senderRole: 'ai',
      })
        .then(() => {
          whatsappTriggered = true;
        })
        .catch(() => {
          whatsappTriggered = false;
        });
    }

    return res.status(isNew ? 201 : 200).json({
      success: true,
      isNew,
      customer,
      whatsappTriggered,
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

export default router;
