import crypto from 'node:crypto';
import mongoose from 'mongoose';
import { Request, Response } from 'express';
import ScheduledMessage, { IScheduledMessage } from './ScheduledMessage';
import MetaTemplate from '../templates/MetaTemplate';
import { sendWhatsAppSmartMessage } from '../messaging/smartInterceptor';
import {
  buildSalonWorkflowContext,
  resolveSalonLocationInfo,
} from '../salon/salonMessagingWorkflows';
import { sanitizeMetaTemplateParam, sanitizeMetaTemplateParams } from '../templates/salonTemplateLibrary';
import Customer from '../messaging/Customer';
import Message from '../messaging/Message';
import Tenant, { isCoexConnectionMode } from '../tenant/Tenant';
import { getSubscriptionLapseReason, isWorkspaceBillingActive } from '../billing/subscriptionGuard';
import { executeCoexHistorySyncJob, sweepCoexChannelHealthAndActivity } from '../messaging/coexOnboardingHelper';
import User from '../auth/User';
import { createSystemTimelineEvent } from '../messaging/leadRoutingService';
import BroadcastCampaign from '../campaign/BroadcastCampaign';
import { broadcastRealtimeEvent } from '../events/pusherService';
import { emitTenantEvent } from '../events/realtimeEventHub';
import { acquireLock, redisLeakyBucketAcquire, releaseLock } from '../resilience/redisClient';
import { isRetryableMetaError } from '../resilience/circuitBreaker';
import {
  enrollContactsInWorkflow,
  resumeDelayedWorkflowStep,
  sweepInactiveCustomerWorkflows,
  triggerWorkflowsForEvent
} from '../automation/workflowEngine';
import Workflow from '../automation/Workflow';
import { resolveAudience } from '../campaign/broadcastService';
import DentalAppointment from '../../models/dental/DentalAppointment';
import DentalInvoice from '../../models/dental/DentalInvoice';
import DentalInventoryItem from '../../models/dental/DentalInventoryItem';
import DentalInsuranceClaim from '../../models/dental/DentalInsuranceClaim';
import SalonAppointment from '../../models/salon/SalonAppointment';
import SalonClient from '../../models/salon/SalonClient';
import SalonProduct from '../../models/salon/SalonProduct';
import SalonInventoryBatch from '../../models/salon/SalonInventoryBatch';
import SalonWaitlist from '../../models/salon/SalonWaitlist';
import SalonInvoice from '../../models/salon/SalonInvoice';
import SalonSettings from '../../models/salon/SalonSettings';
import { getIstComponents } from '../analytics/timeScopeBuckets';
import { syncSalonClientToCustomer } from '../salon/salonCustomerSyncService';
import { systemLogService, SystemEventLog } from '../logging';

const DEFAULT_DEV_CRON_SECRET = 'kernel_cron_secret_123';
const DEFAULT_CAMPAIGN_TIMEZONE = 'Asia/Kolkata';
const QUIET_HOURS_START = 21; // 9:00 PM inclusive
const QUIET_HOURS_END = 8;    // 8:00 AM exclusive (quiet window: 21:00 - 08:00)

function getCronSecret(): string | null {
  const configured = (process.env.CRON_SECRET || '').trim();
  if (configured) return configured;
  if (process.env.NODE_ENV === 'production') return null;
  return DEFAULT_DEV_CRON_SECRET;
}

function getZonedDateTimeParts(
  date: Date,
  timeZone?: string
): { year: number; month: number; day: number; hour: number; minute: number; second: number; timeZone: string } {
  const safeTz = String(timeZone || '').trim() || DEFAULT_CAMPAIGN_TIMEZONE;
  try {
    const fmt = new Intl.DateTimeFormat('en-US', {
      timeZone: safeTz,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    });
    const map = Object.fromEntries(fmt.formatToParts(date).map((p) => [p.type, p.value]));
    return {
      year: Number(map.year),
      month: Number(map.month),
      day: Number(map.day),
      hour: Number(map.hour) % 24,
      minute: Number(map.minute),
      second: Number(map.second),
      timeZone: safeTz,
    };
  } catch {
    if (safeTz !== DEFAULT_CAMPAIGN_TIMEZONE) {
      return getZonedDateTimeParts(date, DEFAULT_CAMPAIGN_TIMEZONE);
    }
    const istOffsetMs = 5.5 * 60 * 60 * 1000;
    const istDate = new Date(date.getTime() + istOffsetMs);
    return {
      year: istDate.getUTCFullYear(),
      month: istDate.getUTCMonth() + 1,
      day: istDate.getUTCDate(),
      hour: istDate.getUTCHours(),
      minute: istDate.getUTCMinutes(),
      second: istDate.getUTCSeconds(),
      timeZone: DEFAULT_CAMPAIGN_TIMEZONE,
    };
  }
}

function isWithinQuietHours(date: Date, timeZone?: string): { inQuietHours: boolean; hour: number; timeZone: string } {
  const parts = getZonedDateTimeParts(date, timeZone);
  return {
    inQuietHours: parts.hour < QUIET_HOURS_END || parts.hour >= QUIET_HOURS_START,
    hour: parts.hour,
    timeZone: parts.timeZone,
  };
}

function getNextQuietHoursEnd(fromDate: Date, timeZone?: string): Date {
  const parts = getZonedDateTimeParts(fromDate, timeZone);
  // Hours 0..7 -> today 08:00 local; hours 21..23 -> tomorrow 08:00 local
  const targetDay = parts.hour >= QUIET_HOURS_START ? parts.day + 1 : parts.day;
  const targetLocalAsUtcMs = Date.UTC(parts.year, parts.month - 1, targetDay, QUIET_HOURS_END, 0, 0, 0);

  let candidateMs = targetLocalAsUtcMs;
  for (let pass = 0; pass < 2; pass++) {
    const check = getZonedDateTimeParts(new Date(candidateMs), parts.timeZone);
    const checkAsUtcMs = Date.UTC(
      check.year,
      check.month - 1,
      check.day,
      check.hour,
      check.minute,
      check.second,
      0
    );
    const offsetMs = checkAsUtcMs - candidateMs;
    candidateMs = targetLocalAsUtcMs - offsetMs;
  }

  if (!Number.isFinite(candidateMs) || candidateMs <= fromDate.getTime()) {
    return new Date(fromDate.getTime() + 60 * 60 * 1000);
  }
  return new Date(candidateMs);
}

function parseHHMMMinutes(hhmm?: string, fallbackHour = 21): number {
  const m = String(hhmm || '').trim().match(/^(\d{1,2}):(\d{2})$/);
  if (!m) return fallbackHour * 60;
  const h = Math.max(0, Math.min(23, Number(m[1])));
  const min = Math.max(0, Math.min(59, Number(m[2])));
  return h * 60 + min;
}

function isWithinPolicyQuietHours(
  date: Date,
  qh?: { enabled?: boolean; start?: string; end?: string; timezone?: string } | null
): { inQuietHours: boolean; timeZone: string; endMinutes: number } {
  if (!qh?.enabled) {
    return { inQuietHours: false, timeZone: qh?.timezone || DEFAULT_CAMPAIGN_TIMEZONE, endMinutes: 9 * 60 };
  }
  const parts = getZonedDateTimeParts(date, qh.timezone || DEFAULT_CAMPAIGN_TIMEZONE);
  const currentMin = parts.hour * 60 + parts.minute;
  const startMin = parseHHMMMinutes(qh.start, 21);
  const endMin = parseHHMMMinutes(qh.end, 9);
  const inQuiet =
    startMin === endMin
      ? false
      : startMin > endMin
      ? currentMin >= startMin || currentMin < endMin
      : currentMin >= startMin && currentMin < endMin;
  return { inQuietHours: inQuiet, timeZone: parts.timeZone, endMinutes: endMin };
}

function getNextPolicyQuietHoursEnd(fromDate: Date, endMinutes: number, timeZone?: string): Date {
  const parts = getZonedDateTimeParts(fromDate, timeZone);
  const currentMin = parts.hour * 60 + parts.minute;
  const targetDay = currentMin >= endMinutes ? parts.day + 1 : parts.day;
  const targetH = Math.floor(endMinutes / 60);
  const targetM = endMinutes % 60;
  const targetLocalAsUtcMs = Date.UTC(parts.year, parts.month - 1, targetDay, targetH, targetM, 0, 0);
  let candidateMs = targetLocalAsUtcMs;
  for (let pass = 0; pass < 2; pass++) {
    const check = getZonedDateTimeParts(new Date(candidateMs), parts.timeZone);
    const checkAsUtcMs = Date.UTC(check.year, check.month - 1, check.day, check.hour, check.minute, check.second, 0);
    candidateMs = targetLocalAsUtcMs - (checkAsUtcMs - candidateMs);
  }
  return !Number.isFinite(candidateMs) || candidateMs <= fromDate.getTime()
    ? new Date(fromDate.getTime() + 60 * 60 * 1000)
    : new Date(candidateMs);
}

async function acquireChannelDispatchSlot(
  lockedJob: IScheduledMessage,
  campaignRatePerSecond?: number,
  applyBaselineDelay = false
): Promise<void> {
  const isPriority = (lockedJob.priority ?? 5) <= 2;
  const tenantPrefix = lockedJob.tenantId ? lockedJob.tenantId.toString() : 'global';
  const channelKey = lockedJob.channelPhoneNumberId
    ? `${tenantPrefix}:${lockedJob.channelPhoneNumberId}`
    : `${tenantPrefix}:default_channel`;
  let channelMpsLimit = isPriority ? 80 : 68;
  let isCoexChannel = false;

  if (lockedJob.channelPhoneNumberId) {
    const chTenant = await Tenant.findById(lockedJob.tenantId).select('channels').lean();
    const matchedCh = (chTenant as any)?.channels?.find(
      (c: any) =>
        c.phoneNumberId === lockedJob.channelPhoneNumberId ||
        c.channelId === lockedJob.channelPhoneNumberId
    );
    if (isCoexConnectionMode(matchedCh?.connectionMode)) {
      isCoexChannel = true;
      const coexCap =
        Number(matchedCh.throughputMps) > 0 ? Math.min(15, Number(matchedCh.throughputMps)) : 15;
      channelMpsLimit = isPriority ? coexCap : Math.max(1, Math.min(channelMpsLimit, coexCap));
    } else if (Number(matchedCh?.throughputMps) > 0) {
      const cap = Number(matchedCh.throughputMps);
      channelMpsLimit = isPriority ? cap : Math.max(5, Math.min(68, cap));
    }
  }

  if (
    typeof campaignRatePerSecond === 'number' &&
    Number.isFinite(campaignRatePerSecond) &&
    campaignRatePerSecond > 0
  ) {
    const requestedRate = Math.max(1, Math.min(200, Math.floor(campaignRatePerSecond)));
    const effectiveMax = isCoexChannel ? 15 : channelMpsLimit;
    channelMpsLimit = Math.max(1, Math.min(effectiveMax, requestedRate));
  }

  const pacerResult = await redisLeakyBucketAcquire(channelKey, channelMpsLimit, channelMpsLimit);
  if (pacerResult && pacerResult.delayMs > 0) {
    await new Promise((resolve) => setTimeout(resolve, Math.min(pacerResult.delayMs, 1000)));
  } else if (applyBaselineDelay) {
    // Safe 15ms baseline delay between consecutive dispatches
    await new Promise((resolve) => setTimeout(resolve, 15));
  }
}

