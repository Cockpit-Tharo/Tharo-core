import express, { Router, Request, Response } from 'express';
import { verifyMetaSignature } from '../../core/webhook/webhookRouter';
import { processWeddingInboundWebhook } from '../services/inboundReplyService';
import { getStorageAdapter } from '../adapters';
import { dispatchDueWeddingMessageJobs } from '../services/messagingOrchestrator';
import { runWeddingRetentionSweep } from '../services/mediaAndArchiveService';

const router = Router();

const META_VERIFY_TOKEN = process.env.META_WEBHOOK_VERIFY_TOKEN || 'kernel_verify_token';
const CRON_SECRET = process.env.CRON_SECRET || 'kernel_cron_secret_123';

router.get('/webhooks/whatsapp', (req: Request, res: Response) => {
  if (req.query['hub.mode'] === 'subscribe' && req.query['hub.verify_token'] === META_VERIFY_TOKEN) {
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
 * Local dev private vault upload/download endpoints (active when Cloudflare R2 env vars aren't set).
 */
router.put(
  '/storage/local-upload',
  express.raw({ type: '*/*', limit: '50mb' }),
  async (req: Request, res: Response) => {
    const key = String(req.query.key || '');
    if (!key) return res.status(400).json({ error: 'key query required' });
    const buf = Buffer.isBuffer(req.body) ? req.body : Buffer.from(req.body || '');
    await getStorageAdapter().putBuffer(
      key,
      buf,
      String(req.headers['content-type'] || 'application/octet-stream')
    );
    return res.json({ ok: true, key });
  }
);

router.get('/storage/local-download', async (req: Request, res: Response) => {
  const key = String(req.query.key || '');
  if (!key) return res.status(400).json({ error: 'key query required' });
  const stream = await getStorageAdapter().getObjectStream(key);
  if (!stream) return res.status(404).json({ error: 'Object not found.' });
  stream.pipe(res);
});

/**
 * Direct Wedding cron trigger (also hooked cleanly into shared `/api/cron/dispatch`).
 */
router.post('/cron/tick', async (req: Request, res: Response) => {
  if (req.headers.authorization !== `Bearer ${CRON_SECRET}`) {
    return res.status(401).json({ error: 'Unauthorized cron request.' });
  }
  const [dispatchStats, retentionStats] = await Promise.all([
    dispatchDueWeddingMessageJobs(50),
    runWeddingRetentionSweep(),
  ]);
  return res.json({ dispatchStats, retentionStats });
});

export default router;
