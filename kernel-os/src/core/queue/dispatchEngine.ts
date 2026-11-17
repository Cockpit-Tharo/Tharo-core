import { Request, Response } from 'express';
import ScheduledMessage, { IScheduledMessage } from './ScheduledMessage';
import { sendWhatsAppSmartMessage } from '../messaging/smartInterceptor';
import Customer from '../messaging/Customer';
import BroadcastCampaign from '../campaign/BroadcastCampaign';
import { broadcastRealtimeEvent } from '../events/pusherService';
import { redisLeakyBucketAcquire } from '../resilience/redisClient';
import {
  resumeDelayedWorkflowStep,
  sweepInactiveCustomerWorkflows
} from '../automation/workflowEngine';

const CRON_SECRET = process.env.CRON_SECRET || 'kernel_cron_secret_123';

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

        // Distributed Leaky Bucket Pacer with Dedicated 15% Headroom:
        // Priority <= 2 (OTPs, urgent appointment alerts) access full 80 msg/sec ceiling.
        // Bulk marketing campaigns pace against 85% capacity (68 msg/sec), guaranteeing permanent headroom for transactional delivery.
        const isPriority = (lockedJob.priority ?? 5) <= 2;
        const channelKey = lockedJob.channelPhoneNumberId || 'default_channel';
        const bucketCapacity = isPriority ? 80 : 68;
        const leakRate = isPriority ? 80 : 68;

        const pacerResult = await redisLeakyBucketAcquire(channelKey, bucketCapacity, leakRate);
        if (pacerResult && pacerResult.delayMs > 0) {
          await new Promise(resolve => setTimeout(resolve, Math.min(pacerResult.delayMs, 1000)));
        } else if (i > 0) {
          // Safe 15ms baseline delay between consecutive dispatches
          await new Promise(resolve => setTimeout(resolve, 15));
        }

          try {
            if (lockedJob.payload?.workflowRunId && lockedJob.payload?.nextNodeId) {
              await resumeDelayedWorkflowStep(
                lockedJob.payload.workflowRunId,
                lockedJob.payload.nextNodeId
              );
            } else {
              // Send via Smart Interceptor
              await sendWhatsAppSmartMessage({
                tenantId: lockedJob.tenantId.toString(),
                customerId: lockedJob.customerId.toString(),
                channelId: lockedJob.channelPhoneNumberId,
                templateName: lockedJob.payload.templateName,
                templateLanguage: lockedJob.payload.templateLanguage || 'en',
                templateParams: lockedJob.payload.components,
                customText: lockedJob.payload.customText,
                mediaUrl: lockedJob.payload.mediaUrl,
                interactive: lockedJob.payload.interactive
              });
            }

            // Mark job as sent
            lockedJob.status = 'sent';
            lockedJob.executedAt = new Date();
            await lockedJob.save();

            processedJobs.push(lockedJob._id.toString());

            // Track campaign completion counters if job belongs to a broadcast campaign
            if (lockedJob.campaignId) {
              await updateCampaignProgress(lockedJob.campaignId.toString(), 'sent');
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

    // ── STEP C: SLA BREACH SCANNER (GAP-08) ──────────────────────────────────
    // Scans for open conversations with no agent reply within 30 minutes
    const thirtyMinutesAgo = new Date(now.getTime() - 30 * 60 * 1000);
    const breachedCustomers = await Customer.find({
      chatStatus: 'open',
      slaBreached: { $ne: true },
      lastMessageReceivedAt: { $lt: thirtyMinutesAgo },
      $or: [
        { lastMessageSentAt: { $exists: false } },
        { $expr: { $gt: ['$lastMessageReceivedAt', '$lastMessageSentAt'] } }
      ]
    }).limit(20);

    for (const customer of breachedCustomers) {
      customer.slaBreached = true;
      await customer.save();

      await broadcastRealtimeEvent(customer.tenantId.toString(), 'customer:sla_breached', {
        customerId: customer._id,
        phone: customer.phone,
        name: customer.name,
        lastInteraction: customer.lastInteraction
      });
      console.warn(`[SLA Alert] SLA breached for customer ${customer.phone} (Tenant: ${customer.tenantId})`);
    }

    // ── STEP D: 24-HOUR META SERVICE WINDOW AUTO-EXPIRY ─────────────────────
    const twentyFourHoursAgo = new Date(now.getTime() - 24 * 60 * 60 * 1000);
    await Customer.updateMany(
      {
        chatStatus: 'open',
        lastMessageReceivedAt: { $lt: twentyFourHoursAgo }
      },
      { $set: { chatStatus: 'expired' } }
    );

    // ── STEP E: INACTIVITY WORKFLOW SWEEP ────────────────────────────────────
    let inactiveWorkflowsTriggered = 0;
    try {
      inactiveWorkflowsTriggered = await sweepInactiveCustomerWorkflows();
    } catch (inactErr: any) {
      console.warn('[Cron Inactivity Workflow Error]', inactErr.message);
    }

    return res.status(200).json({
      status: 'completed',
      timestamp: now.toISOString(),
      dispatchedCount: processedJobs.length,
      errorsCount: errors.length,
      recoveredLocksCount: recoveredLocks.modifiedCount,
      slaBreachedCount: breachedCustomers.length,
      inactiveWorkflowsTriggered
    });
  } catch (globalErr: any) {
    console.error('[Queue Fatal Error]:', globalErr);
    return res.status(500).json({ error: globalErr.message });
  }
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

    if (updated && (updated.sentCount + updated.failedCount >= updated.totalRecipients)) {
      updated.status = 'completed';
      updated.completedAt = new Date();
      await updated.save();
      console.log(`[Campaign Engine] Campaign "${updated.name}" marked COMPLETED.`);
    }
  } catch (err: any) {
    console.error(`[Campaign Progress Error] Failed updating campaign ${campaignId}:`, err.message);
  }
}
