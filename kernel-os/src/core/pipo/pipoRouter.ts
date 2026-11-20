import { Router, Request, Response } from 'express';
import multer from 'multer';
import Tenant from '../tenant/Tenant';
import PipoAuditLog from './PipoAuditLog';
import { transcribeAudioWithGroq } from './pipoTranscriber';
import { parsePipoVoiceIntent } from './pipoParser';
import { executePipoCommand, revertPipoAction } from './pipoExecutor';

const router = Router();
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 15 * 1024 * 1024 }, // 15MB audio limit
});

/**
 * POST /api/pipo/command
 * Accepts voice audio (multipart/form-data) or text transcript (application/json)
 */
router.post('/command', upload.single('audio'), async (req: Request, res: Response): Promise<void> => {
  const startTime = Date.now();

  try {
    // 1. Resolve Tenant Context
    let tenantId = (req as any).user?.tenantId || req.headers['x-tenant-id'];
    let tenant = tenantId && /^[0-9a-fA-F]{24}$/.test(String(tenantId))
      ? await Tenant.findById(tenantId)
      : tenantId
      ? await Tenant.findOne({ slug: String(tenantId) })
      : null;
    if (!tenant && !tenantId) {
      tenant = (await Tenant.findOne({ slug: 'tharo-demo' })) || (await Tenant.findOne());
    }
    if (!tenant && (!tenantId || String(tenantId) === 'tharo-demo')) {
      tenant = await Tenant.create({
        name: 'Tharo Flagship Clinic & Salon',
        slug: 'tharo-demo',
        vertical: 'clinic',
        planTier: 'enterprise',
        billingStatus: 'active',
        pipoUsage: { tasksUsed: 0, quota: 1000 },
        wallet: { balance: 1450.50, currency: 'INR', autoRechargeEnabled: true, thresholdAlertPaise: 5000 },
      });
    }
    if (!tenant) {
      res.status(404).json({ error: 'Tenant not found.' });
      return;
    }
    tenantId = tenant._id.toString();
    const vertical = String(req.body?.vertical || req.headers['x-vertical'] || tenant?.vertical || 'clinic').toLowerCase();
    const branchId = String(req.body?.branchId || req.headers['x-branch-id'] || 'main').trim() || 'main';

    // 2. Check Pipo Task Quota
    const tasksUsed = tenant?.pipoUsage?.tasksUsed ?? 0;
    const quota = tenant?.pipoUsage?.quota ?? 1000;
    if (tasksUsed >= quota) {
      res.status(402).json({
        error: 'QUOTA_EXCEEDED',
        message: 'Please upgrade plan or buy a Pipo Booster pack.',
        tasksUsed,
        quota,
      });
      return;
    }

    // 3. Extract Audio Buffer or Direct Text
    let transcript = '';

    if (req.file) {
      transcript = await transcribeAudioWithGroq(req.file.buffer, req.file.originalname, vertical);
    } else if (req.body?.transcript) {
      transcript = req.body.transcript.trim();
    }

    if (!transcript) {
      res.status(400).json({ error: 'No audio or transcript provided.' });
      return;
    }

    // 4. Parse Voice Intent with LLM / Heuristics
    const parsedCommand = await parsePipoVoiceIntent(transcript, vertical);

    // 5. Execute CRM Mutation
    const result = await executePipoCommand(
      tenantId.toString(),
      parsedCommand,
      (req as any).user?.userId,
      vertical,
      branchId
    );

    // 6. Atomically Increment Quota Usage
    await Tenant.updateOne(
      { _id: tenantId },
      { $inc: { 'pipoUsage.tasksUsed': 1 } }
    );

    const latencyMs = Date.now() - startTime;

    // 7. Store Immutable Audit Log
    try {
      await PipoAuditLog.create({
        tenantId,
        userId: (req as any).user?.userId,
        audioLengthSeconds: req.file ? Math.round(req.file.size / 16000) : undefined,
        rawTranscript: transcript,
        action: result.action,
        entities: parsedCommand.entities,
        confidence: parsedCommand.confidence,
        requiresConfirmation: parsedCommand.requiresConfirmation,
        affectedModel: result.affectedModel,
        affectedId: result.affectedId,
        undoToken: result.undoToken,
        latencyMs,
      });
    } catch (auditErr: any) {
      console.warn('[Pipo Audit Log Non-blocking Error]', auditErr.message);
    }

    res.json({
      success: true,
      action: result.action,
      summary: result.summary,
      entities: parsedCommand.entities,
      confidence: parsedCommand.confidence,
      requiresConfirmation: parsedCommand.requiresConfirmation,
      affectedModel: result.affectedModel,
      affectedId: result.affectedId,
      undoToken: result.undoToken,
      latencyMs,
    });
  } catch (err: any) {
    console.error('[Pipo Router Error]', err);
    res.status(500).json({ error: err.message || 'Failed to process Pipo command.' });
  }
});

/**
 * POST /api/pipo/undo
 * Reverts an action using its 60-second undo token
 */
router.post('/undo', async (req: Request, res: Response): Promise<void> => {
  const { undoToken } = req.body;

  if (!undoToken) {
    res.status(400).json({ error: 'undoToken is required.' });
    return;
  }

  const result = await revertPipoAction(undoToken);
  if (!result.success) {
    res.status(400).json(result);
    return;
  }

  res.json(result);
});

/**
 * GET /api/pipo/quota
 * Returns current Pipo AI voice task quota and remaining allocations
 */
router.get('/quota', async (req: Request, res: Response): Promise<void> => {
  try {
    let tenantId = (req as any).user?.tenantId || req.headers['x-tenant-id'];
    let tenant = tenantId && /^[0-9a-fA-F]{24}$/.test(String(tenantId))
      ? await Tenant.findById(tenantId)
      : tenantId
      ? await Tenant.findOne({ slug: String(tenantId) })
      : null;
    if (!tenant && !tenantId) {
      tenant = (await Tenant.findOne({ slug: 'tharo-demo' })) || (await Tenant.findOne());
    }
    if (!tenant && (!tenantId || String(tenantId) === 'tharo-demo')) {
      tenant = await Tenant.create({
        name: 'Tharo Flagship Clinic & Salon',
        slug: 'tharo-demo',
        vertical: 'clinic',
        planTier: 'enterprise',
        billingStatus: 'active',
        pipoUsage: { tasksUsed: 0, quota: 1000 },
        wallet: { balance: 1450.50, currency: 'INR', autoRechargeEnabled: true, thresholdAlertPaise: 5000 },
      });
    }

    const pipoQuota = tenant?.pipoUsage?.quota ?? 1000;
    const pipoUsed = tenant?.pipoUsage?.tasksUsed ?? 0;
    const pipoRemaining = Math.max(0, pipoQuota - pipoUsed);

    res.json({
      tier: tenant?.planTier || 'standard_pro',
      pipoQuota,
      pipoUsed,
      pipoRemaining,
      unitCostPaise: 5.4,
      currency: 'INR',
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

export default router;
