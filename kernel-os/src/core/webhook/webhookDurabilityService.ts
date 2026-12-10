import mongoose from 'mongoose';
import WebhookInbox, { IWebhookInbox, WebhookInboxSource } from './WebhookInbox';
import WebhookDeadLetter from './WebhookDeadLetter';

const STALE_LOCK_MS = 5 * 60 * 1000; // 5 minutes
const BASE_BACKOFF_MS = 30 * 1000; // 30 seconds

export function computeBackoffMs(attempt: number): number {
  const exp = Math.max(0, Math.min(attempt - 1, 6));
  return BASE_BACKOFF_MS * Math.pow(2, exp);
}

/**
 * Write-ahead durability: persists raw verified webhook payload into MongoDB
 * BEFORE returning 200 OK to Meta / Cashfree / Razorpay / Stripe.
 */
export async function enqueueWebhookInbox(params: {
  source: WebhookInboxSource;
  rawPayload: any;
  headers?: Record<string, string>;
  tenantId?: string;
  incomingPhoneNumberId?: string;
  idempotencyKey?: string;
}): Promise<IWebhookInbox | null> {
  if (mongoose.connection.readyState !== 1) return null;
  const tenantObjId =
    params.tenantId && mongoose.Types.ObjectId.isValid(params.tenantId)
      ? new mongoose.Types.ObjectId(params.tenantId)
      : undefined;

  return WebhookInbox.create({
    source: params.source,
    tenantId: tenantObjId,
    incomingPhoneNumberId: params.incomingPhoneNumberId,
    idempotencyKey: params.idempotencyKey,
    rawPayload: params.rawPayload,
    headers: params.headers || {},
    status: 'pending',
    attempts: 0,
    maxAttempts: 5,
    nextRetryAt: new Date(),
  });
}

/**
 * Atomically claims and processes a specific WebhookInbox document.
 */
export async function processWebhookInboxById(
  inboxId: string,
  processor: (doc: IWebhookInbox) => Promise<void>
): Promise<{ claimed: boolean; status?: string; error?: string }> {
  const now = new Date();
  const claimed = await WebhookInbox.findOneAndUpdate(
    { _id: inboxId, status: 'pending' },
    { $set: { status: 'processing', lockedAt: now }, $inc: { attempts: 1 } },
    { new: true }
  );
  if (!claimed) return { claimed: false };

  try {
    await processor(claimed);
    await WebhookInbox.updateOne(
      { _id: claimed._id },
      { $set: { status: 'processed', processedAt: new Date(), lastError: undefined }, $unset: { lockedAt: 1 } }
    );
    return { claimed: true, status: 'processed' };
  } catch (err: any) {
    const errMsg = err?.message || 'Webhook processing failed';
    const exhausted = claimed.attempts >= claimed.maxAttempts;
    if (exhausted) {
      await WebhookInbox.updateOne(
        { _id: claimed._id },
        { $set: { status: 'failed', lastError: errMsg }, $unset: { lockedAt: 1 } }
      );
      await WebhookDeadLetter.create({
        tenantId: claimed.tenantId,
        source: claimed.source,
        rawPayload: claimed.rawPayload,
        headers: claimed.headers || {},
        incomingPhoneNumberId: claimed.incomingPhoneNumberId,
        status: 'pending_replay',
        errorMessage: errMsg,
        nextRetryAt: new Date(Date.now() + BASE_BACKOFF_MS),
      }).catch(() => {});
    } else {
      await WebhookInbox.updateOne(
        { _id: claimed._id },
        {
          $set: {
            status: 'pending',
            lastError: errMsg,
            nextRetryAt: new Date(Date.now() + computeBackoffMs(claimed.attempts)),
          },
          $unset: { lockedAt: 1 },
        }
      );
    }
    return { claimed: true, status: exhausted ? 'failed' : 'retry_scheduled', error: errMsg };
  }
}

/**
 * Sweeps due pending (or stale-locked) WebhookInbox rows with atomic claim.
 */
