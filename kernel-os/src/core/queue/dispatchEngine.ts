import mongoose from 'mongoose';
import { Request, Response } from 'express';
import ScheduledMessage, { IScheduledMessage } from './ScheduledMessage';
import { sendWhatsAppSmartMessage } from '../messaging/smartInterceptor';
import Customer from '../messaging/Customer';
import Message from '../messaging/Message';
import Tenant from '../tenant/Tenant';
import User from '../auth/User';
import { createSystemTimelineEvent } from '../messaging/leadRoutingService';
import BroadcastCampaign from '../campaign/BroadcastCampaign';
import { broadcastRealtimeEvent } from '../events/pusherService';
import { emitTenantEvent } from '../events/realtimeEventHub';
import { redisLeakyBucketAcquire } from '../resilience/redisClient';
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
import { systemLogService, SystemEventLog } from '../logging';

const CRON_SECRET = process.env.CRON_SECRET || 'kernel_cron_secret_123';
const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;

function getIstDateParts(date: Date): { year: number; month: number; day: number; hour: number; minute: number } {
  const istDate = new Date(date.getTime() + IST_OFFSET_MS);
  return {
    year: istDate.getUTCFullYear(),
    month: istDate.getUTCMonth(),
    day: istDate.getUTCDate(),
    hour: istDate.getUTCHours(),
    minute: istDate.getUTCMinutes()
  };
}

function getNext0900Ist(fromDate: Date): Date {
  const { year, month, day, hour } = getIstDateParts(fromDate);
  // Hours 0..8 -> today 09:00 IST; hours 21..23 -> tomorrow 09:00 IST
  const targetDay = hour >= 21 ? day + 1 : day;
  return new Date(Date.UTC(year, month, targetDay, 9, 0, 0, 0) - IST_OFFSET_MS);
}

/**
 * Atomic Serverless Dispatcher & Maintenance Engine
 * Triggered every 1 minute by cron-job.org or Cloudflare Worker.
 * Method: POST /api/cron/dispatch
 * Header: Authorization: Bearer <CRON_SECRET>
 */
