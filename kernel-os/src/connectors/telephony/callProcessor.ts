import axios from 'axios';
import mongoose from 'mongoose';
import Tenant from '../../core/tenant/Tenant';
import CallRecord, { CallSentiment, ICallRecord } from '../../models/telephony/CallRecord';
import RealEstateLead from '../../models/real_estate/RealEstateLead';
import { debitTenantWallet } from '../../core/wallet/walletService';
import { transcribeAudioStream } from '../../core/voice/whisperService';
import {
  appendCallToLeadAndChat,
  normalizeClientPhone,
  normalizeSegmentsList
} from '../../core/real_estate/developerClientSyncService';
import { ICallEndedPayload, ICallAIAnalysisResult, SupportedCallCountry, THARO_CALL_RATES } from './types';

const OPENAI_API_KEY = process.env.OPENAI_API_KEY || '';
const GROQ_API_KEY = process.env.GROQ_API_KEY || '';

/**
 * Detects destination country from E.164 phone string
 */
export function resolveCountryFromPhone(phone: string): SupportedCallCountry {
  const clean = phone.replace(/[^0-9]/g, '');
  if (clean.startsWith('91')) return 'IN';
  if (clean.startsWith('44')) return 'UK';
  if (clean.startsWith('65')) return 'SG';
  if (clean.startsWith('971')) return 'AE';
  return 'OTHER';
}

/**
 * Calculates billed minutes and retail call charges based on rate card.
 */