export async function processDueWebhookInbox(
  processors: Partial<Record<WebhookInboxSource, (doc: IWebhookInbox) => Promise<void>>>,
  limit = 25
): Promise<{ processed: number; failed: number }> {
  if (mongoose.connection.readyState !== 1) return { processed: 0, failed: 0 };
  const now = new Date();
  const staleCutoff = new Date(now.getTime() - STALE_LOCK_MS);
  let processed = 0;
  let failed = 0;

  for (let i = 0; i < limit; i++) {
    const claimed = await WebhookInbox.findOneAndUpdate(
      {
        $or: [
          { status: 'pending', nextRetryAt: { $lte: now } },
          { status: 'processing', lockedAt: { $lte: staleCutoff } },
        ],
      },
      { $set: { status: 'processing', lockedAt: now }, $inc: { attempts: 1 } },
      { sort: { nextRetryAt: 1, createdAt: 1 }, new: true }
    );
    if (!claimed) break;

    const handler = processors[claimed.source];
    if (!handler) {
      await WebhookInbox.updateOne(
        { _id: claimed._id },
        { $set: { status: 'failed', lastError: `No processor registered for source "${claimed.source}"` }, $unset: { lockedAt: 1 } }
      );
      failed++;
      continue;
    }

    try {
      await handler(claimed);
      await WebhookInbox.updateOne(
        { _id: claimed._id },
        { $set: { status: 'processed', processedAt: new Date(), lastError: undefined }, $unset: { lockedAt: 1 } }
      );
      processed++;
    } catch (err: any) {
      const errMsg = err?.message || 'Webhook inbox replay failed';
      const exhausted = claimed.attempts >= claimed.maxAttempts;
      if (exhausted) {
        await WebhookInbox.updateOne(
          { _id: claimed._id },
          { $set: { status: 'failed', lastError: errMsg }, $unset: { lockedAt: 1 } }
        );
        await WebhookDeadLetter.create({
          tenantId: claimed.tenantId,
          source: claimed.source,
          rawPayload: claimed.rawPayload,
          headers: claimed.headers || {},
          incomingPhoneNumberId: claimed.incomingPhoneNumberId,
          status: 'pending_replay',
          errorMessage: errMsg,
          nextRetryAt: new Date(Date.now() + BASE_BACKOFF_MS),
        }).catch(() => {});
      } else {
        await WebhookInbox.updateOne(
          { _id: claimed._id },
          {
            $set: {
              status: 'pending',
              lastError: errMsg,
              nextRetryAt: new Date(Date.now() + computeBackoffMs(claimed.attempts)),
            },
            $unset: { lockedAt: 1 },
          }
        );
      }
      failed++;
    }
  }

  return { processed, failed };
}

/**
 * Automated bounded backoff replay job for WebhookDeadLetter with atomic locking.
 */
export async function replayDueWebhookDeadLetters(
  processor: (record: any) => Promise<void>,
  limit = 15
): Promise<{ replayed: number; failed: number; unresolvable: number }> {
  if (mongoose.connection.readyState !== 1) return { replayed: 0, failed: 0, unresolvable: 0 };
  const now = new Date();
  const staleCutoff = new Date(now.getTime() - STALE_LOCK_MS);
  let replayed = 0;
  let failed = 0;
  let unresolvable = 0;

  for (let i = 0; i < limit; i++) {
    const claimed = await WebhookDeadLetter.findOneAndUpdate(
      {
        $or: [
          { status: 'pending_replay', $or: [{ nextRetryAt: { $lte: now } }, { nextRetryAt: { $exists: false } }] },
          { status: 'processing', lockedAt: { $lte: staleCutoff } },
        ],
      },
      { $set: { status: 'processing', lockedAt: now, lastRetryAt: now }, $inc: { retryCount: 1 } },
      { sort: { nextRetryAt: 1, createdAt: 1 }, new: true }
    );
    if (!claimed) break;

    try {
      await processor(claimed);
      await WebhookDeadLetter.updateOne(
        { _id: claimed._id },
        { $set: { status: 'replayed', resolvedAt: new Date() }, $unset: { lockedAt: 1 } }
      );
      replayed++;
    } catch (err: any) {
      const errMsg = err?.message || 'Dead letter replay failed';
      const isExhausted = claimed.retryCount >= claimed.maxRetries;
      await WebhookDeadLetter.updateOne(
        { _id: claimed._id },
        {
          $set: {
            status: isExhausted ? 'unresolvable' : 'pending_replay',
            errorMessage: errMsg,
            ...(isExhausted ? {} : { nextRetryAt: new Date(Date.now() + computeBackoffMs(claimed.retryCount)) }),
          },
          $unset: { lockedAt: 1 },
        }
      );
      if (isExhausted) unresolvable++;
      else failed++;
    }
  }

  return { replayed, failed, unresolvable };
}