export interface ExecutedJobResult {
  outcome: 'sent' | 'deferred' | 'cancelled' | 'failed';
  isCircuitBreaker?: boolean;
  error?: string;
}

/**
 * Shared single-job executor used identically by BOTH handleCronDispatch (Mongo poller)
 * and processSingleScheduledMessageById (BullMQ workers).
 * Enforces campaign pause/cancel/quiet-hours, handles reminders, workflow delays, and
 * debounced AI auto-replies, clears lockedAt, and optionally rethrows transient Meta
 * errors so BullMQ exponential backoff retries engage cleanly.
 */
export async function executeClaimedScheduledJob(
  lockedJob: IScheduledMessage,
  opts: { rethrowTransient?: boolean; now?: Date } = {}
): Promise<ExecutedJobResult> {
  const now = opts.now || new Date();

  // ── 1. IN-CHAT @REMIND ALARM DISPATCH (No external Meta call) ──
  if (lockedJob.jobType === 'reminder') {
    try {
      const reminderBody =
        lockedJob.payload?.reminderText ||
        lockedJob.payload?.customText ||
        'Follow up on conversation';
      const cust = await Customer.findOne({ _id: lockedJob.customerId, tenantId: lockedJob.tenantId }).select('name phone').lean();
      const reminderMsg = await Message.create({
        tenantId: lockedJob.tenantId,
        customerId: lockedJob.customerId,
        senderType: 'system',
        senderName: 'Reminder Alarm',
        direction: 'outbound',
        isInternalNote: true,
        messageType: 'text',
        status: 'sent',
        content: `⏰ Reminder Alarm: ${reminderBody}`,
      });
      const broadcastJobs: Array<Promise<any>> = [
        broadcastRealtimeEvent(lockedJob.tenantId.toString(), 'message:new', {
          customer: {
            id: lockedJob.customerId,
            name: (cust as any)?.name || lockedJob.recipientPhone,
            phone: (cust as any)?.phone || lockedJob.recipientPhone,
          },
          message: reminderMsg,
        }),
        broadcastRealtimeEvent(lockedJob.tenantId.toString(), 'notification:reminder', {
          customerId: lockedJob.customerId ? lockedJob.customerId.toString() : '',
          customerName: (cust as any)?.name || lockedJob.recipientPhone,
          phone: (cust as any)?.phone || lockedJob.recipientPhone,
          reminderText: reminderBody,
          targetUserId: lockedJob.payload?.createdByUserId || null,
          triggeredAt: new Date().toISOString(),
        }),
      ];

      const mentionedIds: string[] = Array.isArray(lockedJob.payload?.mentionedUserIds)
        ? lockedJob.payload!.mentionedUserIds.map(String).filter(Boolean)
        : [];
      for (const targetUserId of mentionedIds) {
        broadcastJobs.push(
          broadcastRealtimeEvent(lockedJob.tenantId.toString(), 'notification:mention', {
            targetUserId,
            mentionedBy: 'Reminder Alarm',
            customerId: lockedJob.customerId ? lockedJob.customerId.toString() : '',
            customerName: (cust as any)?.name || lockedJob.recipientPhone,
            phone: (cust as any)?.phone || lockedJob.recipientPhone,
            excerpt: `⏰ Reminder: ${reminderBody}`.slice(0, 160),
            messageId: reminderMsg._id.toString(),
            isReminder: true,
          })
        );
      }

      await Promise.all(broadcastJobs);
      lockedJob.status = 'sent';
      lockedJob.lockedAt = undefined;
      lockedJob.executedAt = new Date();
      await lockedJob.save();
      return { outcome: 'sent' };
    } catch (remErr: any) {
      lockedJob.status = 'failed';
      lockedJob.lockedAt = undefined;
      lockedJob.lastError = remErr.message;
      await lockedJob.save();
      return { outcome: 'failed', error: remErr.message };
    }
  }

  // ── 2. DURABLE DEBOUNCED AI AUTO-REPLY & COEX HISTORY SYNC JOBS ──
  if (lockedJob.jobType === 'coex_history_sync') {
    return executeCoexHistorySyncJob(lockedJob);
  }

  // Subscription lapse protection: gracefully defer outbound/AI/workflow jobs instead of failing permanently
  const subTenant = await Tenant.findById(lockedJob.tenantId)
    .select(
      'name slug active billingStatus subscriptionStatus settings.salonPolicy channels.channelId channels.phoneNumberId channels.status channels.isDefault'
    )
    .lean();
  if (subTenant) {
    const jobChannels = Array.isArray((subTenant as any).channels) ? (subTenant as any).channels : [];
    const targetJobChannel =
      jobChannels.find(
        (c: any) =>
          (lockedJob.channelPhoneNumberId && c.phoneNumberId === lockedJob.channelPhoneNumberId) ||
          (lockedJob.payload?.channelId && c.channelId === lockedJob.payload.channelId)
      ) || jobChannels.find((c: any) => c.isDefault);
    if (
      targetJobChannel &&
      (targetJobChannel.status === 'offboarded_reconnecting' ||
        targetJobChannel.status === 'OFFBOARDED_RECONNECTING')
    ) {
      lockedJob.status = 'paused';
      lockedJob.pausedReason = 'ACCOUNT_OFFBOARDED';
      lockedJob.pausedAt = new Date();
      lockedJob.lockedAt = undefined;
      await lockedJob.save();
      return { outcome: 'deferred', error: 'CHANNEL_OFFBOARDED' };
    }
  }
  if (subTenant && !isWorkspaceBillingActive(subTenant as any)) {
    lockedJob.status = 'pending';
    lockedJob.lockedAt = undefined;
    lockedJob.scheduledAt = new Date(Date.now() + 60 * 60 * 1000);
    lockedJob.lastError = getSubscriptionLapseReason(subTenant as any);
    await lockedJob.save();
    return { outcome: 'deferred', error: lockedJob.lastError };
  }

  // Salon governance quiet hours: defer scheduled outbound messages when policy quiet hours are active
  const policyQuiet = (subTenant as any)?.settings?.salonPolicy?.whatsappQuietHours;
  if (policyQuiet?.enabled) {
    const qCheck = isWithinPolicyQuietHours(now, policyQuiet);
    if (qCheck.inQuietHours) {
      const nextEnd = getNextPolicyQuietHoursEnd(now, qCheck.endMinutes, qCheck.timeZone);
      lockedJob.status = 'pending';
      lockedJob.lockedAt = undefined;
      lockedJob.scheduledAt = nextEnd;
      await lockedJob.save();
      return { outcome: 'deferred', error: 'DEFERRED_QUIET_HOURS' };
    }
  }

  if (lockedJob.jobType === 'ai_auto_reply') {
    try {
      const { executePersistedAiAutoReply } = await import('../ai/aiReplyEngine');
      await executePersistedAiAutoReply(lockedJob);
      lockedJob.status = 'sent';
      lockedJob.deliveryStatus = 'sent';
      lockedJob.lockedAt = undefined;
      lockedJob.executedAt = new Date();
      await lockedJob.save();
      return { outcome: 'sent' };
    } catch (aiErr: any) {
      lockedJob.attempts += 1;
      lockedJob.lockedAt = undefined;
      lockedJob.lastError = aiErr?.message || 'AI auto-reply execution failed';
      if (lockedJob.attempts >= lockedJob.maxAttempts) {
        lockedJob.status = 'failed';
      } else {
        lockedJob.status = 'pending';
        lockedJob.scheduledAt = new Date(Date.now() + 60 * 1000);
      }
      await lockedJob.save();
      return { outcome: 'failed', error: lockedJob.lastError };
    }
  }

  let didAcquireBroadcastSlot = false;
  // ── 3. BROADCAST CAMPAIGN GUARD: Pause, Cancel, Quiet Hours (21:00–08:00 Campaign TZ) & Pacing ──
  if (lockedJob.jobType === 'broadcast' && lockedJob.campaignId) {
    const parentCampaign = await BroadcastCampaign.findOne({
      _id: lockedJob.campaignId,
      tenantId: lockedJob.tenantId,
    })
      .select('status pacing timezone startedAt name')
      .lean();

    if (!parentCampaign || parentCampaign.status === 'cancelled' || parentCampaign.status === 'rejected') {
      lockedJob.status = 'cancelled';
      lockedJob.lockedAt = undefined;
      lockedJob.executedAt = new Date();
      await lockedJob.save();
      return { outcome: 'cancelled' };
    }

    if (parentCampaign.status === 'paused') {
      lockedJob.status = 'pending';
      lockedJob.lockedAt = undefined;
      lockedJob.scheduledAt = new Date(Date.now() + 60 * 1000);
      await lockedJob.save();
      return { outcome: 'deferred' };
    }

    if (parentCampaign.pacing?.quietHoursEnabled) {
      const campaignTz = parentCampaign.timezone || DEFAULT_CAMPAIGN_TIMEZONE;
      const quietCheck = isWithinQuietHours(now, campaignTz);
      if (quietCheck.inQuietHours) {
        const nextMorning = getNextQuietHoursEnd(now, quietCheck.timeZone);
        lockedJob.status = 'pending';
        lockedJob.lockedAt = undefined;
        lockedJob.scheduledAt = nextMorning;
        await lockedJob.save();
        console.log(
          `[Queue Quiet Hours] Deferred broadcast job ${lockedJob._id} (campaign "${parentCampaign.name}") to next 08:00 ${quietCheck.timeZone} (${nextMorning.toISOString()}).`
        );
        return { outcome: 'deferred' };
      }
    }

    if (parentCampaign.status === 'scheduled') {
      await BroadcastCampaign.updateOne(
        { _id: parentCampaign._id, tenantId: lockedJob.tenantId, status: 'scheduled' },
        { $set: { status: 'running', startedAt: parentCampaign.startedAt || new Date() } }
      );
    }

    const campaignRatePerSecond =
      typeof parentCampaign.pacing?.ratePerSecond === 'number'
        ? parentCampaign.pacing.ratePerSecond
        : undefined;
    await acquireChannelDispatchSlot(lockedJob, campaignRatePerSecond, false);
    didAcquireBroadcastSlot = true;
  }

  // ── 4. DISPATCH EXECUTION (Single leaky-bucket debit cleanly paced) ──
  try {
    let dispatchWamid: string | undefined;
    if (lockedJob.payload?.workflowRunId && lockedJob.payload?.nextNodeId) {
      await resumeDelayedWorkflowStep(
        lockedJob.payload.workflowRunId,
        lockedJob.payload.nextNodeId
      );
    } else if (lockedJob.payload?.channelMode === 'ai_voice_broadcast') {
      dispatchWamid = `voice.sim_${Date.now()}_${Math.floor(Math.random() * 1000)}`;
      await Message.create({
        tenantId: lockedJob.tenantId,
        customerId: lockedJob.customerId,
        senderType: 'ai',
        senderName: 'AI Voice Broadcast',
        direction: 'outbound',
        messageType: 'text',
        status: 'sent',
        content: `[AI Voice Broadcast] ${lockedJob.payload?.voiceScript || lockedJob.payload?.templateName || 'Voice message dispatched'}`,
        whatsappMessageId: dispatchWamid,
      });
    } else {
      if (!lockedJob.customerId) {
        throw new Error(`Scheduled job ${lockedJob._id} (${lockedJob.jobType}) missing required customerId.`);
      }
      const sendRes = await sendWhatsAppSmartMessage({
        tenantId: lockedJob.tenantId.toString(),
        customerId: lockedJob.customerId.toString(),
        channelId: lockedJob.channelPhoneNumberId,
        templateName: lockedJob.payload.templateName,
        templateLanguage: lockedJob.payload.templateLanguage || 'en',
        templateParams: lockedJob.payload.components,
        headerParams: Array.isArray((lockedJob.payload as any).headerParams)
          ? (lockedJob.payload as any).headerParams
          : undefined,
        buttonParams: Array.isArray((lockedJob.payload as any).buttonParams)
          ? (lockedJob.payload as any).buttonParams
          : undefined,
        forceTemplate: Boolean((lockedJob.payload as any).forceTemplate || lockedJob.payload.templateName),
        customText: lockedJob.payload.customText,
        mediaUrl: lockedJob.payload.mediaUrl,
        interactive: lockedJob.payload.interactive,
        menuContext: lockedJob.payload.menuContext,
        skipLeakyBucketPacer: didAcquireBroadcastSlot,
      });
      dispatchWamid = sendRes?.wamid;
    }

    lockedJob.status = 'sent';
    lockedJob.deliveryStatus = 'sent';
    lockedJob.lockedAt = undefined;
    if (dispatchWamid) lockedJob.whatsappMessageId = dispatchWamid;
    lockedJob.executedAt = new Date();
    await lockedJob.save();

    if (lockedJob.campaignId) {
      await updateCampaignProgress(lockedJob.campaignId.toString(), 'sent', lockedJob.tenantId?.toString());
      if (lockedJob.payload?.abVariant === 'A' || lockedJob.payload?.abVariant === 'B') {
        const statField = lockedJob.payload.abVariant === 'A' ? 'abTest.stats.aSent' : 'abTest.stats.bSent';
        await BroadcastCampaign.updateOne(
          { _id: lockedJob.campaignId, tenantId: lockedJob.tenantId },
          { $inc: { [statField]: 1 } }
        ).catch(() => {});
      }
    }

    return { outcome: 'sent' };
  } catch (sendErr: any) {
    const errMsg = sendErr?.message || 'Scheduled message execution failed';
    console.error(`[Queue Error] Job ${lockedJob._id} failed:`, errMsg);

    lockedJob.attempts += 1;
    lockedJob.lockedAt = undefined;
    lockedJob.lastError = errMsg;

    const isCircuitBreaker =
      errMsg.includes('Circuit breaker') ||
      errMsg.includes('halted on channel') ||
      errMsg.includes('half-open circuit breaker probe');

    if (lockedJob.attempts >= lockedJob.maxAttempts) {
      lockedJob.status = 'failed';
      lockedJob.executedAt = new Date();
      await lockedJob.save();
      if (lockedJob.campaignId) {
        await updateCampaignProgress(lockedJob.campaignId.toString(), 'failed');
      }
      return { outcome: 'failed', isCircuitBreaker, error: errMsg };
    }

    lockedJob.status = 'pending';
    lockedJob.scheduledAt = new Date(Date.now() + (isCircuitBreaker ? 5 * 60 * 1000 : 2 * 60 * 1000));
    await lockedJob.save();

    if (opts.rethrowTransient && isRetryableMetaError(sendErr)) {
      throw sendErr;
    }

    return { outcome: 'failed', isCircuitBreaker, error: errMsg };
  }
}