export function calculateCallCost(payload: {
  phone: string;
  durationSeconds: number;
  channel: 'TWILIO_PSTN' | 'WHATSAPP_CALLING';
  direction: 'inbound' | 'outbound';
}): { country: SupportedCallCountry; billedMinutes: number; ratePerMinute: number; totalCost: number } {
  if (payload.channel === 'WHATSAPP_CALLING' && payload.direction === 'inbound') {
    return {
      country: resolveCountryFromPhone(payload.phone),
      billedMinutes: Math.ceil(payload.durationSeconds / 60) || 1,
      ratePerMinute: 0,
      totalCost: 0
    };
  }

  const country = resolveCountryFromPhone(payload.phone);
  const rateConfig = THARO_CALL_RATES[country] || THARO_CALL_RATES.OTHER;
  const billedMinutes = Math.max(1, Math.ceil(payload.durationSeconds / 60));
  const ratePerMinute =
    payload.channel === 'WHATSAPP_CALLING'
      ? rateConfig.outboundWhatsAppRatePerMin
      : rateConfig.outboundPstnRatePerMin;
  const totalCost = Number((billedMinutes * ratePerMinute).toFixed(2));

  return { country, billedMinutes, ratePerMinute, totalCost };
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
 * AI Summarizer & Sentiment Engine
 * Analyzes call transcript or rough call notes using GPT-4o-mini, Groq Llama 3.3, or deterministic fallback.
 */
export async function analyzeCallTranscript(
  transcript: string,
  context?: { contactName?: string; project?: string }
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
    context?.project ? `Interested Project: ${context.project}` : ''
  ]
    .filter(Boolean)
    .join('\n');

  const prompt = `You are the Tharo Developer OS Real Estate Voice AI Analyzer.
Analyze this real estate client phone call transcript or agent call notes:
${contextHint ? `${contextHint}\n` : ''}"""
${transcript}
"""

Return a strict JSON object with plain text only (no emojis, no markdown):
{
  "summaryParagraph": "2-3 concise factual sentences summarizing buyer intent, requirements, objections, and outcome.",
  "summaryBullets": ["bullet 1", "bullet 2", "bullet 3"],
  "sentiment": "POSITIVE" | "NEUTRAL" | "FRUSTRATED" | "HIGH_BUYING_INTENT" | "URGENT_ESCALATION",
  "suggestedLeadStage": "contacted" | "qualified" | "appointment_scheduled" | "negotiation" | "closed_won" | "unresponsive",
  "suggestedSegments": ["1 to 4 concise buyer segment labels like Hot Prospect, Site Visit Ready, High Budget, NRI Buyer, Investor, Loan Needed, Callback Requested"],
  "detectedBudget": "string or null",
  "detectedProject": "string or null",
  "nextFollowUpSuggestion": "string or null",
  "actionItems": ["clear next step 1", "clear next step 2"]
}`;

  try {
    let rawJson = '';

    if (OPENAI_API_KEY) {
      const res = await axios.post(
        'https://api.openai.com/v1/chat/completions',
        {
          model: 'gpt-4o-mini',
          messages: [{ role: 'user', content: prompt }],
          response_format: { type: 'json_object' },
          temperature: 0.2
        },
        { headers: { Authorization: `Bearer ${OPENAI_API_KEY}` }, timeout: 12000 }
      );
      rawJson = res.data.choices[0]?.message?.content || '{}';
    } else if (GROQ_API_KEY) {
      const res = await axios.post(
        'https://api.groq.com/openai/v1/chat/completions',
        {
          model: 'llama-3.3-70b-versatile',
          messages: [{ role: 'user', content: prompt }],
          response_format: { type: 'json_object' },
          temperature: 0.2
        },
        { headers: { Authorization: `Bearer ${GROQ_API_KEY}` }, timeout: 12000 }
      );
      rawJson = res.data.choices[0]?.message?.content || '{}';
    } else {
      return buildHeuristicAnalysis(transcript);
    }

    const parsed = JSON.parse(rawJson);
    const heuristic = buildHeuristicAnalysis(transcript);

    return {
      transcript,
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
      nextFollowUpSuggestion: parsed.nextFollowUpSuggestion
        ? String(parsed.nextFollowUpSuggestion).trim()
        : undefined,
      actionItems:
        Array.isArray(parsed.actionItems) && parsed.actionItems.length > 0
          ? parsed.actionItems.map((a: any) => String(a).trim()).filter(Boolean)
          : heuristic.actionItems
    };
  } catch (err: any) {
    console.error('[Call AI Analyzer] Falling back to heuristic analysis:', err.message);
    return buildHeuristicAnalysis(transcript);
  }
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
  const httpGet = options.httpGet || axios.get.bind(axios);
  const retryDelays = options.retryDelaysMs ?? [1500, 3000];
  const baseUrl = recordingUrl.replace(/\.(json|wav|mp3)$/i, '');
  const isTwilioHost = baseUrl.includes('api.twilio.com');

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
        // Do not retry permanent 401/403 credential failures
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
 * End-to-End Post-Call Pipeline (Idempotent across status-callback & recording-callback):
 * 1. Deduplicate by CallRecord (tenantId + callSid).
 * 2. Calculate & atomically debit calling wallet balance at most once per call.
 * 3. Download recording (authenticated if Twilio) & transcribe via Groq Whisper.
 * 4. Run AI summary, sentiment, buying intent, segments & action items analysis.
 * 5. Sync CallRecord + internal Call Summary Message + Segments to Lead and Chats.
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

  // 1. Calculate Billing
  const { country, billedMinutes, totalCost } = calculateCallCost({
    phone: targetPhone,
    durationSeconds: effectiveDuration,
    channel,
    direction
  });

  // Resolve matching Lead for context
  let lead = null;
  const resolvedLeadId = payload.leadId || existingRecord?.leadId?.toString();
  if (resolvedLeadId && mongoose.Types.ObjectId.isValid(resolvedLeadId)) {
    lead = await RealEstateLead.findOne({ _id: resolvedLeadId, tenantId: tenant._id.toString() });
  }

  // Upsert / create CallRecord
  const callRecord: ICallRecord =
    existingRecord ||
    new CallRecord({
      tenantId: tenant._id,
      vertical: payload.vertical || lead?.vertical || 'developer_os',
      leadId: lead?._id,
      customerId:
        payload.customerId && mongoose.Types.ObjectId.isValid(payload.customerId)
          ? new mongoose.Types.ObjectId(payload.customerId)
          : undefined,
      phone: targetPhone,
      contactName: lead?.name || undefined,
      mode: 'twilio',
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
      walletDebited: false,
      transcriptionStatus: recordingUrl || payload.transcriptOverride ? 'processing' : 'none',
      agentId: payload.agentId,
      agentName: payload.agentName || lead?.assignedAgentName
    });

  callRecord.durationSeconds = effectiveDuration;
  callRecord.billedMinutes = billedMinutes;
  callRecord.cost = Math.max(callRecord.cost || 0, totalCost);
  if (status) callRecord.status = status;
  if (recordingUrl) callRecord.recordingUrl = recordingUrl;
  if (recordingSid) callRecord.recordingSid = recordingSid;
  if (payload.agentName && !callRecord.agentName) callRecord.agentName = payload.agentName;
  if (lead && !callRecord.leadId) callRecord.leadId = lead._id;

  // 2. Atomic Wallet Deduction with idempotency guard
  if (totalCost > 0 && !callRecord.walletDebited) {
    try {
      const debitResult = await debitTenantWallet({
        tenantId: tenant._id,
        amount: totalCost,
        description: `Telephony ${channel} (${country}): ${billedMinutes} min call to ${targetPhone}`,
        reference: callSid,
        category: 'telephony_call'
      });
      callRecord.walletDebited = true;
      console.log(`[Telephony Wallet] Debited ₹${totalCost} for Call ${callSid}. Balance: ₹${debitResult.balanceAfter}`);
    } catch (debitErr: any) {
      console.error(`[Telephony Wallet] Failed to debit call ${callSid}:`, debitErr.message);
    }
  }

  // 3. Audio Transcription (Whisper) or Transcript Override
  const isUnanswered = ['no-answer', 'busy', 'failed', 'canceled'].includes(status);
  let transcript = (payload.transcriptOverride || callRecord.transcript || '').trim();
  if (!transcript && recordingUrl && !isUnanswered) {
    try {
      callRecord.transcriptionStatus = 'processing';
      const accountSid =
        tenant.integrations?.telephony?.twilioAccountSid || process.env.TWILIO_ACCOUNT_SID;
      const authToken =
        tenant.integrations?.telephony?.twilioAuthToken || process.env.TWILIO_AUTH_TOKEN;

      console.log(`[Call Processor] Downloading recording from ${recordingUrl}...`);
      const downloaded = await downloadTwilioRecording(recordingUrl, { accountSid, authToken });
      transcript = await transcribeAudioStream(
        downloaded.buffer,
        `call_${callSid || Date.now()}.${downloaded.extension}`
      );
      callRecord.transcriptionStatus = transcript ? 'completed' : 'failed';
    } catch (err: any) {
      callRecord.transcriptionStatus = 'failed';
      console.error('[Call Processor] Failed to download/transcribe audio:', err.message);
    }
  } else if (transcript) {
    callRecord.transcriptionStatus = 'completed';
  }

  // 4. AI Summary, Sentiment & Buyer Segmentation (skip blank LLM call on unanswered calls)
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
          contactName: lead?.name || callRecord.contactName,
          project: lead?.interestedProject
        });

  callRecord.transcript = transcript || callRecord.transcript;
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

  // 5. Sync to RealEstateLead & Customer Chat Thread
  const syncRes = await appendCallToLeadAndChat({
    tenantId: tenant._id.toString(),
    callRecord,
    lead,
    applyStage: analysis.suggestedLeadStage,
    addSegments: analysis.suggestedSegments
  });

  return {
    callRecord,
    lead: syncRes.lead,
    customer: syncRes.customer,
    message: syncRes.message,
    totalCost,
    billedMinutes,
    sentiment: analysis.sentiment,
    summary: analysis.summaryBullets,
    summaryParagraph: analysis.summaryParagraph,
    suggestedSegments: analysis.suggestedSegments
  };
}