export async function handleCronDispatch(req: Request, res: Response) {
  // 1. Verify Authorization Header
  const authHeader = req.headers.authorization;
  if (!authHeader || authHeader !== `Bearer ${CRON_SECRET}`) {
    console.warn('[Cron Security Alert] Unauthorized trigger attempt on /api/cron/dispatch');
    return res.status(401).json({ error: 'Unauthorized cron dispatch request' });
  }

  const now = new Date();
  const BATCH_SIZE = 50;
  const processedJobs: string[] = [];
  const errors: any[] = [];

  try {
    // ── STEP A: DEADLOCK AUTO-RECOVERY (Release Stale Locks > 5 mins) ─────────
    const fiveMinutesAgo = new Date(now.getTime() - 5 * 60 * 1000);
    const recoveredLocks = await ScheduledMessage.updateMany(
      { status: 'processing', lockedAt: { $lt: fiveMinutesAgo } },
      { $set: { status: 'pending' }, $unset: { lockedAt: 1 } }
    );
    if (recoveredLocks.modifiedCount > 0) {
      console.log(`[Queue Recovery] Unlocked ${recoveredLocks.modifiedCount} stale crashed jobs.`);
    }

    // ── STEP B: DISPATCH DUE QUEUE JOBS (Fair-Share Round-Robin + Multi-Priority) ──
    const rawDueJobs = await ScheduledMessage.aggregate([
      {
        $match: {
          status: 'pending',
          scheduledAt: { $lte: now }
        }
      },
      {
        $sort: {
          priority: 1,      // Priority first: OTP & Transactional alerts take precedence
          scheduledAt: 1    // Oldest scheduled first
        }
      },
      {
        $group: {
          _id: '$tenantId',
          jobs: { $push: '$$ROOT' }
        }
      },
      {
        // Fair-share slice: max 15 jobs per tenant per batch to prevent single-tenant head-of-line blocking
        $project: {
          tenantJobs: { $slice: ['$jobs', 15] }
        }
      },
      {
        $unwind: '$tenantJobs'
      },
      {
        $replaceRoot: { newRoot: '$tenantJobs' }
      },
      {
        $limit: BATCH_SIZE
      }
    ]);

    const dueJobs = rawDueJobs.map(doc => ScheduledMessage.hydrate(doc));

    if (dueJobs.length > 0) {
      console.log(`[Queue Dispatcher] Found ${dueJobs.length} due jobs. Processing batch...`);

      for (let i = 0; i < dueJobs.length; i++) {
        const job = dueJobs[i];

        // Atomic lock to guarantee zero duplicate sends under ticker retries
        const lockedJob = await ScheduledMessage.findOneAndUpdate(
          { _id: job._id, status: 'pending' },
          { $set: { status: 'processing', lockedAt: new Date() } },
          { new: true }
        );

        if (!lockedJob) continue; // Another concurrent ticker instance already grabbed it

        // ── IN-CHAT @REMIND ALARM DISPATCH (No external Meta call) ──
        if (lockedJob.jobType === 'reminder') {
          try {
            const reminderBody =
              lockedJob.payload?.reminderText ||
              lockedJob.payload?.customText ||
              'Follow up on conversation';
            const cust = await Customer.findById(lockedJob.customerId).select('name phone').lean();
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
                customerId: lockedJob.customerId.toString(),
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
                  customerId: lockedJob.customerId.toString(),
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
          } catch (remErr: any) {
            lockedJob.status = 'failed';
            lockedJob.lockedAt = undefined;
            lockedJob.lastError = remErr.message;
            await lockedJob.save();
          }
          continue;
        }

        // ── BROADCAST CAMPAIGN GUARD: Pause, Cancel, Quiet Hours (IST 09:00–21:00) & Status Transition ──
        if (lockedJob.jobType === 'broadcast' && lockedJob.campaignId) {
          const parentCampaign = await BroadcastCampaign.findById(lockedJob.campaignId)
            .select('status pacing startedAt name')
            .lean();

          if (!parentCampaign || parentCampaign.status === 'cancelled') {
            lockedJob.status = 'cancelled';
            lockedJob.lockedAt = undefined;
            await lockedJob.save();
            continue;
          }

          if (parentCampaign.status === 'paused') {
            lockedJob.status = 'pending';
            lockedJob.lockedAt = undefined;
            lockedJob.scheduledAt = new Date(Date.now() + 60 * 1000);
            await lockedJob.save();
            continue;
          }

          if (parentCampaign.pacing?.quietHoursEnabled) {
            const { hour: istHour } = getIstDateParts(now);
            if (istHour < 9 || istHour >= 21) {
              const nextMorningIst = getNext0900Ist(now);
              lockedJob.status = 'pending';
              lockedJob.lockedAt = undefined;
              lockedJob.scheduledAt = nextMorningIst;
              await lockedJob.save();
              console.log(
                `[Queue Quiet Hours] Deferred broadcast job ${lockedJob._id} (campaign "${parentCampaign.name}") to next 09:00 IST (${nextMorningIst.toISOString()}).`
              );
              continue;
            }
          }

          if (parentCampaign.status === 'scheduled') {
            await BroadcastCampaign.updateOne(
              { _id: parentCampaign._id, status: 'scheduled' },
              { $set: { status: 'running', startedAt: parentCampaign.startedAt || new Date() } }
            );
          }
        }

        // Distributed Leaky Bucket Pacer with Dedicated 15% Headroom:
        // Priority <= 2 (OTPs, urgent appointment alerts) access full 80 msg/sec ceiling.
        // Bulk marketing campaigns pace against 85% capacity (68 msg/sec), guaranteeing permanent headroom for transactional delivery.
        const isPriority = (lockedJob.priority ?? 5) <= 2;
        const channelKey = lockedJob.channelPhoneNumberId || 'default_channel';
        let channelMpsLimit = isPriority ? 80 : 68;
        if (lockedJob.channelPhoneNumberId) {
          const chTenant = await Tenant.findById(lockedJob.tenantId).select('channels').lean();
          const matchedCh = (chTenant as any)?.channels?.find(
            (c: any) =>
              c.phoneNumberId === lockedJob.channelPhoneNumberId ||
              c.channelId === lockedJob.channelPhoneNumberId
          );
          if (matchedCh?.connectionMode === 'coex' || Number(matchedCh?.throughputMps) > 0) {
            const cap = Number(matchedCh.throughputMps || (matchedCh.connectionMode === 'coex' ? 15 : 80));
            channelMpsLimit = isPriority ? cap : Math.max(5, Math.min(68, cap));
          }
        }
        const bucketCapacity = channelMpsLimit;
        const leakRate = channelMpsLimit;

        const pacerResult = await redisLeakyBucketAcquire(channelKey, bucketCapacity, leakRate);
        if (pacerResult && pacerResult.delayMs > 0) {
          await new Promise(resolve => setTimeout(resolve, Math.min(pacerResult.delayMs, 1000)));
        } else if (i > 0) {
          // Safe 15ms baseline delay between consecutive dispatches
          await new Promise(resolve => setTimeout(resolve, 15));
        }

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
              // Send via Smart Interceptor
              const sendRes = await sendWhatsAppSmartMessage({
                tenantId: lockedJob.tenantId.toString(),
                customerId: lockedJob.customerId.toString(),
                channelId: lockedJob.channelPhoneNumberId,
                templateName: lockedJob.payload.templateName,
                templateLanguage: lockedJob.payload.templateLanguage || 'en',
                templateParams: lockedJob.payload.components,
                customText: lockedJob.payload.customText,
                mediaUrl: lockedJob.payload.mediaUrl,
                interactive: lockedJob.payload.interactive,
                menuContext: lockedJob.payload.menuContext
              });
              dispatchWamid = sendRes?.wamid;
            }

            // Mark job as sent
            lockedJob.status = 'sent';
            lockedJob.deliveryStatus = 'sent';
            if (dispatchWamid) lockedJob.whatsappMessageId = dispatchWamid;
            lockedJob.executedAt = new Date();
            await lockedJob.save();

            processedJobs.push(lockedJob._id.toString());

            // Track campaign completion counters if job belongs to a broadcast campaign
            if (lockedJob.campaignId) {
              await updateCampaignProgress(lockedJob.campaignId.toString(), 'sent');
              if (lockedJob.payload?.abVariant === 'A' || lockedJob.payload?.abVariant === 'B') {
                const statField = lockedJob.payload.abVariant === 'A' ? 'abTest.stats.aSent' : 'abTest.stats.bSent';
                await BroadcastCampaign.updateOne(
                  { _id: lockedJob.campaignId },
                  { $inc: { [statField]: 1 } }
                ).catch(() => {});
              }
            }
          } catch (sendErr: any) {
            console.error(`[Queue Error] Job ${lockedJob._id} failed:`, sendErr.message);

            lockedJob.attempts += 1;
            lockedJob.lastError = sendErr.message;

            const isCircuitBreaker = sendErr.message.includes('Circuit breaker') || sendErr.message.includes('halted on channel');

            if (lockedJob.attempts >= lockedJob.maxAttempts) {
              lockedJob.status = 'failed';
              if (lockedJob.campaignId) {
                await updateCampaignProgress(lockedJob.campaignId.toString(), 'failed');
              }
            } else {
              // Re-queue with exponential backoff (retry after 2 minutes)
              lockedJob.status = 'pending';
              lockedJob.scheduledAt = new Date(Date.now() + (isCircuitBreaker ? 5 * 60 * 1000 : 2 * 60 * 1000));
            }
            await lockedJob.save();
            errors.push({ jobId: lockedJob._id, error: sendErr.message });

            // High-Scale Fail-Fast: If channel circuit breaker tripped, pause the batch to protect remaining jobs
            if (isCircuitBreaker) {
              console.warn('[Queue Engine] Channel circuit breaker tripped. Pausing remaining batch execution.');
              break;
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
      { $set: { chatStatus: 'expired' } }
    );

    // Auto-reopen snoozed inbox conversations when snoozedUntil expires
    const dueSnoozed = await Customer.find({
      snoozedUntil: { $lte: now },
      isDeleted: { $ne: true },
    })
      .select('_id tenantId name phone')
      .limit(100)
      .lean();
    if (dueSnoozed.length > 0) {
      await Customer.updateMany(
        { _id: { $in: dueSnoozed.map((c: any) => c._id) } },
        { $unset: { snoozedUntil: 1, snoozeReason: 1 }, $set: { needsReply: true } }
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

    // ── STEP F: DENTAL CLINIC AUTOMATED SWEEPS ───────────────────────────────
    let dentalSweeps: DentalClinicSweepSummary | null = null;
    try {
      dentalSweeps = await runDentalClinicSweeps();
    } catch (dentalErr: any) {
      console.warn('[Cron Dental Sweeps Error]', dentalErr.message);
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
      const [dispatchStats, retentionStats] = await Promise.all([
        dispatchDueWeddingMessageJobs(50),
        runWeddingRetentionSweep(now)
      ]);
      weddingSweeps = { ...dispatchStats, ...retentionStats };
    } catch (wedErr: any) {
      console.warn('[Cron Wedding Sweeps Warning]', wedErr.message);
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
      weddingSweeps
    });
  } catch (globalErr: any) {
    console.error('[Queue Fatal Error]:', globalErr);
    return res.status(500).json({ error: globalErr.message });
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

const lastInventoryDigestByTenant = new Map<string, string>();
const lastOverdueClaimAlertByKey = new Map<string, string>();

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
  } catch {
    await Message.create({
      tenantId: tenantObjId,
      customerId: customer._id,
      senderType: 'system',
      direction: 'outbound',
      messageType: 'text',
      status: 'sent',
      content: text,
      whatsappMessageId: `wamid.sweep_${Date.now()}_${Math.floor(Math.random() * 1000)}`
    });
    customer.lastMessageSentAt = new Date();
    customer.lastInteraction = new Date();
    await customer.save();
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
        const cust = appt.customerId && mongoose.Types.ObjectId.isValid(appt.customerId)
          ? await Customer.findById(appt.customerId)
          : await Customer.findOne({ tenantId: new mongoose.Types.ObjectId(appt.tenantId), phone: appt.patientPhone });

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

  // 5. Low-Stock & 30-Day Expiry Admin Digest + Workflow Triggers
  const [lowStockItems, expiringItems] = await Promise.all([
    DentalInventoryItem.find({
      ...tenantFilter,
      $expr: { $lte: ['$currentStock', '$minAlertThreshold'] }
    }).lean(),
    DentalInventoryItem.find({
      ...tenantFilter,
      expiryDate: { $exists: true, $ne: null, $lte: in30Days }
    }).lean()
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
      const cust = claim.customerId && mongoose.Types.ObjectId.isValid(claim.customerId)
        ? await Customer.findById(claim.customerId)
        : await Customer.findOne({ tenantId: new mongoose.Types.ObjectId(claim.tenantId), phone: claim.patientPhone });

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

/**
 * Helper: Increments campaign counters and auto-marks completed
 */
async function updateCampaignProgress(campaignId: string, type: 'sent' | 'failed') {
  try {
    const incObj = type === 'sent' ? { sentCount: 1 } : { failedCount: 1 };
    const updated = await BroadcastCampaign.findByIdAndUpdate(
      campaignId,
      { $inc: incObj },
      { new: true }
    );

    if (updated && updated.status !== 'cancelled' && (updated.sentCount + updated.failedCount >= updated.totalRecipients)) {
      updated.status = 'completed';
      updated.completedAt = new Date();
      await updated.save();
      await broadcastRealtimeEvent(updated.tenantId.toString(), 'campaign:completed', {
        campaignId: updated._id.toString(),
        name: updated.name,
        totalRecipients: updated.totalRecipients,
        sentCount: updated.sentCount,
        failedCount: updated.failedCount,
      });
      console.log(`[Campaign Engine] Campaign "${updated.name}" marked COMPLETED.`);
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
  );
  if (!lockedJob) return;

  try {
    let dispatchWamid: string | undefined;
    if (lockedJob.payload?.workflowRunId && lockedJob.payload?.nextNodeId) {
      await resumeDelayedWorkflowStep(lockedJob.payload.workflowRunId, lockedJob.payload.nextNodeId);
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
      const sendRes = await sendWhatsAppSmartMessage({
        tenantId: lockedJob.tenantId.toString(),
        customerId: lockedJob.customerId.toString(),
        channelId: lockedJob.channelPhoneNumberId,
        templateName: lockedJob.payload.templateName,
        templateLanguage: lockedJob.payload.templateLanguage || 'en',
        templateParams: lockedJob.payload.components,
        customText: lockedJob.payload.customText,
        mediaUrl: lockedJob.payload.mediaUrl,
        interactive: lockedJob.payload.interactive,
        menuContext: lockedJob.payload.menuContext,
      });
      dispatchWamid = sendRes?.wamid;
    }

    lockedJob.status = 'sent';
    lockedJob.deliveryStatus = 'sent';
    if (dispatchWamid) lockedJob.whatsappMessageId = dispatchWamid;
    lockedJob.executedAt = new Date();
    await lockedJob.save();

    if (lockedJob.campaignId) {
      await updateCampaignProgress(lockedJob.campaignId.toString(), 'sent');
      if (lockedJob.payload?.abVariant === 'A' || lockedJob.payload?.abVariant === 'B') {
        const statField = lockedJob.payload.abVariant === 'A' ? 'abTest.stats.aSent' : 'abTest.stats.bSent';
        await BroadcastCampaign.updateOne(
          { _id: lockedJob.campaignId },
          { $inc: { [statField]: 1 } }
        ).catch(() => {});
      }
    }
  } catch (err: any) {
    lockedJob.attempts += 1;
    lockedJob.lastError = err?.message || 'Worker execution failed';
    if (lockedJob.attempts >= lockedJob.maxAttempts) {
      lockedJob.status = 'failed';
      if (lockedJob.campaignId) {
        await updateCampaignProgress(lockedJob.campaignId.toString(), 'failed');
      }
    } else {
      lockedJob.status = 'pending';
      lockedJob.scheduledAt = new Date(Date.now() + 2 * 60 * 1000);
    }
    await lockedJob.save();
  }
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
  });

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
