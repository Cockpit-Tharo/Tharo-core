import { Router, Request, Response } from 'express';
import multer from 'multer';
import rateLimit from 'express-rate-limit';
import RealEstateSiteVisit from '../../models/real_estate/RealEstateSiteVisit';
import { requireAuth } from '../auth/authMiddleware';
import { enforceTenantScope, rejectViewerMutations } from '../auth/enforceTenantScope';
import { resolveTenantId } from '../real_estate/realEstateSecurity';
import {
  CreditExhaustedError,
  PIPO_CREDIT_COSTS,
  PIPO_HARD_CAPS,
  debitPipoCredits,
  ensureTenantCreditWalletsInitialized
} from '../wallet/walletService';
import { estimateAudioDurationSeconds } from '../voice/sonioxService';
import PipoAuditLog from './PipoAuditLog';
import {
  processSiteVisitAgentTurn,
  clearSiteVisitSession,
  ISiteVisitStagedData,
  ISiteVisitAction,
} from './siteVisitAgent';

const router = Router();
router.use(requireAuth);
router.use(enforceTenantScope);
router.use(rejectViewerMutations);

// Strict AI voice & conversation rate limiter (20 calls / min per IP or tenant)
// Protects Groq Whisper & Gemini free tier allocations from exhaustion or loop spam
export const pipoSiteVisitLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 20,
  keyGenerator: (req: Request) => {
    const tenantId = (req as any).user?.tenantId || req.headers['x-tenant-id'] || req.ip;
    return `pipo-sv:${tenantId}`;
  },
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    error: 'AI request frequency limit reached (max 20 per minute). Please wait a moment before sending another instruction.',
    code: 'RATE_LIMIT_EXCEEDED',
  },
});

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 8 * 1024 * 1024 }, // 8MB safe limit
  fileFilter: (_req, file, cb) => {
    if (
      file.mimetype.startsWith('audio/') ||
      file.mimetype === 'video/webm' ||
      file.mimetype === 'application/octet-stream'
    ) {
      cb(null, true);
    } else {
      cb(new Error('Invalid audio format. Only voice recordings are permitted.'));
    }
  },
});

// In-memory undo registry with full state rollback snapshot support (60-second TTL)
interface IUndoRecord {
  createdVisitIds: string[];
  updatedSnapshots: Array<{ visitId: string; previousDoc: any }>;
  deletedSnapshots: Array<any>;
  tenantId: string;
  expiresAt: number;
}

const MAX_UNDO_RECORDS = 500;
const undoStore = new Map<string, IUndoRecord>();

function setBoundedUndoRecord(token: string, record: IUndoRecord): void {
  const now = Date.now();
  if (undoStore.size >= MAX_UNDO_RECORDS) {
    for (const [k, v] of undoStore.entries()) {
      if (v.expiresAt <= now) undoStore.delete(k);
    }
    while (undoStore.size >= MAX_UNDO_RECORDS) {
      const oldest = undoStore.keys().next().value;
      if (!oldest) break;
      undoStore.delete(oldest);
    }
  }
  undoStore.set(token, record);
}

/**
 * POST /api/pipo/site-visit/chat
 * Multi-turn conversational endpoint for Developer OS Site Visits.
 * Protected by pipoSiteVisitLimiter (20 req/min) to prevent burning API free tier credits.
 * Accepts:
 *  - audio file (multipart/form-data) OR text (application/json)
 *  - sessionId (string, optional)
 */