/**
 * Bounded per-tenant fair-share pull (zero $push: '$$ROOT' 16MB BSON risk).
 * Selects up to 15 due jobs per active tenant, sorts globally by priority & scheduledAt,
 * and caps to BATCH_SIZE.
 */
async function fetchFairShareDueJobs(now: Date, batchSize: number): Promise<IScheduledMessage[]> {
  const tenantBuckets = await ScheduledMessage.aggregate([
    { $match: { status: 'pending', scheduledAt: { $lte: now } } },
    { $group: { _id: '$tenantId' } },
    { $limit: 50 },
  ]).option({ controlPlaneBypass: true } as any);

  if (tenantBuckets.length === 0) return [];

  const perTenantLists = await Promise.all(
    tenantBuckets.map((b: any) =>
      ScheduledMessage.find({
        tenantId: b._id,
        status: 'pending',
        scheduledAt: { $lte: now },
      })
        .sort({ priority: 1, scheduledAt: 1 })
        .limit(15)
    )
  );

  const merged = perTenantLists.flat();
  merged.sort((a, b) => {
    const pDiff = (a.priority ?? 5) - (b.priority ?? 5);
    if (pDiff !== 0) return pDiff;
    return new Date(a.scheduledAt).getTime() - new Date(b.scheduledAt).getTime();
  });

  return merged.slice(0, batchSize);
}

/**
 * Atomic Serverless Dispatcher & Maintenance Engine
 * Triggered every 1 minute by cron-job.org or Cloudflare Worker.
 * Method: POST /api/cron/dispatch
 * Header: Authorization: Bearer <CRON_SECRET>
 */
export async function handleCronDispatch(req: Request, res: Response) {
  // 1. Verify Authorization Header (fail closed in production if CRON_SECRET is unset)
  const cronSecret = getCronSecret();
  if (!cronSecret) {
    return res.status(503).json({ error: 'CRON_SECRET is not configured.' });
  }
  const authHeader = String(req.headers.authorization || '');
  const expectedHeader = `Bearer ${cronSecret}`;
  const providedBuf = Buffer.from(authHeader, 'utf8');
  const expectedBuf = Buffer.from(expectedHeader, 'utf8');
  if (providedBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(providedBuf, expectedBuf)) {
    console.warn('[Cron Security Alert] Unauthorized trigger attempt on /api/cron/dispatch');
    return res.status(401).json({ error: 'Unauthorized cron dispatch request' });
  }

  const cronLockToken = await acquireLock('cron:dispatch', 55);
  if (!cronLockToken) {
    return res.status(200).json({
      status: 'skipped_locked',
      timestamp: new Date().toISOString(),
      message: 'Another cron dispatch cycle is currently active.',
    });
  }

  const now = new Date();
  const BATCH_SIZE = 50;
  const processedJobs: string[] = [];
  const errors: any[] = [];

  try {
    // ── STEP A: DEADLOCK AUTO-RECOVERY (Release Stale or Null-Locked Processing Rows > 5 mins) ──
    const fiveMinutesAgo = new Date(now.getTime() - 5 * 60 * 1000);
    const recoveredLocks = await ScheduledMessage.updateMany(
      {
        status: 'processing',
        $or: [
          { lockedAt: { $lt: fiveMinutesAgo } },
          { lockedAt: null },
          { lockedAt: { $exists: false } },
        ],
      },
      { $set: { status: 'pending' }, $unset: { lockedAt: 1 } },
      { controlPlaneBypass: true } as any
    );
    if (recoveredLocks.modifiedCount > 0) {
      console.log(`[Queue Recovery] Unlocked ${recoveredLocks.modifiedCount} stale crashed jobs.`);
    }

    // ── STEP A2: DURABLE WEBHOOK INBOX & DEAD-LETTER REPLAY SWEEP ─────────────
    try {
      const { processDueWebhookInbox, replayDueWebhookDeadLetters } = await import('../webhook/webhookDurabilityService');
      const { processWebhookPayload } = await import('../webhook/webhookRouter');
      const { processCashfreeWebhook } = await import('../../connectors/payments/cashfreeConnector');
      await processDueWebhookInbox(
        {
          meta_whatsapp: async (doc) => {
            await processWebhookPayload(doc.rawPayload);
          },
          cashfree: async (doc) => {
            await processCashfreeWebhook(doc.rawPayload, {
              verifiedTenantId: doc.tenantId ? doc.tenantId.toString() : undefined,
              idempotencyKey: doc.idempotencyKey,
            });
          },
        },
        20
      );
      await replayDueWebhookDeadLetters(async (record) => {
        if (!record.source || record.source === 'meta_whatsapp') {
          await processWebhookPayload(record.rawPayload);
        } else if (record.source === 'cashfree') {
          await processCashfreeWebhook(record.rawPayload, {
            verifiedTenantId: record.tenantId ? record.tenantId.toString() : undefined,
          });
        }
      }, 10);
    } catch (whSweepErr: any) {
      console.warn('[Cron Dispatch] Webhook inbox/DLQ replay warning:', whSweepErr?.message || whSweepErr);
    }

    // ── STEP B: DISPATCH DUE QUEUE JOBS (Bounded Per-Tenant Fair-Share + Multi-Priority) ──
    const dueJobs = await fetchFairShareDueJobs(now, BATCH_SIZE);

    if (dueJobs.length > 0) {
      console.log(`[Queue Dispatcher] Found ${dueJobs.length} due jobs. Processing batch...`);
      const trippedChannels = new Set<string>();

      for (let i = 0; i < dueJobs.length; i++) {
        const job = dueJobs[i];
        const chKey = `${job.tenantId.toString()}:${job.channelPhoneNumberId || 'default'}`;
        if (trippedChannels.has(chKey)) {
          continue;
        }

        // Atomic lock to guarantee zero duplicate sends under ticker retries
        const lockedJob = await ScheduledMessage.findOneAndUpdate(
          { _id: job._id, tenantId: job.tenantId, status: 'pending' },
          { $set: { status: 'processing', lockedAt: new Date() } },
          { new: true }
        );

        if (!lockedJob) continue;

        if (i > 0) {
          await new Promise(resolve => setTimeout(resolve, 15));
        }

        const result = await executeClaimedScheduledJob(lockedJob, { rethrowTransient: false, now });
        if (result.outcome === 'sent') {
          processedJobs.push(lockedJob._id.toString());
        } else if (result.outcome === 'failed') {
          errors.push({ jobId: lockedJob._id, error: result.error });
          if (result.isCircuitBreaker) {
            // Skip remaining jobs for THIS tripped channel only; keep dispatching other tenants/channels
            trippedChannels.add(chKey);
            continue;
          }
        }
      }
    }

    // ── STEP C: SLA BREACH SCANNER (Tenant-configurable thresholds & escalations) ──
    const slaSummary = await runSlaBreachScan(undefined, now);

    // ── STEP D: 24-HOUR META SERVICE WINDOW AUTO-EXPIRY (WhatsApp only) ──────
    const twentyFourHoursAgo = new Date(now.getTime() - 24 * 60 * 60 * 1000);
    await Customer.updateMany(
      {
        chatStatus: 'open',
        lastMessageReceivedAt: { $lt: twentyFourHoursAgo },
        $or: [
          { sourceChannel: 'whatsapp' },
          { sourceChannel: { $exists: false } },
          { sourceChannel: null },
        ],
      },
      { $set: { chatStatus: 'expired' } },
      { controlPlaneBypass: true } as any
    );

    // Auto-reopen snoozed inbox conversations when snoozedUntil expires
    const dueSnoozed = await Customer.find({
      snoozedUntil: { $lte: now },
      isDeleted: { $ne: true },
    })
      .select('_id tenantId name phone')
      .setOptions({ controlPlaneBypass: true } as any)
      .limit(100)
      .lean();
    if (dueSnoozed.length > 0) {
      await Customer.updateMany(
        { _id: { $in: dueSnoozed.map((c: any) => c._id) } },
        { $unset: { snoozedUntil: 1, snoozeReason: 1 }, $set: { needsReply: true } },
        { controlPlaneBypass: true } as any
      );
      for (const c of dueSnoozed as any[]) {
        await broadcastRealtimeEvent(String(c.tenantId), 'customer:updated', {
          customerId: String(c._id),
          snoozedUntil: null,
          needsReply: true,
        });
      }
    }

    // ── STEP E: INACTIVITY WORKFLOW SWEEP ────────────────────────────────────
    let inactiveWorkflowsTriggered = 0;
    try {
      inactiveWorkflowsTriggered = await sweepInactiveCustomerWorkflows();
    } catch (inactErr: any) {
      console.warn('[Cron Inactivity Workflow Error]', inactErr.message);
    }

    // ── STEP F: DENTAL & SALON VERTICAL AUTOMATED SWEEPS ─────────────────────
    let dentalSweeps: DentalClinicSweepSummary | null = null;
    let salonSweeps: SalonSweepSummary | null = null;
    try {
      dentalSweeps = await runDentalClinicSweeps();
    } catch (dentalErr: any) {
      console.warn('[Cron Dental Sweeps Error]', dentalErr.message);
    }
    try {
      salonSweeps = await runSalonSweeps();
    } catch (salonErr: any) {
      console.warn('[Cron Salon Sweeps Error]', salonErr.message);
    }

    // ── STEP G: WEEKLY REPEAT WORKFLOW SCHEDULER ─────────────────────────────
    let weeklyWorkflows: WeeklySchedulerSummary | null = null;
    try {
      weeklyWorkflows = await runWeeklyWorkflowScheduler(now);
    } catch (weeklyErr: any) {
      console.warn('[Cron Weekly Workflow Scheduler Error]', weeklyErr.message);
    }

    // ── STEP H: WEDDING OS ISOLATED QUEUE & RETENTION SWEEP ──────────────────
    let weddingSweeps: any = null;
    try {
      const { dispatchDueWeddingMessageJobs } = await import('../../wedding/services/messagingOrchestrator');
      const { runWeddingRetentionSweep } = await import('../../wedding/services/mediaAndArchiveService');
      const { runWeddingEventCompletedAutoLockSweep } = await import('../../wedding/services/ceremonyStateService');
      const [dispatchStats, retentionStats, eventCompletedStats] = await Promise.all([
        dispatchDueWeddingMessageJobs(50),
        runWeddingRetentionSweep(now),
        runWeddingEventCompletedAutoLockSweep(now).catch(() => ({
          scannedWeddings: 0,
          completedCount: 0,
          cancelledJobsCount: 0,
        })),
      ]);
      weddingSweeps = { ...dispatchStats, ...retentionStats, eventCompletedStats };
    } catch (wedErr: any) {
      console.warn('[Cron Wedding Sweeps Warning]', wedErr.message);
    }

    // ── STEP I: NIGHTLY PER-TENANT COGS ROLLUP (At most once per UTC day) ────
    let cogsRollup: any = null;
    try {
      const { runNightlyCogsRollupIfDue } = await import('../hq/cogsRollupService');
      cogsRollup = await runNightlyCogsRollupIfDue(now);
    } catch (cogsErr: any) {
      console.warn('[Cron Nightly COGS Rollup Warning]', cogsErr?.message || cogsErr);
    }

    // ── STEP J: NIGHTLY WORM R2 SUPPORT AUDIT EXPORT (At most once per UTC day)
    let supportWormExport: any = null;
    try {
      const { runNightlySupportWormExportIfDue } = await import('../hq/supportAuditExporter');
      supportWormExport = await runNightlySupportWormExportIfDue(now);
    } catch (wormErr: any) {
      console.warn('[Cron Support WORM Export Warning]', wormErr?.message || wormErr);
    }

    // ── STEP K: 14-DAY COEX APP ACTIVITY & REAUTH HEALTH SWEEP ───────────────
    let coexHealthSweep: any = null;
    try {
      coexHealthSweep = await sweepCoexChannelHealthAndActivity(now);
    } catch (coexSweepErr: any) {
      console.warn('[Cron CoEx Health Sweep Warning]', coexSweepErr?.message || coexSweepErr);
    }

    return res.status(200).json({
      status: 'completed',
      timestamp: now.toISOString(),
      dispatchedCount: processedJobs.length,
      errorsCount: errors.length,
      recoveredLocksCount: recoveredLocks.modifiedCount,
      slaBreachedCount: slaSummary.breachedCount,
      inactiveWorkflowsTriggered,
      dentalSweeps,
      weeklyWorkflows,
      weddingSweeps,
      cogsRollup,
      supportWormExport,
      coexHealthSweep
    });
  } catch (globalErr: any) {
    console.error('[Queue Fatal Error]:', globalErr);
    return res.status(500).json({ error: globalErr.message });
  } finally {
    await releaseLock('cron:dispatch', cronLockToken).catch(() => {});
  }
}

