import axios from 'axios';
import mongoose from 'mongoose';
import Tenant from '../../core/tenant/Tenant';
import Customer from '../../core/messaging/Customer';
import Message from '../../core/messaging/Message';
import WalletTransaction from '../../core/wallet/WalletTransaction';
import { debitTenantWallet } from '../../core/wallet/walletService';
import { transcribeAudioStream } from '../../core/voice/whisperService';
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
  // Free Inbound WhatsApp Calling rule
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
  const ratePerMinute = payload.channel === 'WHATSAPP_CALLING'
    ? rateConfig.outboundWhatsAppRatePerMin
    : rateConfig.outboundPstnRatePerMin;
  const totalCost = Number((billedMinutes * ratePerMinute).toFixed(2));

  return { country, billedMinutes, ratePerMinute, totalCost };
}

/**
 * AI Summarizer & Sentiment Engine
 * Analyzes call transcript using GPT-4o-mini or Groq Llama 3.3
 */
export async function analyzeCallTranscript(transcript: string): Promise<ICallAIAnalysisResult> {
  if (!transcript || transcript.trim().length === 0) {
    return {
      transcript: '',
      summaryBullets: ['Call connected but no clear speech was detected.'],
      sentiment: 'NEUTRAL',
      actionItems: ['Follow up via WhatsApp message.']
    };
  }

  const prompt = `You are the Tharo OS Voice AI Analyzer. Analyze this customer phone call transcript:
"""
${transcript}
"""

Return a strict JSON object with:
{
  "summaryBullets": ["bullet 1", "bullet 2", "bullet 3"],
  "sentiment": "POSITIVE" | "NEUTRAL" | "FRUSTRATED" | "HIGH_BUYING_INTENT" | "URGENT_ESCALATION",
  "suggestedLeadStage": "contacted" | "qualified" | "appointment_scheduled" | "closed_won" | "unresponsive",
  "actionItems": ["action 1", "action 2"]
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
        { headers: { Authorization: `Bearer ${OPENAI_API_KEY}` }, timeout: 10000 }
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
        { headers: { Authorization: `Bearer ${GROQ_API_KEY}` }, timeout: 10000 }
      );
      rawJson = res.data.choices[0]?.message?.content || '{}';
    } else {
      return {
        transcript,
        summaryBullets: ['Call transcribed successfully (AI summarizer key not configured).'],
        sentiment: 'NEUTRAL',
        actionItems: ['Review call transcript manually.']
      };
    }

    const parsed = JSON.parse(rawJson);
    return {
      transcript,
      summaryBullets: parsed.summaryBullets || ['Call completed.'],
      sentiment: parsed.sentiment || 'NEUTRAL',
      suggestedLeadStage: parsed.suggestedLeadStage,
      actionItems: parsed.actionItems || []
    };
  } catch (err: any) {
    console.error('[Call AI Analyzer] Failed to analyze transcript:', err.message);
    return {
      transcript,
      summaryBullets: ['Transcript captured; automated AI parsing timed out.'],
      sentiment: 'NEUTRAL',
      actionItems: ['Check transcript text in notes.']
    };
  }
}

/**
 * End-to-End Post-Call Pipeline:
 * 1. Calculate & atomically debit calling wallet balance.
 * 2. Record immutable WalletTransaction.
 * 3. Transcribe call recording audio via Groq Whisper (<200ms).
 * 4. Run GPT-4o-mini sentiment analysis.
 * 5. Update Customer notes & lead stage in MongoDB.
 */
export async function processEndedCall(payload: ICallEndedPayload) {
  const { tenantId, from, to, durationSeconds, channel, direction, recordingUrl, callSid } = payload;
  const targetPhone = direction === 'outbound' ? to : from;

  const tenant = await Tenant.findById(tenantId);
  if (!tenant) {
    console.warn(`[Call Processor] Tenant ${tenantId} not found.`);
    return;
  }

  // 1. Calculate Billing
  const { country, billedMinutes, ratePerMinute, totalCost } = calculateCallCost({
    phone: targetPhone,
    durationSeconds,
    channel,
    direction
  });

  // 2. Atomic Wallet Deduction with ACID ledger entry (if cost > 0)
  if (totalCost > 0) {
    try {
      const debitResult = await debitTenantWallet({
        tenantId: tenant._id,
        amount: totalCost,
        description: `Telephony ${channel} (${country}): ${billedMinutes} min call to ${targetPhone}`,
        reference: callSid,
        category: 'telephony_call'
      });
      console.log(`[Telephony Wallet] Debited ₹${totalCost} for Call ${callSid}. Balance: ₹${debitResult.balanceAfter}`);
    } catch (debitErr: any) {
      console.error(`[Telephony Wallet] Failed to debit call ${callSid}:`, debitErr.message);
    }
  }

  // 3. Audio Transcription
  let transcript = '';
  if (recordingUrl) {
    try {
      console.log(`[Call Processor] Downloading recording from ${recordingUrl}...`);
      const audioRes = await axios.get(recordingUrl, {
        responseType: 'arraybuffer',
        timeout: 20000
      });
      const audioBuffer = Buffer.from(audioRes.data);
      transcript = await transcribeAudioStream(audioBuffer, `call_${callSid}.wav`);
    } catch (err: any) {
      console.error(`[Call Processor] Failed to download/transcribe audio:`, err.message);
    }
  }

  // 4. AI Sentiment & Summary
  const analysis = await analyzeCallTranscript(transcript);

  // 5. Update Customer Record
  const customer = await Customer.findOne({
    tenantId: tenant._id,
    phone: { $regex: targetPhone.replace('+', '') }
  });

  if (customer) {
    const formattedNote = `📞 [Call ${channel}] ${billedMinutes}m (${direction.toUpperCase()}) | Sentiment: ${analysis.sentiment}\n` +
      `• Summary: ${analysis.summaryBullets.join('; ')}\n` +
      (analysis.actionItems.length > 0 ? `• Action Items: ${analysis.actionItems.join(', ')}\n` : '') +
      (transcript ? `• Transcript: "${transcript.substring(0, 300)}..."` : '');

    await Message.create({
      tenantId: tenant._id,
      customerId: customer._id,
      senderName: 'Tharo Telephony Engine',
      senderType: 'agent',
      direction: 'outbound',
      isInternalNote: true,
      messageType: 'text',
      status: 'sent',
      content: formattedNote
    });

    if (analysis.suggestedLeadStage && customer.leadStage !== 'closed_won') {
      customer.leadStage = analysis.suggestedLeadStage;
      await customer.save();
    }

    console.log(`[Call Processor] Saved call notes and sentiment for Customer ${customer.phone}`);
  }

  return {
    totalCost,
    billedMinutes,
    sentiment: analysis.sentiment,
    summary: analysis.summaryBullets
  };
}