router.post('/chat', pipoSiteVisitLimiter, upload.single('audio'), async (req: Request, res: Response): Promise<void> => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;

    const tenant = await ensureTenantCreditWalletsInitialized(tenantId);
    const audioBuffer = req.file?.buffer;
    const creditsRequired = audioBuffer ? PIPO_CREDIT_COSTS.VOICE_CMD_OR_VOICE_QA : PIPO_CREDIT_COSTS.TEXT_PARSE_OR_CMD;

    if (audioBuffer) {
      const estSeconds = Number(
        req.body?.durationSeconds || estimateAudioDurationSeconds(audioBuffer, req.file?.originalname || 'voice.webm')
      );
      if (estSeconds > PIPO_HARD_CAPS.MAX_VOICE_CMD_SECONDS + 5) {
        res.status(400).json({
          success: false,
          code: 'VOICE_CMD_TOO_LONG',
          error: `Voice commands are capped at ${PIPO_HARD_CAPS.MAX_VOICE_CMD_SECONDS}s (${creditsRequired} Cr). Use Call Recording Upload (3 Cr/min) for longer audio.`,
          maxSeconds: PIPO_HARD_CAPS.MAX_VOICE_CMD_SECONDS
        });
        return;
      }
    }

    const w1Avail =
      Math.max(0, Number(tenant.pipoCredits?.monthlyRemaining || 0)) +
      Math.max(0, Number(tenant.pipoCredits?.topUpBalance || 0));

    if (w1Avail < creditsRequired) {
      res.status(402).json({
        success: false,
        error: 'Insufficient Pipo AI credits (Wallet 1). Please recharge a Pipo Credits pack.',
        code: 'PIPO_CREDITS_EXHAUSTED',
        requiredCredits: creditsRequired,
        availableCredits: w1Avail,
      });
      return;
    }

    const text = req.body?.text || '';
    const sessionId = req.body?.sessionId || (req.query?.sessionId as string) || '';
    const agentName = (req as any).user?.name || 'Sales Desk';

    const result = await processSiteVisitAgentTurn({
      text,
      audioBuffer,
      sessionId,
      agentName,
      tenantId: tenantId.toString(),
    });

    let walletBalanceAfter = w1Avail;
    if (result.status !== 'REJECTED_OFF_TOPIC') {
      const debit = await debitPipoCredits({
        tenantId: tenant._id,
        credits: creditsRequired,
        category: audioBuffer ? 'pipo_voice_cmd' : 'pipo_text_cmd',
        description: `Site Visit Pipo ${audioBuffer ? 'voice' : 'text'} (${result.status})`,
        performedBy: (req as any).user?.userId
      });
      walletBalanceAfter = debit.balanceAfter;

      await PipoAuditLog.create({
        tenantId: tenant._id,
        userId: (req as any).user?.userId,
        audioLengthSeconds: audioBuffer
          ? estimateAudioDurationSeconds(audioBuffer, req.file?.originalname || 'voice.webm')
          : undefined,
        rawTranscript: result.transcription || text || '[voice]',
        action: `SITE_VISIT_${result.status}`,
        entities: result.accumulatedData || {},
        affectedModel: 'RealEstateSiteVisit',
        latencyMs: result.telemetry?.totalLatencyMs || 0
      }).catch(() => {});
    }

    res.json({
      success: true,
      creditsCharged: result.status === 'REJECTED_OFF_TOPIC' ? 0 : creditsRequired,
      walletBalanceAfter,
      ...result,
    });
  } catch (error: any) {
    if (error instanceof CreditExhaustedError || error?.statusCode === 402) {
      res.status(402).json({
        success: false,
        code: error.code || 'PIPO_CREDITS_EXHAUSTED',
        error: error.message
      });
      return;
    }
    console.error('[SiteVisit Agent Error]:', error);
    res.status(500).json({
      success: false,
      error: error.message || 'Failed to process site visit request.',
    });
  }
});

/**
 * POST /api/pipo/site-visit/commit
 * Commits the staged actions (CREATE, UPDATE, DELETE) into RealEstateSiteVisit MongoDB collection.
 * Tracks full snapshots for 60-second rollback.
 */
