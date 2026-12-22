import { Types } from 'mongoose';
import getWeddingAgencyModel from '../models/Agency';
import getWeddingModelDef from '../models/Wedding';
import getHouseholdModel from '../models/Household';
import getMessageJobModel from '../models/MessageJob';
import getInboundReplyModel from '../models/InboundReply';
import { parseMetaWebhookEventsZeroAudioDownload } from '../adapters/messaging/MockMessagingAdapter';
import { normalizeToE164, getPhoneLast10Digits } from '../utils/phoneUtils';
import { emitWeddingDomainEvent } from '../adapters/events/WeddingEventBus';
import { submitGuestRsvp } from './householdImportExportService';
import { cacheDel, cacheGet, cacheSet } from '../../core/resilience/redisClient';
import { findCoreWeddingTenantByPhoneNumberId } from './coreBridgeService';
import { processWhatsAppInboundMediaOcr } from './weddingOcrService';

export async function invalidateWeddingPhoneCache(phoneNumberId?: string) {
  if (phoneNumberId) {
    await cacheDel(`wed:pid:${phoneNumberId}`).catch(() => null);
  }
}

/**
 * Checks whether a Meta `phone_number_id` belongs to any registered Wedding OS agency or shared Wedding line.
 * Redis-cached (60s TTL) so non-Wedding webhooks across Salon/Clinic/Broker/Developer never incur DB overhead.
 */
export async function isWeddingPhoneNumberId(phoneNumberId: string): Promise<boolean> {
  if (!phoneNumberId) return false;
  if (
    process.env.WEDDING_SHARED_PHONE_NUMBER_ID &&
    process.env.WEDDING_SHARED_PHONE_NUMBER_ID === phoneNumberId
  ) {
    return true;
  }
  const cacheKey = `wed:pid:${phoneNumberId}`;
  const cached = await cacheGet(cacheKey).catch(() => null);
  if (cached === '1') return true;
  if (cached === '0') return false;

  const Agency = getWeddingAgencyModel();
  const Wedding = getWeddingModelDef();
  const [agencyMatch, weddingOverrideMatch, coreTenantMatch] = await Promise.all([
    Agency.findOne({
      $or: [
        { 'wabaConfig.phoneNumberId': phoneNumberId },
        { 'wabaPool.phoneNumberId': phoneNumberId },
      ],
    })
      .select('_id')
      .lean(),
    Wedding.findOne({
      'wabaOverride.useAgencyDefault': false,
      'wabaOverride.phoneNumberId': phoneNumberId,
    })
      .select('_id')
      .lean(),
    findCoreWeddingTenantByPhoneNumberId(phoneNumberId).catch(() => null),
  ]);
  const hit = Boolean(agencyMatch || weddingOverrideMatch || coreTenantMatch);
  await cacheSet(cacheKey, hit ? '1' : '0', 60).catch(() => null);
  return hit;
}

/**
 * Processes inbound Meta WhatsApp webhook events for Wedding OS.
 * CRITICAL GUARDRAIL:
 * - Strictly ZERO WhatsApp audio downloads or STT calls!
 * - Resolves multi-wedding phone collisions via `contextWamid` -> `MessageJob` first, then active wedding lookup.
 * - Flags unknown spouse/child numbers into `Unlinked Numbers`.
 */
