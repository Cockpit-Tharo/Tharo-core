import express, { Router, Request, Response } from 'express';
import { verifyMetaSignature } from '../../core/webhook/webhookRouter';
import { processWeddingInboundWebhook } from '../services/inboundReplyService';
import { getStorageAdapter } from '../adapters';
import { verifyLocalVaultToken } from '../adapters/storage/PrivateR2WeddingAdapter';
import { dispatchDueWeddingMessageJobs, runDailyHostDigestSweep } from '../services/messagingOrchestrator';
import { runWeddingRetentionSweep } from '../services/mediaAndArchiveService';
import { runWeddingAutomationSweep } from '../services/weddingAutomationService';

const router = Router();

function resolveMetaVerifyToken(): string | null {
  if (process.env.META_WEBHOOK_VERIFY_TOKEN) return process.env.META_WEBHOOK_VERIFY_TOKEN;
  return process.env.NODE_ENV === 'production' ? null : 'kernel_verify_token';
}

function resolveCronSecret(): string | null {
  if (process.env.CRON_SECRET) return process.env.CRON_SECRET;
  return process.env.NODE_ENV === 'production' ? null : 'kernel_cron_secret_123';
}

router.get('/webhooks/whatsapp', (req: Request, res: Response) => {
  const expectedToken = resolveMetaVerifyToken();
  if (!expectedToken) {
    return res.status(403).json({ error: 'META_WEBHOOK_VERIFY_TOKEN not configured.' });
  }
  if (req.query['hub.mode'] === 'subscribe' && req.query['hub.verify_token'] === expectedToken) {
    return res.status(200).send(req.query['hub.challenge']);
  }
  return res.status(403).json({ error: 'Invalid webhook verify token.' });
});

router.post('/webhooks/whatsapp', verifyMetaSignature, async (req: Request, res: Response) => {
  res.status(200).send('EVENT_RECEIVED');
  try {
    await processWeddingInboundWebhook(req.body);
  } catch (err: any) {
    console.error('[Wedding Webhook Error]', err.message);
  }
});

/**
 * Local dev private vault upload/download endpoints (active ONLY when Cloudflare R2 env vars aren't set
 * and NEVER in NODE_ENV === 'production'). Requires a short-lived HMAC-signed token & expiry.
 */
router.put(
  '/storage/local-upload',
  express.raw({ type: '*/*', limit: '51mb' }),
  async (req: Request, res: Response) => {
    if (process.env.NODE_ENV === 'production') {
      return res.status(403).json({ error: 'Local storage endpoint is disabled in production.' });
    }
    const key = String(req.query.key || '');
    const exp = String(req.query.exp || '');
    const sig = String(req.query.sig || '');
    const maxBytesRaw = req.query.maxBytes ? String(req.query.maxBytes) : undefined;
    if (!key) return res.status(400).json({ error: 'key query required' });
    if (!verifyLocalVaultToken('upload', key, exp, sig, maxBytesRaw)) {
      return res.status(403).json({ error: 'Invalid or expired local vault upload signature.' });
    }
    const buf = Buffer.isBuffer(req.body) ? req.body : Buffer.from(req.body || '');
    const maxBytes = maxBytesRaw ? Number(maxBytesRaw) : 50 * 1024 * 1024;
    if (Number.isFinite(maxBytes) && maxBytes > 0 && buf.length > maxBytes) {
      return res.status(413).json({
        error: `Upload exceeds signed byte limit (${buf.length} > ${maxBytes}).`,
        code: 'FILE_TOO_LARGE',
      });
    }
    await getStorageAdapter().putBuffer(
      key,
      buf,
      String(req.headers['content-type'] || 'application/octet-stream')
    );
    return res.json({ ok: true, key, sizeBytes: buf.length });
  }
);

router.get('/storage/local-download', async (req: Request, res: Response) => {
  if (process.env.NODE_ENV === 'production') {
    return res.status(403).json({ error: 'Local storage endpoint is disabled in production.' });
  }
  const key = String(req.query.key || '');
  const exp = String(req.query.exp || '');
  const sig = String(req.query.sig || '');
  if (!key) return res.status(400).json({ error: 'key query required' });
  if (!verifyLocalVaultToken('download', key, exp, sig)) {
    return res.status(403).json({ error: 'Invalid or expired local vault download signature.' });
  }
  const stream = await getStorageAdapter().getObjectStream(key);
  if (!stream) return res.status(404).json({ error: 'Object not found.' });
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
  const filename = String(req.query.filename || '').replace(/["\r\n]/g, '');
  if (filename) {
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  }
  stream.pipe(res);
});

/**
 * Direct Wedding cron trigger (also hooked cleanly into shared `/api/cron/dispatch`).
 */
router.post('/cron/tick', async (req: Request, res: Response) => {
  const expectedCronSecret = resolveCronSecret();
  if (!expectedCronSecret) {
    return res.status(503).json({ error: 'CRON_SECRET is not configured in production.' });
  }
  if (req.headers.authorization !== `Bearer ${expectedCronSecret}`) {
    return res.status(401).json({ error: 'Unauthorized cron request.' });
  }
  const [dispatchStats, retentionStats, hostDigestStats, automationStats] = await Promise.all([
    dispatchDueWeddingMessageJobs(50),
    runWeddingRetentionSweep(),
    runDailyHostDigestSweep().catch(() => ({ scannedWeddings: 0, digestsQueued: 0, skippedZeroDelta: 0 })),
    runWeddingAutomationSweep().catch(() => ({ scannedRules: 0, sentCount: 0, skippedCount: 0, failedCount: 0 })),
  ]);
  return res.json({ dispatchStats, retentionStats, hostDigestStats, automationStats });
});

export default router;