export interface DentalClinicSweepSummary {
  remindersQueued: number;
  noShowsMarked: number;
  recallsQueued: number;
  emiRemindersQueued: number;
  lowStockAlerts: number;
  expiringItemsAlerts: number;
  overdueClaimsTriggered: number;
  dailyDigestLogged: boolean;
}

const MAX_SWEEP_CACHE_ENTRIES = 500;
const lastInventoryDigestByTenant = new Map<string, string>();
const lastOverdueClaimAlertByKey = new Map<string, string>();

function pruneSweepMap(map: Map<string, string>, todayKey: string): void {
  if (map.size <= MAX_SWEEP_CACHE_ENTRIES) return;
  for (const [k, day] of map.entries()) {
    if (day !== todayKey) map.delete(k);
  }
  while (map.size > MAX_SWEEP_CACHE_ENTRIES) {
    const oldest = map.keys().next().value;
    if (!oldest) break;
    map.delete(oldest);
  }
}

async function dispatchSafeDentalSweepMessage(params: {
  tenantId: string;
  customerId?: string;
  phone: string;
  patientName?: string;
  text: string;
}) {
  const { tenantId, customerId, phone, patientName, text } = params;
  if (!mongoose.Types.ObjectId.isValid(tenantId)) return;
  const tenantObjId = new mongoose.Types.ObjectId(tenantId);

  let customer = customerId && mongoose.Types.ObjectId.isValid(customerId)
    ? await Customer.findOne({ _id: customerId, tenantId: tenantObjId })
    : null;
  if (!customer && phone) {
    customer = await Customer.findOne({ tenantId: tenantObjId, phone: phone.trim() });
  }
  if (!customer && phone) {
    customer = await Customer.create({
      tenantId: tenantObjId,
      name: (patientName || 'Patient').trim(),
      phone: phone.trim(),
      tags: ['dental_patient'],
      chatStatus: 'open',
      leadStage: 'new_inquiry',
      lastInteraction: new Date(),
      slaBreached: false,
      optOut: false,
      isDeleted: false
    });
  }
  if (!customer || customer.optOut) return;

  try {
    await sendWhatsAppSmartMessage({
      tenantId,
      customerId: customer._id.toString(),
      customText: text,
      senderRole: 'ai'
    });
  } catch (err: any) {
    // Never forge fake wamid.sweep_ 'sent' rows; queue a retryable ScheduledMessage instead
    console.warn(`[Dental Sweep] Direct send failed for ${customer.phone}; queuing retryable job:`, err?.message || err);
    await ScheduledMessage.create({
      tenantId: tenantObjId,
      customerId: customer._id,
      recipientPhone: customer.phone,
      jobType: 'appointment_reminder',
      priority: 2,
      scheduledAt: new Date(Date.now() + 2 * 60 * 1000),
      status: 'pending',
      payload: {
        customText: text,
      },
    }).catch(() => {});
  }
}

/**
 * Automated Dental Clinic Maintenance Sweeps:
 * 1. 24h & 2h pre-visit WhatsApp reminders (flips whatsappReminderSent = true)
 * 2. No-show detection (>60m past scheduledTime) + rebook nudge + appointment_noshow trigger
 * 3. 180-day 6-month recall checkup queue
 * 4. Overdue EMI installment one-time nudges
 * 5. Once-daily low-stock / 30-day expiry admin digest + overdue claim alerts
 */
