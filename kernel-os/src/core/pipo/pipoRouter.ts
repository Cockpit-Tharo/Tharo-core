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
  CALLING_TOPUP_PACKS,
  CreditExhaustedError,
  PIPO_CREDIT_COSTS,
  PIPO_HARD_CAPS,
  PIPO_TOPUP_PACKS,
  activateOrRenewCallingDid,
  creditCallingCredits,
  creditPipoCredits,
  debitPipoCredits,
  ensureTenantCreditWalletsInitialized,
  getDualWalletSummary
} from '../wallet/walletService';
import { syncMetaPricingAnalyticsFromGraph } from '../messaging/metaBillingService';

const router = Router();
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

  let tenantId = (req as any).user?.tenantId || req.headers['x-tenant-id'];
  let tenant =
    tenantId && /^[0-9a-fA-F]{24}$/.test(String(tenantId))
      ? await Tenant.findById(tenantId)
      : tenantId
      ? await Tenant.findOne({ slug: String(tenantId).toLowerCase() })
      : null;

  if (!tenant && !tenantId && process.env.NODE_ENV !== 'production') {
    tenant = (await Tenant.findOne({ slug: 'tharo-demo' })) || (await Tenant.findOne());
  }

  if (!tenant && (!tenantId || String(tenantId) === 'tharo-demo') && process.env.NODE_ENV !== 'production') {
    tenant = await Tenant.create({
      name: 'Tharo Flagship Clinic & Salon',
      slug: 'tharo-demo',
      vertical: 'clinic',
      planTier: 'enterprise',
      billingStatus: 'active',
      pipoUsage: { tasksUsed: 0, quota: 1000 },
      wallet: { balance: 1450.5, currency: 'INR', autoRechargeEnabled: true, thresholdAlertPaise: 5000 }
    });
  }

  if (!tenant) {
    res.status(404).json({ error: 'Tenant not found.' });
    return null;
  }

  return ensureTenantCreditWalletsInitialized(tenant._id);
}

/**
 * Enforces Admin RBAC + verified Razorpay payment HMAC in production for Wallet 1/2 recharges and DID activation.
 */
