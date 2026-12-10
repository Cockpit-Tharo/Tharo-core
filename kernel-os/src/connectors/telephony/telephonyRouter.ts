import { Router, Request, Response, NextFunction } from 'express';
import crypto from 'node:crypto';
import mongoose from 'mongoose';
import multer from 'multer';
import twilio from 'twilio';
import { requireAuth, requireRole } from '../../core/auth/authMiddleware';
import { enforceTenantScope, rejectViewerMutations } from '../../core/auth/enforceTenantScope';

const telephonyAuth = [requireAuth, enforceTenantScope, rejectViewerMutations];
import Tenant, { invalidateTenantCache } from '../../core/tenant/Tenant';
import { encryptSecret, decryptSecret } from '../../core/security/secretCrypto';
import RealEstateLead from '../../models/real_estate/RealEstateLead';
import CallRecord from '../../models/telephony/CallRecord';
import { generateVoiceAccessToken, makeOutboundCall, buildDialTwiML } from './twilioService';
import {
  buildPlivoAnswerXml,
  generatePlivoWebRtcSession,
  isPlivoConfigured,
  makePlivoOutboundCall,
  verifyPlivoWebhookSignature
} from './plivoService';
import { analyzeCallTranscript, processEndedCall } from './callProcessor';
import { fetchMetaCallTranscript, parseWhatsAppCallWebhook } from './whatsAppCallingService';
import { CALLING_WALLET_RATES, THARO_CALL_RATES } from './types';
import {
  CreditExhaustedError,
  PIPO_CREDIT_COSTS,
  PIPO_HARD_CAPS,
  debitPipoCredits,
  ensureTenantCreditWalletsInitialized,
  getDualWalletSummary
} from '../../core/wallet/walletService';
import { estimateAudioDurationSeconds, issueSonioxTemporaryKey } from '../../core/voice/sonioxService';
import { transcribeAudioResilient } from '../../core/voice/whisperService';
import {
  appendCallToLeadAndChat,
  findCustomerByPhoneOrId,
  normalizeClientPhone,
  normalizeSegmentsList,
  syncDeveloperLeadToCustomer
} from '../../core/real_estate/developerClientSyncService';

import { sendWhatsAppSmartMessage } from '../../core/messaging/smartInterceptor';
import { checkWhatsAppNumberExists } from '../../core/messaging/numberVerifier';

const router = Router();

const ALLOWED_AUDIO_EXTENSIONS = new Set(['m4a', 'mp3', 'wav', 'ogg', 'webm', 'aac']);
const audioUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: PIPO_HARD_CAPS.MAX_UPLOAD_BYTES },
  fileFilter: (_req, file, cb) => {
    const ext = file.originalname.split('.').pop()?.toLowerCase() || '';
    const isAudioMime = file.mimetype.startsWith('audio/') || file.mimetype === 'video/webm';
    if (ALLOWED_AUDIO_EXTENSIONS.has(ext) || isAudioMime) {
      cb(null, true);
    } else {
      cb(new Error('Unsupported audio format. Upload .m4a, .mp3, .wav, .ogg, or .webm files only.'));
    }
  }
});

/**
 * Validates Twilio X-Twilio-Signature header on webhook routes when an Auth Token
 * is configured on the tenant or environment (bypassed only when explicitly allowed
 * via ALLOW_UNSIGNED_TELEPHONY_WEBHOOKS=true or when no Twilio token is configured).
 */
async function verifyTwilioSignature(req: Request, res: Response, next: NextFunction) {
  if (
    process.env.NODE_ENV !== 'production' &&
    process.env.ALLOW_UNSIGNED_TELEPHONY_WEBHOOKS === 'true'
  ) {
    return next();
  }

  const tenantId = typeof req.query.tenantId === 'string' ? req.query.tenantId : '';
  let authToken = (process.env.TWILIO_AUTH_TOKEN || '').trim();
  if (tenantId && mongoose.Types.ObjectId.isValid(tenantId)) {
    const tenant = await Tenant.findById(tenantId).select('integrations.telephony.twilioAuthToken').lean();
    if (tenant?.integrations?.telephony?.twilioAuthToken) {
      authToken = decryptSecret(tenant.integrations.telephony.twilioAuthToken) || authToken;
    }
  }

  if (!authToken) {
    return res.status(401).send('Twilio auth token not configured.');
  }

  const signature = req.header('x-twilio-signature') || '';
  if (!signature) {
    return res.status(403).send('Missing Twilio signature.');
  }

  const baseUrl = (
    process.env.PUBLIC_BACKEND_URL ||
    (process.env.NODE_ENV === 'production' ? '' : `${req.protocol}://${req.get('host')}`)
  ).replace(/\/$/, '');
  if (!baseUrl) {
    return res.status(503).send('PUBLIC_BACKEND_URL not configured.');
  }
  const fullUrl = `${baseUrl}${req.originalUrl}`;
  const isValid = twilio.validateRequest(authToken, signature, fullUrl, req.body || {});
  if (!isValid) {
    console.warn(`[Telephony Security] Invalid Twilio signature on ${req.path}`);
    return res.status(403).send('Invalid Twilio signature.');
  }
  return next();
}

/**
 * GET /api/telephony/rates
 * Returns active retail rate card for outbound and inbound calls.
 */
router.get('/rates', (_req: Request, res: Response) => {
  return res.json({ rates: THARO_CALL_RATES });
});

/**
 * POST /api/telephony/token
 * Generates temporary WebRTC capability token for in-browser calling.
 */