export async function runDentalClinicSweeps(tenantId?: string): Promise<DentalClinicSweepSummary> {
  const now = new Date();
  const in24h = new Date(now.getTime() + 24 * 60 * 60 * 1000);
  const sixtyMinsAgo = new Date(now.getTime() - 60 * 60 * 1000);
  const oneEightyDaysAgo = new Date(now.getTime() - 180 * 24 * 60 * 60 * 1000);
  const in30Days = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);
  const sixtyDaysAgo = new Date(now.getTime() - 60 * 24 * 60 * 60 * 1000);
  const startOfDay = new Date(now);
  startOfDay.setHours(0, 0, 0, 0);
  const todayKey = now.toISOString().slice(0, 10);

  const tenantFilter = tenantId ? { tenantId: String(tenantId) } : {};

  const summary: DentalClinicSweepSummary = {
    remindersQueued: 0,
    noShowsMarked: 0,
    recallsQueued: 0,
    emiRemindersQueued: 0,
    lowStockAlerts: 0,
    expiringItemsAlerts: 0,
    overdueClaimsTriggered: 0,
    dailyDigestLogged: false
  };

  // 1. 24h & 2h Pre-Visit WhatsApp Reminders
  const upcomingAppts = await DentalAppointment.find({
    ...tenantFilter,
    status: { $in: ['pending', 'confirmed', 'booked'] },
    whatsappReminderSent: { $ne: true },
    scheduledTime: { $gt: now, $lte: in24h }
  }).limit(100);

  for (const appt of upcomingAppts) {
    try {
      if (mongoose.Types.ObjectId.isValid(appt.tenantId)) {
        const tenantObjId = new mongoose.Types.ObjectId(appt.tenantId);
        let cust = appt.customerId && mongoose.Types.ObjectId.isValid(appt.customerId)
          ? await Customer.findOne({ _id: appt.customerId, tenantId: tenantObjId })
          : null;
        if (!cust && appt.patientPhone) {
          cust = await Customer.findOne({ tenantId: tenantObjId, phone: appt.patientPhone });
        }

        if (cust && !cust.optOut) {
          const hoursUntil = Math.max(0.5, (new Date(appt.scheduledTime).getTime() - now.getTime()) / (60 * 60 * 1000));
          const timingPhrase = hoursUntil <= 2.5 ? 'in about 2 hours' : 'within the next 24 hours';
          const timeLabel = new Date(appt.scheduledTime).toLocaleTimeString('en-IN', {
            hour: '2-digit',
            minute: '2-digit'
          });
          const dateLabel = new Date(appt.scheduledTime).toLocaleDateString('en-IN', {
            weekday: 'short',
            month: 'short',
            day: 'numeric'
          });
          const reminderText = `Hello ${appt.patientName}, friendly reminder: your dental appointment with ${appt.doctorName} is ${timingPhrase} (${dateLabel} at ${timeLabel}). Reply if you need to reschedule.`;

          await ScheduledMessage.create({
            tenantId: tenantObjId,
            customerId: cust._id,
            recipientPhone: appt.patientPhone || cust.phone,
            jobType: 'appointment_reminder',
            priority: 1,
            scheduledAt: now,
            status: 'pending',
            payload: {
              templateName: 'appointment_reminder',
              templateLanguage: 'en',
              customText: reminderText,
              components: [appt.patientName, appt.doctorName, dateLabel, timeLabel]
            }
          });
          summary.remindersQueued += 1;
        }
      }
      appt.whatsappReminderSent = true;
      await appt.save();
    } catch (remErr: any) {
      console.warn('[Dental Sweep] Reminder error:', remErr.message);
    }
  }

  // 2. No-Show Detection (>60m past scheduledTime)
  const overdueAppts = await DentalAppointment.find({
    ...tenantFilter,
    status: { $in: ['pending', 'confirmed', 'booked'] },
    scheduledTime: { $lt: sixtyMinsAgo }
  }).limit(100);

  for (const appt of overdueAppts) {
    try {
      appt.status = 'no_show';
      await appt.save();
      summary.noShowsMarked += 1;

      await dispatchSafeDentalSweepMessage({
        tenantId: appt.tenantId,
        customerId: appt.customerId,
        phone: appt.patientPhone,
        patientName: appt.patientName,
        text: `Hi ${appt.patientName}, we missed you for your appointment with ${appt.doctorName}. Would you like us to reschedule a convenient new time for your visit?`
      });

      if (mongoose.Types.ObjectId.isValid(appt.tenantId)) {
        const apptTenantObjId = new mongoose.Types.ObjectId(appt.tenantId);
        const cust = appt.customerId && mongoose.Types.ObjectId.isValid(appt.customerId)
          ? await Customer.findOne({ _id: appt.customerId, tenantId: apptTenantObjId })
          : await Customer.findOne({ tenantId: apptTenantObjId, phone: appt.patientPhone });

        await triggerWorkflowsForEvent(appt.tenantId, 'appointment_noshow', cust, {
          appointmentId: appt._id.toString(),
          patientName: appt.patientName,
          doctorName: appt.doctorName,
          reasonForVisit: appt.reasonForVisit,
          branchId: appt.branchId
        });
      }
    } catch (nsErr: any) {
      console.warn('[Dental Sweep] No-show error:', nsErr.message);
    }
  }

  // 3. 180-Day 6-Month Hygiene Recall Checkup Queue
  const completedAppts = await DentalAppointment.find({
    ...tenantFilter,
    status: 'completed',
    scheduledTime: { $lte: oneEightyDaysAgo }
  })
    .sort({ scheduledTime: -1 })
    .limit(200)
    .lean();

  const seenRecallCustomers = new Set<string>();
  for (const appt of completedAppts) {
    const custKey = `${appt.tenantId}:${appt.customerId}`;
    if (!appt.customerId || seenRecallCustomers.has(custKey)) continue;
    seenRecallCustomers.add(custKey);

    try {
      if (!mongoose.Types.ObjectId.isValid(appt.tenantId) || !mongoose.Types.ObjectId.isValid(appt.customerId)) {
        continue;
      }

      // Skip if patient already had a newer appointment after 180-day cutoff or upcoming booking
      const newerAppt = await DentalAppointment.findOne({
        tenantId: appt.tenantId,
        customerId: appt.customerId,
        status: { $nin: ['cancelled', 'no_show'] },
        scheduledTime: { $gt: oneEightyDaysAgo }
      }).lean();
      if (newerAppt) continue;

      const tenantObjId = new mongoose.Types.ObjectId(appt.tenantId);
      const custObjId = new mongoose.Types.ObjectId(appt.customerId);
      const cust = await Customer.findOne({ _id: custObjId, tenantId: tenantObjId, isDeleted: { $ne: true } });
      if (!cust || cust.optOut) continue;

      const recentRecall = await ScheduledMessage.findOne({
        tenantId: tenantObjId,
        customerId: custObjId,
        'payload.templateName': 'six_month_recall',
        createdAt: { $gte: sixtyDaysAgo },
        status: { $in: ['pending', 'processing', 'sent'] }
      }).lean();
      if (recentRecall) continue;

      await ScheduledMessage.create({
        tenantId: tenantObjId,
        customerId: custObjId,
        recipientPhone: cust.phone,
        jobType: 'drip_nurture',
        priority: 4,
        scheduledAt: now,
        status: 'pending',
        payload: {
          templateName: 'six_month_recall',
          templateLanguage: 'en',
          customText: `Hello ${cust.name}, it has been 6 months since your last dental visit. Routine scaling & checkups keep your teeth healthy. Reply BOOK to schedule your recall visit!`,
          components: [cust.name]
        }
      });
      summary.recallsQueued += 1;
    } catch (recErr: any) {
      console.warn('[Dental Sweep] Recall check error:', recErr.message);
    }
  }

  // 4. Overdue EMI Installment Nudges (remind patient once)
  const emiInvoices = await DentalInvoice.find({
    ...tenantFilter,
    status: { $in: ['pending', 'partial'] },
    'installments.0': { $exists: true }
  }).limit(100);

  for (const inv of emiInvoices) {
    let modified = false;
    for (const inst of inv.installments || []) {
      const dueMs = inst.dueDate ? new Date(inst.dueDate).getTime() : 0;
      const isOverdueNow = dueMs > 0 && dueMs < now.getTime();
      if (isOverdueNow && inst.status !== 'paid' && !inst.remindedAt) {
        inst.status = 'overdue';
        inst.remindedAt = now;
        modified = true;

        await dispatchSafeDentalSweepMessage({
          tenantId: inv.tenantId,
          customerId: inv.customerId,
          phone: inv.patientPhone,
          patientName: inv.patientName,
          text: `Hello ${inv.patientName}, friendly payment reminder: your EMI installment "${inst.title}" of ₹${Number(inst.amount || 0).toLocaleString('en-IN')} for invoice ${inv.invoiceNumber} is overdue.${inst.paymentLinkUrl ? ` Pay online: ${inst.paymentLinkUrl}` : ''}`
        });
        summary.emiRemindersQueued += 1;
      }
    }
    if (modified) {
      await inv.save();
    }
  }

  // 5. Low-Stock & 30-Day Expiry Admin Digest + Workflow Triggers (bounded with .limit(200))
  pruneSweepMap(lastInventoryDigestByTenant, todayKey);
  pruneSweepMap(lastOverdueClaimAlertByKey, todayKey);
  const [lowStockItems, expiringItems] = await Promise.all([
    DentalInventoryItem.find({
      ...tenantFilter,
      $expr: { $lte: ['$currentStock', '$minAlertThreshold'] }
    }).limit(200).lean(),
    DentalInventoryItem.find({
      ...tenantFilter,
      expiryDate: { $exists: true, $ne: null, $lte: in30Days }
    }).limit(200).lean()
  ]);

  summary.lowStockAlerts = lowStockItems.length;
  summary.expiringItemsAlerts = expiringItems.length;

  const tenantAlerts = new Map<string, { low: any[]; expiring: any[] }>();
  for (const item of lowStockItems) {
    const tid = String((item as any).tenantId);
    const entry = tenantAlerts.get(tid) || { low: [], expiring: [] };
    entry.low.push(item);
    tenantAlerts.set(tid, entry);
  }
  for (const item of expiringItems) {
    const tid = String((item as any).tenantId);
    const entry = tenantAlerts.get(tid) || { low: [], expiring: [] };
    entry.expiring.push(item);
    tenantAlerts.set(tid, entry);
  }

  for (const [tid, group] of tenantAlerts.entries()) {
    const alreadyLoggedInMem = lastInventoryDigestByTenant.get(tid) === todayKey;
    const existingLog = alreadyLoggedInMem
      ? true
      : Boolean(
          await SystemEventLog.findOne({
            shardTag: tid,
            action: 'DENTAL_DAILY_INVENTORY_DIGEST',
            timestamp: { $gte: startOfDay }
          }).lean()
        );

    if (!existingLog) {
      lastInventoryDigestByTenant.set(tid, todayKey);
      summary.dailyDigestLogged = true;

      systemLogService.logMajorEvent({
        level: 'WARN',
        category: 'CLINICAL',
        vertical: 'dental',
        action: 'DENTAL_DAILY_INVENTORY_DIGEST',
        summary: `Daily Dental Inventory Digest: ${group.low.length} low-stock item(s), ${group.expiring.length} expiring within 30 days.`,
        tenantId: mongoose.Types.ObjectId.isValid(tid) ? tid : null,
        details: {
          lowStockItems: group.low.map((i: any) => ({ name: i.name, currentStock: i.currentStock, minAlertThreshold: i.minAlertThreshold })),
          expiringItems: group.expiring.map((i: any) => ({ name: i.name, expiryDate: i.expiryDate }))
        }
      });

      if (group.low.length > 0 && mongoose.Types.ObjectId.isValid(tid)) {
        await triggerWorkflowsForEvent(tid, 'low_stock', null, {
          lowStockCount: group.low.length,
          expiringCount: group.expiring.length,
          itemName: group.low[0]?.name,
          branchId: group.low[0]?.branchId
        });
      }
    }
  }

  // 6. Overdue Insurance Claims Check (>30 days old, unpaid/unsettled)
  const thirtyDaysAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
  const overdueClaims = await DentalInsuranceClaim.find({
    ...tenantFilter,
    status: { $nin: ['settled', 'rejected'] },
    createdAt: { $lte: thirtyDaysAgo }
  })
    .limit(50)
    .lean();

  for (const claim of overdueClaims) {
    const claimKey = `${claim.tenantId}:${claim._id.toString()}:${todayKey}`;
    if (lastOverdueClaimAlertByKey.has(claimKey)) continue;
    lastOverdueClaimAlertByKey.set(claimKey, todayKey);

    if (mongoose.Types.ObjectId.isValid(claim.tenantId)) {
      const claimTenantObjId = new mongoose.Types.ObjectId(claim.tenantId);
      const cust = claim.customerId && mongoose.Types.ObjectId.isValid(claim.customerId)
        ? await Customer.findOne({ _id: claim.customerId, tenantId: claimTenantObjId })
        : await Customer.findOne({ tenantId: claimTenantObjId, phone: claim.patientPhone });

      await triggerWorkflowsForEvent(claim.tenantId, 'claim_overdue', cust, {
        claimId: claim._id.toString(),
        tpaName: claim.tpaName,
        policyNumber: claim.policyNumber,
        claimAmount: claim.claimAmount,
        patientName: claim.patientName,
        branchId: claim.branchId
      });
      summary.overdueClaimsTriggered += 1;
    }
  }

  return summary;
}

export interface SalonSweepSummary {
  remindersQueued: number;
  noShowsMarked: number;
  lowStockAlerts: number;
  expiringBatchesAlerts: number;
  birthdaysTriggered: number;
  waitlistOffersExpired: number;
  paymentRecoveriesQueued: number;
  rebookingNudgesQueued: number;
  dailyDigestLogged: boolean;
}

const lastSalonInventoryDigestByTenant = new Map<string, string>();
const lastSalonBirthdaySweepByKey = new Map<string, string>();

/**
 * Automated Salon & Spa Maintenance Sweeps:
 * 1. 24h & 2h pre-visit WhatsApp reminders
 * 2. No-show detection (>60m past scheduledTime) + appointment_noshow trigger
 * 3. Low-stock & 30-day expiring batch alerts + low_stock trigger
 * 4. IST Client Birthday greetings & custom_event workflow trigger
 */
