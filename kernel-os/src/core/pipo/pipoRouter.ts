import { Router, Request, Response } from 'express';
import crypto from 'node:crypto';
import multer from 'multer';
import mongoose from 'mongoose';
import Tenant, { ITenant } from '../tenant/Tenant';
import MetaTemplate from '../templates/MetaTemplate';
import Customer from '../messaging/Customer';
import { sendWhatsAppSmartMessage } from '../messaging/smartInterceptor';
import { verifyAccessToken } from '../auth/authService';
import PipoAuditLog from './PipoAuditLog';
import { transcribeAudioWithGroq } from './pipoTranscriber';
import { estimateAudioDurationSeconds, issueSonioxTemporaryKey } from '../voice/sonioxService';
import { parsePipoVoiceIntent } from './pipoParser';
import { executePipoCommand, revertPipoAction } from './pipoExecutor';
import {
  ensurePipoV2Initialized,
  handlePipoV2Command,
  confirmPipoStagedAction,
  cancelPipoStagedAction,
  undoPipoV2Step,
  listToolsForVertical
} from './v2';
import { PipoV2Vertical } from './v2/types';
import { normalizeSalonBranchId } from '../salon/salonHelpers';

function normalizePipoV2Vertical(raw?: string | null): PipoV2Vertical {
  const v = String(raw || '').trim().toLowerCase();
  if (v === 'broker_os' || v === 'channel_partner' || v === 'broker' || v === 'real_estate' || v === 'developer') {
    return 'broker_os';
  }
  return 'salon';
}
import {
  CALLING_TOPUP_PACKS,
  CreditExhaustedError,
  PIPO_CREDIT_COSTS,
  PIPO_HARD_CAPS,
  PIPO_TOPUP_PACKS,
  activateOrRenewCallingDid,
  allocatePipoCreditsToBranch,
  creditCallingCredits,
  creditPipoCredits,
  debitPipoCredits,
  ensureTenantCreditWalletsInitialized,
  getAvailablePipoCreditsForScope,
  getDualWalletSummary,
  reclaimPipoCreditsFromBranch
} from '../wallet/walletService';
import { syncMetaPricingAnalyticsFromGraph } from '../messaging/metaBillingService';
import { requireAuth } from '../auth/authMiddleware';
import { enforceTenantScope, rejectViewerMutations } from '../auth/enforceTenantScope';

const router = Router();
router.use(requireAuth);
router.use(enforceTenantScope);
router.use(rejectViewerMutations);
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 15 * 1024 * 1024 }
});

async function resolveAuthorizedTenant(req: Request, res: Response): Promise<ITenant | null> {
  // Attach Bearer user if present even without strict middleware wrapper
  if (!(req as any).user) {
    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith('Bearer ')) {
      try {
        (req as any).user = verifyAccessToken(authHeader.slice(7));
      } catch {
        if (process.env.NODE_ENV === 'production') {
          res.status(401).json({ error: 'Invalid or expired access token.' });
          return null;
        }
      }
    } else if (process.env.NODE_ENV === 'production') {
      res.status(401).json({ error: 'Authentication required. Provide Bearer token.' });
      return null;
    }
  }

  const headerTenantId = req.headers['x-tenant-id'];
  const jwtRole = (req as any).user?.role;
  // Mirror realEstateSecurity.resolveTenantId: SUPER_ADMIN uses explicit x-tenant-id header first; others strictly use JWT tenantId
  const tenantId =
    jwtRole === 'SUPER_ADMIN' && headerTenantId
      ? headerTenantId
      : (req as any).user?.tenantId || null;
  if (!tenantId && jwtRole !== 'SUPER_ADMIN') {
    res.status(403).json({ error: 'Tenant scope required.', code: 'TENANT_ACCESS_DENIED' });
    return null;
  }
  let tenant =
    tenantId && /^[0-9a-fA-F]{24}$/.test(String(tenantId))
      ? await Tenant.findById(tenantId)
      : tenantId
      ? await Tenant.findOne({ slug: String(tenantId).toLowerCase() })
      : null;

  if (!tenant && process.env.NODE_ENV !== 'production') {
    // Prefer the active dev workspace (tharo-demo) over creating a phantom orphan tenant when stale IDs arrive after server restarts
    tenant = (await Tenant.findOne({ slug: 'tharo-demo' })) || (await Tenant.findOne());
    if (!tenant) {
      if (tenantId && /^[0-9a-fA-F]{24}$/.test(String(tenantId))) {
        tenant = await Tenant.create({
          _id: tenantId,
          name: 'Tharo Flagship Brokerage & Workspace',
          slug: `tharo-dev-${String(tenantId).slice(-8)}`,
          vertical: 'real_estate',
          planTier: 'enterprise',
          billingStatus: 'active',
          pipoUsage: { tasksUsed: 0, quota: 1000 },
          wallet: { balance: 1450.5, currency: 'INR', autoRechargeEnabled: true, thresholdAlertPaise: 5000 }
        });
      } else {
        tenant = await Tenant.create({
          name: 'Tharo Flagship Brokerage & Workspace',
          slug: 'tharo-demo',
          vertical: 'real_estate',
          planTier: 'enterprise',
          billingStatus: 'active',
          pipoUsage: { tasksUsed: 0, quota: 1000 },
          wallet: { balance: 1450.5, currency: 'INR', autoRechargeEnabled: true, thresholdAlertPaise: 5000 }
        });
      }
    }
  }

  if (!tenant) {
    res.status(404).json({ error: 'Tenant not found.' });
    return null;
  }

  return ensureTenantCreditWalletsInitialized(tenant._id);
}