router.post('/token', ...telephonyAuth, async (req: Request, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) {
      return res.status(400).json({ error: 'Tenant ID required.' });
    }
    const identity = req.user?.userId || 'agent_browser';

    const token = generateVoiceAccessToken(identity, tenantId);
    return res.json({ token, identity });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

/**
 * GET /api/telephony/calls
 * Lists Twilio & Manual calls filtered by leadId, customerId, phone, mode, or sentiment.
 */
router.get('/calls', ...telephonyAuth, async (req: Request, res: Response) => {
  try {
    const tenantId = req.user?.tenantId || (req.query.tenantId as string);
    if (!tenantId || !mongoose.Types.ObjectId.isValid(tenantId)) {
      return res.status(400).json({ error: 'Valid Tenant ID required.' });
    }

    const { leadId, customerId, phone, mode, sentiment } = req.query;
    const limit = Math.min(200, Math.max(1, Number(req.query.limit || 50)));
    const query: Record<string, any> = {
      tenantId: new mongoose.Types.ObjectId(tenantId)
    };

    const orMatches: any[] = [];
    if (leadId && mongoose.Types.ObjectId.isValid(String(leadId))) {
      orMatches.push({ leadId: new mongoose.Types.ObjectId(String(leadId)) });
    }
    if (customerId && mongoose.Types.ObjectId.isValid(String(customerId))) {
      orMatches.push({ customerId: new mongoose.Types.ObjectId(String(customerId)) });
    }
    if (phone) {
      const normalized = normalizeClientPhone(String(phone));
      const digits = normalized.replace(/[^0-9]/g, '');
      const tail10 = digits.length >= 10 ? digits.slice(-10) : digits;
      if (tail10) {
        orMatches.push({ phone: { $regex: `${tail10}$` } });
      }
    }

    if (orMatches.length === 1) {
      Object.assign(query, orMatches[0]);
    } else if (orMatches.length > 1) {
      query.$or = orMatches;
    }

    if (mode === 'twilio') {
      query.mode = { $in: ['twilio', 'plivo'] };
    } else if (mode === 'plivo' || mode === 'manual') {
      query.mode = mode;
    }
    if (sentiment && sentiment !== 'all') {
      query.sentiment = String(sentiment);
    }

    const calls = await CallRecord.find(query).sort({ createdAt: -1 }).limit(limit).lean();
    return res.json({ success: true, calls });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

/**
 * POST /api/telephony/call, /api/telephony/plivo/call & /api/telephony/twilio/call
 * Outbound Cloud Click-to-Call (Plivo India WebRTC Primary -> Wallet 2 Calling Credits).
 */
const handleOutboundCall = async (req: Request, res: Response) => {
  try {
    const tenantId = req.user?.tenantId || req.body.tenantId;
    if (!tenantId) {
      return res.status(400).json({ error: 'Tenant ID required.' });
    }
    const { leadId, customerId, contactName } = req.body;
    const rawPhone = req.body.toPhone || req.body.to;
    const cleanPhone = normalizeClientPhone(rawPhone);

    if (!cleanPhone) {
      return res.status(400).json({ error: 'Destination phone number (toPhone) is required.' });
    }

    const tenant = await ensureTenantCreditWalletsInitialized(tenantId);
    const telConfig = tenant.integrations?.telephony;
    const hasPlivo = isPlivoConfigured(tenant);
    const decryptedTwilioToken = decryptSecret(telConfig?.twilioAuthToken);
    const decryptedPlivoToken = decryptSecret(telConfig?.plivoAuthToken);
    const hasTwilio = Boolean(
      (telConfig?.twilioAccountSid && decryptedTwilioToken) ||
        (process.env.TWILIO_ACCOUNT_SID && process.env.TWILIO_AUTH_TOKEN)
    );
    const requestedProvider =
      typeof req.body?.provider === 'string' ? req.body.provider.trim().toLowerCase() : '';
    const useTwilioExplicitly =
      requestedProvider === 'twilio' ||
      (req.path.includes('twilio') && requestedProvider !== 'plivo') ||
      (requestedProvider !== 'plivo' && !hasPlivo && hasTwilio) ||
      (!requestedProvider && telConfig?.provider === 'twilio' && hasTwilio);

    if (!useTwilioExplicitly) {
      const w2Avail =
        Math.max(0, Number(tenant.callingCredits?.monthlyRemaining || 0)) +
        Math.max(0, Number(tenant.callingCredits?.topUpBalance || 0));
      const requiredPerMin = telConfig?.simForwardingEnabled
        ? CALLING_WALLET_RATES.SIM_BRIDGE_CREDITS_PER_MIN
        : CALLING_WALLET_RATES.WEBRTC_CREDITS_PER_MIN;

      if (w2Avail < requiredPerMin) {
        return res.status(402).json({
          success: false,
          error: 'CALLING_CREDITS_EXHAUSTED',
          code: 'CALLING_CREDITS_EXHAUSTED',
          requiredCredits: requiredPerMin,
          availableCredits: w2Avail,
          message: `Insufficient Calling Credits (Wallet 2). At least ${requiredPerMin} Calling Credits (1 min) required. Normal Pipo AI credits remain unaffected.`
        });
      }
    } else if (tenant.wallet.balance < 10) {
      return res.status(402).json({
        error: 'Insufficient Calling Balance',
        balance: tenant.wallet.balance,
        message: 'Your INR wallet balance is below ₹10. Please top up to place legacy Twilio calls.'
      });
    }

    let resolvedCustomerId = customerId && mongoose.Types.ObjectId.isValid(customerId) ? customerId : '';
    let lead = null;
    if (leadId && mongoose.Types.ObjectId.isValid(leadId)) {
      lead = await RealEstateLead.findOne({ _id: leadId, tenantId: tenant._id.toString() });
      if (lead) {
        const syncedCustomer = await syncDeveloperLeadToCustomer(lead, { createIfMissing: true });
        if (syncedCustomer) {
          resolvedCustomerId = syncedCustomer._id.toString();
        }
      }
    } else if (!resolvedCustomerId) {
      const cust = await findCustomerByPhoneOrId(tenant._id.toString(), { phone: cleanPhone });
      if (cust) resolvedCustomerId = cust._id.toString();
    }

    const agentName =
      String(req.body.agentName || lead?.assignedAgentName || req.user?.email || 'Sales Agent').trim();
    const webhookBaseUrl = process.env.PUBLIC_BACKEND_URL || `${req.protocol}://${req.get('host')}`;

    const callResult = useTwilioExplicitly
      ? await makeOutboundCall({
          to: cleanPhone,
          from: telConfig?.twilioPhoneNumber || tenant.channels?.[0]?.displayPhoneNumber,
          tenantId: tenant._id.toString(),
          customerId: resolvedCustomerId,
          leadId: lead?._id?.toString() || (leadId || ''),
          agentName,
          accountSid: telConfig?.twilioAccountSid,
          authToken: decryptedTwilioToken || undefined,
          webhookBaseUrl
        })
      : await makePlivoOutboundCall({
          to: cleanPhone,
          from: telConfig?.plivoPhoneNumber || tenant.channels?.[0]?.displayPhoneNumber,
          tenantId: tenant._id.toString(),
          customerId: resolvedCustomerId,
          leadId: lead?._id?.toString() || (leadId || ''),
          agentName,
          authId: telConfig?.plivoAuthId,
          authToken: decryptedPlivoToken || undefined,
          webhookBaseUrl
        });

    const channel = useTwilioExplicitly
      ? 'TWILIO_PSTN'
      : telConfig?.simForwardingEnabled
      ? 'PLIVO_SIM_BRIDGE'
      : 'PLIVO_WEBRTC';

    const callRecord = await CallRecord.create({
      tenantId: tenant._id,
      vertical: lead?.vertical || 'developer_os',
      leadId: lead?._id,
      customerId: resolvedCustomerId ? new mongoose.Types.ObjectId(resolvedCustomerId) : undefined,
      phone: cleanPhone,
      contactName: contactName || lead?.name || undefined,
      mode: useTwilioExplicitly ? 'twilio' : 'plivo',
      channel,
      walletScope: useTwilioExplicitly ? 'inr' : 'calling_credits',
      direction: 'outbound',
      callSid: callResult.callSid,
      status: 'initiated',
      transcriptionStatus: 'pending',
      agentId: req.user?.userId,
      agentName
    });

    return res.json({
      success: true,
      provider: useTwilioExplicitly ? 'twilio' : 'plivo',
      callSid: callResult.callSid,
      status: callResult.status,
      callRecord
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
};

router.post('/call', ...telephonyAuth, handleOutboundCall);
router.post('/plivo/call', ...telephonyAuth, handleOutboundCall);
router.post('/twilio/call', ...telephonyAuth, handleOutboundCall);

/**
 * POST /api/telephony/manual-call/stt-token
 * Short-lived Soniox Live WebSocket key capped at 60s for manual call notes mic dictation (Wallet 1).
 */
router.post('/manual-call/stt-token', ...telephonyAuth, async (req: Request, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(400).json({ error: 'Tenant ID required.' });

    const tenant = await ensureTenantCreditWalletsInitialized(tenantId);
    const w1Avail =
      Math.max(0, Number(tenant.pipoCredits?.monthlyRemaining || 0)) +
      Math.max(0, Number(tenant.pipoCredits?.topUpBalance || 0));

    if (w1Avail < PIPO_CREDIT_COSTS.MANUAL_MIC_DICTATE_SUMMARIZE) {
      return res.status(402).json({
        success: false,
        code: 'PIPO_CREDITS_EXHAUSTED',
        message: 'Insufficient Pipo AI credits (Wallet 1) for mic dictation.'
      });
    }

    if ((tenant as any).entitlements?.hasVoiceTranscription === false) {
      return res.status(403).json({
        success: false,
        code: 'ENTITLEMENT_REQUIRED',
        message: 'Voice transcription is not enabled on your current plan.'
      });
    }

    const tokenInfo = await issueSonioxTemporaryKey(
      PIPO_HARD_CAPS.MAX_INLINE_MIC_SECONDS,
      tenant._id.toString()
    );
    return res.json({ success: true, ...tokenInfo });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

/**
 * POST /api/telephony/manual-call/transcribe-mic
 * Multipart audio dictation (capped <= 60s) -> Soniox primary (+ Groq backup) + optional Gemini summary -> 2 Cr Wallet 1.
 */
router.post('/manual-call/transcribe-mic', ...telephonyAuth, audioUpload.single('audio'), async (req: Request, res: Response) => {
  try {
    const tenantId = req.user?.tenantId || req.body?.tenantId;
    if (!tenantId || !mongoose.Types.ObjectId.isValid(tenantId)) {
      return res.status(400).json({ error: 'Valid Tenant ID required.' });
    }
    if (!req.file) {
      return res.status(400).json({ error: 'Audio recording file is required.' });
    }

    const tenant = await ensureTenantCreditWalletsInitialized(tenantId);
    const w1Avail =
      Math.max(0, Number(tenant.pipoCredits?.monthlyRemaining || 0)) +
      Math.max(0, Number(tenant.pipoCredits?.topUpBalance || 0));

    const creditsToDebit = PIPO_CREDIT_COSTS.MANUAL_MIC_DICTATE_SUMMARIZE;
    if (w1Avail < creditsToDebit) {
      return res.status(402).json({
        success: false,
        code: 'PIPO_CREDITS_EXHAUSTED',
        requiredCredits: creditsToDebit,
        availableCredits: w1Avail,
        message: `Insufficient Pipo AI credits (Wallet 1). Required ${creditsToDebit} Cr.`
      });
    }

    const clientDuration = req.body?.durationSeconds ? Number(req.body.durationSeconds) : undefined;
    const estDuration = clientDuration || estimateAudioDurationSeconds(req.file.buffer, req.file.originalname);
    if (estDuration > PIPO_HARD_CAPS.MAX_INLINE_MIC_SECONDS + 5) {
      return res.status(400).json({
        success: false,
        code: 'MIC_DURATION_CAP_EXCEEDED',
        maxSeconds: PIPO_HARD_CAPS.MAX_INLINE_MIC_SECONDS,
        detectedSeconds: estDuration,
        message: `Inline mic dictation is capped at ${PIPO_HARD_CAPS.MAX_INLINE_MIC_SECONDS}s (2 Cr). Use Upload Phone Recording (3 Cr/min) for longer files.`
      });
    }

    if ((tenant as any).entitlements?.hasVoiceTranscription === false) {
      return res.status(403).json({
        success: false,
        code: 'ENTITLEMENT_REQUIRED',
        message: 'Voice transcription is not enabled on your current plan.'
      });
    }

    const stt = await transcribeAudioResilient(req.file.buffer, req.file.originalname, {
      diarize: false,
      maxDurationSeconds: PIPO_HARD_CAPS.MAX_INLINE_MIC_SECONDS + 5,
      tenantId: tenant._id.toString(),
    });

    const transcriptText = stt.text || String(req.body?.fallbackText || '').trim();
    if (!transcriptText) {
      return res.status(400).json({ error: 'No speech detected in mic recording.' });
    }

    const shouldSummarize = String(req.body?.summarize ?? 'true') !== 'false';
    const analysis = shouldSummarize
      ? await analyzeCallTranscript(transcriptText, {
          contactName: req.body?.contactName,
          tenantId: tenant._id.toString(),
          project: req.body?.project
        })
      : undefined;

    const debit = await debitPipoCredits({
      tenantId: tenant._id,
      credits: creditsToDebit,
      category: 'pipo_manual_mic',
      description: `Manual Call Mic Dictation (${stt.durationSeconds}s, ${stt.providerUsed})`,
      performedBy: req.user?.userId
    });

    return res.json({
      success: true,
      transcript: transcriptText,
      durationSeconds: stt.durationSeconds,
      providerUsed: stt.providerUsed,
      analysis,
      creditsCharged: creditsToDebit,
      walletBalanceAfter: debit.balanceAfter
    });
  } catch (err: any) {
    if (String(err?.message || '').startsWith('AUDIO_DURATION_EXCEEDED:')) {
      return res.status(400).json({
        success: false,
        code: 'MIC_DURATION_CAP_EXCEEDED',
        message: `Inline mic dictation exceeds ${PIPO_HARD_CAPS.MAX_INLINE_MIC_SECONDS}s limit. Use Phone Recording Upload (3 Cr/min).`
      });
    }
    if (err instanceof CreditExhaustedError || err?.statusCode === 402) {
      return res.status(402).json({ success: false, code: 'PIPO_CREDITS_EXHAUSTED', message: err.message });
    }
    return res.status(500).json({ error: err.message });
  }
});

/**
 * POST /api/telephony/manual-call/assist
 * Structures rough typed call notes via Gemini 3.1 Flash-Lite -> debits 1 Cr (or 2 Cr if mic) from Wallet 1.
 */
router.post('/manual-call/assist', ...telephonyAuth, async (req: Request, res: Response) => {
  try {
    const notes = String(req.body?.notes || '').trim();
    if (!notes) {
      return res.status(400).json({ error: 'Call notes are required to generate summary.' });
    }

    const tenantId = req.user?.tenantId || req.body?.tenantId;
    const creditsToDebit = req.body?.usedMicDictation
      ? PIPO_CREDIT_COSTS.MANUAL_MIC_DICTATE_SUMMARIZE
      : PIPO_CREDIT_COSTS.TEXT_PARSE_OR_CMD;

    let walletBalanceAfter: number | undefined;
    if (tenantId && mongoose.Types.ObjectId.isValid(tenantId)) {
      const tenant = await ensureTenantCreditWalletsInitialized(tenantId);
      const w1Avail =
        Math.max(0, Number(tenant.pipoCredits?.monthlyRemaining || 0)) +
        Math.max(0, Number(tenant.pipoCredits?.topUpBalance || 0));

      if (w1Avail < creditsToDebit) {
        return res.status(402).json({
          success: false,
          code: 'PIPO_CREDITS_EXHAUSTED',
          requiredCredits: creditsToDebit,
          availableCredits: w1Avail,
          message: `Insufficient Pipo AI credits (Wallet 1). Required ${creditsToDebit} Cr.`
        });
      }

      const analysis = await analyzeCallTranscript(notes, {
        contactName: req.body?.contactName,
        project: req.body?.project
      });

      const debit = await debitPipoCredits({
        tenantId: tenant._id,
        credits: creditsToDebit,
        category: req.body?.usedMicDictation ? 'pipo_manual_mic' : 'pipo_text_cmd',
        description: `Manual call AI summarize (${creditsToDebit} Cr)`,
        performedBy: req.user?.userId
      });
      walletBalanceAfter = debit.balanceAfter;

      return res.json({
        success: true,
        analysis,
        creditsCharged: creditsToDebit,
        walletBalanceAfter
      });
    }

    const analysis = await analyzeCallTranscript(notes, {
      contactName: req.body?.contactName,
      project: req.body?.project
    });
    return res.json({ success: true, analysis, creditsCharged: 0 });
  } catch (err: any) {
    if (err instanceof CreditExhaustedError || err?.statusCode === 402) {
      return res.status(402).json({ success: false, code: 'PIPO_CREDITS_EXHAUSTED', message: err.message });
    }
    return res.status(500).json({ error: err.message });
  }
});

/**
 * POST /api/telephony/manual-call/upload-recording
 * Uploads .m4a / .mp3 / .wav / .ogg phone recording (Wallet 1: 3 Cr/min, No DID Required) -> Soniox Diarized -> Gemini Agent:/Buyer:.
 */
router.post('/manual-call/upload-recording', ...telephonyAuth, audioUpload.single('recording'), async (req: Request, res: Response) => {
  try {
    const tenantId = req.user?.tenantId || req.body?.tenantId;
    if (!tenantId || !mongoose.Types.ObjectId.isValid(tenantId)) {
      return res.status(400).json({ error: 'Valid Tenant ID required.' });
    }
    if (!req.file) {
      return res.status(400).json({ error: 'Phone call recording audio file is required.' });
    }

    const tenant = await ensureTenantCreditWalletsInitialized(tenantId);
    const estDuration = Math.max(
      1,
      Number(req.body?.durationSeconds || estimateAudioDurationSeconds(req.file.buffer, req.file.originalname))
    );
    const estMinutes = Math.max(1, Math.ceil(estDuration / 60));

    if (estMinutes > PIPO_HARD_CAPS.MAX_UPLOAD_RECORDING_MINUTES) {
      return res.status(400).json({
        success: false,
        code: 'RECORDING_DURATION_EXCEEDED',
        message: `Uploaded recordings are capped at ${PIPO_HARD_CAPS.MAX_UPLOAD_RECORDING_MINUTES} minutes per file.`
      });
    }

    const w1Avail =
      Math.max(0, Number(tenant.pipoCredits?.monthlyRemaining || 0)) +
      Math.max(0, Number(tenant.pipoCredits?.topUpBalance || 0));
    const estimatedCredits = estMinutes * PIPO_CREDIT_COSTS.UPLOADED_RECORDING_PER_MIN;

    if (w1Avail < estimatedCredits) {
      return res.status(402).json({
        success: false,
        code: 'PIPO_CREDITS_EXHAUSTED',
        requiredCredits: estimatedCredits,
        availableCredits: w1Avail,
        message: `Insufficient Pipo AI credits (Wallet 1) for ${estMinutes}m recording upload (${estimatedCredits} Cr needed at 3 Cr/min).`
      });
    }

    if ((tenant as any).entitlements?.hasVoiceTranscription === false) {
      return res.status(403).json({
        success: false,
        code: 'ENTITLEMENT_REQUIRED',
        message: 'Voice transcription is not enabled on your current plan.'
      });
    }

    // 1. Transcribe via Soniox Async primary (free Speaker 1/2 diarization) + Groq backup
    const stt = await transcribeAudioResilient(req.file.buffer, req.file.originalname, {
      diarize: true,
      tenantId: tenant._id.toString(),
    });
    const actualDuration = Math.max(estDuration, stt.durationSeconds || estDuration);
    const billedMinutes = Math.max(1, Math.ceil(actualDuration / 60));
    const creditsToCharge = billedMinutes * PIPO_CREDIT_COSTS.UPLOADED_RECORDING_PER_MIN;

    if (w1Avail < creditsToCharge) {
      return res.status(402).json({
        success: false,
        code: 'PIPO_CREDITS_EXHAUSTED',
        requiredCredits: creditsToCharge,
        availableCredits: w1Avail,
        message: `Insufficient Pipo AI credits (Wallet 1): actual duration ${billedMinutes}m requires ${creditsToCharge} Cr.`
      });
    }

    // Resolve lead / customer context
    const { leadId, customerId, contactName, direction, agentName } = req.body || {};
    let lead = null;
    if (leadId && mongoose.Types.ObjectId.isValid(String(leadId))) {
      lead = await RealEstateLead.findOne({ _id: leadId, tenantId });
    }

    const phone = normalizeClientPhone(req.body?.phone || lead?.phone || '');
    if (!phone && !lead && !customerId) {
      return res.status(400).json({ error: 'Client phone, leadId, or customerId is required.' });
    }

    const rawTranscript = stt.text || String(req.body?.fallbackTranscript || '').trim() || '[Uploaded Call Audio]';
    const analysis = await analyzeCallTranscript(rawTranscript, {
      contactName: contactName || lead?.name,
      project: lead?.interestedProject,
      resolveSpeakers: true
    });

    // 2. Atomically debit Wallet 1 (3 Cr/min)
    const debit = await debitPipoCredits({
      tenantId: tenant._id,
      credits: creditsToCharge,
      category: 'call_recording_upload',
      description: `Phone recording upload (${billedMinutes}m · ${stt.providerUsed}) for ${phone || contactName || 'client'}`,
      performedBy: req.user?.userId
    });

    // 3. Save CallRecord + sync to Lead Dossier & Chats
    const callRecord = await CallRecord.create({
      tenantId: tenant._id,
      vertical: lead?.vertical || 'developer_os',
      leadId: lead?._id,
      customerId:
        customerId && mongoose.Types.ObjectId.isValid(String(customerId))
          ? new mongoose.Types.ObjectId(String(customerId))
          : undefined,
      phone: phone || lead?.phone || '+919800000000',
      contactName: contactName || lead?.name || undefined,
      mode: 'manual',
      channel: 'MANUAL_UPLOAD',
      direction: direction === 'inbound' ? 'inbound' : 'outbound',
      status: 'completed',
      outcome:
        analysis.suggestedLeadStage === 'appointment_scheduled'
          ? 'Site Visit Booked'
          : analysis.sentiment === 'HIGH_BUYING_INTENT'
          ? 'Interested'
          : 'Connected',
      durationSeconds: actualDuration,
      billedMinutes,
      cost: 0,
      creditsCharged: creditsToCharge,
      walletScope: 'pipo_credits',
      walletDebited: true,
      transcriptionStatus: 'completed',
      transcript: analysis.transcript || rawTranscript,
      summary: analysis.summaryParagraph,
      summaryBullets: analysis.summaryBullets,
      sentiment: analysis.sentiment,
      suggestedStage: analysis.suggestedLeadStage,
      suggestedSegments: analysis.suggestedSegments,
      detectedBudget: analysis.detectedBudget,
      detectedProject: analysis.detectedProject,
      actionItems: analysis.actionItems,
      agentId: req.user?.userId,
      agentName: String(agentName || lead?.assignedAgentName || req.user?.email || 'Sales Desk').trim()
    });

    const syncRes = await appendCallToLeadAndChat({
      tenantId,
      callRecord,
      lead,
      applyStage: analysis.suggestedLeadStage,
      addSegments: analysis.suggestedSegments
    });

    return res.status(201).json({
      success: true,
      providerUsed: stt.providerUsed,
      billedMinutes,
      creditsCharged: creditsToCharge,
      walletBalanceAfter: debit.balanceAfter,
      callRecord,
      lead: syncRes.lead,
      customer: syncRes.customer,
      message: syncRes.message
    });
  } catch (err: any) {
    if (err instanceof CreditExhaustedError || err?.statusCode === 402) {
      return res.status(402).json({ success: false, code: 'PIPO_CREDITS_EXHAUSTED', message: err.message });
    }
    return res.status(500).json({ error: err.message });
  }
});

/**
 * POST /api/telephony/manual-call
 * Logs a Manual Call (summary entered manually or auto-structured) and reflects it on both Lead and Chats.
 */
router.post('/manual-call', ...telephonyAuth, async (req: Request, res: Response) => {
  try {
    const tenantId = req.user?.tenantId || req.body?.tenantId;
    if (!tenantId || !mongoose.Types.ObjectId.isValid(tenantId)) {
      return res.status(400).json({ error: 'Valid Tenant ID required.' });
    }

    const {
      leadId,
      customerId,
      contactName,
      direction,
      outcome,
      durationSeconds,
      notes,
      actionItems,
      segments,
      stage,
      nextFollowUpAt,
      autoSummarizeNotes
    } = req.body;

    let summary = String(req.body?.summary || '').trim();
    const rawNotes = String(notes || '').trim();
    const cleanPhone = normalizeClientPhone(req.body?.phone);

    if (!cleanPhone && !leadId && !customerId) {
      return res.status(400).json({ error: 'Client phone, leadId, or customerId is required.' });
    }
    if (!summary && !rawNotes) {
      return res.status(400).json({ error: 'Please provide a call summary or notes.' });
    }

    let lead = null;
    if (leadId && mongoose.Types.ObjectId.isValid(String(leadId))) {
      lead = await RealEstateLead.findOne({ _id: leadId, tenantId });
    }

    const targetPhone = cleanPhone || normalizeClientPhone(lead?.phone || '');
    if (!targetPhone) {
      return res.status(400).json({ error: 'Valid phone number required.' });
    }

    let summaryBullets: string[] = Array.isArray(req.body?.summaryBullets)
      ? req.body.summaryBullets.map((b: any) => String(b).trim()).filter(Boolean)
      : [];
    let sentiment = req.body?.sentiment || 'NEUTRAL';
    let parsedActionItems: string[] = Array.isArray(actionItems)
      ? actionItems.map((a: any) => String(a).trim()).filter(Boolean)
      : typeof actionItems === 'string'
      ? actionItems
          .split(/\n|;/)
          .map((s) => s.trim())
          .filter(Boolean)
      : [];
    let suggestedSegments = normalizeSegmentsList(segments);

    if (autoSummarizeNotes || !summary) {
      const aiRes = await analyzeCallTranscript(summary || rawNotes, {
        contactName: contactName || lead?.name,
        project: lead?.interestedProject
      });
      if (!summary) summary = aiRes.summaryParagraph;
      if (summaryBullets.length === 0) summaryBullets = aiRes.summaryBullets;
      if (!req.body?.sentiment) sentiment = aiRes.sentiment;
      if (parsedActionItems.length === 0) parsedActionItems = aiRes.actionItems;
      if (suggestedSegments.length === 0) suggestedSegments = aiRes.suggestedSegments;
    } else if (summaryBullets.length === 0) {
      summaryBullets = [summary];
    }

    const parsedFollowUp =
      nextFollowUpAt && !Number.isNaN(new Date(nextFollowUpAt).getTime())
        ? new Date(nextFollowUpAt)
        : undefined;

    const agentName = String(
      req.body?.agentName || lead?.assignedAgentName || req.user?.email || 'Sales Desk'
    ).trim();

    const callRecord = await CallRecord.create({
      tenantId: new mongoose.Types.ObjectId(tenantId),
      vertical: lead?.vertical || 'developer_os',
      leadId: lead?._id,
      customerId:
        customerId && mongoose.Types.ObjectId.isValid(String(customerId))
          ? new mongoose.Types.ObjectId(String(customerId))
          : undefined,
      phone: targetPhone,
      contactName: contactName || lead?.name || undefined,
      mode: 'manual',
      channel: 'MANUAL_PHONE',
      direction: direction === 'inbound' ? 'inbound' : 'outbound',
      status: 'completed',
      outcome: outcome || 'Connected',
      durationSeconds: Math.max(0, Number(durationSeconds || 0)),
      billedMinutes: 0,
      cost: 0,
      walletDebited: false,
      transcriptionStatus: 'none',
      summary,
      summaryBullets,
      sentiment,
      suggestedStage: stage || undefined,
      suggestedSegments,
      actionItems: parsedActionItems,
      notes: rawNotes || undefined,
      nextFollowUpAt: parsedFollowUp,
      agentId: req.user?.userId,
      agentName
    });

    const syncRes = await appendCallToLeadAndChat({
      tenantId,
      callRecord,
      lead,
      applyStage: stage,
      addSegments: suggestedSegments,
      nextFollowUpAt: parsedFollowUp
    });

    return res.status(201).json({
      success: true,
      callRecord,
      lead: syncRes.lead,
      customer: syncRes.customer,
      message: syncRes.message
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

/**
 * POST /api/telephony/calls/process-transcript
 * Runs Whisper-style AI summarization & segmentation on a Twilio call (or pasted transcript / local webhook simulation)
 * and syncs transcript + summary to Lead & Chats.
 */
router.post('/calls/process-transcript', ...telephonyAuth, async (req: Request, res: Response) => {
  try {
    const tenantId = req.user?.tenantId || req.body?.tenantId;
    if (!tenantId || !mongoose.Types.ObjectId.isValid(tenantId)) {
      return res.status(400).json({ error: 'Valid Tenant ID required.' });
    }

    const { callRecordId, leadId, customerId, transcript, durationSeconds, recordingUrl, agentName, contactName } =
      req.body;
    const cleanTranscript = String(transcript || '').trim();
    if (!cleanTranscript) {
      return res.status(400).json({ error: 'Call transcript text is required.' });
    }

    let existingCall =
      callRecordId && mongoose.Types.ObjectId.isValid(String(callRecordId))
        ? await CallRecord.findOne({ _id: callRecordId, tenantId })
        : null;

    let lead = null;
    if (leadId && mongoose.Types.ObjectId.isValid(String(leadId))) {
      lead = await RealEstateLead.findOne({ _id: leadId, tenantId });
    } else if (existingCall?.leadId) {
      lead = await RealEstateLead.findOne({ _id: existingCall.leadId, tenantId });
    }

    const phone = normalizeClientPhone(req.body?.phone || existingCall?.phone || lead?.phone || '');
    if (!phone) {
      return res.status(400).json({ error: 'Client phone number could not be resolved.' });
    }

    if (existingCall) {
      const result = await processEndedCall({
        tenantId,
        callSid: existingCall.callSid || `SIM_${existingCall._id.toString()}`,
        from: '',
        to: phone,
        durationSeconds: Math.max(10, Number(durationSeconds || existingCall.durationSeconds || 120)),
        channel: 'TWILIO_PSTN',
        direction: 'outbound',
        recordingUrl: recordingUrl || existingCall.recordingUrl,
        status: 'completed',
        customerId: customerId || existingCall.customerId?.toString(),
        leadId: lead?._id?.toString(),
        agentId: req.user?.userId,
        agentName: agentName || existingCall.agentName || lead?.assignedAgentName,
        transcriptOverride: cleanTranscript
      });
      return res.json({ success: true, ...result });
    }

    const analysis = await analyzeCallTranscript(cleanTranscript, {
      contactName: contactName || lead?.name,
      project: lead?.interestedProject
    });

    const callRecord = await CallRecord.create({
      tenantId: new mongoose.Types.ObjectId(tenantId),
      vertical: lead?.vertical || 'developer_os',
      leadId: lead?._id,
      customerId:
        customerId && mongoose.Types.ObjectId.isValid(String(customerId))
          ? new mongoose.Types.ObjectId(String(customerId))
          : undefined,
      phone,
      contactName: contactName || lead?.name || undefined,
      mode: 'twilio',
      channel: 'TWILIO_PSTN',
      direction: 'outbound',
      callSid: `TW_TRANSCRIPT_${Date.now()}`,
      recordingUrl: recordingUrl || undefined,
      status: 'completed',
      outcome:
        analysis.suggestedLeadStage === 'appointment_scheduled'
          ? 'Site Visit Booked'
          : analysis.sentiment === 'HIGH_BUYING_INTENT'
          ? 'Interested'
          : 'Connected',
      durationSeconds: Math.max(10, Number(durationSeconds || 150)),
      billedMinutes: Math.max(1, Math.ceil(Number(durationSeconds || 150) / 60)),
      cost: 0,
      walletDebited: true,
      transcriptionStatus: 'completed',
      transcript: cleanTranscript,
      summary: analysis.summaryParagraph,
      summaryBullets: analysis.summaryBullets,
      sentiment: analysis.sentiment,
      suggestedStage: analysis.suggestedLeadStage,
      suggestedSegments: analysis.suggestedSegments,
      detectedBudget: analysis.detectedBudget,
      detectedProject: analysis.detectedProject,
      actionItems: analysis.actionItems,
      agentId: req.user?.userId,
      agentName: String(agentName || lead?.assignedAgentName || req.user?.email || 'Sales Desk').trim()
    });

    const syncRes = await appendCallToLeadAndChat({
      tenantId,
      callRecord,
      lead,
      applyStage: analysis.suggestedLeadStage,
      addSegments: analysis.suggestedSegments
    });

    return res.status(201).json({
      success: true,
      callRecord,
      lead: syncRes.lead,
      customer: syncRes.customer,
      message: syncRes.message
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

/**
 * POST /api/telephony/whatsapp/send-call-invite
 */
router.post('/whatsapp/send-call-invite', ...telephonyAuth, async (req: Request, res: Response) => {
  try {
    const tenantId = req.user?.tenantId || req.body.tenantId;
    if (!tenantId) {
      return res.status(400).json({ error: 'Tenant ID required.' });
    }
    const toPhone = req.body.toPhone || req.body.to;
    if (!toPhone) {
      return res.status(400).json({ error: 'Recipient phone number is required.' });
    }

    const tenant = await Tenant.findById(tenantId);
    if (!tenant) return res.status(404).json({ error: 'Tenant not found.' });

    const channel = tenant.channels?.[0];
    if (!channel) {
      return res.status(400).json({ error: 'No active WhatsApp channel configured for this tenant.' });
    }

    const check = await checkWhatsAppNumberExists(toPhone, channel);
    if (!check.isOnWhatsApp) {
      return res.status(400).json({
        success: false,
        error: check.error || `Recipient phone number (+${check.phone}) is not registered on WhatsApp.`,
        isOnWhatsApp: false,
        phone: check.phone
      });
    }

    let customer = await findCustomerByPhoneOrId(tenant._id.toString(), {
      customerId: req.body.customerId,
      phone: toPhone
    });
    if (!customer) {
      const clean = normalizeClientPhone(toPhone);
      customer = await (await import('../../core/messaging/Customer')).default.create({
        tenantId,
        phone: clean,
        name: req.body.customerName || 'Customer',
        chatStatus: 'open'
      });
    }

    const businessPhone =
      tenant.channels?.[0]?.displayPhoneNumber ||
      tenant.integrations?.telephony?.twilioPhoneNumber ||
      '+91 (555) 019-2831';
    const agentName = req.body.agentName || 'Client Specialist';
    const slotText = req.body.slotText || 'today';

    const inviteText = `[Voice Consultation Request]\n\nHello ${
      customer.name || 'there'
    }, ${agentName} is ready to connect with you (${slotText}). You can reach our direct line at ${businessPhone} or reply on this chat.`;

    const result = await sendWhatsAppSmartMessage({
      tenantId: tenant._id.toString(),
      customerId: customer._id.toString(),
      customText: inviteText
    });

    return res.json({
      success: true,
      message: 'WhatsApp Call Invite dispatched to customer.',
      result
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

/**
 * POST /api/telephony/whatsapp/verify-number
 */
router.post('/whatsapp/verify-number', ...telephonyAuth, async (req: Request, res: Response) => {
  try {
    const tenantId = req.user?.tenantId || req.body.tenantId;
    const phone = req.body.phone || req.body.toPhone || req.body.to;
    if (!phone) {
      return res.status(400).json({ error: 'Phone number is required.' });
    }

    const tenant = await Tenant.findById(tenantId);
    if (!tenant) return res.status(404).json({ error: 'Tenant not found.' });

    const channel = tenant.channels?.[0];
    if (!channel) {
      return res.status(400).json({ error: 'No active WhatsApp channel configured.' });
    }

    const result = await checkWhatsAppNumberExists(phone, channel);
    if (!result.isOnWhatsApp) {
      return res.status(400).json({
        success: false,
        isOnWhatsApp: false,
        phone: result.phone,
        error: result.error || `Phone number +${result.phone} is not registered on WhatsApp.`
      });
    }

    return res.json({
      success: true,
      isOnWhatsApp: true,
      phone: result.phone,
      waId: result.waId
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

/**
 * PUT /api/telephony/calls/:id
 * Edits a logged call's summary, outcome, sentiment, action items, notes, or follow-up
 * and re-syncs both the RealEstateLead and the linked Chats internal Call Summary Message.
 */
router.put('/calls/:id', ...telephonyAuth, async (req: Request, res: Response) => {
  try {
    const tenantId = req.user?.tenantId || req.body?.tenantId;
    if (!tenantId || !mongoose.Types.ObjectId.isValid(tenantId)) {
      return res.status(400).json({ error: 'Valid Tenant ID required.' });
    }
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ error: 'Invalid call record ID.' });
    }

    const callRecord = await CallRecord.findOne({
      _id: req.params.id,
      tenantId: new mongoose.Types.ObjectId(tenantId)
    });
    if (!callRecord) {
      return res.status(404).json({ error: 'Call record not found.' });
    }

    const { outcome, sentiment, summary, notes, actionItems, nextFollowUpAt, durationSeconds } =
      req.body || {};

    if (typeof outcome === 'string' && outcome.trim()) callRecord.outcome = outcome.trim();
    if (typeof sentiment === 'string' && sentiment.trim()) callRecord.sentiment = sentiment.trim() as any;
    if (typeof summary === 'string') {
      callRecord.summary = summary.trim();
      if (summary.trim()) callRecord.summaryBullets = [summary.trim()];
    }
    if (typeof notes === 'string') callRecord.notes = notes.trim();
    if (durationSeconds !== undefined && Number.isFinite(Number(durationSeconds))) {
      callRecord.durationSeconds = Math.max(0, Math.round(Number(durationSeconds)));
    }
    if (Array.isArray(actionItems)) {
      callRecord.actionItems = actionItems.map((a: any) => String(a).trim()).filter(Boolean);
    } else if (typeof actionItems === 'string') {
      callRecord.actionItems = actionItems
        .split(/\n|;/)
        .map((s) => s.trim())
        .filter(Boolean);
    }
    if (nextFollowUpAt !== undefined) {
      callRecord.nextFollowUpAt =
        nextFollowUpAt && !Number.isNaN(new Date(nextFollowUpAt).getTime())
          ? new Date(nextFollowUpAt)
          : undefined;
    }

    await callRecord.save();

    const syncRes = await appendCallToLeadAndChat({
      tenantId,
      callRecord,
      nextFollowUpAt: callRecord.nextFollowUpAt
    });

    return res.json({
      success: true,
      callRecord,
      lead: syncRes.lead,
      customer: syncRes.customer,
      message: syncRes.message
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

/**
 * POST /api/telephony/calls/:id/retry-transcription
 * Retries audio download, Whisper transcription, and AI summarization for a Twilio call record.
 */
router.post('/calls/:id/retry-transcription', ...telephonyAuth, async (req: Request, res: Response) => {
  try {
    const tenantId = req.user?.tenantId || req.body?.tenantId;
    if (!tenantId || !mongoose.Types.ObjectId.isValid(tenantId)) {
      return res.status(400).json({ error: 'Valid Tenant ID required.' });
    }
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ error: 'Invalid call record ID.' });
    }

    const callRecord = await CallRecord.findOne({
      _id: req.params.id,
      tenantId: new mongoose.Types.ObjectId(tenantId)
    });
    if (!callRecord) {
      return res.status(404).json({ error: 'Call record not found.' });
    }
    if (!callRecord.recordingUrl && !callRecord.transcript) {
      return res.status(400).json({ error: 'No recording URL or transcript available to re-process.' });
    }

    const result = await processEndedCall({
      tenantId,
      callSid: callRecord.callSid || `RETRY_${callRecord._id.toString()}`,
      from: '',
      to: callRecord.phone,
      durationSeconds: callRecord.durationSeconds || 60,
      channel: 'TWILIO_PSTN',
      direction: callRecord.direction,
      recordingUrl: callRecord.recordingUrl,
      recordingSid: callRecord.recordingSid,
      status: 'completed',
      leadId: callRecord.leadId?.toString(),
      customerId: callRecord.customerId?.toString(),
      agentName: callRecord.agentName,
      transcriptOverride: callRecord.recordingUrl ? undefined : callRecord.transcript
    });

    return res.json({ success: true, ...result });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

/**
 * POST /api/telephony/twiml
 */
router.post('/twiml', verifyTwilioSignature, (req: Request, res: Response) => {
  const to = (req.query.to as string) || req.body.To;
  const callerId = req.body.From || process.env.TWILIO_PHONE_NUMBER || '';
  const qs = new URLSearchParams({
    tenantId: String(req.query.tenantId || ''),
    customerId: String(req.query.customerId || ''),
    leadId: String(req.query.leadId || ''),
    agentName: String(req.query.agentName || '')
  }).toString();

  const webhookBaseUrl = process.env.PUBLIC_BACKEND_URL || `${req.protocol}://${req.get('host')}`;
  const recordingCallbackUrl = `${webhookBaseUrl}/api/telephony/recording-callback?${qs}`;

  const twiml = buildDialTwiML({
    to,
    callerId,
    recordingCallbackUrl
  });

  res.type('text/xml');
  return res.send(twiml);
});

/**
 * POST /api/telephony/recording-callback
 */
router.post('/recording-callback', verifyTwilioSignature, async (req: Request, res: Response) => {
  try {
    const { RecordingUrl, CallSid, RecordingDuration } = req.body;
    const tenantId = req.query.tenantId as string;
    const customerId = (req.query.customerId as string) || undefined;
    const leadId = (req.query.leadId as string) || undefined;
    const agentName = (req.query.agentName as string) || undefined;
    const durationSeconds = RecordingDuration ? parseInt(RecordingDuration, 10) : 60;

    console.log(`[Telephony] Recording ready for Call ${CallSid}: ${RecordingUrl}`);

    if (tenantId && RecordingUrl) {
      await processEndedCall({
        tenantId,
        callSid: CallSid,
        from: req.body.From || '',
        to: req.body.To || '',
        durationSeconds,
        channel: 'TWILIO_PSTN',
        direction: 'outbound',
        recordingUrl: RecordingUrl,
        recordingSid: req.body.RecordingSid,
        status: 'completed',
        customerId,
        leadId,
        agentName
      });
    }

    return res.status(200).send('<Response/>');
  } catch (err: any) {
    console.error('[Telephony Recording Callback Error]:', err.message);
    return res.status(200).send('<Response/>');
  }
});

/**
 * POST /api/telephony/status-callback
 */
router.post('/status-callback', verifyTwilioSignature, async (req: Request, res: Response) => {
  try {
    const { CallSid, CallDuration, CallStatus, From, To } = req.body;
    const tenantId = req.query.tenantId as string;
    const customerId = (req.query.customerId as string) || undefined;
    const leadId = (req.query.leadId as string) || undefined;
    const agentName = (req.query.agentName as string) || undefined;
    const durationSeconds = CallDuration ? parseInt(CallDuration, 10) : 0;

    console.log(`[Telephony Status] Call ${CallSid} ended with status: ${CallStatus}, duration: ${durationSeconds}s`);

    if (tenantId && (durationSeconds > 0 || ['busy', 'no-answer', 'failed', 'canceled'].includes(CallStatus))) {
      await processEndedCall({
        tenantId,
        callSid: CallSid,
        from: From || '',
        to: To || '',
        durationSeconds,
        channel: 'TWILIO_PSTN',
        direction: 'outbound',
        status: CallStatus,
        customerId,
        leadId,
        agentName
      });
    }

    return res.status(200).send('<Response/>');
  } catch (err: any) {
    console.error('[Telephony Status Callback Error]:', err.message);
    return res.status(200).send('<Response/>');
  }
});

/**
 * POST /api/telephony/whatsapp/webhook
 */
router.post('/whatsapp/webhook', async (req: Request, res: Response) => {
  try {
    const appSecret = (process.env.META_APP_SECRET || '').trim();
    const sigHeader = req.header('x-hub-signature-256') || '';
    if (process.env.NODE_ENV === 'production' || appSecret) {
      if (!appSecret || !sigHeader || !sigHeader.startsWith('sha256=')) {
        return res.status(401).json({ error: 'Missing or invalid Meta webhook signature.' });
      }
      const rawBody = (req as any).rawBody;
      if (!Buffer.isBuffer(rawBody) || rawBody.length === 0) {
        return res.status(400).json({ error: 'Raw webhook payload missing.' });
      }
      const expected = `sha256=${crypto.createHmac('sha256', appSecret).update(rawBody).digest('hex')}`;
      const a = Buffer.from(expected);
      const b = Buffer.from(sigHeader);
      if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
        return res.status(401).json({ error: 'Invalid Meta webhook signature.' });
      }
    }

    const event = parseWhatsAppCallWebhook(req.body);
    if (!event) {
      return res.status(200).json({ status: 'ignored' });
    }

    console.log(`[WhatsApp Calling Webhook] Inbound call event: ${event.status} from ${event.from}`);

    const normalizedEventStatus = String(event.status || '').toLowerCase();
    if (['ended', 'terminate', 'missed', 'rejected'].includes(normalizedEventStatus)) {
      const phoneNumberId =
        req.body?.entry?.[0]?.changes?.[0]?.value?.metadata?.phone_number_id ||
        req.body?.changes?.[0]?.value?.metadata?.phone_number_id ||
        '';
      const cleanToDigits = String(event.to || '').replace(/\D/g, '');
      const tenantMatchOr: any[] = [];
      if (phoneNumberId) {
        tenantMatchOr.push({ 'channels.phoneNumberId': String(phoneNumberId) });
      }
      if (event.to) {
        tenantMatchOr.push({ 'channels.displayPhoneNumber': event.to });
        if (cleanToDigits) {
          tenantMatchOr.push({ 'channels.displayPhoneNumber': `+${cleanToDigits}` });
        }
      }

      const tenant = tenantMatchOr.length > 0 ? await Tenant.findOne({ $or: tenantMatchOr }) : null;
      if (tenant) {
        const matchedChannel =
          tenant.channels?.find(
            (c: any) =>
              (phoneNumberId && c.phoneNumberId === String(phoneNumberId)) ||
              (event.to && (c.displayPhoneNumber === event.to || c.displayPhoneNumber === `+${cleanToDigits}`))
          ) || tenant.channels?.[0];

        let transcriptOverride = event.transcription?.text;
        const chToken = decryptSecret(matchedChannel?.accessToken);
        if (!transcriptOverride && event.transcription?.id && chToken) {
          transcriptOverride = await fetchMetaCallTranscript(
            event.transcription.id,
            chToken
          ).catch(() => '');
        }

        const mappedStatus =
          normalizedEventStatus === 'missed'
            ? 'no-answer'
            : normalizedEventStatus === 'rejected'
            ? 'busy'
            : 'completed';

        await processEndedCall({
          tenantId: tenant._id.toString(),
          callSid: event.id,
          from: event.from,
          to: event.to,
          durationSeconds: event.duration ?? 0,
          channel: 'WHATSAPP_CALLING',
          direction: event.direction,
          status: mappedStatus,
          ...(transcriptOverride ? { transcriptOverride } : {}),
        });
      }
    }

    return res.status(200).json({ status: 'ok' });
  } catch (err: any) {
    console.error('[WhatsApp Calling Webhook Error]:', err.message);
    return res.status(200).json({ status: 'error' });
  }
});

/**
 * GET /api/telephony/config
 */
router.get('/config', ...telephonyAuth, async (req: Request, res: Response) => {
  try {
    const tenantId = req.user!.tenantId;
    if (!tenantId) {
      return res.status(400).json({ error: 'Tenant ID required.' });
    }
    const summary = await getDualWalletSummary(tenantId);
    const tenant = await Tenant.findById(tenantId);
    const telConfig = tenant?.integrations?.telephony;

    const hasTwilioToken = Boolean(
      decryptSecret(telConfig?.twilioAuthToken) || process.env.TWILIO_AUTH_TOKEN
    );
    const hasPlivoToken = Boolean(
      decryptSecret(telConfig?.plivoAuthToken) || process.env.PLIVO_AUTH_TOKEN
    );
    const hasPlivo = isPlivoConfigured(tenant);
    const hasTwilio = Boolean(
      (telConfig?.twilioAccountSid && decryptSecret(telConfig?.twilioAuthToken)) ||
        (process.env.TWILIO_ACCOUNT_SID && process.env.TWILIO_AUTH_TOKEN)
    );

    return res.json({
      success: true,
      provider: telConfig?.provider || 'plivo',
      plivoConfigured: hasPlivo,
      didActive: summary.callingCredits.didActive,
      didMonthlyFeeInr: summary.callingCredits.didMonthlyFeeInr,
      didSetupFeeInr: summary.callingCredits.didSetupFeeInr,
      didSetupPaid: summary.callingCredits.didSetupPaid,
      kycStatus: summary.callingCredits.kycStatus,
      simForwardingEnabled: Boolean(telConfig?.simForwardingEnabled),
      specialSeriesType: telConfig?.specialSeriesType || 'none',
      customQuoteRequired: Boolean(telConfig?.customQuoteRequired),
      twilioConfigured: hasTwilio,
      twilioAccountSid: telConfig?.twilioAccountSid || '',
      twilioPhoneNumber: telConfig?.twilioPhoneNumber || '',
      plivoAuthId: telConfig?.plivoAuthId || '',
      plivoAppId: telConfig?.plivoAppId || '',
      plivoPhoneNumber: telConfig?.plivoPhoneNumber || '',
      hasTwilioToken,
      hasPlivoToken,
      accountSidMasked: telConfig?.twilioAccountSid
        ? `${telConfig.twilioAccountSid.slice(0, 6)}••••`
        : process.env.TWILIO_ACCOUNT_SID
        ? 'Configured (Env)'
        : '',
      phoneNumber:
        telConfig?.plivoPhoneNumber ||
        telConfig?.twilioPhoneNumber ||
        process.env.PLIVO_CALLER_ID ||
        process.env.TWILIO_PHONE_NUMBER ||
        '+91 22 4890 1234',
      whatsappVoipEnabled: process.env.ENABLE_WHATSAPP_CALLING === 'true',
      pipoCredits: summary.pipoCredits,
      callingCredits: summary.callingCredits,
      rates: summary.rates,
      caps: summary.caps,
      packs: summary.packs
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

/**
 * PUT /api/telephony/config
 */
router.put(
  '/config',
  requireAuth,
  requireRole('TENANT_ADMIN', 'SUPER_ADMIN'),
  async (req: Request, res: Response) => {
    try {
      const tenantId = req.user!.tenantId;
      if (!tenantId) return res.status(400).json({ error: 'Tenant context required.' });

      const {
        provider,
        plivoAuthId,
        plivoAuthToken,
        plivoAppId,
        plivoPhoneNumber,
        simForwardingEnabled,
        specialSeriesType,
        twilioAccountSid,
        twilioAuthToken,
        twilioPhoneNumber
      } = req.body;
      const tenant = await Tenant.findById(tenantId);
      if (!tenant) return res.status(404).json({ error: 'Tenant not found.' });

      if (!tenant.integrations) {
        tenant.integrations = {};
      }

      const prev = tenant.integrations.telephony || ({} as any);
      const incomingPlivoToken = typeof plivoAuthToken === 'string' ? plivoAuthToken.trim() : '';
      const incomingTwilioToken = typeof twilioAuthToken === 'string' ? twilioAuthToken.trim() : '';

      const nextPlivoAuthToken =
        incomingPlivoToken && !incomingPlivoToken.startsWith('••')
          ? encryptSecret(incomingPlivoToken)
          : prev.plivoAuthToken;
      const nextTwilioAuthToken =
        incomingTwilioToken && !incomingTwilioToken.startsWith('••')
          ? encryptSecret(incomingTwilioToken)
          : prev.twilioAuthToken;

      const nextPlivoAuthId =
        plivoAuthId !== undefined ? String(plivoAuthId).trim() : prev.plivoAuthId;
      const nextTwilioAccountSid =
        twilioAccountSid !== undefined ? String(twilioAccountSid).trim() : prev.twilioAccountSid;

      tenant.integrations.telephony = {
        ...prev,
        enabled: Boolean(
          (nextPlivoAuthId && nextPlivoAuthToken) ||
            (nextTwilioAccountSid && nextTwilioAuthToken) ||
            tenant.callingCredits?.didActive
        ),
        provider: provider || prev.provider || 'plivo',
        ...(plivoAuthId !== undefined ? { plivoAuthId: nextPlivoAuthId } : {}),
        ...(nextPlivoAuthToken !== undefined ? { plivoAuthToken: nextPlivoAuthToken } : {}),
        ...(plivoAppId !== undefined ? { plivoAppId: String(plivoAppId).trim() } : {}),
        ...(plivoPhoneNumber !== undefined ? { plivoPhoneNumber: String(plivoPhoneNumber).trim() } : {}),
        ...(simForwardingEnabled !== undefined ? { simForwardingEnabled: Boolean(simForwardingEnabled) } : {}),
        ...(specialSeriesType !== undefined
          ? {
              specialSeriesType,
              customQuoteRequired: ['1800', '140', '1600'].includes(String(specialSeriesType))
            }
          : {}),
        ...(twilioAccountSid !== undefined ? { twilioAccountSid: nextTwilioAccountSid } : {}),
        ...(nextTwilioAuthToken !== undefined ? { twilioAuthToken: nextTwilioAuthToken } : {}),
        ...(twilioPhoneNumber !== undefined ? { twilioPhoneNumber: String(twilioPhoneNumber).trim() } : {})
      };

      await tenant.save();
      await invalidateTenantCache(tenant).catch(() => {});

      return res.json({
        success: true,
        message: 'Telephony & Plivo/Twilio credentials saved successfully.'
      });
    } catch (err: any) {
      return res.status(500).json({ error: err.message });
    }
  }
);

/**
 * POST /api/telephony/plivo/token
 * Returns Plivo Browser WebRTC session + maxDurationSeconds gated cleanly by Wallet 2 Calling Credits.
 */
router.post('/plivo/token', ...telephonyAuth, async (req: Request, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(400).json({ error: 'Tenant ID required.' });

    const tenant = await ensureTenantCreditWalletsInitialized(tenantId);
    const w2Avail =
      Math.max(0, Number(tenant.callingCredits?.monthlyRemaining || 0)) +
      Math.max(0, Number(tenant.callingCredits?.topUpBalance || 0));
    const creditsPerMin = tenant.integrations?.telephony?.simForwardingEnabled
      ? CALLING_WALLET_RATES.SIM_BRIDGE_CREDITS_PER_MIN
      : CALLING_WALLET_RATES.WEBRTC_CREDITS_PER_MIN;

    if (w2Avail < creditsPerMin) {
      return res.status(402).json({
        success: false,
        error: 'CALLING_CREDITS_EXHAUSTED',
        code: 'CALLING_CREDITS_EXHAUSTED',
        requiredCredits: creditsPerMin,
        availableCredits: w2Avail,
        message: 'Insufficient Calling Credits (Wallet 2). Recharge a Calling Pack to unlock Browser Dialer. Normal Pipo AI credits remain unaffected.'
      });
    }

    const session = generatePlivoWebRtcSession({
      tenant,
      agentIdentity: req.user?.userId || 'agent_browser',
      availableCallingCredits: w2Avail,
      creditsPerMinute: creditsPerMin
    });

    return res.json({ success: true, ...session });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

/**
 * POST /api/telephony/plivo/answer-xml
 * Plivo answer XML with free MP3 dual-channel recording and 30s ring timeout cap.
 */
router.post('/plivo/answer-xml', async (req: Request, res: Response) => {
  const tenantId = String(req.query.tenantId || '');
  const tenant = tenantId && mongoose.Types.ObjectId.isValid(tenantId) ? await Tenant.findById(tenantId).lean() : null;
  const authToken =
    decryptSecret((tenant as any)?.integrations?.telephony?.plivoAuthToken) ||
    process.env.PLIVO_AUTH_TOKEN;

  if (!verifyPlivoWebhookSignature(req, authToken)) {
    return res.status(403).send('Invalid Plivo signature.');
  }

  const to = String(req.query.to || req.body?.To || '');
  const callerId = String(req.body?.From || process.env.PLIVO_CALLER_ID || '+912248901234');
  const qs = new URLSearchParams({
    tenantId,
    customerId: String(req.query.customerId || ''),
    leadId: String(req.query.leadId || ''),
    agentName: String(req.query.agentName || '')
  }).toString();

  const webhookBaseUrl = process.env.PUBLIC_BACKEND_URL || `${req.protocol}://${req.get('host')}`;
  const xml = buildPlivoAnswerXml({
    to,
    callerId,
    recordingCallbackUrl: `${webhookBaseUrl}/api/telephony/plivo/recording-callback?${qs}`,
    maxDurationSeconds: Number(req.query.maxSec || 1800)
  });

  res.type('text/xml');
  return res.send(xml);
});

/**
 * POST /api/telephony/plivo/recording-callback & status-callback
 */
router.post('/plivo/recording-callback', async (req: Request, res: Response) => {
  try {
    const tenantId = String(req.query.tenantId || '');
    const tenant = tenantId && mongoose.Types.ObjectId.isValid(tenantId) ? await Tenant.findById(tenantId).lean() : null;
    const authToken =
      decryptSecret((tenant as any)?.integrations?.telephony?.plivoAuthToken) ||
      process.env.PLIVO_AUTH_TOKEN;

    if (!verifyPlivoWebhookSignature(req, authToken)) {
      return res.status(403).send('Invalid Plivo signature.');
    }

    const recordingUrl = req.body?.RecordUrl || req.body?.RecordingUrl;
    const callSid = req.body?.CallUUID || req.body?.CallSid;
    const durationSeconds = Number(req.body?.RecordingDuration || req.body?.Duration || 60);

    if (tenantId && recordingUrl) {
      await processEndedCall({
        tenantId,
        callSid,
        from: req.body?.From || '',
        to: req.body?.To || '',
        durationSeconds,
        channel: (tenant as any)?.integrations?.telephony?.simForwardingEnabled ? 'PLIVO_SIM_BRIDGE' : 'PLIVO_WEBRTC',
        direction: 'outbound',
        recordingUrl,
        recordingSid: req.body?.RecordingID || req.body?.RecordingSid,
        status: 'completed',
        customerId: (req.query.customerId as string) || undefined,
        leadId: (req.query.leadId as string) || undefined,
        agentName: (req.query.agentName as string) || undefined
      });
    }

    return res.status(200).send('<Response/>');
  } catch (err: any) {
    console.error('[Plivo Recording Callback Error]:', err.message);
    return res.status(200).send('<Response/>');
  }
});

router.post('/plivo/status-callback', async (req: Request, res: Response) => {
  try {
    const tenantId = String(req.query.tenantId || '');
    const tenant = tenantId && mongoose.Types.ObjectId.isValid(tenantId) ? await Tenant.findById(tenantId).lean() : null;
    const authToken =
      decryptSecret((tenant as any)?.integrations?.telephony?.plivoAuthToken) ||
      process.env.PLIVO_AUTH_TOKEN;

    if (!verifyPlivoWebhookSignature(req, authToken)) {
      return res.status(403).send('Invalid Plivo signature.');
    }

    const callSid = req.body?.CallUUID || req.body?.CallSid;
    const durationSeconds = Number(req.body?.Duration || req.body?.BillDuration || 0);
    const rawStatus = String(req.body?.CallStatus || req.body?.HangupCause || 'completed').toLowerCase();
    const mappedStatus: any =
      rawStatus.includes('busy')
        ? 'busy'
        : rawStatus.includes('no_answer') || rawStatus.includes('no-answer')
        ? 'no-answer'
        : rawStatus.includes('cancel')
        ? 'canceled'
        : rawStatus.includes('fail')
        ? 'failed'
        : 'completed';

    if (tenantId && (durationSeconds > 0 || ['busy', 'no-answer', 'failed', 'canceled'].includes(mappedStatus))) {
      await processEndedCall({
        tenantId,
        callSid,
        from: req.body?.From || '',
        to: req.body?.To || '',
        durationSeconds,
        channel: (tenant as any)?.integrations?.telephony?.simForwardingEnabled ? 'PLIVO_SIM_BRIDGE' : 'PLIVO_WEBRTC',
        direction: 'outbound',
        status: mappedStatus,
        customerId: (req.query.customerId as string) || undefined,
        leadId: (req.query.leadId as string) || undefined,
        agentName: (req.query.agentName as string) || undefined
      });
    }

    return res.status(200).send('<Response/>');
  } catch (err: any) {
    console.error('[Plivo Status Callback Error]:', err.message);
    return res.status(200).send('<Response/>');
  }
});

export default router;