export async function runSalonSweeps(tenantId?: string): Promise<SalonSweepSummary> {
  const now = new Date();
  const ist = getIstComponents(now);
  const in24h = new Date(now.getTime() + 24 * 60 * 60 * 1000);
  const sixtyMinsAgo = new Date(now.getTime() - 60 * 60 * 1000);
  const in30Days = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);
  const todayKey = ist.isoDate;
  const todayMmDd = ist.isoDate.slice(5); // MM-DD
  const startOfDay = new Date(`${todayKey}T00:00:00+05:30`);

  const tenantFilter = tenantId ? { tenantId: String(tenantId) } : {};
  const summary: SalonSweepSummary = {
    remindersQueued: 0,
    noShowsMarked: 0,
    lowStockAlerts: 0,
    expiringBatchesAlerts: 0,
    birthdaysTriggered: 0,
    waitlistOffersExpired: 0,
    paymentRecoveriesQueued: 0,
    rebookingNudgesQueued: 0,
    dailyDigestLogged: false,
  };

  // 1. Pre-Visit Salon Reminders (Fallback ONLY for legacy appointments without a scheduled 2h reminder)
  // Appointments booked/rescheduled/follow-ups already schedule a precise 2h ScheduledMessage (`reminderScheduledAt`).
  const in2h15m = new Date(now.getTime() + 135 * 60 * 1000);
  const upcomingAppts = await SalonAppointment.find({
    ...tenantFilter,
    status: { $in: ['pending', 'confirmed', 'booked'] },
    reminderSentAt: { $exists: false },
    reminderScheduledAt: { $exists: false },
    reminderSkippedReason: { $exists: false },
    scheduledTime: { $gt: now, $lte: in2h15m },
  }).limit(100);
  const reminderPolicyCache = new Map<string, any>();

  for (const appt of upcomingAppts) {
    try {
      if (mongoose.Types.ObjectId.isValid(appt.tenantId)) {
        const tenantObjId = new mongoose.Types.ObjectId(appt.tenantId);
        const tidKey = String(appt.tenantId);
        const existingReminderJob = await ScheduledMessage.exists({
          tenantId: tenantObjId,
          'payload.appointmentId': appt._id.toString(),
          jobType: 'appointment_reminder',
          status: { $in: ['pending', 'processing', 'sent'] },
        });
        if (existingReminderJob) {
          appt.reminderSentAt = now;
          await appt.save();
          continue;
        }
        if (!reminderPolicyCache.has(tidKey)) {
          const tPolicyDoc: any = await Tenant.findById(tenantObjId).select('settings.salonPolicy').lean().catch(() => null);
          reminderPolicyCache.set(tidKey, tPolicyDoc?.settings?.salonPolicy || {});
        }
        const tPolicy = reminderPolicyCache.get(tidKey) || {};
        const mappedReminderTemplate = String(
          tPolicy?.notificationTemplateMap?.reminder2h || 'salon_appointment_reminder_2h'
        ).trim();

        let cust = null;
        if (appt.clientPhone) {
          cust = await Customer.findOne({ tenantId: tenantObjId, phone: appt.clientPhone });
        }
        if (cust && !cust.optOut) {
          const locInfo = await resolveSalonLocationInfo(tidKey, appt.branchId || 'main').catch(() => ({
            salonLocation: 'Tharo Salon',
          }));
          const timeLabel = new Date(appt.scheduledTime).toLocaleTimeString('en-IN', {
            hour: '2-digit',
            minute: '2-digit',
            timeZone: 'Asia/Kolkata',
          });
          const safeClientName = sanitizeMetaTemplateParam(appt.clientName, 'Valued Client');
          const safeSalonLocation = sanitizeMetaTemplateParam(locInfo.salonLocation, 'Tharo Salon');
          const serviceSummary = sanitizeMetaTemplateParam(
            `${appt.serviceName || 'Salon Service'} with ${appt.stylistName || 'our stylist'}`,
            'Salon Appointment'
          );
          await ScheduledMessage.create({
            tenantId: tenantObjId,
            customerId: cust._id,
            recipientPhone: appt.clientPhone || cust.phone,
            jobType: 'appointment_reminder',
            priority: 1,
            scheduledAt: now,
            status: 'pending',
            payload: {
              templateName: mappedReminderTemplate || 'salon_appointment_reminder_2h',
              templateLanguage: 'en',
              customText: `Hello ${safeClientName}, this is a reminder from ${safeSalonLocation} that your appointment for ${serviceSummary} starts in 2 hours at ${timeLabel}. Please reply YES to confirm.`,
              components: sanitizeMetaTemplateParams([
                safeClientName,
                safeSalonLocation,
                serviceSummary,
                timeLabel,
              ]),
              appointmentId: appt._id.toString(),
            },
          });
          summary.remindersQueued += 1;
        }
      }
      appt.reminderSentAt = now;
      await appt.save();
    } catch (remErr: any) {
      console.warn('[Salon Sweep] Reminder error:', remErr.message);
    }
  }

  // 2. No-Show Detection (>60m past scheduledTime)
  const overdueAppts = await SalonAppointment.find({
    ...tenantFilter,
    status: { $in: ['pending', 'confirmed', 'booked'] },
    scheduledTime: { $lt: sixtyMinsAgo },
  }).limit(100);

  for (const appt of overdueAppts) {
    try {
      appt.status = 'no_show';
      await appt.save();
      summary.noShowsMarked += 1;

      if (mongoose.Types.ObjectId.isValid(appt.tenantId)) {
        const tenantObjId = new mongoose.Types.ObjectId(appt.tenantId);
        const cust = appt.clientPhone
          ? await Customer.findOne({ tenantId: tenantObjId, phone: appt.clientPhone })
          : null;
        const noShowCtx = await buildSalonWorkflowContext({
          tenantId: appt.tenantId,
          branchId: appt.branchId || 'main',
          appointment: appt,
        }).catch(() => ({
          vertical: 'salon',
          appointmentId: appt._id.toString(),
          clientName: appt.clientName,
          stylistName: appt.stylistName,
          serviceName: appt.serviceName,
          branchId: appt.branchId,
        }));
        await triggerWorkflowsForEvent(appt.tenantId, 'appointment_noshow', cust, noShowCtx).catch(() => {});
      }
    } catch (nsErr: any) {
      console.warn('[Salon Sweep] No-show error:', nsErr.message);
    }
  }

  // 3. Low-Stock & 30-Day Expiring Batches Digest + low_stock Workflow Trigger
  pruneSweepMap(lastSalonInventoryDigestByTenant, todayKey);
  pruneSweepMap(lastSalonBirthdaySweepByKey, todayKey);

  const [lowProducts, expiringBatches] = await Promise.all([
    SalonProduct.find({
      ...tenantFilter,
      isActive: true,
      $expr: { $lte: ['$stockLevel', '$reorderLevel'] },
    })
      .limit(200)
      .lean(),
    SalonInventoryBatch.find({
      ...tenantFilter,
      status: 'active',
      remainingPieces: { $gt: 0 },
      expiryDate: { $exists: true, $ne: null, $lte: in30Days },
    })
      .limit(200)
      .lean(),
  ]);

  summary.lowStockAlerts = lowProducts.length;
  summary.expiringBatchesAlerts = expiringBatches.length;

  const salonAlerts = new Map<string, { low: any[]; expiring: any[] }>();
  for (const p of lowProducts) {
    const tid = String((p as any).tenantId);
    const entry = salonAlerts.get(tid) || { low: [], expiring: [] };
    entry.low.push(p);
    salonAlerts.set(tid, entry);
  }
  for (const b of expiringBatches) {
    const tid = String((b as any).tenantId);
    const entry = salonAlerts.get(tid) || { low: [], expiring: [] };
    entry.expiring.push(b);
    salonAlerts.set(tid, entry);
  }

  for (const [tid, group] of salonAlerts.entries()) {
    const alreadyLogged =
      lastSalonInventoryDigestByTenant.get(tid) === todayKey ||
      Boolean(
        await SystemEventLog.findOne({
          shardTag: tid,
          action: 'SALON_DAILY_INVENTORY_DIGEST',
          timestamp: { $gte: startOfDay },
        }).lean()
      );
    if (alreadyLogged) continue;

    lastSalonInventoryDigestByTenant.set(tid, todayKey);
    summary.dailyDigestLogged = true;

    systemLogService.logMajorEvent({
      level: 'WARN',
      category: 'SALON',
      vertical: 'salon',
      action: 'SALON_DAILY_INVENTORY_DIGEST',
      summary: `Daily Salon Inventory Digest: ${group.low.length} low-stock SKU(s), ${group.expiring.length} batch(es) expiring within 30 days.`,
      tenantId: mongoose.Types.ObjectId.isValid(tid) ? tid : null,
      details: {
        lowStockCount: group.low.length,
        expiringCount: group.expiring.length,
      },
    });

    if (group.low.length > 0 && mongoose.Types.ObjectId.isValid(tid)) {
      await triggerWorkflowsForEvent(tid, 'low_stock', null, {
        vertical: 'salon',
        lowStockCount: group.low.length,
        expiringCount: group.expiring.length,
        itemName: group.low[0]?.name,
        branchId: group.low[0]?.branchId,
      }).catch(() => {});
    }
  }

  // 4. Client Birthday Sweep (Asia/Kolkata MM-DD matching)
  const bdayClients = await SalonClient.find({
    ...tenantFilter,
    dateOfBirth: { $regex: `-${todayMmDd}$` },
  })
    .limit(200)
    .lean();

  const bdayTenantPolicyCache = new Map<string, any>();

  for (const client of bdayClients as any[]) {
    const tid = String(client.tenantId || '');
    if (!mongoose.Types.ObjectId.isValid(tid)) continue;
    const bdayKey = `${tid}:${client._id}:${todayKey}`;
    if (lastSalonBirthdaySweepByKey.has(bdayKey)) continue;
    lastSalonBirthdaySweepByKey.set(bdayKey, todayKey);

    try {
      const cust = await syncSalonClientToCustomer(client, { branchId: client.branchId || 'main', skipBroadcast: true });
      if (!cust || cust.optOut) continue;

      if (!bdayTenantPolicyCache.has(tid)) {
        const tDoc: any = await Tenant.findById(tid).select('settings.salonPolicy').lean().catch(() => null);
        bdayTenantPolicyCache.set(tid, tDoc?.settings?.salonPolicy || {});
      }
      const salonPolicy = bdayTenantPolicyCache.get(tid) || {};
      const mappedBdayTpl = typeof salonPolicy?.notificationTemplateMap?.birthday === 'string'
        ? salonPolicy.notificationTemplateMap.birthday.trim()
        : '';
      const tplCandidates = Array.from(new Set([mappedBdayTpl, 'salon_birthday_wish'].filter(Boolean)));
      const tidObj = new mongoose.Types.ObjectId(tid);

      const approvedBdayTemplates = await MetaTemplate.find({
        tenantId: tidObj,
        name: { $in: tplCandidates },
        status: 'APPROVED',
      })
        .select('name language')
        .lean();
      const resolvedBdayTpl =
        (mappedBdayTpl ? approvedBdayTemplates.find((t: any) => t.name === mappedBdayTpl) : undefined) ||
        approvedBdayTemplates.find((t: any) => t.name === 'salon_birthday_wish') ||
        approvedBdayTemplates[0] ||
        null;

      const existingBdayMsg = await ScheduledMessage.findOne({
        tenantId: tidObj,
        customerId: cust._id,
        createdAt: { $gte: startOfDay },
        $or: [
          { 'payload.templateName': { $in: tplCandidates } },
          { 'payload.customEventKey': 'salon_client_birthday' },
        ],
      }).lean();
      if (existingBdayMsg) continue;

      await triggerWorkflowsForEvent(tid, 'custom_event', cust, {
        vertical: 'salon',
        customEventKey: 'salon_client_birthday',
        eventKey: 'salon_client_birthday',
        clientName: client.name,
        branchId: client.branchId || 'main',
      }).catch(() => {});

      const in24hWindow = Boolean(
        cust.lastMessageReceivedAt && now.getTime() - new Date(cust.lastMessageReceivedAt).getTime() < 24 * 3600 * 1000
      );
      if (!resolvedBdayTpl && !in24hWindow) {
        const targetTplLabel = mappedBdayTpl || 'salon_birthday_wish';
        console.warn(
          `[Salon Sweep] Skipped birthday wish for ${client.name} (${cust.phone}) in tenant ${tid}: no APPROVED template (${targetTplLabel}) and 24h customer window closed.`
        );
        systemLogService.logInfo(
          'SALON',
          'SALON_BIRTHDAY_WISH_SKIPPED',
          `Skipped birthday wish for ${client.name}: no APPROVED template (${targetTplLabel}) and outside 24h window.`,
          { tenantId: tid, vertical: 'salon' }
        );
        continue;
      }

      await ScheduledMessage.create({
        tenantId: tidObj,
        customerId: cust._id,
        recipientPhone: cust.phone,
        jobType: 'drip_nurture',
        priority: 4,
        scheduledAt: now,
        status: 'pending',
        payload: {
          ...(resolvedBdayTpl
            ? {
                templateName: resolvedBdayTpl.name,
                templateLanguage: resolvedBdayTpl.language || 'en',
                components: [client.name],
              }
            : {}),
          customEventKey: 'salon_client_birthday',
          customText: `Happy Birthday ${client.name}! Wishing you a wonderful year ahead. Enjoy a complimentary birthday treat on your next visit with us.`,
        },
      });
      summary.birthdaysTriggered += 1;
    } catch (bErr: any) {
      console.warn('[Salon Sweep] Birthday sweep error:', bErr.message);
    }
  }

  // 5. Waitlist Hold Expiry
  try {
    const expiredRes = await SalonWaitlist.updateMany(
      {
        ...tenantFilter,
        status: 'Notified',
        offerExpiresAt: { $lte: now },
      },
      { $set: { status: 'Cancelled' } }
    );
    summary.waitlistOffersExpired = Number((expiredRes as any)?.modifiedCount || 0);
  } catch (wlErr: any) {
    console.warn('[Salon Sweep] Waitlist expiry error:', wlErr.message);
  }

  // 6. T+4h Pending Online Invoice Payment Recovery
  try {
    const fourHoursAgo = new Date(now.getTime() - 4 * 60 * 60 * 1000);
    const twentyFourHoursAgo = new Date(now.getTime() - 24 * 60 * 60 * 1000);
    const pendingInvs = await SalonInvoice.find({
      ...tenantFilter,
      status: 'pending',
      paymentLinkUrl: { $exists: true, $ne: '' },
      createdAt: { $lte: fourHoursAgo, $gte: twentyFourHoursAgo },
    })
      .limit(100)
      .lean();

    for (const inv of pendingInvs as any[]) {
      const tid = String(inv.tenantId || '');
      if (!mongoose.Types.ObjectId.isValid(tid) || !inv.clientPhone) continue;
      const tidObj = new mongoose.Types.ObjectId(tid);
      const cust = await Customer.findOne({ tenantId: tidObj, phone: inv.clientPhone });
      if (!cust || cust.optOut) continue;

      const invIdStr = String(inv._id);
      const alreadyQueued = await ScheduledMessage.findOne({
        tenantId: tidObj,
        'payload.recoveryInvoiceId': invIdStr,
      })
        .select('_id')
        .lean();
      if (alreadyQueued) continue;

      if (!bdayTenantPolicyCache.has(tid)) {
        const tDoc: any = await Tenant.findById(tid).select('settings.salonPolicy').lean().catch(() => null);
        bdayTenantPolicyCache.set(tid, tDoc?.settings?.salonPolicy || {});
      }
      const policy = bdayTenantPolicyCache.get(tid) || {};
      const recoveryTplName = String(policy?.notificationTemplateMap?.paymentRecovery || 'salon_payment_recovery').trim();

      await ScheduledMessage.create({
        tenantId: tidObj,
        customerId: cust._id,
        recipientPhone: cust.phone,
        jobType: 'drip_nurture',
        priority: 3,
        scheduledAt: now,
        status: 'pending',
        payload: {
          templateName: recoveryTplName,
          templateLanguage: 'en',
          components: [inv.clientName || cust.name || 'Guest', `INR ${inv.totalAmount}`, inv.paymentLinkUrl],
          customText: `Hi ${inv.clientName || 'there'}, your bill of ₹${inv.totalAmount} (${inv.invoiceId}) is pending. Complete payment securely here: ${inv.paymentLinkUrl}`,
          recoveryInvoiceId: invIdStr,
        },
      });
      summary.paymentRecoveriesQueued += 1;
    }
  } catch (recErr: any) {
    console.warn('[Salon Sweep] Payment recovery sweep error:', recErr.message);
  }

  // 7. T+2h Post-Visit Review & Rebooking Nudge
  try {
    const twoHoursAgo = new Date(now.getTime() - 2 * 60 * 60 * 1000);
    const twentyFourHoursAgo = new Date(now.getTime() - 24 * 60 * 60 * 1000);
    const completedAppts = await SalonAppointment.find({
      ...tenantFilter,
      status: 'completed',
      completedAt: { $lte: twoHoursAgo, $gte: twentyFourHoursAgo },
    })
      .limit(100)
      .lean();

    for (const appt of completedAppts as any[]) {
      const tid = String(appt.tenantId || '');
      if (!mongoose.Types.ObjectId.isValid(tid) || !appt.clientPhone) continue;
      const tidObj = new mongoose.Types.ObjectId(tid);
      const cust = await Customer.findOne({ tenantId: tidObj, phone: appt.clientPhone });
      if (!cust || cust.optOut) continue;

      const apptIdStr = String(appt._id);
      const alreadyQueued = await ScheduledMessage.findOne({
        tenantId: tidObj,
        'payload.rebookingAppointmentId': apptIdStr,
      })
        .select('_id')
        .lean();
      if (alreadyQueued) continue;

      if (!bdayTenantPolicyCache.has(tid)) {
        const tDoc: any = await Tenant.findById(tid).select('settings.salonPolicy').lean().catch(() => null);
        bdayTenantPolicyCache.set(tid, tDoc?.settings?.salonPolicy || {});
      }
      const policy = bdayTenantPolicyCache.get(tid) || {};
      const rebookTplName = String(policy?.notificationTemplateMap?.rebooking || 'salon_rebooking_nudge').trim();
      const sSettings: any = await SalonSettings.findOne({
        tenantId: tid,
        branchId: appt.branchId || 'main',
      })
        .select('googleProfile.reviewUrl')
        .lean()
        .catch(() => null);
      const reviewUrl = String(sSettings?.googleProfile?.reviewUrl || '').trim();

      await ScheduledMessage.create({
        tenantId: tidObj,
        customerId: cust._id,
        recipientPhone: cust.phone,
        jobType: 'drip_nurture',
        priority: 4,
        scheduledAt: now,
        status: 'pending',
        payload: {
          templateName: rebookTplName,
          templateLanguage: 'en',
          components: [appt.clientName || cust.name || 'Guest', appt.serviceName || 'your visit', reviewUrl || ''],
          customText: `Thank you for visiting us, ${appt.clientName || 'Guest'}!${reviewUrl ? ` Share your feedback here: ${reviewUrl}` : ''} Reply anytime to book your next session.`,
          rebookingAppointmentId: apptIdStr,
        },
      });
      summary.rebookingNudgesQueued += 1;
    }
  } catch (rbErr: any) {
    console.warn('[Salon Sweep] Post-visit rebooking sweep error:', rbErr.message);
  }

  return summary;
}

