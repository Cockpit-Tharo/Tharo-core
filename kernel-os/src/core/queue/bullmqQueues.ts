import { Queue, JobsOptions } from 'bullmq';
import Redis from 'ioredis';

export interface BullMqConnectionConfig {
  host: string;
  port: number;
  username?: string;
  password?: string;
  tls?: Record<string, never>;
  maxRetriesPerRequest: null;
  enableReadyCheck: boolean;
  enableOfflineQueue: boolean;
  connectTimeout: number;
  commandTimeout: number;
}

export const PRIORITY_QUEUE_NAME = 'tharo_priority_transactional';
export const BROADCAST_QUEUE_NAME = 'tharo_bulk_broadcast';
export const WORKFLOW_DELAY_QUEUE_NAME = 'tharo_workflow_delays';
export const INBOUND_WEBHOOK_QUEUE_NAME = 'tharo_inbound_webhooks';

export const BULLMQ_DEFAULT_JOB_OPTIONS: JobsOptions = {
  removeOnComplete: { count: 50, age: 3600 },
  removeOnFail: { count: 100, age: 86400 },
  attempts: 3,
  backoff: { type: 'exponential', delay: 5000 },
};

export const BULLMQ_STREAM_EVENTS_MAXLEN = 200;
const PRODUCER_OP_TIMEOUT_MS = 3000;

let producerRedis: Redis | null = null;
let priorityQueue: Queue | null = null;
let broadcastQueue: Queue | null = null;
let workflowDelayQueue: Queue | null = null;
let inboundWebhookQueue: Queue | null = null;
let initialized = false;
let queueActive = false;
let evictionPolicyChecked = false;

function withTimeout<T>(promise: Promise<T>, ms = PRODUCER_OP_TIMEOUT_MS): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`BullMQ operation timed out after ${ms}ms`)), ms);
    timer.unref?.();
    promise.then(
      (val) => {
        clearTimeout(timer);
        resolve(val);
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      }
    );
  });
}

export function isDedicatedWorkerMode(): boolean {
  return process.env.QUEUE_MODE === 'worker';
}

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
      enableOfflineQueue: false,
      connectTimeout: 5000,
      commandTimeout: 3000,
    };
  } catch {
    return null;
  }
}

export function isBullMqEnabled(): boolean {
  return process.env.BULLMQ_ENABLED === 'true';
}

async function checkRedisMaxmemoryPolicy(client: Redis): Promise<void> {
  if (evictionPolicyChecked) return;
  evictionPolicyChecked = true;
  try {
    const res = (await withTimeout(client.config('GET', 'maxmemory-policy') as Promise<any>, 2000)) as
      | string[]
      | Record<string, string>;
    let policy = '';
    if (Array.isArray(res) && res.length >= 2) {
      policy = String(res[1] || '').toLowerCase();
    } else if (res && typeof res === 'object') {
      policy = String((res as any)['maxmemory-policy'] || '').toLowerCase();
    }
    if (policy && policy !== 'noeviction') {
      console.error(
        `🚨 [BullMQ CRITICAL] Redis maxmemory-policy is "${policy}" (must be "noeviction" for BullMQ). Jobs may be silently evicted under memory pressure!`
      );
    }
  } catch {
    // Some managed Redis providers disallow CONFIG GET; skip silently
  }
}

export function initBullMqQueues(): boolean {
  if (!isBullMqEnabled()) {
    queueActive = false;
    return false;
  }
  if (initialized) return queueActive;
  initialized = true;

  const conn = parseRedisUrlToBullConnection(process.env.REDIS_URL);
  if (!conn) {
    queueActive = false;
    return false;
  }

  try {
    // Share a single ioredis producer connection across all Queue instances to conserve free-tier sockets
    producerRedis = new Redis({
      host: conn.host,
      port: conn.port,
      username: conn.username,
      password: conn.password,
      ...(conn.tls ? { tls: conn.tls } : {}),
      maxRetriesPerRequest: null,
      enableReadyCheck: false,
      enableOfflineQueue: false,
      connectTimeout: conn.connectTimeout,
      commandTimeout: conn.commandTimeout,
      retryStrategy: (times: number) => (times > 5 ? 30000 : Math.min(times * 500, 10000)),
    });

    producerRedis.on('ready', () => {
      queueActive = true;
      if (producerRedis) {
        void checkRedisMaxmemoryPolicy(producerRedis);
      }
    });
    producerRedis.on('error', () => {
      queueActive = false;
    });
    producerRedis.on('close', () => {
      queueActive = false;
    });
    producerRedis.on('end', () => {
      queueActive = false;
    });

    const sharedQueueOpts = {
      connection: producerRedis as any,
      defaultJobOptions: BULLMQ_DEFAULT_JOB_OPTIONS,
      streams: { events: { maxLen: BULLMQ_STREAM_EVENTS_MAXLEN } },
    };

    priorityQueue = new Queue(PRIORITY_QUEUE_NAME, sharedQueueOpts);
    broadcastQueue = new Queue(BROADCAST_QUEUE_NAME, sharedQueueOpts);
    inboundWebhookQueue = new Queue(INBOUND_WEBHOOK_QUEUE_NAME, sharedQueueOpts);
    if (isDedicatedWorkerMode()) {
      workflowDelayQueue = new Queue(WORKFLOW_DELAY_QUEUE_NAME, sharedQueueOpts);
      workflowDelayQueue.on('error', () => {
        queueActive = false;
      });
    }

    priorityQueue.on('error', () => {
      queueActive = false;
    });
    broadcastQueue.on('error', () => {
      queueActive = false;
    });
    inboundWebhookQueue.on('error', () => {
      queueActive = false;
    });

    queueActive = producerRedis.status === 'ready';
  } catch {
    queueActive = false;
    priorityQueue = null;
    broadcastQueue = null;
    workflowDelayQueue = null;
    inboundWebhookQueue = null;
    try {
      producerRedis?.disconnect();
    } catch {
      // ignore
    }
    producerRedis = null;
  }
  return queueActive;
}