export async function processWeddingInboundWebhook(payload: any) {
  const events = parseMetaWebhookEventsZeroAudioDownload(payload);
  const Agency = getWeddingAgencyModel();
  const MessageJob = getMessageJobModel();
  const Household = getHouseholdModel();
  const InboundReply = getInboundReplyModel();
  const Wedding = getWeddingModelDef();

  let processedCount = 0;

  for (const ev of events) {
    if (ev.kind === 'status') {
      const updatedJob = await MessageJob.findOneAndUpdate(
        { wamid: ev.wamid },
        {
          $set: {
            deliveryStatus: ev.status,
            ...(ev.status === 'failed' ? { status: 'failed' } : {}),
            ...(ev.errorReason ? { lastError: ev.errorReason } : {}),
          },
        },
        { new: true }
      ).lean();
      if (updatedJob?.weddingId) {
        await emitWeddingDomainEvent({
          agencyId: String(updatedJob.agencyId),
          weddingId: String(updatedJob.weddingId),
          eventName: 'chat.status_updated',
          audience: 'planner',
          data: {
            jobId: String(updatedJob._id),
            householdId: updatedJob.householdId ? String(updatedJob.householdId) : null,
            deliveryStatus: ev.status,
          },
        });
      }
      processedCount += 1;
      continue;
    }

    // Handle Meta CoEx echoes (`smb_message_echoes` / `is_echo`) so outbound messages sent from
    // a coordinator's WhatsApp Business mobile app sync automatically across all devices.
    if (ev.kind === 'echo') {
      const targetPhone = ev.toPhoneE164 || '';
      if (!targetPhone) continue;
      const echoLast10 = getPhoneLast10Digits(targetPhone);
      const [agencyMatch, overrideWeddingEcho, coreEchoMatch] = await Promise.all([
        Agency.findOne({
          $or: [
            { 'wabaConfig.phoneNumberId': ev.phoneNumberId },
            { 'wabaPool.phoneNumberId': ev.phoneNumberId },
          ],
        })
          .select('_id')
          .lean(),
        Wedding.findOne({
          'wabaOverride.useAgencyDefault': false,
          'wabaOverride.phoneNumberId': ev.phoneNumberId,
        })
          .select('_id agencyId')
          .lean(),
        findCoreWeddingTenantByPhoneNumberId(ev.phoneNumberId).catch(() => null),
      ]);
      const resolvedEchoAgencyId =
        agencyMatch?._id || overrideWeddingEcho?.agencyId || coreEchoMatch?.agency?._id || null;
      if (!resolvedEchoAgencyId) {
        // Shared-line echo: only resolve if an active non-demo wedding household matches exact phone
        // or strictly one active agency exists (never cross-route in multi-agency environments).
        const activeWeddings = await Wedding.find({
          isDemo: false,
          status: { $in: ['draft', 'active', 'live', 'post_wedding'] },
        })
          .select('_id agencyId')
          .lean();
        const matchedHhs = await Household.find({
          weddingId: { $in: activeWeddings.map((w) => w._id) },
          $or: [
            { primaryPhoneE164: targetPhone },
            ...(echoLast10 ? [{ primaryPhoneE164: { $regex: `${echoLast10}$` } }] : []),
            { 'members.phoneE164': targetPhone },
          ],
        })
          .limit(5)
          .lean();
        const distinctAgencyIds = new Set(matchedHhs.map((h) => String(h.agencyId)));
        const targetHh = distinctAgencyIds.size === 1 ? matchedHhs[0] : null;
        if (!targetHh) {
          processedCount += 1;
          continue;
        }
        try {
          await MessageJob.create({
            agencyId: targetHh.agencyId,
            weddingId: targetHh.weddingId,
            householdId: targetHh._id,
            recipientPhoneE164: targetPhone,
            recipientName: `${targetHh.salutation || ''} ${targetHh.householdName}`.trim(),
            idempotencyKey: `coex:${ev.wamid}`,
            triggerType: 'manual_custom',
            autoStage: 'custom_group',
            templateCategory: 'service_24h',
            resolvedBody: ev.textBody || '[WhatsApp Business App Message]',
            templateVariables: [],
            scheduledFor: ev.timestamp,
            priority: 1,
            attempts: 1,
            status: 'sent',
            deliveryStatus: 'sent',
            wamid: ev.wamid,
            sentAt: ev.timestamp,
            isDemoSimulated: false,
          });
          await emitWeddingDomainEvent({
            agencyId: String(targetHh.agencyId),
            weddingId: String(targetHh.weddingId),
            eventName: 'chat.message_updated',
            audience: 'planner',
            data: { householdId: String(targetHh._id), direction: 'outbound', source: 'coex' },
          });
        } catch (err: any) {
          if (err?.code !== 11000) throw err;
        }
        processedCount += 1;
        continue;
      }
      const activeWeddings = await Wedding.find({
        agencyId: resolvedEchoAgencyId,
        isDemo: false,
        status: { $in: ['draft', 'active', 'live', 'post_wedding'] },
      })
        .select('_id agencyId')
        .lean();
      const targetHh = await Household.findOne({
        agencyId: resolvedEchoAgencyId,
        weddingId: overrideWeddingEcho
          ? overrideWeddingEcho._id
          : { $in: activeWeddings.map((w) => w._id) },
        $or: [
          { primaryPhoneE164: targetPhone },
          ...(echoLast10 ? [{ primaryPhoneE164: { $regex: `${echoLast10}$` } }] : []),
          { 'members.phoneE164': targetPhone },
        ],
      }).lean();
      const targetAgencyId = resolvedEchoAgencyId;
      const targetWeddingId =
        overrideWeddingEcho?._id ||
        targetHh?.weddingId ||
        (activeWeddings.length === 1 ? activeWeddings[0]._id : null);
      if (targetAgencyId && targetWeddingId) {
        try {
          await MessageJob.create({
            agencyId: targetAgencyId,
            weddingId: targetWeddingId,
            householdId: targetHh?._id,
            recipientPhoneE164: targetPhone,
            recipientName: targetHh ? `${targetHh.salutation || ''} ${targetHh.householdName}`.trim() : targetPhone,
            idempotencyKey: `coex:${ev.wamid}`,
            triggerType: 'manual_custom',
            autoStage: 'custom_group',
            templateCategory: 'service_24h',
            resolvedBody: ev.textBody || '[WhatsApp Business App Message]',
            templateVariables: [],
            scheduledFor: ev.timestamp,
            priority: 1,
            attempts: 1,
            status: 'sent',
            deliveryStatus: 'sent',
            wamid: ev.wamid,
            sentAt: ev.timestamp,
            isDemoSimulated: false,
          });
          await emitWeddingDomainEvent({
            agencyId: String(targetAgencyId),
            weddingId: String(targetWeddingId),
            eventName: 'chat.message_updated',
            audience: 'planner',
            data: { householdId: targetHh ? String(targetHh._id) : null, direction: 'outbound', source: 'coex' },
          });
        } catch (err: any) {
          if (err?.code !== 11000) throw err;
        }
      }
      processedCount += 1;
      continue;
    }

    // Deduplicate inbound webhook retries cleanly by unique wamid
    const alreadyExists = await InboundReply.findOne({ wamid: ev.wamid }).select('_id').lean();
    if (alreadyExists) continue;

    // Resolve agency strictly: exact agency WABA phoneNumberId first; if shared platform line,
    // match via exact outbound contextWamid or active non-demo household phone; NEVER route
    // an unknown unlinked sender to an arbitrary agency when multiple agencies exist.
    const [exactWabaAgency, overrideWabaWedding, coreInboundMatch] = await Promise.all([
      Agency.findOne({
        $or: [
          { 'wabaConfig.phoneNumberId': ev.phoneNumberId },
          { 'wabaPool.phoneNumberId': ev.phoneNumberId },
        ],
      })
        .select('_id')
        .lean(),
      Wedding.findOne({
        'wabaOverride.useAgencyDefault': false,
        'wabaOverride.phoneNumberId': ev.phoneNumberId,
      })
        .select('_id agencyId')
        .lean(),
      findCoreWeddingTenantByPhoneNumberId(ev.phoneNumberId).catch(() => null),
    ]);
    let matchedAgency: { _id: Types.ObjectId } | null =
      exactWabaAgency ||
      (overrideWabaWedding ? { _id: overrideWabaWedding.agencyId } : null) ||
      (coreInboundMatch?.agency ? { _id: coreInboundMatch.agency._id } : null);

    if (!matchedAgency && ev.contextWamid) {
      const originByCtx = await MessageJob.findOne({ wamid: ev.contextWamid })
        .select('agencyId')
        .lean();
      if (originByCtx?.agencyId) {
        matchedAgency = { _id: originByCtx.agencyId } as any;
      }
    }
    if (!matchedAgency && ev.fromPhoneE164) {
      const fromNorm = normalizeToE164(ev.fromPhoneE164, 'IN') || ev.fromPhoneE164;
      const l10 = getPhoneLast10Digits(fromNorm);
      const nonDemoWeddings = await Wedding.find({
        isDemo: false,
        status: { $in: ['draft', 'active', 'live', 'post_wedding'] },
      })
        .select('_id')
        .lean();
      const hhOwners = nonDemoWeddings.length
        ? await Household.find({
            weddingId: { $in: nonDemoWeddings.map((w) => w._id) },
            $or: [
              { primaryPhoneE164: fromNorm },
              ...(l10 ? [{ primaryPhoneE164: { $regex: `${l10}$` } }] : []),
              { 'members.phoneE164': fromNorm },
            ],
          })
            .sort({ updatedAt: -1 })
            .select('agencyId')
            .limit(5)
            .lean()
        : [];
      const distinctAgencies = new Set(hhOwners.map((h) => String(h.agencyId)));
      if (distinctAgencies.size === 1 && hhOwners[0]?.agencyId) {
        matchedAgency = { _id: hhOwners[0].agencyId } as any;
      }
    }
    if (!matchedAgency) {
      // Safe single-agency fallback ONLY when strictly 1 active agency exists in the DB
      const activeAgencies = await Agency.find({ isActive: true }).select('_id').limit(2).lean();
      if (activeAgencies.length === 1) {
        matchedAgency = activeAgencies[0];
      }
    }
    if (!matchedAgency) continue;

    const fromPhoneE164 = ev.fromPhoneE164 || '';
    const last10 = getPhoneLast10Digits(fromPhoneE164);

    let resolvedWeddingId: Types.ObjectId | null = overrideWabaWedding?._id || null;
    let resolvedAgencyId: Types.ObjectId = matchedAgency._id as Types.ObjectId;
    let resolvedHouseholdId: Types.ObjectId | null = null;
    let resolvedMemberId: Types.ObjectId | null = null;
    let needsWeddingTag = false;
    let isUnlinkedNumber = false;

    // Step 1: Swipe-to-reply context.id -> exact outbound wamid match (scoped to agency!)
    if (ev.contextWamid) {
      const originJob = await MessageJob.findOne({
        wamid: ev.contextWamid,
        ...(matchedAgency ? { agencyId: matchedAgency._id } : {}),
      }).lean();
      if (originJob) {
        resolvedAgencyId = originJob.agencyId;
        resolvedWeddingId = originJob.weddingId;
        resolvedHouseholdId = originJob.householdId || null;
        resolvedMemberId = originJob.memberId || null;
      }
    }

    // Step 1b: If wedding override WABA directly pinpointed `resolvedWeddingId`, resolve household inside it
    if (resolvedWeddingId && !resolvedHouseholdId && fromPhoneE164) {
      const pm = last10
        ? {
            $or: [
              { primaryPhoneE164: fromPhoneE164 },
              { primaryPhoneE164: { $regex: `${last10}$` } },
              { 'members.phoneE164': fromPhoneE164 },
              { 'members.phoneE164': { $regex: `${last10}$` } },
            ],
          }
        : { $or: [{ primaryPhoneE164: fromPhoneE164 }, { 'members.phoneE164': fromPhoneE164 }] };
      const overrideHh = await Household.findOne({ weddingId: resolvedWeddingId, ...pm })
        .select('_id')
        .lean();
      if (overrideHh) {
        resolvedHouseholdId = overrideHh._id as Types.ObjectId;
      } else {
        isUnlinkedNumber = true;
      }
    }

    // Step 2: Phone match across non-demo active/live weddings
    if (!resolvedWeddingId && fromPhoneE164) {
      const activeWeddings = await Wedding.find({
        agencyId: resolvedAgencyId,
        isDemo: false,
        status: { $in: ['draft', 'active', 'live', 'post_wedding'] },
      })
        .select('_id')
        .lean();

      const activeWeddingIds = activeWeddings.map((w) => w._id);
      const phoneMatcher = last10
        ? {
            $or: [
              { primaryPhoneE164: fromPhoneE164 },
              { primaryPhoneE164: { $regex: `${last10}$` } },
              { 'members.phoneE164': fromPhoneE164 },
              { 'members.phoneE164': { $regex: `${last10}$` } },
            ],
          }
        : {
            $or: [{ primaryPhoneE164: fromPhoneE164 }, { 'members.phoneE164': fromPhoneE164 }],
          };

      const matchingHouseholds = await Household.find({
        weddingId: { $in: activeWeddingIds },
        ...phoneMatcher,
      }).lean();

      if (matchingHouseholds.length === 1) {
        resolvedWeddingId = matchingHouseholds[0].weddingId;
        resolvedHouseholdId = matchingHouseholds[0]._id as Types.ObjectId;
      } else if (matchingHouseholds.length > 1) {
        // Multi-wedding collision: check most recent SENT/SIMULATED outbound MessageJob scoped to this agency
        // (never queued/cancelled future reminders), AND flag needsWeddingTag for planner triage.
        const latestOutbound = await MessageJob.findOne({
          agencyId: resolvedAgencyId,
          recipientPhoneE164: fromPhoneE164,
          weddingId: { $in: matchingHouseholds.map((m) => m.weddingId) },
          status: { $in: ['sent', 'simulated'] },
        })
          .sort({ sentAt: -1, createdAt: -1 })
          .lean();

        if (latestOutbound) {
          resolvedWeddingId = latestOutbound.weddingId;
          resolvedHouseholdId = latestOutbound.householdId || null;
        } else {
          // Deterministic fallback to most recently updated matching household so reply isn't lost from wedding inboxes
          const sortedMatches = [...matchingHouseholds].sort(
            (a, b) =>
              new Date((b as any).updatedAt || 0).getTime() -
              new Date((a as any).updatedAt || 0).getTime()
          );
          resolvedWeddingId = sortedMatches[0].weddingId;
          resolvedHouseholdId = sortedMatches[0]._id as Types.ObjectId;
        }
        needsWeddingTag = true;
      } else {
        // Check if there was a recent outbound job even if household phone edited; else unlinked number
        isUnlinkedNumber = true;
        if (activeWeddingIds.length === 1) {
          resolvedWeddingId = activeWeddingIds[0];
        }
      }
    }

    const replyType = ev.messageType || 'other';
    const whatsappOpenLink = `https://wa.me/${fromPhoneE164.replace('+', '')}`;

    const replyDoc = await InboundReply.create({
      agencyId: resolvedAgencyId,
      weddingId: resolvedWeddingId,
      householdId: resolvedHouseholdId,
      memberId: resolvedMemberId,
      fromPhoneE164,
      senderProfileName: ev.profileName,
      wamid: ev.wamid,
      contextWamid: ev.contextWamid,
      channelPhoneNumberId: ev.phoneNumberId,
      replyType,
      textBody: ev.textBody,
      ...(replyType === 'audio'
        ? {
            voiceMeta: {
              isVoiceNote: Boolean(ev.isVoiceNote),
              mimeType: ev.audioMimeType,
              noAudioDownloadEnforced: true as const,
            },
          }
        : {}),
      whatsappOpenLink,
      needsWeddingTag,
      isUnlinkedNumber,
      reviewStatus: 'unreviewed',
      receivedAt: ev.timestamp,
    });

    // Update Household summary smart buckets cleanly (agency & wedding scoped)
    if (resolvedHouseholdId && (replyType === 'audio' || replyType === 'text')) {
      await Household.updateOne(
        {
          _id: resolvedHouseholdId,
          agencyId: resolvedAgencyId,
          ...(resolvedWeddingId ? { weddingId: resolvedWeddingId } : {}),
        },
        {
          $addToSet: { replyChannels: replyType },
          $set: {
            latestReplyType: replyType,
            hasUnreviewedReply: true,
            lastInboundAt: ev.timestamp,
          },
        }
      );
    } else if (resolvedHouseholdId && (replyType === 'image' || replyType === 'document')) {
      // Keep replyChannels/latestReplyType strictly 'audio' | 'text', while still
      // marking unread & refreshing lastInboundAt so 24h Meta window stays open in Chats.
      await Household.updateOne(
        {
          _id: resolvedHouseholdId,
          agencyId: resolvedAgencyId,
          ...(resolvedWeddingId ? { weddingId: resolvedWeddingId } : {}),
        },
        {
          $set: {
            hasUnreviewedReply: true,
            lastInboundAt: ev.timestamp,
          },
        }
      );
    }

    // Async/bounded AI OCR strictly for non-audio images & PDFs from linked households
    if (
      resolvedHouseholdId &&
      resolvedWeddingId &&
      (replyType === 'image' || replyType === 'document') &&
      ev.mediaMeta?.mediaId
    ) {
      const ocrPromise = processWhatsAppInboundMediaOcr({
        agencyId: String(resolvedAgencyId),
        weddingId: String(resolvedWeddingId),
        householdId: String(resolvedHouseholdId),
        replyId: String(replyDoc._id),
        fromPhoneE164,
        replyToWamid: ev.wamid,
        mediaId: ev.mediaMeta.mediaId,
        mimeType: ev.mediaMeta.mimeType,
        fileName: ev.mediaMeta.fileName,
        caption: ev.mediaMeta.caption,
        inlineBufferBase64: ev.mediaMeta.inlineBufferBase64,
      }).catch((err: any) => {
        console.warn('[Wedding OCR Async Warning]', String(err?.message || err).slice(0, 200));
        return null;
      });

      // Await inline test buffers so CI/stress tests remain deterministic without polling
      if (ev.mediaMeta.inlineBufferBase64 && process.env.NODE_ENV !== 'production') {
        await ocrPromise;
      } else {
        void ocrPromise;
      }
    }

    if (resolvedWeddingId) {
      await emitWeddingDomainEvent({
        agencyId: String(resolvedAgencyId),
        weddingId: String(resolvedWeddingId),
        eventName: replyType === 'audio' ? 'reply.audio_received' : 'reply.text_received',
        audience: 'planner',
        data: {
          replyId: String(replyDoc._id),
          householdId: resolvedHouseholdId ? String(resolvedHouseholdId) : null,
          replyType,
          fromPhoneE164,
          needsWeddingTag,
          isUnlinkedNumber,
          noAudioDownloadEnforced: true,
        },
        activity: {
          actorRole: 'guest',
          actorName: ev.profileName || fromPhoneE164,
          summary:
            replyType === 'audio'
              ? `Inbound WhatsApp voice note detected from ${ev.profileName || fromPhoneE164} (metadata only, open in WhatsApp)`
              : `Inbound WhatsApp message from ${ev.profileName || fromPhoneE164}`,
          entityType: 'inboundReply',
          entityId: String(replyDoc._id),
          hostVisible: false, // Planner triage inbox stays private until Applied to Official RSVP
        },
      });
    }

    processedCount += 1;
  }

  return { processedCount };
}

