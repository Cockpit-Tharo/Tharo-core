import { Worker, Job } from 'bullmq';
import {
  BROADCAST_QUEUE_NAME,
  WORKFLOW_DELAY_QUEUE_NAME,
  initBullMqQueues,
  parseRedisUrlToBullConnection,
} from './bullmqQueues';

export type ScheduledJobProcessorFn = (scheduledMessageId: string) => Promise<void>;

let broadcastWorker: Worker | null = null;
let workflowDelayWorker: Worker | null = null;

export function startBullMqWorkers(processScheduledMessage: ScheduledJobProcessorFn): boolean {
  const conn = parseRedisUrlToBullConnection(process.env.REDIS_URL);
  if (!conn) return false;
  if (!initBullMqQueues()) return false;

  if (broadcastWorker && workflowDelayWorker) return true;

  try {
    broadcastWorker = new Worker(
      BROADCAST_QUEUE_NAME,
      async (job: Job<{ scheduledMessageId: string }>) => {
        if (job.data?.scheduledMessageId) {
          await processScheduledMessage(job.data.scheduledMessageId);
        }
      },
      { connection: conn, concurrency: 10 }
    );

    workflowDelayWorker = new Worker(
      WORKFLOW_DELAY_QUEUE_NAME,
      async (job: Job<{ scheduledMessageId: string }>) => {
        if (job.data?.scheduledMessageId) {
          await processScheduledMessage(job.data.scheduledMessageId);
        }
      },
      { connection: conn, concurrency: 10 }
    );

    broadcastWorker.on('error', () => {
      // MongoDB dispatchEngine poller stays active as safety net
    });
    workflowDelayWorker.on('error', () => {
      // MongoDB dispatchEngine poller stays active as safety net
    });
    return true;
  } catch {
    return false;
  }
}

export async function stopBullMqWorkers(): Promise<void> {
  try {
    await broadcastWorker?.close();
    await workflowDelayWorker?.close();
  } catch {
    // ignore
  } finally {
    broadcastWorker = null;
    workflowDelayWorker = null;
  }
}