/**
 * Helper: Atomically increments campaign counters and transitions status -> completed once
 */
async function updateCampaignProgress(campaignId: string, type: 'sent' | 'failed', tenantId?: string) {
  try {
    const incObj = type === 'sent' ? { sentCount: 1 } : { failedCount: 1 };
    const updated = await BroadcastCampaign.findOneAndUpdate(
      { _id: campaignId, ...(tenantId ? { tenantId } : {}) },
      { $inc: incObj },
      { new: true }
    ).setOptions(tenantId ? {} : ({ controlPlaneBypass: true } as any));

    if (
      updated &&
      updated.status !== 'cancelled' &&
      updated.status !== 'paused' &&
      updated.status !== 'completed' &&
      updated.sentCount + updated.failedCount >= updated.totalRecipients
    ) {
      const completed = await BroadcastCampaign.findOneAndUpdate(
        {
          _id: updated._id,
          tenantId: updated.tenantId,
          status: { $nin: ['completed', 'cancelled', 'paused'] },
        },
        {
          $set: { status: 'completed', completedAt: new Date() },
        },
        { new: true }
      );
      if (completed) {
        await broadcastRealtimeEvent(completed.tenantId.toString(), 'campaign:completed', {
          campaignId: completed._id.toString(),
          name: completed.name,
          totalRecipients: completed.totalRecipients,
          sentCount: completed.sentCount,
          failedCount: completed.failedCount,
        });
        console.log(`[Campaign Engine] Campaign "${completed.name}" marked COMPLETED.`);
      }
    }
  } catch (err: any) {
    console.error(`[Campaign Progress Error] Failed updating campaign ${campaignId}:`, err.message);
  }
}

/**
 * Tenant-configurable SLA breach detector + alert escalation.
 */
