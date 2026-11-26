import { Router, Request, Response, NextFunction } from 'express';
import mongoose from 'mongoose';
import twilio from 'twilio';
import { requireAuth } from '../../core/auth/authMiddleware';
import Tenant from '../../core/tenant/Tenant';
import RealEstateLead from '../../models/real_estate/RealEstateLead';
import CallRecord from '../../models/telephony/CallRecord';
import { generateVoiceAccessToken, makeOutboundCall, buildDialTwiML } from './twilioService';
import { analyzeCallTranscript, processEndedCall } from './callProcessor';
import { parseWhatsAppCallWebhook } from './whatsAppCallingService';
import { THARO_CALL_RATES } from './types';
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

/**
 * Validates Twilio X-Twilio-Signature header on webhook routes when an Auth Token
 * is configured on the tenant or environment (bypassed only when explicitly allowed
 * via ALLOW_UNSIGNED_TELEPHONY_WEBHOOKS=true or when no Twilio token is configured).
 */
async function verifyTwilioSignature(req: Request, res: Response, next: NextFunction) {
  if (process.env.ALLOW_UNSIGNED_TELEPHONY_WEBHOOKS === 'true') {
    return next();
  }

  const tenantId = typeof req.query.tenantId === 'string' ? req.query.tenantId : '';
  let authToken = process.env.TWILIO_AUTH_TOKEN || '';
  if (tenantId && mongoose.Types.ObjectId.isValid(tenantId)) {
    const tenant = await Tenant.findById(tenantId).select('integrations.telephony.twilioAuthToken').lean();
    if (tenant?.integrations?.telephony?.twilioAuthToken) {
      authToken = tenant.integrations.telephony.twilioAuthToken;
    }
  }

  if (!authToken) {
    return next();
  }

  const signature = req.header('x-twilio-signature') || '';
  if (!signature) {
    return res.status(403).send('Missing Twilio signature.');
  }

  const baseUrl = process.env.PUBLIC_BACKEND_URL || `${req.protocol}://${req.get('host')}`;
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
router.post('/token', requireAuth, async (req: Request, res: Response) => {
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
router.get('/calls', requireAuth, async (req: Request, res: Response) => {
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

    if (mode === 'twilio' || mode === 'manual') {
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
 * POST /api/telephony/call & POST /api/telephony/twilio/call
 * Outbound PSTN Click-to-Call linked to Lead + Customer with automatic Whisper transcription on completion.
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

    const tenant = await Tenant.findById(tenantId);
    if (!tenant) {
      return res.status(404).json({ error: 'Tenant not found.' });
    }

    if (tenant.wallet.balance < 10) {
      return res.status(402).json({
        error: 'Insufficient Calling Balance',
        balance: tenant.wallet.balance,
        message: 'Your calling wallet balance is below ₹10. Please top up to place outbound calls.'
      });
    }

    // Ensure linked Customer & Lead relationship exists before dialing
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
    const telConfig = tenant.integrations?.telephony;

    const callResult = await makeOutboundCall({
      to: cleanPhone,
      from: telConfig?.twilioPhoneNumber || tenant.channels?.[0]?.displayPhoneNumber,
      tenantId: tenant._id.toString(),
      customerId: resolvedCustomerId,
      leadId: lead?._id?.toString() || (leadId || ''),
      agentName,
      accountSid: telConfig?.twilioAccountSid,
      authToken: telConfig?.twilioAuthToken,
      webhookBaseUrl
    });

    const callRecord = await CallRecord.create({
      tenantId: tenant._id,
      vertical: lead?.vertical || 'developer_os',
      leadId: lead?._id,
      customerId: resolvedCustomerId ? new mongoose.Types.ObjectId(resolvedCustomerId) : undefined,
      phone: cleanPhone,
      contactName: contactName || lead?.name || undefined,
      mode: 'twilio',
      channel: 'TWILIO_PSTN',
      direction: 'outbound',
      callSid: callResult.callSid,
      status: 'initiated',
      transcriptionStatus: 'pending',
      agentId: req.user?.userId,
      agentName
    });

    return res.json({
      success: true,
      callSid: callResult.callSid,
      status: callResult.status,
      callRecord
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
};

router.post('/call', requireAuth, handleOutboundCall);
router.post('/twilio/call', requireAuth, handleOutboundCall);

/**
 * POST /api/telephony/manual-call/assist
 * Uses AI / heuristic analyzer to structure rough manual call notes into summary, sentiment, segments & action items.
 */
router.post('/manual-call/assist', requireAuth, async (req: Request, res: Response) => {
  try {
    const notes = String(req.body?.notes || '').trim();
    if (!notes) {
      return res.status(400).json({ error: 'Call notes are required to generate summary.' });
    }
    const analysis = await analyzeCallTranscript(notes, {
      contactName: req.body?.contactName,
      project: req.body?.project
    });
    return res.json({ success: true, analysis });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

/**
 * POST /api/telephony/manual-call
 * Logs a Manual Call (summary entered manually or auto-structured) and reflects it on both Lead and Chats.
 */
router.post('/manual-call', requireAuth, async (req: Request, res: Response) => {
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
router.post('/calls/process-transcript', requireAuth, async (req: Request, res: Response) => {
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
router.post('/whatsapp/send-call-invite', requireAuth, async (req: Request, res: Response) => {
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
router.post('/whatsapp/verify-number', requireAuth, async (req: Request, res: Response) => {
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
router.put('/calls/:id', requireAuth, async (req: Request, res: Response) => {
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
router.post('/calls/:id/retry-transcription', requireAuth, async (req: Request, res: Response) => {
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
    const event = parseWhatsAppCallWebhook(req.body);
    if (!event) {
      return res.status(200).json({ status: 'ignored' });
    }

    console.log(`[WhatsApp Calling Webhook] Inbound call event: ${event.status} from ${event.from}`);

    if (event.status === 'ended' && event.duration) {
      const tenant = await Tenant.findOne({ 'channels.displayPhoneNumber': event.to });
      if (tenant) {
        await processEndedCall({
          tenantId: tenant._id.toString(),
          callSid: event.id,
          from: event.from,
          to: event.to,
          durationSeconds: event.duration,
          channel: 'WHATSAPP_CALLING',
          direction: event.direction,
          status: 'completed'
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
router.get('/config', requireAuth, async (req: Request, res: Response) => {
  try {
    const tenantId = req.user!.tenantId;
    const tenant = tenantId ? await Tenant.findById(tenantId) : null;
    const telConfig = tenant?.integrations?.telephony;

    const hasTwilio = Boolean(
      (telConfig?.twilioAccountSid && telConfig?.twilioAuthToken) ||
        (process.env.TWILIO_ACCOUNT_SID && process.env.TWILIO_AUTH_TOKEN)
    );

    return res.json({
      success: true,
      twilioConfigured: hasTwilio,
      accountSidMasked: telConfig?.twilioAccountSid
        ? `${telConfig.twilioAccountSid.slice(0, 6)}••••`
        : process.env.TWILIO_ACCOUNT_SID
        ? 'Configured (Env)'
        : '',
      phoneNumber: telConfig?.twilioPhoneNumber || process.env.TWILIO_PHONE_NUMBER || '+1 (555) 019-2831',
      whatsappVoipEnabled: true
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

/**
 * PUT /api/telephony/config
 */
router.put('/config', requireAuth, async (req: Request, res: Response) => {
  try {
    const tenantId = req.user!.tenantId;
    if (!tenantId) return res.status(400).json({ error: 'Tenant context required.' });

    const { twilioAccountSid, twilioAuthToken, twilioPhoneNumber } = req.body;
    const tenant = await Tenant.findById(tenantId);
    if (!tenant) return res.status(404).json({ error: 'Tenant not found.' });

    if (!tenant.integrations) {
      tenant.integrations = {};
    }

    tenant.integrations.telephony = {
      enabled: Boolean(twilioAccountSid && twilioAuthToken),
      twilioAccountSid: twilioAccountSid?.trim(),
      twilioAuthToken: twilioAuthToken?.trim(),
      twilioPhoneNumber: twilioPhoneNumber?.trim()
    };

    await tenant.save();

    return res.json({
      success: true,
      message: 'Telephony & Twilio credentials saved successfully.'
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

export default router;