/**
 * Determines whether the caller is a Super Admin / Tenant Admin allowed to view
 * organisation-wide Pipo quota, unallocated chain pool, and branch allocations.
 * In production, strictly enforces verified JWT role. In local dev, also respects
 * the `x-persona-role` simulation header so non-Super-Admin views can be tested safely.
 */
function resolveIsSuperAdminForQuota(req: Request): boolean {
  const jwtRole = String((req as any).user?.role || '').trim().toUpperCase();
  if (process.env.NODE_ENV === 'production') {
    return jwtRole === 'SUPER_ADMIN' || jwtRole === 'TENANT_ADMIN';
  }
  if (jwtRole && jwtRole !== 'SUPER_ADMIN' && jwtRole !== 'TENANT_ADMIN') {
    return false;
  }
  const personaHeader = String(req.headers['x-persona-role'] || '').trim().toLowerCase();
  if (personaHeader && personaHeader !== 'super_admin') {
    return false;
  }
  return true;
}

/**
 * Enforces Admin RBAC + Cashfree PG checkout requirement in production for Wallet 1/2 recharges and DID activation.
 * Direct topup/activate routes remain dev-only simulation endpoints when Cashfree PG is not active.
 */
function assertBillingMutationAuthorized(req: Request, res: Response, _tenant: ITenant): boolean {
  const user = (req as any).user;
  const jwtRole = String(user?.role || '').trim().toUpperCase();
  if (jwtRole !== 'SUPER_ADMIN' && jwtRole !== 'TENANT_ADMIN') {
    res.status(403).json({
      success: false,
      error: 'Only Super Admin or Tenant Admin may recharge credit pools or activate +91 DIDs.'
    });
    return false;
  }

  if (process.env.NODE_ENV === 'production') {
    res.status(402).json({
      success: false,
      code: 'SAAS_CASHFREE_CHECKOUT_REQUIRED',
      error: 'Paid wallet recharges and +91 DID activation must be completed via Cashfree checkout (/api/saas/addons/checkout).'
    });
    return false;
  }

  return true;
}

/**
 * POST /api/pipo/command
 * Unified Pipo AI text/voice command, strict DB Q&A, advisory & approved-template staging.
 * Meters strictly from Wallet 1 (pipoCredits).
 */
