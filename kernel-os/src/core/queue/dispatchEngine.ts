import { Request, Response } from 'express';
import ScheduledMessage, { IScheduledMessage } from './ScheduledMessage';
import { sendWhatsAppSmartMessage } from '../messaging/smartInterceptor';
import Customer from '../messaging/Customer';
import BroadcastCampaign from '../campaign/BroadcastCampaign';
import { broadcastRealtimeEvent } from '../events/pusherService';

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

    // ── STEP B: DISPATCH DUE QUEUE JOBS ──────────────────────────────────────
    const dueJobs = await ScheduledMessage.find({
      status: 'pending',
      scheduledAt: { $lte: now }
    })
      .sort({ scheduledAt: 1 })
      .limit(BATCH_SIZE);

    if (dueJobs.length > 0) {
      console.log(`[Queue Dispatcher] Found ${dueJobs.length} due jobs. Processing batch...`);

      for (let i = 0; i < dueJobs.length; i++) {
        const job = dueJobs[i];
        // Pacing delay (50ms per message = max 20 msgs/sec per worker node to protect Meta Quality Rating)
        if (i > 0) {
          await new Promise(resolve => setTimeout(resolve, 50));
        }

        // Atomic lock to guarantee zero duplicate sends under ticker retries
        const lockedJob = await ScheduledMessage.findOneAndUpdate(
          { _id: job._id, status: 'pending' },
          { $set: { status: 'processing', lockedAt: new Date() } },
          { new: true }
        );

        if (!lockedJob) continue; // Another concurrent ticker instance already grabbed it

          try {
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

            if (lockedJob.attempts >= lockedJob.maxAttempts) {
              lockedJob.status = 'failed';
              if (lockedJob.campaignId) {
                await updateCampaignProgress(lockedJob.campaignId.toString(), 'failed');
              }
            } else {
              // Re-queue with exponential backoff (retry after 2 minutes)
              lockedJob.status = 'pending';
              lockedJob.scheduledAt = new Date(Date.now() + 2 * 60 * 1000);
            }
            await lockedJob.save();
            errors.push({ jobId: lockedJob._id, error: sendErr.message });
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

    return res.status(200).json({
      status: 'completed',
      timestamp: now.toISOString(),
      dispatchedCount: processedJobs.length,
      errorsCount: errors.length,
      recoveredLocksCount: recoveredLocks.modifiedCount,
      slaBreachedCount: breachedCustomers.length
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
