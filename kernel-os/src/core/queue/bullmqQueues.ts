import { Queue } from 'bullmq';

export interface BullMqConnectionConfig {
  host: string;
  port: number;
  username?: string;
  password?: string;
  tls?: Record<string, never>;
  maxRetriesPerRequest: null;
  enableReadyCheck: boolean;
}

export const BROADCAST_QUEUE_NAME = 'tharo_broadcast_dispatch';
export const WORKFLOW_DELAY_QUEUE_NAME = 'tharo_workflow_delays';

let broadcastQueue: Queue | null = null;
let workflowDelayQueue: Queue | null = null;
let initialized = false;
let queueActive = false;

export function parseRedisUrlToBullConnection(rawUrl?: string): BullMqConnectionConfig | null {
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed) return null;
  try {
    const u = new URL(trimmed);
    const port = Number(u.port || (u.protocol === 'rediss:' ? '6380' : '6379'));
    return {
      host: u.hostname || '127.0.0.1',
      port: Number.isFinite(port) && port > 0 ? port : 6379,
      ...(u.username ? { username: decodeURIComponent(u.username) } : {}),
      ...(u.password ? { password: decodeURIComponent(u.password) } : {}),
      ...(u.protocol === 'rediss:' ? { tls: {} } : {}),
      maxRetriesPerRequest: null,
      enableReadyCheck: false,
    };
  } catch {
    return null;
  }
}

export function initBullMqQueues(): boolean {
  if (initialized) return queueActive;
  initialized = true;

  const conn = parseRedisUrlToBullConnection(process.env.REDIS_URL);
  if (!conn) {
    queueActive = false;
    return false;
  }

  try {
    broadcastQueue = new Queue(BROADCAST_QUEUE_NAME, {
      connection: conn,
      defaultJobOptions: {
        removeOnComplete: 500,
        removeOnFail: 500,
        attempts: 3,
        backoff: { type: 'exponential', delay: 5000 },
      },
    });
    workflowDelayQueue = new Queue(WORKFLOW_DELAY_QUEUE_NAME, {
      connection: conn,
      defaultJobOptions: {
        removeOnComplete: 500,
        removeOnFail: 500,
        attempts: 3,
        backoff: { type: 'exponential', delay: 5000 },
      },
    });
    broadcastQueue.on('error', () => {
      queueActive = false;
    });
    workflowDelayQueue.on('error', () => {
      queueActive = false;
    });
    queueActive = true;
  } catch {
    queueActive = false;
    broadcastQueue = null;
    workflowDelayQueue = null;
  }
  return queueActive;
}

export function isBullMqActive(): boolean {
  if (!initialized) initBullMqQueues();
  return queueActive && Boolean(broadcastQueue);
}

export async function enqueueBroadcastJob(scheduledMessageId: string, delayMs = 0): Promise<boolean> {
  if (!isBullMqActive() || !broadcastQueue) return false;
  try {
    await broadcastQueue.add(
      'dispatch-scheduled-message',
      { scheduledMessageId },
      {
        jobId: `sched_${scheduledMessageId}`,
        ...(delayMs > 0 ? { delay: delayMs } : {}),
      }
    );
    return true;
  } catch {
    return false;
  }
}

export async function enqueueWorkflowDelayJob(scheduledMessageId: string, delayMs = 0): Promise<boolean> {
  if (!isBullMqActive() || !workflowDelayQueue) return false;
  try {
    await workflowDelayQueue.add(
      'resume-workflow-delay',
      { scheduledMessageId },
      {
        jobId: `wf_${scheduledMessageId}`,
        ...(delayMs > 0 ? { delay: delayMs } : {}),
      }
    );
    return true;
  } catch {
    return false;
  }
}

export async function closeBullMqQueues(): Promise<void> {
  try {
    await broadcastQueue?.close();
    await workflowDelayQueue?.close();
  } catch {
    // non-fatal during shutdown
  } finally {
    broadcastQueue = null;
    workflowDelayQueue = null;
    queueActive = false;
    initialized = false;
  }
}