export type ReplyTriageBucket =
  | 'audio_replies'
  | 'text_replies'
  | 'changed_follow_up'
  | 'unlinked_numbers'
  | 'no_reply_yet';

/**
 * Live Planner Reply Triage buckets across dynamic Household & InboundReply records.
 */
export async function getPlannerReplyTriage(input: {
  agencyId: string;
  weddingId: string;
  bucket?: ReplyTriageBucket;
}) {
  const Household = getHouseholdModel();
  const InboundReply = getInboundReplyModel();

  const [audioHouseholds, textHouseholds, changedHouseholds, noReplyHouseholds, unlinkedReplies, rawReplies] =
    await Promise.all([
      Household.find({ agencyId: input.agencyId, weddingId: input.weddingId, replyChannels: 'audio' })
        .select('householdName salutation primaryPhoneE164 rsvpStatus rsvpSource replyChannels hasUnreviewedReply lastInboundAt')
        .lean(),
      Household.find({ agencyId: input.agencyId, weddingId: input.weddingId, replyChannels: 'text' })
        .select('householdName salutation primaryPhoneE164 rsvpStatus rsvpSource replyChannels hasUnreviewedReply lastInboundAt')
        .lean(),
      Household.find({
        agencyId: input.agencyId,
        weddingId: input.weddingId,
        rsvpStatus: { $ne: 'pending' },
        hasUnreviewedReply: true,
      })
        .select('householdName salutation primaryPhoneE164 rsvpStatus rsvpSource replyChannels hasUnreviewedReply lastInboundAt')
        .lean(),
      Household.find({
        agencyId: input.agencyId,
        weddingId: input.weddingId,
        rsvpStatus: 'pending',
        hasUnreviewedReply: false,
      })
        .select('householdName salutation primaryPhoneE164 inviteStatus rsvpStatus')
        .lean(),
      InboundReply.find({
        agencyId: input.agencyId,
        $or: [
          { weddingId: input.weddingId, isUnlinkedNumber: true },
          { weddingId: input.weddingId, needsWeddingTag: true },
          { householdId: null, weddingId: null },
        ],
        reviewStatus: 'unreviewed',
      })
        .sort({ receivedAt: -1 })
        .lean(),
      InboundReply.find({
        agencyId: input.agencyId,
        weddingId: input.weddingId,
      })
        .sort({ receivedAt: -1 })
        .limit(100)
        .lean(),
    ]);

  const replyByHousehold = new Map<string, any>();
  for (const r of rawReplies) {
    const hhKey = r.householdId ? String(r.householdId) : '';
    if (hhKey && !replyByHousehold.has(hhKey)) {
      replyByHousehold.set(hhKey, r);
    }
  }

  const enrichHouseholdReply = (hh: any, fallbackType: 'audio' | 'text') => {
    const r = replyByHousehold.get(String(hh._id));
    const phone = r?.fromPhoneE164 || hh.primaryPhoneE164 || '';
    const replyType = r?.replyType || fallbackType;
    return {
      ...hh,
      householdId: String(hh._id),
      replyId: r ? String(r._id) : undefined,
      fromPhoneE164: phone,
      senderProfileName: r?.senderProfileName || `${hh.salutation ? `${hh.salutation} ` : ''}${hh.householdName}`,
      replyType,
      textBody: r?.textBody,
      voiceMeta: r?.voiceMeta || (replyType === 'audio' ? { isVoiceNote: true, mimeType: 'audio/ogg; codecs=opus', noAudioDownloadEnforced: true } : undefined),
      whatsappOpenLink: r?.whatsappOpenLink || (phone ? `https://wa.me/${String(phone).replace(/[^\d]/g, '')}` : undefined),
      reviewStatus: r?.reviewStatus || (hh.hasUnreviewedReply ? 'unreviewed' : 'reviewed'),
    };
  };

  const enrichedAudio = audioHouseholds.map((hh) => enrichHouseholdReply(hh, 'audio'));
  const enrichedText = textHouseholds.map((hh) => enrichHouseholdReply(hh, 'text'));
  const enrichedChanged = changedHouseholds.map((hh) =>
    enrichHouseholdReply(hh, hh.replyChannels?.includes('audio') ? 'audio' : 'text')
  );

  const unreviewedAudio = enrichedAudio.filter((r) => r.reviewStatus === 'unreviewed');
  const unreviewedText = enrichedText.filter((r) => r.reviewStatus === 'unreviewed');
  const unreviewedHouseholdIds = new Set<string>();
  for (const r of [...unreviewedAudio, ...unreviewedText, ...enrichedChanged]) {
    if (r.householdId) unreviewedHouseholdIds.add(String(r.householdId));
  }

  const counts = {
    audio_replies: enrichedAudio.length,
    text_replies: enrichedText.length,
    changed_follow_up: enrichedChanged.length,
    unlinked_numbers: unlinkedReplies.length,
    no_reply_yet: noReplyHouseholds.length,
    unreviewed_audio: unreviewedAudio.length,
    unreviewed_text: unreviewedText.length,
    unreviewed_total: unreviewedHouseholdIds.size + unlinkedReplies.length,
  };

  return {
    counts,
    audioReplies: enrichedAudio,
    textReplies: enrichedText,
    changedFollowUp: enrichedChanged,
    unlinkedNumbers: unlinkedReplies,
    noReplyYet: noReplyHouseholds,
    recentReplies: rawReplies,
  };
}