function assertBillingMutationAuthorized(req: Request, res: Response, tenant: ITenant): boolean {
  const user = (req as any).user;
  if (user && !['TENANT_ADMIN', 'SUPER_ADMIN'].includes(user.role)) {
    res.status(403).json({
      success: false,
      error: 'Only workspace admins may recharge credit wallets or activate +91 DIDs.'
    });
    return false;
  }

  if (process.env.NODE_ENV === 'production') {
    if (user?.role === 'SUPER_ADMIN' && req.body?.paymentRef) {
      return true;
    }
    const orderId = String(req.body?.razorpayOrderId || '');
    const paymentId = String(req.body?.razorpayPaymentId || '');
    const signature = String(req.body?.razorpaySignature || '');
    const secret = process.env.RAZORPAY_KEY_SECRET || tenant.paymentGateways?.razorpay?.keySecret || '';

    if (!orderId || !paymentId || !signature || !secret) {
      res.status(402).json({
        success: false,
        code: 'PAYMENT_VERIFICATION_REQUIRED',
        error: 'Verified Razorpay payment signature is required to credit prepaid wallets in production.'
      });
      return false;
    }

    const expectedSig = crypto.createHmac('sha256', secret).update(`${orderId}|${paymentId}`).digest('hex');
    const a = Buffer.from(expectedSig);
    const b = Buffer.from(signature);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      res.status(403).json({
        success: false,
        code: 'INVALID_PAYMENT_SIGNATURE',
        error: 'Invalid Razorpay payment signature.'
      });
      return false;
    }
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
    const vertical = String(req.body?.vertical || req.headers['x-vertical'] || req.headers['x-active-vertical'] || tenant.vertical || 'clinic').toLowerCase();
    const branchId = String(req.body?.branchId || req.headers['x-branch-id'] || 'main').trim() || 'main';
    const mode = (String(req.body?.mode || 'auto').toLowerCase() as 'auto' | 'command' | 'qa');

    const isVoice = Boolean(req.file);
    const creditsRequired = isVoice ? PIPO_CREDIT_COSTS.VOICE_CMD_OR_VOICE_QA : PIPO_CREDIT_COSTS.TEXT_PARSE_OR_CMD;

    // 1. Voice Command Audio Duration Cap (<= 30s; longer files use 3 Cr/min recording upload)
    if (req.file) {
      const estDurationSec = Number(req.body?.durationSeconds || estimateAudioDurationSeconds(req.file.buffer, req.file.originalname));
      if (estDurationSec > PIPO_HARD_CAPS.MAX_VOICE_CMD_SECONDS + 5) {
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

    // 2. Pre-check Wallet 1 balance BEFORE calling Soniox / Gemini
    const w1Avail =
      Math.max(0, Number(tenant.pipoCredits?.monthlyRemaining || 0)) +
      Math.max(0, Number(tenant.pipoCredits?.topUpBalance || 0));

    if (w1Avail < creditsRequired) {
      res.status(402).json({
        success: false,
        error: 'PIPO_CREDITS_EXHAUSTED',
        code: 'PIPO_CREDITS_EXHAUSTED',
        message: `Insufficient Pipo AI Credits (Wallet 1). Required ${creditsRequired} Cr, available ${w1Avail} Cr.`,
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

    if (!transcript) {
      res.status(400).json({ error: 'No audio or transcript provided.' });
      return;
    }

    // 4. Parse Intent via Gemini 2.5 Flash-Lite
    const parsedCommand = await parsePipoVoiceIntent(transcript, vertical, mode);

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

    const avail =
      Math.max(0, Number(tenant.pipoCredits?.monthlyRemaining || 0)) +
      Math.max(0, Number(tenant.pipoCredits?.topUpBalance || 0));

    if (avail < PIPO_CREDIT_COSTS.VOICE_CMD_OR_VOICE_QA) {
      res.status(402).json({
        success: false,
        code: 'PIPO_CREDITS_EXHAUSTED',
        message: 'Insufficient Wallet 1 Pipo AI credits for voice command.'
      });
      return;
    }

    const tokenInfo = await issueSonioxTemporaryKey(PIPO_HARD_CAPS.MAX_VOICE_CMD_SECONDS);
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

    const { templateName, phone, customerName, targetSegment } = req.body || {};
    const cleanTpl = String(templateName || '').trim();
    if (!cleanTpl) {
      res.status(400).json({ success: false, errorCode: 'TEMPLATE_REQUIRED', message: 'templateName is required.' });
      return;
    }

    const approvedTpl = await MetaTemplate.findOne({
      tenantId: tenant._id,
      name: cleanTpl,
      status: 'APPROVED'
    }).lean();

    if (!approvedTpl) {
      res.status(400).json({
        success: false,
        errorCode: 'TEMPLATE_NOT_APPROVED',
        message: `Template "${cleanTpl}" is not currently APPROVED by Meta for this tenant.`
      });
      return;
    }

    if (phone) {
      let customer = await Customer.findOne({ tenantId: tenant._id, phone: String(phone).trim() });
      if (!customer) {
        customer = await Customer.create({
          tenantId: tenant._id,
          phone: String(phone).trim(),
          name: customerName || String(phone).trim(),
          chatStatus: 'open'
        });
      }
      const dispatch = await sendWhatsAppSmartMessage({
        tenantId: tenant._id.toString(),
        customerId: customer._id.toString(),
        templateName: approvedTpl.name,
        templateLanguage: approvedTpl.language || 'en'
      });
      res.json({ success: true, message: `Approved template "${approvedTpl.name}" dispatched.`, dispatch });
      return;
    }

    // Target segment count check (stays safe, dispatches up to capped batch synchronously or acknowledges campaign)
    const recipients = await Customer.find({
      tenantId: tenant._id,
      optOut: { $ne: true },
      ...(targetSegment && targetSegment !== 'all_active' ? { tags: targetSegment } : {})
    })
      .select('_id phone name')
      .limit(25)
      .lean();

    res.json({
      success: true,
      message: `Approved template "${approvedTpl.name}" confirmed for ${recipients.length} eligible recipient(s).`,
      templateName: approvedTpl.name,
      eligibleCount: recipients.length
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

/**
 * POST /api/pipo/undo
 */
router.post('/undo', async (req: Request, res: Response): Promise<void> => {
  const tenant = await resolveAuthorizedTenant(req, res);
  if (!tenant) return;

  const { undoToken } = req.body;
  if (!undoToken) {
    res.status(400).json({ error: 'undoToken is required.' });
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
    const matchedPack = PIPO_TOPUP_PACKS.find((p) => p.id === packId || p.priceInr === Number(req.body?.priceInr));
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

    const summary = await getDualWalletSummary(tenant._id);
    res.json({ success: true, op, ...summary });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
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
    const matchedPack = CALLING_TOPUP_PACKS.find((p) => p.id === packId || p.priceInr === Number(req.body?.priceInr));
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

    const summary = await getDualWalletSummary(tenant._id);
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

    const summary = await getDualWalletSummary(tenant._id);
    res.json({ success: true, op, ...summary });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

/**
 * GET /api/pipo/quota
 * Returns complete Wallet 1 (Normal Pipo AI), Wallet 2 (India Calling), caps & pack catalogs,
 * plus backward-compatible pipoQuota/pipoUsed/pipoRemaining fields.
 */
router.get('/quota', async (req: Request, res: Response): Promise<void> => {
  try {
    const tenant = await resolveAuthorizedTenant(req, res);
    if (!tenant) return;

    const summary = await getDualWalletSummary(tenant._id);
    const pipoQuota = summary.pipoCredits.monthlyQuota;
    const pipoUsed = summary.pipoCredits.usedThisCycle;
    const pipoRemaining = summary.pipoCredits.totalAvailable;

    res.json({
      tier: tenant.planTier || 'standard_pro',
      pipoQuota,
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