export async function runSlaBreachScan(
  targetTenantId?: string,
  now: Date = new Date()
): Promise<{ breachedCount: number; scannedTenants: number }> {
  const tenantFilter: any = { active: { $ne: false } };
  if (targetTenantId && mongoose.Types.ObjectId.isValid(targetTenantId)) {
    tenantFilter._id = new mongoose.Types.ObjectId(targetTenantId);
  }

  const tenants = await Tenant.find(tenantFilter)
    .select('_id slug name settings')
    .lean();

  let breachedCount = 0;

  for (const tenant of tenants) {
    const settings: any = (tenant as any).settings || {};
    if (settings.slaAlertsEnabled === false) continue;

    const thresholdMins = Math.max(1, Math.min(1440, Number(settings.slaThresholdMinutes ?? 15)));
    const cutoff = new Date(now.getTime() - thresholdMins * 60 * 1000);

    const breachedCustomers = await Customer.find({
      tenantId: tenant._id,
      isDeleted: { $ne: true },
      optOut: { $ne: true },
      chatStatus: { $in: ['open', 'awaiting_reply'] },
      slaBreached: { $ne: true },
      lastMessageReceivedAt: { $lt: cutoff },
      $or: [
        { lastMessageSentAt: { $exists: false } },
        { $expr: { $gt: ['$lastMessageReceivedAt', '$lastMessageSentAt'] } },
      ],
    }).limit(25);

    for (const customer of breachedCustomers) {
      customer.slaBreached = true;
      await customer.save();
      breachedCount += 1;

      const waitMinutes = customer.lastMessageReceivedAt
        ? Math.max(
            thresholdMins,
            Math.round((now.getTime() - new Date(customer.lastMessageReceivedAt).getTime()) / 60000)
          )
        : thresholdMins;

      const slaPayload = {
        customerId: customer._id.toString(),
        phone: customer.phone,
        name: customer.name,
        chatQueue: customer.chatQueue || 'General',
        waitMinutes,
        thresholdMinutes: thresholdMins,
        lastInteraction: customer.lastInteraction,
      };

      if (settings.slaAutoWebhookEnabled !== false) {
        await broadcastRealtimeEvent(tenant._id.toString(), 'customer:sla_breached', slaPayload);
      } else {
        emitTenantEvent(tenant._id.toString(), 'customer:sla_breached', slaPayload);
      }

      systemLogService.logWarn(
        'CHANNELS',
        'SLA_BREACH_ALERT',
        `${customer.name || customer.phone} awaited reply for ${waitMinutes}m (SLA ${thresholdMins}m)`,
        {
          tenantId: tenant._id,
          tenantSlug: (tenant as any).slug,
          target: { type: 'customer', id: customer._id.toString(), name: customer.name },
          details: { phone: customer.phone, waitMinutes, thresholdMinutes: thresholdMins },
        }
      );

      // Optional manager WhatsApp escalation if configured & matching customer record exists
      const escalationPhone = String(settings.slaEscalationPhone || '').trim();
      if (escalationPhone) {
        const managerCust = await Customer.findOne({
          tenantId: tenant._id,
          phone: escalationPhone.startsWith('+') ? escalationPhone : `+${escalationPhone.replace(/\D/g, '')}`,
          isDeleted: { $ne: true },
        })
          .select('_id')
          .lean();
        if (managerCust) {
          await sendWhatsAppSmartMessage({
            tenantId: tenant._id.toString(),
            customerId: managerCust._id.toString(),
            customText: `SLA Alert (${thresholdMins}m): ${customer.name || customer.phone} (${customer.phone}) has been waiting ${waitMinutes}m for a reply.`,
            senderRole: 'ai',
          }).catch(() => {});
        }
      }
    }

    // Automated SLA Reassignment Engine
    if (settings.slaAutoReassignEnabled === true) {
      const reassignMins = Math.max(1, Math.min(1440, Number(settings.slaReassignMinutes ?? 5)));
      const reassignCutoff = new Date(now.getTime() - reassignMins * 60 * 1000);

      const candidatesForReassign = await Customer.find({
        tenantId: tenant._id,
        isDeleted: { $ne: true },
        optOut: { $ne: true },
        chatStatus: { $in: ['open', 'awaiting_reply'] },
        slaReassignedAt: { $exists: false },
        lastMessageReceivedAt: { $lt: reassignCutoff },
        $or: [
          { lastMessageSentAt: { $exists: false } },
          { $expr: { $gt: ['$lastMessageReceivedAt', '$lastMessageSentAt'] } },
        ],
      }).limit(25);

      if (candidatesForReassign.length > 0) {
        const tenantAgents = await User.find({
          tenantId: tenant._id,
          role: 'AGENT',
          isActive: true,
        })
          .select('_id name managerId isOnline presenceStatus assignedQueues')
          .sort({ isOnline: -1, createdAt: 1, _id: 1 })
          .lean();

        for (const customer of candidatesForReassign) {
          const prevAgentId = customer.assignedTo ? customer.assignedTo.toString() : null;
          const queueName = customer.chatQueue || 'General';
          const eligiblePool = tenantAgents.filter((a: any) => {
            if (prevAgentId && a._id.toString() === prevAgentId) return false;
            if (Array.isArray(a.assignedQueues) && a.assignedQueues.length > 0) {
              return a.assignedQueues.includes(queueName);
            }
            return true;
          });
          const onlineFirst = eligiblePool.filter((a: any) => a.isOnline && a.presenceStatus !== 'offline');
          const nextAgent: any = (onlineFirst.length > 0 ? onlineFirst : eligiblePool)[0];
          if (!nextAgent) continue;

          const prevAgent: any = prevAgentId
            ? tenantAgents.find((a: any) => a._id.toString() === prevAgentId) || null
            : null;

          customer.assignedTo = nextAgent._id;
          customer.slaReassignedAt = now;
          customer.slaBreached = true;
          await customer.save();

          const waitMinutes = customer.lastMessageReceivedAt
            ? Math.max(reassignMins, Math.round((now.getTime() - new Date(customer.lastMessageReceivedAt).getTime()) / 60000))
            : reassignMins;

          await createSystemTimelineEvent({
            tenantId: tenant._id.toString(),
            customerId: customer._id.toString(),
            content: prevAgent
              ? `SLA Auto-Reassigned (${waitMinutes}m wait): ${prevAgent.name} -> ${nextAgent.name}`
              : `SLA Auto-Assigned (${waitMinutes}m wait) -> ${nextAgent.name}`,
          });

          await Promise.all([
            broadcastRealtimeEvent(tenant._id.toString(), 'customer:assigned', {
              customerId: customer._id.toString(),
              assignedTo: nextAgent._id.toString(),
              assignedToName: nextAgent.name,
              collaborators: (customer as any).collaborators,
              lastChannelPhoneNumberId: (customer as any).lastChannelPhoneNumberId,
              chatQueue: (customer as any).chatQueue,
              reason: 'sla_auto_reassign',
            }),
            broadcastRealtimeEvent(tenant._id.toString(), 'sla:reassigned', {
              customerId: customer._id.toString(),
              name: customer.name,
              phone: customer.phone,
              previousAgentId: prevAgentId,
              previousAgentName: prevAgent?.name || null,
              newAgentId: nextAgent._id.toString(),
              newAgentName: nextAgent.name,
              assignedTo: nextAgent._id.toString(),
              collaborators: (customer as any).collaborators,
              lastChannelPhoneNumberId: (customer as any).lastChannelPhoneNumberId,
              chatQueue: (customer as any).chatQueue,
              managerId: prevAgent?.managerId ? prevAgent.managerId.toString() : null,
              waitMinutes,
              thresholdMinutes: reassignMins,
            }),
          ]);
        }
      }
    }
  }

  return { breachedCount, scannedTenants: tenants.length };
}

export interface WeeklySchedulerSummary {
  scanned: number;
  triggeredWorkflows: number;
  enrolledCustomers: number;
}

function getZonedClockParts(date: Date, timeZone: string): {
  slotKey: string;
  weekday: number;
  hhmm: string;
} {
  const safeTz = timeZone || 'Asia/Kolkata';
  try {
    const fmt = new Intl.DateTimeFormat('en-CA', {
      timeZone: safeTz,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      weekday: 'short',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    });
    const parts = Object.fromEntries(fmt.formatToParts(date).map((p) => [p.type, p.value]));
    const dayMap: Record<string, number> = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
    const weekday = dayMap[parts.weekday] ?? date.getUTCDay();
    const hour = String(Number(parts.hour) % 24).padStart(2, '0');
    const minute = String(Number(parts.minute)).padStart(2, '0');
    const hhmm = `${hour}:${minute}`;
    return {
      slotKey: `${parts.year}-${parts.month}-${parts.day} ${hhmm}`,
      weekday,
      hhmm,
    };
  } catch {
    return getZonedClockParts(date, 'Asia/Kolkata');
  }
}

function normalizeTimeHHMM(raw?: string): string {
  const match = String(raw || '').trim().match(/^(\d{1,2}):(\d{2})$/);
  if (!match) return '';
  const hh = Math.min(23, Math.max(0, Number(match[1])));
  const mm = Math.min(59, Math.max(0, Number(match[2])));
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}

/**
 * Periodic scheduler for `repeat_weekly` workflows.
 * Matches weekday + HH:MM in the workflow's timezone and uses an atomic `lastWeeklyRunSlot`
 * update to guarantee each weekly minute slot fires at most once across workers.
 */
export async function processSingleScheduledMessageById(scheduledMessageId: string): Promise<void> {
  if (!mongoose.Types.ObjectId.isValid(scheduledMessageId)) return;
  const lockedJob = await ScheduledMessage.findOneAndUpdate(
    { _id: new mongoose.Types.ObjectId(scheduledMessageId), status: 'pending' },
    { $set: { status: 'processing', lockedAt: new Date() } },
    { new: true }
  ).setOptions({ controlPlaneBypass: true } as any);
  if (!lockedJob) return;

  await executeClaimedScheduledJob(lockedJob, { rethrowTransient: true });
}

export async function runWeeklyWorkflowScheduler(
  now: Date = new Date()
): Promise<WeeklySchedulerSummary> {
  const workflows = await Workflow.find({
    enabled: true,
    $or: [
      { triggerType: 'repeat_weekly' },
      { 'nodes.type': { $in: ['repeat_weekly', 'trigger_repeat_weekly'] } },
    ],
  }).setOptions({ controlPlaneBypass: true } as any);

  let triggeredWorkflows = 0;
  let enrolledCustomers = 0;

  for (const wf of workflows) {
    const trigNode = wf.nodes.find(
      (n) => n.type === 'repeat_weekly' || n.type === 'trigger_repeat_weekly'
    );
    const mergedCfg = {
      ...(trigNode?.config || {}),
      ...(wf.triggerConfig || {}),
    };

    const rawWeekdays: unknown[] = Array.isArray(mergedCfg.weekdays) ? mergedCfg.weekdays : [];
    const weekdays = rawWeekdays
      .map((d) => Number(d))
      .filter((d) => Number.isInteger(d) && d >= 0 && d <= 6);
    const targetHHMM = normalizeTimeHHMM(mergedCfg.timeHHMM);
    if (weekdays.length === 0 || !targetHHMM) continue;

    const tenant = await Tenant.findById(wf.tenantId)
      .select('active settings.businessHours.timezone')
      .lean();
    if (!tenant || tenant.active === false) continue;

    const tz =
      String(mergedCfg.timezone || '').trim() ||
      (tenant as any)?.settings?.businessHours?.timezone ||
      'Asia/Kolkata';

    const clock = getZonedClockParts(now, tz);
    if (!weekdays.includes(clock.weekday) || clock.hhmm !== targetHHMM) {
      continue;
    }

    const slotKey = `${clock.slotKey} (${tz})`;
    if (trigNode?.config?.lastWeeklyRunSlot === slotKey) {
      continue;
    }

    // Atomic slot claim prevents duplicate fires in the same weekly minute slot
    const claimed = await Workflow.findOneAndUpdate(
      {
        _id: wf._id,
        tenantId: wf.tenantId,
        enabled: true,
        'triggerConfig.lastWeeklyRunSlot': { $ne: slotKey },
      },
      {
        $set: {
          'triggerConfig.lastWeeklyRunSlot': slotKey,
        },
      },
      { new: true }
    );
    if (!claimed) continue;

    try {
      const broadcastGroupId = String(mergedCfg.broadcastGroupId || '').trim() || undefined;
      const tagFilter = String(mergedCfg.tagFilter || '').trim();
      const tags = tagFilter
        ? tagFilter
            .split(',')
            .map((t) => t.trim())
            .filter(Boolean)
        : undefined;

      let customerIds: string[] = [];
      if (broadcastGroupId || (tags && tags.length > 0)) {
        const audience = await resolveAudience(
          wf.tenantId.toString(),
          {
            excludeOptedOut: true,
            ...(tags && tags.length > 0 ? { tags } : {}),
          },
          broadcastGroupId
        );
        customerIds = audience.map((a) => a.customerId);
      } else {
        const activeCustomers = await Customer.find({
          tenantId: wf.tenantId,
          isDeleted: { $ne: true },
          optOut: { $ne: true },
        })
          .select('_id')
          .limit(500)
          .lean();
        customerIds = activeCustomers.map((c: any) => String(c._id));
      }

      if (customerIds.length > 0) {
        const enrollRes = await enrollContactsInWorkflow(
          wf.tenantId.toString(),
          wf._id.toString(),
          customerIds,
          {
            triggerEvent: 'repeat_weekly',
            variables: {
              weeklySlot: slotKey,
              ...(broadcastGroupId ? { broadcastGroupId } : {}),
              ...(tagFilter ? { tagFilter } : {}),
            },
          }
        );
        enrolledCustomers += enrollRes.enrolledCount;
      }

      triggeredWorkflows += 1;
    } catch (err: any) {
      console.warn(`[Weekly Scheduler] Failed executing workflow ${wf._id}:`, err.message);
    }
  }

  return {
    scanned: workflows.length,
    triggeredWorkflows,
    enrolledCustomers,
  };
}
