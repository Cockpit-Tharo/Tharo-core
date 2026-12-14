import mongoose from 'mongoose';
import Tenant from '../../core/tenant/Tenant';
import { decryptSecret } from '../../core/security/secretCrypto';
import { isTwilioApiUrl, safeAxiosRequest } from '../../core/security/safeHttpClient';
import ScheduledMessage from '../../core/queue/ScheduledMessage';
import CallRecord, { CallSentiment, ICallRecord } from '../../models/telephony/CallRecord';
import RealEstateLead from '../../models/real_estate/RealEstateLead';
import SalonClient from '../../models/salon/SalonClient';
import { findSalonClientByPhoneOrId, syncCustomerToSalonClient } from '../../core/salon/salonCustomerSyncService';
import { debitCallingCredits, debitTenantWallet } from '../../core/wallet/walletService';
import { transcribeAudioResilient } from '../../core/voice/whisperService';
import { runGeminiJson } from '../../core/ai/geminiService';
import { downloadPlivoRecording } from './plivoService';
import {
  appendCallToLeadAndChat,
  normalizeClientPhone,
  normalizeSegmentsList
} from '../../core/real_estate/developerClientSyncService';
import {
  CALLING_WALLET_RATES,
  ICallEndedPayload,
  ICallAIAnalysisResult,
  SupportedCallCountry,
  THARO_CALL_RATES
} from './types';

export function resolveCountryFromPhone(phone: string): SupportedCallCountry {
  const clean = phone.replace(/[^0-9]/g, '');
  if (clean.startsWith('91')) return 'IN';
  if (clean.startsWith('44')) return 'UK';
  if (clean.startsWith('65')) return 'SG';
  if (clean.startsWith('971')) return 'AE';
  return 'OTHER';
}

export function calculateCallCost(payload: {
  phone: string;
  durationSeconds: number;
  channel: string;
  direction: 'inbound' | 'outbound';
}): {
  country: SupportedCallCountry;
  billedMinutes: number;
  ratePerMinute: number;
  totalCost: number;
  creditsRequired: number;
  usesCallingWallet: boolean;
} {
  const billedMinutes = Math.max(1, Math.ceil(Math.max(0, payload.durationSeconds) / 60));

  if (payload.channel === 'PLIVO_WEBRTC') {
    return {
      country: resolveCountryFromPhone(payload.phone),
      billedMinutes,
      ratePerMinute: 2.0,
      totalCost: 0,
      creditsRequired: billedMinutes * CALLING_WALLET_RATES.WEBRTC_CREDITS_PER_MIN,
      usesCallingWallet: true
    };
  }

  if (payload.channel === 'PLIVO_SIM_BRIDGE') {
    return {
      country: resolveCountryFromPhone(payload.phone),
      billedMinutes,
      ratePerMinute: 2.5,
      totalCost: 0,
      creditsRequired: billedMinutes * CALLING_WALLET_RATES.SIM_BRIDGE_CREDITS_PER_MIN,
      usesCallingWallet: true
    };
  }

  if (payload.channel === 'WHATSAPP_CALLING' && payload.direction === 'inbound') {
    return {
      country: resolveCountryFromPhone(payload.phone),
      billedMinutes,
      ratePerMinute: 0,
      totalCost: 0,
      creditsRequired: 0,
      usesCallingWallet: false
    };
  }

  const country = resolveCountryFromPhone(payload.phone);
  const rateConfig = THARO_CALL_RATES[country] || THARO_CALL_RATES.OTHER;
  const ratePerMinute =
    payload.channel === 'WHATSAPP_CALLING'
      ? rateConfig.outboundWhatsAppRatePerMin
      : Math.max(rateConfig.outboundPstnRatePerMin, CALLING_WALLET_RATES.TWILIO_FALLBACK_INR_PER_MIN);
  const totalCost = Number((billedMinutes * ratePerMinute).toFixed(2));

  return {
    country,
    billedMinutes,
    ratePerMinute,
    totalCost,
    creditsRequired: 0,
    usesCallingWallet: false
  };
}

