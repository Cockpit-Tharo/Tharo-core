import { Worker, Job } from 'bullmq';
import {
  PRIORITY_QUEUE_NAME,
  BROADCAST_QUEUE_NAME,
  WORKFLOW_DELAY_QUEUE_NAME,
  INBOUND_WEBHOOK_QUEUE_NAME,
  initBullMqQueues,
  isBullMqEnabled,
  isDedicatedWorkerMode,
  parseRedisUrlToBullConnection,
} from './bullmqQueues';

export type ScheduledJobProcessorFn = (scheduledMessageId: string) => Promise<void>;
export type InboundWebhookProcessorFn = (webhookInboxId: string) => Promise<void>;

let priorityWorker: Worker | null = null;
let broadcastWorker: Worker | null = null;
let workflowDelayWorker: Worker | null = null;
let inboundWebhookWorker: Worker | null = null;

export function startBullMqWorkers(
  processScheduledMessage: ScheduledJobProcessorFn,
  processInboundWebhook?: InboundWebhookProcessorFn
): boolean {
  if (!isBullMqEnabled()) return false;
  const conn = parseRedisUrlToBullConnection(process.env.REDIS_URL);
  if (!conn) return false;
  initBullMqQueues();

  if (priorityWorker && broadcastWorker) return true;

  try {
    // Priority Transactional Worker (OTPs, bookings, interactive replies, and consolidated workflow delays)
    priorityWorker = new Worker(
      PRIORITY_QUEUE_NAME,
      async (job: Job<{ scheduledMessageId: string }>) => {
        if (job.data?.scheduledMessageId) {
          await processScheduledMessage(job.data.scheduledMessageId);
        }
      },
      { connection: conn, concurrency: 10 }
    );
    priorityWorker.on('error', () => {
      // MongoDB dispatchEngine poller stays active as safety net
    });

    // Bulk Broadcast Worker (lower concurrency to preserve 20-25% WABA MPS headroom for transactional traffic)
    broadcastWorker = new Worker(
      BROADCAST_QUEUE_NAME,
      async (job: Job<{ scheduledMessageId: string }>) => {
        if (job.data?.scheduledMessageId) {
          await processScheduledMessage(job.data.scheduledMessageId);
        }
      },
      { connection: conn, concurrency: isDedicatedWorkerMode() ? 8 : 5 }
    );
    broadcastWorker.on('error', () => {
      // MongoDB dispatchEngine poller stays active as safety net
    });

    // Dedicated Inbound Meta Webhook Worker (isolates large Coex history/app-state bursts from HTTP thread)
    if (processInboundWebhook) {
      inboundWebhookWorker = new Worker(
        INBOUND_WEBHOOK_QUEUE_NAME,
        async (job: Job<{ webhookInboxId: string }>) => {
          if (job.data?.webhookInboxId) {
            await processInboundWebhook(job.data.webhookInboxId);
          }
        },
        { connection: conn, concurrency: isDedicatedWorkerMode() ? 8 : 3 }
      );
      inboundWebhookWorker.on('error', () => {
        // WebhookInbox recovery sweeper remains active as safety net
      });
    }

    // Dedicated Workflow Delay Worker only in multi-process QUEUE_MODE=worker
    if (isDedicatedWorkerMode()) {
      workflowDelayWorker = new Worker(
        WORKFLOW_DELAY_QUEUE_NAME,
        async (job: Job<{ scheduledMessageId: string }>) => {
          if (job.data?.scheduledMessageId) {
            await processScheduledMessage(job.data.scheduledMessageId);
          }
        },
        { connection: conn, concurrency: 10 }
      );
      workflowDelayWorker.on('error', () => {
        // MongoDB dispatchEngine poller stays active as safety net
      });
    }

    return true;
  } catch {
    return false;
  }
}

export async function stopBullMqWorkers(): Promise<void> {
  try {
    await priorityWorker?.close();
    await broadcastWorker?.close();
    await workflowDelayWorker?.close();
    await inboundWebhookWorker?.close();
  } catch {
    // ignore
  } finally {
    priorityWorker = null;
    broadcastWorker = null;
    workflowDelayWorker = null;
    inboundWebhookWorker = null;
  }
}