router.post('/commit', async (req: Request, res: Response): Promise<void> => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;

    const { actions, preview, previews, sessionId } = req.body as {
      actions?: ISiteVisitAction[];
      preview?: ISiteVisitStagedData;
      previews?: ISiteVisitStagedData[];
      sessionId?: string;
    };

    // If explicit actions are provided, execute them by actionType
    if (Array.isArray(actions) && actions.length > 0) {
      const createdVisitIds: string[] = [];
      const updatedSnapshots: Array<{ visitId: string; previousDoc: any }> = [];
      const deletedSnapshots: Array<any> = [];

      for (const act of actions) {
        if (act.actionType === 'DELETE' && act.targetVisitId) {
          const existing = await RealEstateSiteVisit.findOne({ _id: act.targetVisitId, tenantId });
          if (existing) {
            deletedSnapshots.push(existing.toObject());
            await RealEstateSiteVisit.findByIdAndDelete(act.targetVisitId);
          }
        } else if (act.actionType === 'UPDATE' && act.targetVisitId) {
          const existing = await RealEstateSiteVisit.findOne({ _id: act.targetVisitId, tenantId });
          if (existing) {
            updatedSnapshots.push({ visitId: act.targetVisitId, previousDoc: existing.toObject() });
            const scheduledDate = act.scheduledAt ? new Date(act.scheduledAt) : existing.scheduledAt;
            const validDate = isNaN(scheduledDate.getTime()) ? existing.scheduledAt : scheduledDate;

            await RealEstateSiteVisit.findByIdAndUpdate(act.targetVisitId, {
              $set: {
                scheduledAt: validDate,
                projectNameOrProperty: act.projectNameOrProperty || existing.projectNameOrProperty,
                cabPickupLocation:
                  act.cabPickupLocation && act.cabPickupLocation !== 'Self Arrival / Direct Site'
                    ? act.cabPickupLocation
                    : existing.cabPickupLocation,
                driverAssigned:
                  act.cabPickupLocation && act.cabPickupLocation !== 'Self Arrival / Direct Site'
                    ? 'Mercedes V-Class · Chauffeur #12'
                    : existing.driverAssigned,
              },
            });
          }
        } else {
          // CREATE
          const scheduledDate = act.scheduledAt ? new Date(act.scheduledAt) : new Date(Date.now() + 86400000);
          const validDate = isNaN(scheduledDate.getTime()) ? new Date(Date.now() + 86400000) : scheduledDate;

          const newVisit = new RealEstateSiteVisit({
            tenantId,
            clientName: act.clientName,
            clientPhone: act.clientPhone || '+919876543210',
            projectNameOrProperty: act.projectNameOrProperty || 'Skyline Elysium Towers',
            scheduledAt: validDate,
            cabPickupLocation:
              act.cabPickupLocation && act.cabPickupLocation !== 'Self Arrival / Direct Site'
                ? act.cabPickupLocation
                : undefined,
            driverAssigned:
              act.cabPickupLocation && act.cabPickupLocation !== 'Self Arrival / Direct Site'
                ? 'Mercedes V-Class · Chauffeur #12'
                : undefined,
            agentName: act.agentName || (req as any).user?.name || 'Sales Desk',
            status: 'Scheduled',
          });

          await newVisit.save();
          createdVisitIds.push(newVisit._id.toString());
        }
      }

      // Register 60-second undo token with state snapshots
      const undoToken = `undo_sv_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
      setBoundedUndoRecord(undoToken, {
        createdVisitIds,
        updatedSnapshots,
        deletedSnapshots,
        tenantId: tenantId.toString(),
        expiresAt: Date.now() + 60000,
      });

      if (sessionId) {
        clearSiteVisitSession(sessionId);
      }

      res.status(200).json({
        success: true,
        message: `${actions.length} action${actions.length > 1 ? 's' : ''} executed successfully.`,
        undoToken,
      });
      return;
    }

    // Fallback for legacy previews
    const listToCommit: ISiteVisitStagedData[] =
      Array.isArray(previews) && previews.length > 0
        ? previews
        : preview && preview.clientName
        ? [preview]
        : [];

    if (listToCommit.length === 0) {
      res.status(400).json({
        success: false,
        error: 'Missing required preview data to commit site visit(s).',
      });
      return;
    }

    const docsToInsert = listToCommit.map((item) => {
      const scheduledDate = new Date(item.scheduledAt);
      const validDate = isNaN(scheduledDate.getTime())
        ? new Date(Date.now() + 86400000)
        : scheduledDate;

      return {
        tenantId,
        clientName: item.clientName,
        clientPhone: item.clientPhone || '+919876543210',
        projectNameOrProperty: item.projectNameOrProperty,
        scheduledAt: validDate,
        cabPickupLocation:
          item.cabPickupLocation && item.cabPickupLocation !== 'Self Arrival / Direct Site'
            ? item.cabPickupLocation
            : undefined,
        driverAssigned:
          item.driverAssigned && item.driverAssigned !== 'None' ? item.driverAssigned : undefined,
        agentName: item.agentName || (req as any).user?.name || 'Sales Desk',
        status: 'Scheduled',
      };
    });

    const createdVisits = await RealEstateSiteVisit.insertMany(docsToInsert);

    // Register 60-second undo token
    const undoToken = `undo_sv_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
    setBoundedUndoRecord(undoToken, {
      createdVisitIds: createdVisits.map((v) => v._id.toString()),
      updatedSnapshots: [],
      deletedSnapshots: [],
      tenantId: tenantId.toString(),
      expiresAt: Date.now() + 60000,
    });

    if (sessionId) {
      clearSiteVisitSession(sessionId);
    }

    res.status(201).json({
      success: true,
      message:
        createdVisits.length > 1
          ? `${createdVisits.length} site visits confirmed successfully.`
          : `Site visit confirmed for ${createdVisits[0].clientName} at ${createdVisits[0].projectNameOrProperty}`,
      visits: createdVisits,
      visit: createdVisits[0],
      undoToken,
    });
  } catch (error: any) {
    console.error('[SiteVisit Commit Error]:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

/**
 * POST /api/pipo/site-visit/cancel
 * Aborts the current staging session with zero database mutations.
 */
router.post('/cancel', (req: Request, res: Response) => {
  const { sessionId } = req.body;
  if (sessionId) {
    clearSiteVisitSession(sessionId);
  }
  res.json({
    success: true,
    message: 'Site visit scheduling cancelled. Zero database modifications performed.',
  });
});

/**
 * POST /api/pipo/site-visit/undo/:token
 * Reverts committed site visits (creates deleted, updates restored to previous state, deletes re-created)
 * within the 60-second undo grace window.
 */
router.post('/undo/:token', async (req: Request, res: Response): Promise<void> => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;

    const { token } = req.params;
    const record = undoStore.get(token);

    if (!record) {
      res.status(404).json({
        success: false,
        error: 'Undo token expired or not found. Action could not be reverted.',
      });
      return;
    }

    if (String(record.tenantId) !== String(tenantId)) {
      res.status(403).json({
        success: false,
        error: 'Forbidden: undo token belongs to a different workspace.',
      });
      return;
    }

    if (Date.now() > record.expiresAt) {
      undoStore.delete(token);
      res.status(400).json({
        success: false,
        error: 'Undo grace period (60s) has elapsed.',
      });
      return;
    }

    // 1. Delete created visits
    if (record.createdVisitIds && record.createdVisitIds.length > 0) {
      await RealEstateSiteVisit.deleteMany({ _id: { $in: record.createdVisitIds }, tenantId });
    }

    // 2. Restore updated visits to previous snapshot
    if (record.updatedSnapshots && record.updatedSnapshots.length > 0) {
      for (const u of record.updatedSnapshots) {
        await RealEstateSiteVisit.findOneAndUpdate({ _id: u.visitId, tenantId }, u.previousDoc);
      }
    }

    // 3. Re-insert deleted visits from snapshot
    if (record.deletedSnapshots && record.deletedSnapshots.length > 0) {
      await RealEstateSiteVisit.insertMany(record.deletedSnapshots);
    }

    undoStore.delete(token);

    res.json({
      success: true,
      message: 'All actions were successfully reverted to their previous state.',
    });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

export default router;