router.post('/command', upload.single('audio'), async (req: Request, res: Response): Promise<void> => {
  const startTime = Date.now();

  try {
    const tenant = await resolveAuthorizedTenant(req, res);
    if (!tenant) return;

    const tenantId = tenant._id.toString();
    const vertical = String((tenant as any).vertical || 'salon').trim().toLowerCase();
    const branchId = String(req.body?.branchId || req.headers['x-branch-id'] || 'main').trim() || 'main';
    const effectiveBranchId = vertical === 'salon' ? normalizeSalonBranchId(branchId) : branchId;
    const isSuperAdmin = resolveIsSuperAdminForQuota(req);
    const mode = (String(req.body?.mode || 'auto').toLowerCase() as 'auto' | 'command' | 'qa');

    const isVoice = Boolean(req.file);
    if (isVoice && vertical === 'salon') {
      const { loadSalonTenantCapabilities } = await import('../salon/salonTierAndRoleGuards');
      const caps = await loadSalonTenantCapabilities(tenantId);
      if (!caps.features.pipoVoiceCommands) {
        res.status(403).json({
          success: false,
          code: 'PLAN_UPGRADE_REQUIRED',
          feature: 'pipoVoiceCommands',
          currentTier: caps.id,
          requiredTier: 'pro',
          error: 'Pipo voice commands require Salon Pro or higher.',
        });
        return;
      }
    }
    const creditsRequired = isVoice ? PIPO_CREDIT_COSTS.VOICE_CMD_OR_VOICE_QA : PIPO_CREDIT_COSTS.TEXT_PARSE_OR_CMD;

    // 1. Voice Command Audio Duration Cap (<= 30s in production; relaxed to 120s in dev so >15s test notes send smoothly)
    const effectiveVoiceCapSeconds =
      process.env.NODE_ENV === 'production' ? PIPO_HARD_CAPS.MAX_VOICE_CMD_SECONDS + 5 : 120;
    if (req.file) {
      const estDurationSec = Number(req.body?.durationSeconds || estimateAudioDurationSeconds(req.file.buffer, req.file.originalname));
      if (estDurationSec > effectiveVoiceCapSeconds) {
        res.status(400).json({
          success: false,
          code: 'VOICE_CMD_TOO_LONG',
          message: `Pipo voice commands are capped at ${PIPO_HARD_CAPS.MAX_VOICE_CMD_SECONDS}s (${creditsRequired} Cr). For longer calls, use Phone Recording Upload (3 Cr/min).`,
          maxSeconds: PIPO_HARD_CAPS.MAX_VOICE_CMD_SECONDS,
          detectedSeconds: estDurationSec
        });
        return;
      }
    }

    // 2. Pre-check Wallet 1 balance (branch sub-wallet when per-branch allocation is active, else chain pool)
    const scopeCheck = getAvailablePipoCreditsForScope(tenant, effectiveBranchId);
    const w1Avail = scopeCheck.available;

    if (w1Avail < creditsRequired) {
      res.status(402).json({
        success: false,
        error: 'PIPO_CREDITS_EXHAUSTED',
        code: 'PIPO_CREDITS_EXHAUSTED',
        scope: scopeCheck.scope,
        message:
          scopeCheck.scope === 'branch'
            ? `This salon branch has insufficient Pipo AI credits (${w1Avail} Cr left, need ${creditsRequired} Cr). Ask your Super Admin to allocate more credits.`
            : `Insufficient Pipo AI Credits (Wallet 1). Required ${creditsRequired} Cr, available ${w1Avail} Cr.`,
        requiredCredits: creditsRequired,
        availableCredits: w1Avail
      });
      return;
    }

    // 3. Extract Audio (Soniox Primary + Groq Backup) or Text
    let transcript = '';
    if (req.file) {
      transcript = await transcribeAudioWithGroq(req.file.buffer, req.file.originalname, vertical);
    } else if (req.body?.transcript) {
      transcript = String(req.body.transcript).trim();
    }

    if (!transcript && !req.body?.disambiguationPick && !req.body?.clarificationReply) {
      res.status(400).json({ error: 'No audio or transcript provided.' });
      return;
    }

    // 3b. Channel Partner OS (`broker_os`) & Salon OS (`salon`) -> Pipo AI v2 Vertical-Isolated Deterministic Orchestrator
    if (vertical === 'broker_os' || vertical === 'channel_partner' || vertical === 'salon') {
      const pipoVertical: PipoV2Vertical = vertical === 'salon' ? 'salon' : 'broker_os';
      ensurePipoV2Initialized(pipoVertical);
      const normalizedBranchId =
        pipoVertical === 'salon' ? normalizeSalonBranchId(branchId) : branchId;
      let disambiguationPick = req.body?.disambiguationPick;
      if (typeof disambiguationPick === 'string') {
        try {
          disambiguationPick = JSON.parse(disambiguationPick);
        } catch {
          disambiguationPick = undefined;
        }
      }
      let clarificationReply = req.body?.clarificationReply;
      if (typeof clarificationReply === 'string') {
        try {
          clarificationReply = JSON.parse(clarificationReply);
        } catch {
          clarificationReply = undefined;
        }
      }

      const v2 = await handlePipoV2Command({
        tenantId,
        userId: String((req as any).user?.userId || 'local-user'),
        userName: (req as any).user?.name,
        rawJwtRole: (req as any).user?.role,
        branchId: normalizedBranchId,
        vertical: pipoVertical,
        sessionId: req.body?.sessionId ? String(req.body.sessionId) : undefined,
        transcript:
          transcript ||
          String(clarificationReply?.value || clarificationReply?.label || disambiguationPick?.label || ''),
        isVoice,
        activeSubTab: req.body?.activeSubTab ? String(req.body.activeSubTab) : undefined,
        selectedEntityType: req.body?.selectedEntityType ? String(req.body.selectedEntityType) : undefined,
        selectedEntityId: req.body?.selectedEntityId ? String(req.body.selectedEntityId) : undefined,
        disambiguationPick,
        clarificationReply
      });

      let debitResult: Awaited<ReturnType<typeof debitPipoCredits>> | null = null;
      if (v2.shouldChargeCredits) {
        debitResult = await debitPipoCredits({
          tenantId: tenant._id,
          branchId: normalizedBranchId,
          credits: creditsRequired,
          category: isVoice ? 'pipo_voice_cmd' : 'pipo_qa',
          description: `Pipo v2 (${v2.payload.action}): ${(transcript || '').slice(0, 60)}`,
          performedBy: (req as any).user?.userId
        });
      }

      const latencyMs = Date.now() - startTime;
      if (v2.payload.responseType === 'READ_RESULT') {
        try {
          await PipoAuditLog.create({
            tenantId,
            userId: (req as any).user?.userId,
            audioLengthSeconds: req.file ? estimateAudioDurationSeconds(req.file.buffer, req.file.originalname) : undefined,
            rawTranscript: v2.payload.transcript,
            action: v2.payload.action,
            domain: (v2.payload.domains || []).join(','),
            entities: {},
            confidence: v2.payload.confidence,
            requiresConfirmation: false,
            latencyMs
          });
        } catch (auditErr: any) {
          console.warn('[Pipo v2 Audit Non-blocking]', auditErr.message);
        }
      }

      res.json({
        ...v2.payload,
        creditsCharged: debitResult ? Math.abs(debitResult.creditsChanged) : 0,
        walletBalanceAfter: debitResult?.balanceAfter ?? w1Avail,
        ...(isSuperAdmin
          ? {
              monthlyRemaining: debitResult?.monthlyRemaining ?? tenant.pipoCredits?.monthlyRemaining ?? 0,
              topUpBalance: debitResult?.topUpBalance ?? tenant.pipoCredits?.topUpBalance ?? 0
            }
          : {}),
        canViewOrgQuota: isSuperAdmin,
        latencyMs
      });
      return;
    }

    // 4. Parse Intent via Gemini 3.1 Flash-Lite (Legacy Salon & Clinic OS)
    const parsedCommand = await parsePipoVoiceIntent(transcript, vertical, mode, tenantId);

    // 5. Execute Workspace Action / Q&A / Advice / Approved-Template Check
    const result = await executePipoCommand(
      tenantId,
      parsedCommand,
      (req as any).user?.userId,
      vertical,
      branchId
    );

    // 6. Atomically Debit Wallet 1 ONLY when useful action/query executed (no charge for off-topic/missing-template rejection)
    let debitResult: Awaited<ReturnType<typeof debitPipoCredits>> | null = null;
    if (result.action !== 'REJECT_OFF_TOPIC' && result.errorCode !== 'TEMPLATE_NOT_APPROVED' && result.errorCode !== 'TEMPLATE_REQUIRED') {
      const category = isVoice
        ? 'pipo_voice_cmd'
        : result.action === 'QUERY_WORKSPACE' || result.action === 'BUSINESS_ADVICE'
        ? 'pipo_qa'
        : 'pipo_text_cmd';

      debitResult = await debitPipoCredits({
        tenantId: tenant._id,
        credits: creditsRequired,
        category,
        description: `Pipo ${isVoice ? 'voice' : 'text'} (${result.action}): ${transcript.slice(0, 60)}`,
        performedBy: (req as any).user?.userId
      });
    }

    const latencyMs = Date.now() - startTime;

    // 7. Store Audit Log
    try {
      await PipoAuditLog.create({
        tenantId,
        userId: (req as any).user?.userId,
        audioLengthSeconds: req.file ? estimateAudioDurationSeconds(req.file.buffer, req.file.originalname) : undefined,
        rawTranscript: transcript,
        action: result.action,
        entities: parsedCommand.entities,
        confidence: parsedCommand.confidence,
        requiresConfirmation: Boolean(result.requiresConfirmation),
        affectedModel: result.affectedModel,
        affectedId: result.affectedId,
        undoToken: result.undoToken,
        latencyMs
      });
    } catch (auditErr: any) {
      console.warn('[Pipo Audit Log Non-blocking Error]', auditErr.message);
    }

    res.json({
      success: result.success,
      transcript,
      action: result.action,
      summary: result.summary,
      message: result.summary,
      entities: parsedCommand.entities,
      confidence: parsedCommand.confidence,
      requiresConfirmation: Boolean(result.requiresConfirmation),
      stagedPayload: result.stagedPayload,
      advisorCards: result.advisorCards,
      suggestedActions: result.suggestedActions,
      errorCode: result.errorCode,
      availableTemplates: result.availableTemplates,
      affectedModel: result.affectedModel,
      affectedId: result.affectedId,
      undoToken: result.undoToken,
      creditsCharged: debitResult ? Math.abs(debitResult.creditsChanged) : 0,
      walletBalanceAfter: debitResult?.balanceAfter ?? w1Avail,
      monthlyRemaining: debitResult?.monthlyRemaining ?? tenant.pipoCredits?.monthlyRemaining ?? 0,
      topUpBalance: debitResult?.topUpBalance ?? tenant.pipoCredits?.topUpBalance ?? 0,
      latencyMs
    });
  } catch (err: any) {
    if (err instanceof CreditExhaustedError || err?.statusCode === 402) {
      res.status(402).json({
        success: false,
        error: err.code || 'PIPO_CREDITS_EXHAUSTED',
        code: err.code || 'PIPO_CREDITS_EXHAUSTED',
        message: err.message
      });
      return;
    }
    console.error('[Pipo Router Error]', err);
    res.status(500).json({ error: err.message || 'Failed to process Pipo command.' });
  }
});