export function isBullMqActive(): boolean {
  if (!isBullMqEnabled()) return false;
  if (!initialized) initBullMqQueues();
  return queueActive && Boolean(broadcastQueue) && producerRedis?.status === 'ready';
}

export async function enqueuePriorityJob(scheduledMessageId: string, delayMs = 0): Promise<boolean> {
  if (!isBullMqActive() || !priorityQueue) return false;
  try {
    await withTimeout(
      priorityQueue.add(
        'dispatch-priority-message',
        { scheduledMessageId },
        {
          jobId: `prio_${scheduledMessageId}`,
          ...(delayMs > 0 ? { delay: delayMs } : {}),
        }
      )
    );
    return true;
  } catch {
    return false;
  }
}

export async function enqueueBroadcastJob(scheduledMessageId: string, delayMs = 0): Promise<boolean> {
  if (!isBullMqActive() || !broadcastQueue) return false;
  try {
    await withTimeout(
      broadcastQueue.add(
        'dispatch-scheduled-message',
        { scheduledMessageId },
        {
          jobId: `sched_${scheduledMessageId}`,
          ...(delayMs > 0 ? { delay: delayMs } : {}),
        }
      )
    );
    return true;
  } catch {
    return false;
  }
}

export async function enqueueBroadcastJobsBulk(
  items: Array<{ scheduledMessageId: string; delayMs?: number }>
): Promise<boolean> {
  if (!isBullMqActive() || !broadcastQueue || items.length === 0) return false;
  try {
    await withTimeout(
      broadcastQueue.addBulk(
        items.map((item) => ({
          name: 'dispatch-scheduled-message',
          data: { scheduledMessageId: item.scheduledMessageId },
          opts: {
            jobId: `sched_${item.scheduledMessageId}`,
            ...(item.delayMs && item.delayMs > 0 ? { delay: item.delayMs } : {}),
          },
        }))
      )
    );
    return true;
  } catch {
    return false;
  }
}

export async function enqueueWorkflowDelayJob(scheduledMessageId: string, delayMs = 0): Promise<boolean> {
  if (!isBullMqActive()) return false;
  const targetQueue = isDedicatedWorkerMode() ? workflowDelayQueue : priorityQueue;
  if (!targetQueue) return false;
  try {
    await withTimeout(
      targetQueue.add(
        'resume-workflow-delay',
        { scheduledMessageId },
        {
          jobId: `wf_${scheduledMessageId}`,
          ...(delayMs > 0 ? { delay: delayMs } : {}),
        }
      )
    );
    return true;
  } catch {
    return false;
  }
}

export async function enqueueInboundWebhookJob(webhookInboxId: string): Promise<boolean> {
  if (!isBullMqActive() || !inboundWebhookQueue || !webhookInboxId) return false;
  try {
    await withTimeout(
      inboundWebhookQueue.add(
        'process-inbound-webhook',
        { webhookInboxId },
        { jobId: `wh_${webhookInboxId}` }
      )
    );
    return true;
  } catch {
    return false;
  }
}

export async function removeBullMqJobsByScheduledIds(scheduledMessageIds: string[]): Promise<number> {
  if (!isBullMqActive() || scheduledMessageIds.length === 0) return 0;
  let removed = 0;
  const queues = [broadcastQueue, priorityQueue, workflowDelayQueue].filter(Boolean) as Queue[];
  for (const id of scheduledMessageIds) {
    const candidateJobIds = [`sched_${id}`, `prio_${id}`, `wf_${id}`];
    for (const q of queues) {
      for (const jid of candidateJobIds) {
        try {
          const job = await withTimeout(q.getJob(jid), 1500);
          if (job) {
            await withTimeout(job.remove(), 1500);
            removed++;
          }
        } catch {
          // Non-fatal: MongoDB status check also guards execution
        }
      }
    }
  }
  return removed;
}

export async function closeBullMqQueues(): Promise<void> {
  try {
    await priorityQueue?.close();
    await broadcastQueue?.close();
    await workflowDelayQueue?.close();
    await inboundWebhookQueue?.close();
    if (producerRedis) {
      try {
        await producerRedis.quit();
      } catch {
        producerRedis.disconnect();
      }
    }
  } catch {
    // non-fatal during shutdown
  } finally {
    priorityQueue = null;
    broadcastQueue = null;
    workflowDelayQueue = null;
    inboundWebhookQueue = null;
    producerRedis = null;
    queueActive = false;
    initialized = false;
    evictionPolicyChecked = false;
  }
}