/**
 * 1-Click "Apply to Official RSVP" from Planner Reply Triage.
 */
export async function applyInboundReplyToOfficialRsvp(input: {
  agencyId: string;
  weddingId: string;
  replyId: string;
  householdId: string;
  mode: 'attending' | 'declined';
  plannerUserId: string;
  memberUpdates?: any[];
  notes?: string;
}) {
  const InboundReply = getInboundReplyModel();
  const Household = getHouseholdModel();

  const reply = await InboundReply.findOne({ _id: input.replyId, agencyId: input.agencyId });
  const inferredReplyType = reply?.replyType || 'text';
  const source = inferredReplyType === 'audio' ? 'whatsapp_audio' : 'whatsapp_text';
  const updatedHousehold = await submitGuestRsvp({
    agencyId: input.agencyId,
    weddingId: input.weddingId,
    householdId: input.householdId,
    mode: input.mode,
    source,
    memberUpdates: input.memberUpdates,
  });

  await Household.updateOne(
    { _id: input.householdId, agencyId: input.agencyId, weddingId: input.weddingId },
    {
      $set: {
        hasUnreviewedReply: false,
      },
      $addToSet: {
        ...(inferredReplyType === 'audio' || inferredReplyType === 'text'
          ? { replyChannels: inferredReplyType }
          : {}),
      },
    }
  );

  if (reply) {
    reply.weddingId = new Types.ObjectId(input.weddingId);
    reply.householdId = new Types.ObjectId(input.householdId);
    reply.isUnlinkedNumber = false;
    reply.needsWeddingTag = false;
    reply.reviewStatus = 'applied';
    reply.appliedRsvpSnapshot = {
      rsvpStatus: updatedHousehold.rsvpStatus,
      notes: input.notes,
      appliedByUserId: new Types.ObjectId(input.plannerUserId),
      appliedAt: new Date(),
    };
    await reply.save();
  }

  return { reply, household: updatedHousehold };
}