function buildHeuristicAnalysis(transcript: string): ICallAIAnalysisResult {
  const clean = transcript.trim();
  const lower = clean.toLowerCase();
  const segments: string[] = [];
  const actionItems: string[] = [];
  let sentiment: CallSentiment = 'POSITIVE';
  let suggestedLeadStage: string | undefined = 'contacted';

  if (/\b(not interested|stop calling|don't call|wrong number|cancel|already bought)\b/.test(lower)) {
    sentiment = 'FRUSTRATED';
    suggestedLeadStage = 'unresponsive';
    segments.push('Low Intent');
    actionItems.push('Mark status appropriately and pause outbound follow-ups.');
  } else if (/\b(site visit|visit|tour|weekend|tomorrow|saturday|sunday|book|token|eoi|allotment|floor plan|cost sheet)\b/.test(lower)) {
    sentiment = 'HIGH_BUYING_INTENT';
    suggestedLeadStage = 'appointment_scheduled';
    segments.push('Site Visit Ready', 'Hot Prospect');
    actionItems.push('Confirm site visit slot and share project cost sheet on WhatsApp.');
  } else if (/\b(nri|dubai|abu dhabi|singapore|london|uk|uae)\b/.test(lower)) {
    segments.push('NRI Buyer');
  }

  if (/\b(crore|cr\b|penthouse|duplex|villa|luxury|5m|10m)\b/.test(lower)) {
    segments.push('High Budget');
  }
  if (/\b(call back|callback|later|evening|busy|next week)\b/.test(lower)) {
    segments.push('Callback Requested');
    actionItems.push('Schedule follow-up callback at requested time.');
  }
  if (/\b(loan|mortgage|emi|bank|finance)\b/.test(lower)) {
    segments.push('Loan Needed');
  }
  if (/\b(invest|investment|roi|rental yield|appreciation)\b/.test(lower)) {
    segments.push('Investor');
  }
  if (/\b(brochure|floor plan|pdf|whatsapp|details)\b/.test(lower)) {
    actionItems.push('Send project brochure and floor plan via WhatsApp.');
  }

  if (actionItems.length === 0) {
    actionItems.push('Follow up on WhatsApp with matched unit availability.');
  }

  const budgetMatch = clean.match(/(?:₹|rs\.?|inr|aed)\s?\d+(?:\.\d+)?\s?(?:cr|crore|l|lakh|lakhs|m|k)?/i);
  const detectedBudget = budgetMatch ? budgetMatch[0] : undefined;

  const sentences = clean
    .split(/(?<=[.!?])\s+|\n+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 8);
  const summaryBullets =
    sentences.length > 0
      ? sentences.slice(0, 3)
      : ['Call completed and notes recorded cleanly for follow-up.'];

  const summaryParagraph =
    sentences.slice(0, 2).join(' ') || 'Call completed and key buyer signals captured.';

  return {
    transcript: clean,
    summaryParagraph,
    summaryBullets,
    sentiment,
    suggestedLeadStage,
    suggestedSegments: normalizeSegmentsList(segments).slice(0, 4),
    detectedBudget,
    actionItems: actionItems.slice(0, 4)
  };
}

/**
 * Gemini 3.1 Flash-Lite Call Summarizer & Speaker Role Resolver (Speaker 1/2 -> Agent:/Buyer:)
 * Runs at temperature: 0.0, thinkingBudget: 0, with automatic secondary/heuristic fallback.
 */
export async function analyzeCallTranscript(
  transcript: string,
  context?: { contactName?: string; project?: string; resolveSpeakers?: boolean; tenantId?: string }
): Promise<ICallAIAnalysisResult> {
  if (!transcript || transcript.trim().length === 0) {
    return {
      transcript: '',
      summaryParagraph: 'Call connected without captured speech transcript.',
      summaryBullets: ['Call connected but no clear speech was detected.'],
      sentiment: 'NEUTRAL',
      suggestedSegments: [],
      actionItems: ['Follow up via WhatsApp message.']
    };
  }

  const contextHint = [
    context?.contactName ? `Client Name: ${context.contactName}` : '',
    context?.project ? `Project / Service Context: ${context.project}` : ''
  ]
    .filter(Boolean)
    .join('\n');

  const speakerInstruction = context?.resolveSpeakers
    ? `- Rewrite speaker labels cleanly into "Agent:" and "Buyer:" (or "Client:") inside "labeledTranscript", preserving the exact spoken words.`
    : `- Return original cleaned text in "labeledTranscript".`;

  const systemInstruction = `You are the Tharo OS Call Intelligence Engine.
Analyze phone call transcripts or call notes (English, Hindi, or Hinglish) accurately at temperature 0. Never invent facts not in the transcript.
${speakerInstruction}
Output STRICT JSON matching:
{
  "labeledTranscript": "string",
  "summaryParagraph": "2-3 concise factual sentences",
  "summaryBullets": ["bullet 1", "bullet 2", "bullet 3"],
  "sentiment": "POSITIVE" | "NEUTRAL" | "FRUSTRATED" | "HIGH_BUYING_INTENT" | "URGENT_ESCALATION",
  "suggestedLeadStage": "contacted" | "qualified" | "appointment_scheduled" | "negotiation" | "closed_won" | "unresponsive",
  "suggestedSegments": ["up to 4 short tags"],
  "detectedBudget": "string or null",
  "detectedProject": "string or null",
  "nextFollowUpSuggestion": "string or null",
  "actionItems": ["next step 1", "next step 2"]
}`;

  const userPrompt = `${contextHint ? `${contextHint}\n` : ''}Transcript / Notes:\n"""\n${transcript}\n"""`;

  const heuristic = buildHeuristicAnalysis(transcript);
  const { data: parsed } = await runGeminiJson<Record<string, any>>({
    systemInstruction,
    userPrompt,
    temperature: 0.0,
    maxOutputTokens: 700,
    fallbackFn: () => heuristic as any,
    ...(context?.tenantId ? { usageTracking: { tenantId: context.tenantId, mode: 'voice_analysis' as const } } : {})
  });

  return {
    transcript:
      typeof parsed.labeledTranscript === 'string' && parsed.labeledTranscript.trim()
        ? parsed.labeledTranscript.trim()
        : transcript.trim(),
    summaryParagraph:
      typeof parsed.summaryParagraph === 'string' && parsed.summaryParagraph.trim()
        ? parsed.summaryParagraph.trim()
        : heuristic.summaryParagraph,
    summaryBullets:
      Array.isArray(parsed.summaryBullets) && parsed.summaryBullets.length > 0
        ? parsed.summaryBullets.map((b: any) => String(b).trim()).filter(Boolean)
        : heuristic.summaryBullets,
    sentiment: parsed.sentiment || heuristic.sentiment,
    suggestedLeadStage: parsed.suggestedLeadStage || heuristic.suggestedLeadStage,
    suggestedSegments: normalizeSegmentsList(
      Array.isArray(parsed.suggestedSegments) && parsed.suggestedSegments.length > 0
        ? parsed.suggestedSegments
        : heuristic.suggestedSegments
    ).slice(0, 4),
    detectedBudget: parsed.detectedBudget ? String(parsed.detectedBudget).trim() : heuristic.detectedBudget,
    detectedProject: parsed.detectedProject ? String(parsed.detectedProject).trim() : undefined,
    nextFollowUpSuggestion: parsed.nextFollowUpSuggestion ? String(parsed.nextFollowUpSuggestion).trim() : undefined,
    actionItems:
      Array.isArray(parsed.actionItems) && parsed.actionItems.length > 0
        ? parsed.actionItems.map((a: any) => String(a).trim()).filter(Boolean)
        : heuristic.actionItems
  };
}

function delayMs(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function downloadTwilioRecording(
  recordingUrl: string,
  creds: { accountSid?: string; authToken?: string },
  options: {
    retryDelaysMs?: number[];
    httpGet?: (url: string, config: any) => Promise<{ data: any }>;
  } = {}
): Promise<{ buffer: Buffer; extension: 'mp3' | 'wav' }> {
  const httpGet =
    options.httpGet ||
    ((url: string, config: any) =>
      safeAxiosRequest(url, {
        method: 'GET',
        maxResponseBytes: 25 * 1024 * 1024,
        ...config,
      }));
  const retryDelays = options.retryDelaysMs ?? [1500, 3000];
  const baseUrl = recordingUrl.replace(/\.(json|wav|mp3)$/i, '');
  const isTwilioHost = isTwilioApiUrl(baseUrl);

  const urlsToTry: Array<{ url: string; ext: 'mp3' | 'wav' }> = isTwilioHost
    ? [
        { url: `${baseUrl}.mp3`, ext: 'mp3' },
        { url: `${baseUrl}.wav`, ext: 'wav' }
      ]
    : [{ url: recordingUrl, ext: recordingUrl.toLowerCase().endsWith('.wav') ? 'wav' : 'mp3' }];

  const authHeader =
    isTwilioHost && creds.accountSid && creds.authToken
      ? {
          Authorization: `Basic ${Buffer.from(`${creds.accountSid}:${creds.authToken}`).toString('base64')}`
        }
      : undefined;

  let lastError: any = null;
  for (let attempt = 0; attempt <= retryDelays.length; attempt++) {
    for (const candidate of urlsToTry) {
      try {
        const res = await httpGet(candidate.url, {
          responseType: 'arraybuffer',
          timeout: 25000,
          ...(authHeader ? { headers: authHeader } : {})
        });
        return { buffer: Buffer.from(res.data), extension: candidate.ext };
      } catch (err: any) {
        lastError = err;
        const statusCode = err?.response?.status;
        if (statusCode === 401 || statusCode === 403) {
          throw err;
        }
      }
    }
    if (attempt < retryDelays.length) {
      await delayMs(retryDelays[attempt]);
    }
  }

  throw lastError || new Error('Failed to download Twilio recording after retries.');
}

/**
 * End-to-End Post-Call Pipeline (Idempotent across status-callback & recording-callback).
 */
export async function processEndedCall(payload: ICallEndedPayload) {
  const {
    tenantId,
    from,
    to,
    durationSeconds,
    channel,
    direction,
    recordingUrl,
    recordingSid,
    callSid,
    status
  } = payload;

  const tenant = await Tenant.findById(tenantId);
  if (!tenant) {
    console.warn(`[Call Processor] Tenant ${tenantId} not found.`);
    return null;
  }

  let existingRecord: ICallRecord | null = null;
  if (callSid) {
    existingRecord = await CallRecord.findOne({ tenantId: tenant._id, callSid });
  }

  const rawTarget = direction === 'outbound' ? to : from;
  const targetPhone =
    normalizeClientPhone(rawTarget || existingRecord?.phone || '') || rawTarget || existingRecord?.phone || '';

  const effectiveDuration = Math.max(durationSeconds || 0, existingRecord?.durationSeconds || 0);
  const isUnanswered = ['no-answer', 'busy', 'failed', 'canceled'].includes(status);

  const { country, billedMinutes, totalCost, creditsRequired, usesCallingWallet } = calculateCallCost({
    phone: targetPhone,
    durationSeconds: effectiveDuration,
    channel,
    direction
  });

  let lead = null;
  const resolvedLeadId = payload.leadId || existingRecord?.leadId?.toString();
  if (resolvedLeadId && mongoose.Types.ObjectId.isValid(resolvedLeadId)) {
    lead = await RealEstateLead.findOne({ _id: resolvedLeadId, tenantId: tenant._id.toString() });
  }

  const effectiveVertical =
    String(payload.vertical || (tenant as any).vertical || (lead ? lead.vertical : '') || 'developer_os')
      .trim()
      .toLowerCase();

  let salonClient: any = null;
  if (effectiveVertical === 'salon' && targetPhone) {
    salonClient = await findSalonClientByPhoneOrId(tenant._id.toString(), {
      phone: targetPhone,
    });
  }

  const callMode =
    channel === 'WHATSAPP_CALLING'
      ? 'whatsapp_voip'
      : channel === 'PLIVO_WEBRTC' || channel === 'PLIVO_SIM_BRIDGE'
      ? 'plivo'
      : 'twilio';
  const callRecord: ICallRecord =
    existingRecord ||
    new CallRecord({
      tenantId: tenant._id,
      vertical: payload.vertical || lead?.vertical || effectiveVertical || 'developer_os',
      leadId: lead?._id,
      customerId:
        payload.customerId && mongoose.Types.ObjectId.isValid(payload.customerId)
          ? new mongoose.Types.ObjectId(payload.customerId)
          : undefined,
      phone: targetPhone,
      contactName: lead?.name || salonClient?.name || undefined,
      mode: callMode,
      channel,
      direction,
      callSid,
      status: status || 'completed',
      outcome:
        payload.outcome ||
        (status === 'no-answer'
          ? 'No Answer'
          : status === 'busy'
          ? 'Busy'
          : 'Connected'),
      durationSeconds: effectiveDuration,
      billedMinutes,
      cost: totalCost,
      creditsCharged: creditsRequired,
      walletScope: usesCallingWallet ? 'calling_credits' : 'inr',
      walletDebited: false,
      transcriptionStatus: recordingUrl || payload.transcriptOverride ? 'processing' : 'none',
      agentId: payload.agentId,
      agentName: payload.agentName || lead?.assignedAgentName
    });

  callRecord.durationSeconds = effectiveDuration;
  callRecord.billedMinutes = billedMinutes;
  callRecord.cost = Math.max(callRecord.cost || 0, totalCost);
  callRecord.creditsCharged = Math.max(callRecord.creditsCharged || 0, creditsRequired);
  callRecord.walletScope = usesCallingWallet ? 'calling_credits' : 'inr';
  if (status) callRecord.status = status;
  if (recordingUrl) callRecord.recordingUrl = recordingUrl;
  if (recordingSid) callRecord.recordingSid = recordingSid;
  if (payload.agentName && !callRecord.agentName) callRecord.agentName = payload.agentName;
  if (lead && !callRecord.leadId) callRecord.leadId = lead._id;

  // Atomic Wallet Deduction with idempotency guard
  if (!callRecord.walletDebited && !isUnanswered && effectiveDuration > 0) {
    if (usesCallingWallet && creditsRequired > 0) {
      try {
        const debitResult = await debitCallingCredits({
          tenantId: tenant._id,
          credits: creditsRequired,
          minutes: billedMinutes,
          category: 'telephony_call',
          reference: callSid,
          description: `Plivo ${channel} (${direction}): ${billedMinutes} min call with ${targetPhone}`
        });
        callRecord.walletDebited = true;
        console.log(`[Calling Wallet 2] Debited ${creditsRequired} Cr (${billedMinutes}m) for Call ${callSid}. Balance: ${debitResult.balanceAfter} Cr`);
      } catch (debitErr: any) {
        console.error(`[Calling Wallet 2] Failed to debit call ${callSid}:`, debitErr.message);
      }
    } else if (totalCost > 0) {
      try {
        const debitResult = await debitTenantWallet({
          tenantId: tenant._id,
          amount: totalCost,
          description: `Telephony ${channel} (${country}): ${billedMinutes} min call to ${targetPhone}`,
          reference: callSid,
          category: 'telephony_call'
        });
        callRecord.walletDebited = true;
        console.log(`[INR Wallet] Debited ₹${totalCost} for Call ${callSid}. Balance: ₹${debitResult.balanceAfter}`);
      } catch (debitErr: any) {
        console.error(`[INR Wallet] Failed to debit call ${callSid}:`, debitErr.message);
      }
    }
  }

  // Audio Transcription via Soniox Primary (+ Groq Whisper Backup)
  let transcript = (payload.transcriptOverride || callRecord.transcript || '').trim();
  if (!transcript && recordingUrl && !isUnanswered) {
    try {
      callRecord.transcriptionStatus = 'processing';
      const isPlivo = channel === 'PLIVO_WEBRTC' || channel === 'PLIVO_SIM_BRIDGE';
      const downloaded = isPlivo
        ? await downloadPlivoRecording(recordingUrl)
        : await downloadTwilioRecording(recordingUrl, {
            accountSid: tenant.integrations?.telephony?.twilioAccountSid || process.env.TWILIO_ACCOUNT_SID,
            authToken: decryptSecret(tenant.integrations?.telephony?.twilioAuthToken) || process.env.TWILIO_AUTH_TOKEN
          });

      const sttRes = await transcribeAudioResilient(
        downloaded.buffer,
        `call_${callSid || Date.now()}.${downloaded.extension}`,
        { diarize: true, vertical: effectiveVertical }
      );
      transcript = sttRes.text;
      callRecord.transcriptionStatus = transcript ? 'completed' : 'failed';
    } catch (err: any) {
      callRecord.transcriptionStatus = 'failed';
      console.error('[Call Processor] Failed to download/transcribe audio:', err.message);
    }
  } else if (transcript) {
    callRecord.transcriptionStatus = 'completed';
  }

  // AI Summary, Agent/Buyer Speaker Resolution & Segmentation
  const analysis: ICallAIAnalysisResult =
    isUnanswered && !transcript
      ? {
          transcript: '',
          summaryParagraph: `Outbound call did not connect (${status}). Consider sending a WhatsApp follow-up.`,
          summaryBullets: [`Call ended with status: ${status}.`, 'No conversation audio recorded.'],
          sentiment: 'NEUTRAL',
          suggestedSegments: ['Callback Requested'],
          actionItems: ['Send WhatsApp follow-up message with convenient callback slots.']
        }
      : await analyzeCallTranscript(transcript, {
          contactName: lead?.name || salonClient?.name || callRecord.contactName,
          project: lead?.interestedProject || (effectiveVertical === 'salon' ? `${tenant.name} Salon` : undefined),
          resolveSpeakers: true,
          tenantId: callRecord.tenantId?.toString(),
        });

  callRecord.transcript = analysis.transcript || transcript || callRecord.transcript;
  callRecord.summary = analysis.summaryParagraph;
  callRecord.summaryBullets = analysis.summaryBullets;
  callRecord.sentiment = analysis.sentiment;
  callRecord.suggestedStage = analysis.suggestedLeadStage;
  callRecord.suggestedSegments = analysis.suggestedSegments;
  callRecord.detectedBudget = analysis.detectedBudget;
  callRecord.detectedProject = analysis.detectedProject;
  callRecord.actionItems = analysis.actionItems;
  if (!callRecord.outcome) {
    callRecord.outcome =
      analysis.suggestedLeadStage === 'appointment_scheduled'
        ? 'Site Visit Booked'
        : analysis.sentiment === 'HIGH_BUYING_INTENT'
        ? 'Interested'
        : 'Connected';
  }

  await callRecord.save();

  const syncRes = await appendCallToLeadAndChat({
    tenantId: tenant._id.toString(),
    callRecord,
    lead,
    applyStage: analysis.suggestedLeadStage,
    addSegments: analysis.suggestedSegments
  });

  if (effectiveVertical === 'salon') {
    try {
      const targetClient =
        salonClient ||
        (syncRes.customer ? await syncCustomerToSalonClient({ customer: syncRes.customer as any }) : null);
      if (targetClient && analysis.summaryParagraph) {
        const noteEntry = `[Call ${direction} • ${billedMinutes}m]: ${analysis.summaryParagraph}`;
        const existingNotes = String(targetClient.notes || '').trim();
        targetClient.notes = existingNotes ? `${noteEntry}\n${existingNotes}`.slice(0, 4000) : noteEntry.slice(0, 4000);
        await targetClient.save();
      }
    } catch {
      // Non-blocking SalonClient sync
    }
  }

  // Phase H: Unanswered Outbound Voice -> Automated WhatsApp Follow-Up (10s delay, 2h dedupe)
  if (
    isUnanswered &&
    direction === 'outbound' &&
    syncRes.customer &&
    !(syncRes.customer as any).optOut &&
    tenant.settings?.missedCallWhatsappFallbackEnabled !== false
  ) {
    try {
      const twoHoursAgo = new Date(Date.now() - 2 * 60 * 60 * 1000);
      const recentFallback = await ScheduledMessage.findOne({
        tenantId: tenant._id,
        customerId: syncRes.customer._id,
        createdAt: { $gte: twoHoursAgo },
        'payload.menuContext.kind': 'missed_call_fallback',
      })
        .select('_id')
        .lean();

      if (!recentFallback) {
        const delaySec = Math.max(5, Math.min(300, Number(tenant.settings?.missedCallFallbackDelaySec ?? 10)));
        const firstName = String((syncRes.customer as any).name || 'there').trim().split(' ')[0] || 'there';
        const fallbackText = `Hi ${firstName}, we just tried calling you from ${tenant.name} regarding your inquiry. Feel free to reply right here with a good time to connect or any questions!`;

        await ScheduledMessage.create({
          tenantId: tenant._id,
          customerId: syncRes.customer._id,
          channelPhoneNumberId: (syncRes.customer as any).lastChannelPhoneNumberId,
          recipientPhone: (syncRes.customer as any).phone,
          jobType: 'one_to_one',
          priority: 2,
          scheduledAt: new Date(Date.now() + delaySec * 1000),
          status: 'pending',
          payload: {
            customText: fallbackText,
            menuContext: { kind: 'missed_call_fallback', callSid },
          },
        });
      }
    } catch (fbErr: any) {
      console.warn('[Missed-Call WA Fallback Warning]', fbErr.message);
    }
  }

  return {
    callRecord,
    lead: syncRes.lead,
    customer: syncRes.customer,
    message: syncRes.message,
    totalCost,
    creditsCharged: creditsRequired,
    billedMinutes,
    sentiment: analysis.sentiment,
    summary: analysis.summaryBullets,
    summaryParagraph: analysis.summaryParagraph,
    suggestedSegments: analysis.suggestedSegments
  };
}