/**
 * POST /api/pipo/stt-token
 * Returns temporary Soniox WebSocket key (or multipart fallback) capped at 30s for Pipo voice commands.
 */
router.post('/stt-token', async (req: Request, res: Response): Promise<void> => {
  try {
    const tenant = await resolveAuthorizedTenant(req, res);
    if (!tenant) return;

    if (String((tenant as any).vertical || '').toLowerCase() === 'salon') {
      const { loadSalonTenantCapabilities } = await import('../salon/salonTierAndRoleGuards');
      const caps = await loadSalonTenantCapabilities(tenant._id.toString());
      if (!caps.features.pipoVoiceCommands) {
        res.status(403).json({
          success: false,
          code: 'PLAN_UPGRADE_REQUIRED',
          feature: 'pipoVoiceCommands',
          currentTier: caps.id,
          requiredTier: 'pro',
          error: 'Pipo voice commands require Salon Pro or higher.',
        });
        return;
      }
    }

    const sttBranchId = String(req.body?.branchId || req.headers['x-branch-id'] || 'main').trim() || 'main';
    const scopeCheck = getAvailablePipoCreditsForScope(tenant, sttBranchId);
    const avail = scopeCheck.available;

    if (avail < PIPO_CREDIT_COSTS.VOICE_CMD_OR_VOICE_QA) {
      res.status(402).json({
        success: false,
        code: 'PIPO_CREDITS_EXHAUSTED',
        message:
          scopeCheck.scope === 'branch'
            ? 'This salon branch has insufficient Pipo AI credits for voice commands. Ask your Super Admin to allocate more credits.'
            : 'Insufficient Wallet 1 Pipo AI credits for voice command.'
      });
      return;
    }

    if ((tenant as any).entitlements?.hasVoiceTranscription === false) {
      res.status(403).json({
        success: false,
        code: 'ENTITLEMENT_REQUIRED',
        message: 'Voice transcription is not enabled on your current plan.'
      });
      return;
    }

    const tokenInfo = await issueSonioxTemporaryKey(
      PIPO_HARD_CAPS.MAX_VOICE_CMD_SECONDS,
      tenant._id.toString()
    );
    res.json({ success: true, ...tokenInfo });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

/**
 * POST /api/pipo/confirm-staged
 * Executes a human-confirmed staged WhatsApp / Broadcast card after re-verifying MetaTemplate === APPROVED.
 */
router.post('/confirm-staged', async (req: Request, res: Response): Promise<void> => {
  try {
    const tenant = await resolveAuthorizedTenant(req, res);
    if (!tenant) return;

    const { stagedActionId, enabledStepIds, inlineOverrides } = req.body || {};
    if (!stagedActionId || typeof stagedActionId !== 'string') {
      res.status(410).json({
        success: false,
        errorCode: 'DEPRECATED_USE_SIGNED_STAGED_ACTION',
        message: 'Unsigned /confirm-staged execution is disabled. Supply a server-signed stagedActionId via /api/pipo/confirm-action.',
      });
      return;
    }

    const tenantVertical = normalizePipoV2Vertical((tenant as any).vertical);
    ensurePipoV2Initialized(tenantVertical);
    const result = await confirmPipoStagedAction({
      stagedActionId: stagedActionId.trim(),
      tenantId: tenant._id.toString(),
      userId: String((req as any).user?.userId || 'local-user'),
      rawJwtRole: (req as any).user?.role,
      enabledStepIds: Array.isArray(enabledStepIds) ? enabledStepIds.map(String) : undefined,
      inlineOverrides: inlineOverrides && typeof inlineOverrides === 'object' ? inlineOverrides : undefined,
    });
    res.status(result.statusCode || (result.success ? 200 : 400)).json(result);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

/**
 * POST /api/pipo/confirm-action
 * Atomically executes a server-signed PipoStagedAction (supports selective step skipping & inline edits).
 */
router.post('/confirm-action', async (req: Request, res: Response): Promise<void> => {
  try {
    const tenant = await resolveAuthorizedTenant(req, res);
    if (!tenant) return;
    const tenantVertical = normalizePipoV2Vertical((tenant as any).vertical);
    ensurePipoV2Initialized(tenantVertical);

    const { stagedActionId, enabledStepIds, inlineOverrides } = req.body || {};
    if (!stagedActionId || typeof stagedActionId !== 'string') {
      res.status(400).json({ success: false, message: 'stagedActionId is required.' });
      return;
    }

    const result = await confirmPipoStagedAction({
      stagedActionId: stagedActionId.trim(),
      tenantId: tenant._id.toString(),
      userId: String((req as any).user?.userId || 'local-user'),
      rawJwtRole: (req as any).user?.role,
      enabledStepIds: Array.isArray(enabledStepIds) ? enabledStepIds.map(String) : undefined,
      inlineOverrides: inlineOverrides && typeof inlineOverrides === 'object' ? inlineOverrides : undefined
    });

    if (!result.success && result.statusCode !== 200) {
      res.status(result.statusCode).json(result);
      return;
    }

    // Debit Wallet 1 (branch sub-wallet when allocated) once only when >= 1 step actually executed
    const isSuperAdmin = resolveIsSuperAdminForQuota(req);
    const confirmBranchId =
      result.branchId || String(req.headers['x-branch-id'] || req.body?.branchId || 'main').trim() || 'main';
    let debitResult: Awaited<ReturnType<typeof debitPipoCredits>> | null = null;
    if (result.executedCount > 0) {
      const creditsCost = result.isVoice
        ? PIPO_CREDIT_COSTS.VOICE_CMD_OR_VOICE_QA
        : PIPO_CREDIT_COSTS.TEXT_PARSE_OR_CMD;
      try {
        debitResult = await debitPipoCredits({
          tenantId: tenant._id,
          branchId: confirmBranchId,
          credits: creditsCost,
          category: result.isVoice ? 'pipo_voice_cmd' : 'pipo_text_cmd',
          description: `Pipo v2 Execute (${result.executedCount} task(s)): ${(result.rawTranscript || '').slice(0, 50)}`,
          performedBy: (req as any).user?.userId
        });
      } catch (debitErr: any) {
        console.warn('[Pipo v2 Confirm Debit Non-blocking]', debitErr.message);
      }
    }

    const scopeAfter = getAvailablePipoCreditsForScope(tenant, confirmBranchId);

    res.json({
      ...result,
      v2: true,
      responseType: 'EXECUTED_RECEIPT',
      creditsCharged: debitResult ? Math.abs(debitResult.creditsChanged) : 0,
      walletBalanceAfter: debitResult?.balanceAfter ?? scopeAfter.available,
      ...(isSuperAdmin
        ? {
            monthlyRemaining: debitResult?.monthlyRemaining ?? tenant.pipoCredits?.monthlyRemaining ?? 0,
            topUpBalance: debitResult?.topUpBalance ?? tenant.pipoCredits?.topUpBalance ?? 0
          }
        : {}),
      canViewOrgQuota: isSuperAdmin
    });
  } catch (err: any) {
    console.error('[Pipo Confirm Action Error]', err);
    res.status(500).json({ success: false, message: err.message || 'Failed to confirm staged action.' });
  }
});

/**
 * POST /api/pipo/cancel-action
 * Cancels a pending PipoStagedAction cleanly (0 credits charged).
 */
router.post('/cancel-action', async (req: Request, res: Response): Promise<void> => {
  try {
    const tenant = await resolveAuthorizedTenant(req, res);
    if (!tenant) return;
    const { stagedActionId } = req.body || {};
    if (!stagedActionId) {
      res.status(400).json({ success: false, message: 'stagedActionId is required.' });
      return;
    }
    const result = await cancelPipoStagedAction({
      stagedActionId: String(stagedActionId).trim(),
      tenantId: tenant._id.toString(),
      userId: String((req as any).user?.userId || 'local-user')
    });
    res.json(result);
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
});

/**
 * GET /api/pipo/tools
 * Returns the catalog of registered Pipo v2 tools strictly scoped to the active vertical (`salon` vs `broker_os`).
 */
router.get('/tools', async (req: Request, res: Response): Promise<void> => {
  const tenant = await resolveAuthorizedTenant(req, res);
  if (!tenant) return;
  const rawVertical = String(
    req.query?.vertical ||
      req.headers['x-vertical'] ||
      req.headers['x-active-vertical'] ||
      tenant.vertical ||
      'broker_os'
  ).toLowerCase();
  const pipoVertical: PipoV2Vertical = rawVertical === 'salon' ? 'salon' : 'broker_os';
  ensurePipoV2Initialized(pipoVertical);
  const tools = listToolsForVertical(pipoVertical).map((t) => ({
    name: t.name,
    vertical: pipoVertical,
    domain: t.domain,
    title: t.title,
    description: t.description,
    riskTier: t.riskTier,
    minRole: t.minRole,
    undoSupported: t.undoSupported
  }));
  res.json({ success: true, vertical: pipoVertical, count: tools.length, tools });
});

/**
 * POST /api/pipo/undo
 * Supports both Pipo v2 persistent granular per-step undo (`undo_v2_*`) and legacy in-memory undo.
 */
router.post('/undo', async (req: Request, res: Response): Promise<void> => {
  const tenant = await resolveAuthorizedTenant(req, res);
  if (!tenant) return;

  const { undoToken } = req.body;
  if (!undoToken) {
    res.status(400).json({ error: 'undoToken is required.' });
    return;
  }

  const v2Undo = await undoPipoV2Step({
    undoToken: String(undoToken).trim(),
    tenantId: tenant._id.toString(),
    userId: (req as any).user?.userId ? String((req as any).user.userId) : undefined,
    userRole: (req as any).user?.role ? String((req as any).user.role) : undefined,
  });
  if (v2Undo.handled) {
    if (!v2Undo.success) {
      res.status(v2Undo.message.startsWith('Forbidden:') ? 403 : 400).json(v2Undo);
      return;
    }
    res.json(v2Undo);
    return;
  }

  const result = await revertPipoAction(undoToken, tenant._id.toString());
  if (!result.success) {
    res.status(result.message.startsWith('Forbidden:') ? 403 : 400).json(result);
    return;
  }

  res.json(result);
});

/**
 * POST /api/pipo/topup
 * Credits Wallet 1 (Normal Pipo AI Non-Expiring Top-Up Pack).
 */
router.post('/topup', async (req: Request, res: Response): Promise<void> => {
  try {
    const tenant = await resolveAuthorizedTenant(req, res);
    if (!tenant) return;
    if (!assertBillingMutationAuthorized(req, res, tenant)) return;

    const packId = String(req.body?.packId || '');
    const matchedPack = PIPO_TOPUP_PACKS.find((p) => p.id === packId);
    if (!matchedPack) {
      res.status(400).json({ error: 'Invalid Wallet 1 Pipo top-up pack selected.' });
      return;
    }

    const op = await creditPipoCredits({
      tenantId: tenant._id,
      credits: matchedPack.credits,
      packPriceInr: matchedPack.priceInr,
      category: 'pipo_credit_pack',
      reference: req.body?.razorpayPaymentId || req.body?.paymentRef || `pipo_topup_${Date.now()}`,
      description: `Recharged Wallet 1 (${matchedPack.label} · ₹${matchedPack.priceInr} -> +${matchedPack.credits} Pipo Cr)`,
      performedBy: (req as any).user?.userId
    });

    const branchId = String(req.body?.branchId || req.headers['x-branch-id'] || '').trim() || undefined;
    const summary = await getDualWalletSummary(tenant._id, { branchId, isSuperAdmin: true });
    res.json({ success: true, op, ...summary });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

/**
 * POST /api/pipo/branches/allocate
 * Super Admin distributes credits from the Organisation Unallocated Pool into a specific Salon/Branch sub-wallet.
 */
router.post('/branches/allocate', async (req: Request, res: Response): Promise<void> => {
  try {
    const tenant = await resolveAuthorizedTenant(req, res);
    if (!tenant) return;
    if (!resolveIsSuperAdminForQuota(req)) {
      res.status(403).json({
        success: false,
        error: 'Only Super Admin can allocate Pipo credits across salon branches.'
      });
      return;
    }
    if (String((tenant as any).vertical || '').toLowerCase() === 'salon') {
      const { loadSalonTenantCapabilities } = await import('../salon/salonTierAndRoleGuards');
      const caps = await loadSalonTenantCapabilities(tenant._id.toString());
      if (!caps.features.branchPipoSubWallets) {
        res.status(403).json({
          success: false,
          code: 'PLAN_UPGRADE_REQUIRED',
          feature: 'branchPipoSubWallets',
          currentTier: caps.id,
          requiredTier: 'ultra',
          error: 'Branch Pipo AI sub-wallets require Salon Ultra.',
        });
        return;
      }
    }

    const { branchId, branchName, credits } = req.body || {};
    if (!branchId || !Number.isFinite(Number(credits)) || Number(credits) <= 0) {
      res.status(400).json({ success: false, error: 'Valid branchId and positive credits amount are required.' });
      return;
    }

    const op = await allocatePipoCreditsToBranch({
      tenantId: tenant._id,
      branchId: String(branchId),
      branchName: branchName ? String(branchName) : undefined,
      credits: Number(credits),
      performedBy: (req as any).user?.userId
    });

    const activeBranchId = String(req.headers['x-branch-id'] || branchId).trim() || undefined;
    const summary = await getDualWalletSummary(tenant._id, { branchId: activeBranchId, isSuperAdmin: true });
    res.json({
      success: true,
      message: `Allocated ${Number(credits).toLocaleString('en-IN')} Cr to ${branchName || branchId}.`,
      op,
      ...summary
    });
  } catch (err: any) {
    res.status(400).json({ success: false, error: err.message || 'Failed to allocate branch credits.' });
  }
});

/**
 * POST /api/pipo/branches/reclaim
 * Super Admin reclaims unused Pipo credits from a salon branch back into the Organisation Pool.
 */
router.post('/branches/reclaim', async (req: Request, res: Response): Promise<void> => {
  try {
    const tenant = await resolveAuthorizedTenant(req, res);
    if (!tenant) return;
    if (!resolveIsSuperAdminForQuota(req)) {
      res.status(403).json({
        success: false,
        error: 'Only Super Admin can reclaim Pipo credits from salon branches.'
      });
      return;
    }
    if (String((tenant as any).vertical || '').toLowerCase() === 'salon') {
      const { loadSalonTenantCapabilities } = await import('../salon/salonTierAndRoleGuards');
      const caps = await loadSalonTenantCapabilities(tenant._id.toString());
      if (!caps.features.branchPipoSubWallets) {
        res.status(403).json({
          success: false,
          code: 'PLAN_UPGRADE_REQUIRED',
          feature: 'branchPipoSubWallets',
          currentTier: caps.id,
          requiredTier: 'ultra',
          error: 'Branch Pipo AI sub-wallets require Salon Ultra.',
        });
        return;
      }
    }

    const { branchId, credits } = req.body || {};
    if (!branchId || !Number.isFinite(Number(credits)) || Number(credits) <= 0) {
      res.status(400).json({ success: false, error: 'Valid branchId and positive credits amount are required.' });
      return;
    }

    const op = await reclaimPipoCreditsFromBranch({
      tenantId: tenant._id,
      branchId: String(branchId),
      credits: Number(credits),
      performedBy: (req as any).user?.userId
    });

    const activeBranchId = String(req.headers['x-branch-id'] || branchId).trim() || undefined;
    const summary = await getDualWalletSummary(tenant._id, { branchId: activeBranchId, isSuperAdmin: true });
    res.json({
      success: true,
      message: `Reclaimed ${Number(credits).toLocaleString('en-IN')} Cr back to organisation pool.`,
      op,
      ...summary
    });
  } catch (err: any) {
    res.status(400).json({ success: false, error: err.message || 'Failed to reclaim branch credits.' });
  }
});

/**
 * POST /api/pipo/calling-topup
 * Credits Wallet 2 (Separate Non-Expiring Calling Credits Pack: ₹499/₹999/₹2,499/₹4,999).
 */
router.post('/calling-topup', async (req: Request, res: Response): Promise<void> => {
  try {
    const tenant = await resolveAuthorizedTenant(req, res);
    if (!tenant) return;
    if (!assertBillingMutationAuthorized(req, res, tenant)) return;

    const packId = String(req.body?.packId || '');
    const matchedPack = CALLING_TOPUP_PACKS.find((p) => p.id === packId);
    if (!matchedPack) {
      res.status(400).json({ error: 'Invalid Wallet 2 Calling top-up pack selected.' });
      return;
    }

    const op = await creditCallingCredits({
      tenantId: tenant._id,
      credits: matchedPack.credits,
      packPriceInr: matchedPack.priceInr,
      category: 'calling_credit_pack',
      reference: req.body?.razorpayPaymentId || req.body?.paymentRef || `call_topup_${Date.now()}`,
      description: `Recharged Wallet 2 (${matchedPack.label} · ₹${matchedPack.priceInr} -> +${matchedPack.credits} Calling Cr / ${matchedPack.minutesIncluded} mins)`,
      performedBy: (req as any).user?.userId
    });

    const branchId = String(req.body?.branchId || req.headers['x-branch-id'] || '').trim() || undefined;
    const summary = await getDualWalletSummary(tenant._id, { branchId, isSuperAdmin: true });
    res.json({ success: true, op, ...summary });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

/**
 * POST /api/pipo/activate-did
 * Activates ₹279/mo (+₹400 setup) India Plivo +91 DID -> grants flat 840 Calling Credits (70 mins) monthly in Wallet 2.
 */
router.post('/activate-did', async (req: Request, res: Response): Promise<void> => {
  try {
    const tenant = await resolveAuthorizedTenant(req, res);
    if (!tenant) return;
    if (!assertBillingMutationAuthorized(req, res, tenant)) return;

    const op = await activateOrRenewCallingDid({
      tenantId: tenant._id,
      phoneNumber: req.body?.phoneNumber || '+912248901234',
      didCount: req.body?.didCount ? Number(req.body.didCount) : 1,
      kycStatus: req.body?.kycStatus || 'verified',
      performedBy: (req as any).user?.userId
    });

    const branchId = String(req.body?.branchId || req.headers['x-branch-id'] || '').trim() || undefined;
    const summary = await getDualWalletSummary(tenant._id, { branchId, isSuperAdmin: true });
    res.json({ success: true, op, ...summary });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

/**
 * GET /api/pipo/quota
 * Returns Wallet 1 (Normal Pipo AI) & Wallet 2 balances.
 * Non-Super-Admin callers strictly receive ONLY their active salon branch's allocated balance (zero chain quota exposure).
 */
router.get('/quota', async (req: Request, res: Response): Promise<void> => {
  try {
    const tenant = await resolveAuthorizedTenant(req, res);
    if (!tenant) return;

    const isSuperAdmin = resolveIsSuperAdminForQuota(req);
    const branchId = String(req.query?.branchId || req.headers['x-branch-id'] || '').trim() || undefined;
    const summary = await getDualWalletSummary(tenant._id, { branchId, isSuperAdmin });
    const pipoUsed = summary.pipoCredits.usedThisCycle;
    const pipoRemaining = summary.pipoCredits.totalAvailable;

    res.json({
      ...(isSuperAdmin
        ? {
            tier: tenant.planTier || 'standard_pro',
            pipoQuota: summary.pipoCredits.monthlyQuota
          }
        : {}),
      pipoUsed,
      pipoRemaining,
      unitCostPaise: 25,
      currency: 'INR',
      ...summary
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

/**
 * POST /api/pipo/meta-spend/sync
 * Pulls official WABA pricing_analytics spend & category volume directly from Meta Graph API.
 */
router.post('/meta-spend/sync', async (req: Request, res: Response): Promise<void> => {
  try {
    const tenant = await resolveAuthorizedTenant(req, res);
    if (!tenant) return;

    const result = await syncMetaPricingAnalyticsFromGraph(tenant);
    res.json({ success: true, ...result });
  } catch (err: any) {
    res.status(502).json({
      success: false,
      error: err?.response?.data?.error?.message || err.message || 'Could not sync Meta pricing analytics.'
    });
  }
});

export default router;
