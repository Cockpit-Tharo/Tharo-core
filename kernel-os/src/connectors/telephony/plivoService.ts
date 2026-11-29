import axios from 'axios';
import crypto from 'crypto';
import { Request } from 'express';
import { ITenant } from '../../core/tenant/Tenant';

function escapeXml(value: string): string {
  return String(value || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export function isPlivoConfigured(tenant?: ITenant | null): boolean {
  const tel = tenant?.integrations?.telephony;
  return Boolean(
    (tel?.plivoAuthId && tel?.plivoAuthToken) ||
      (process.env.PLIVO_AUTH_ID && process.env.PLIVO_AUTH_TOKEN)
  );
}

/**
 * Generates Plivo Browser WebRTC credentials / endpoint info and timeLimit guard
 * capped cleanly by remaining Wallet 2 Calling Credits.
 */
export function generatePlivoWebRtcSession(params: {
  tenant: ITenant;
  agentIdentity: string;
  availableCallingCredits: number;
  creditsPerMinute: number;
}) {
  const maxMinutes = Math.max(1, Math.floor(params.availableCallingCredits / Math.max(1, params.creditsPerMinute)));
  const maxDurationSeconds = Math.min(3600, maxMinutes * 60);
  const tel = params.tenant.integrations?.telephony;

  return {
    provider: 'plivo' as const,
    configured: isPlivoConfigured(params.tenant),
    sandboxMode: !isPlivoConfigured(params.tenant),
    endpointUsername: process.env.PLIVO_BROWSER_USERNAME || `tharo_${params.tenant.slug}_${params.agentIdentity}`,
    didNumber: tel?.plivoPhoneNumber || process.env.PLIVO_CALLER_ID || '+912248901234',
    maxDurationSeconds,
    maxMinutesRemaining: Math.floor(params.availableCallingCredits / Math.max(1, params.creditsPerMinute))
  };
}

/**
 * Initiates an outbound India call via Plivo Voice REST API,
 * or returns a deterministic sandbox SID in local dev when credentials aren't configured.
 */
export async function makePlivoOutboundCall(params: {
  to: string;
  from?: string;
  tenantId: string;
  customerId?: string;
  leadId?: string;
  agentName?: string;
  authId?: string;
  authToken?: string;
  webhookBaseUrl: string;
}): Promise<{ callSid: string; status: string; provider: 'plivo' | 'sandbox' }> {
  const authId = params.authId || process.env.PLIVO_AUTH_ID;
  const authToken = params.authToken || process.env.PLIVO_AUTH_TOKEN;
  const callerId = (params.from || process.env.PLIVO_CALLER_ID || '+912248901234').replace(/\s+/g, '');

  if (!authId || !authToken) {
    const simSid = `PLIVO_SIM_${Date.now()}_${Math.floor(Math.random() * 1000)}`;
    console.log(`[Plivo Sandbox] Simulated India WebRTC->PSTN outbound call to ${params.to} (SID: ${simSid})`);
    return { callSid: simSid, status: 'initiated', provider: 'sandbox' };
  }

  const qs = new URLSearchParams({
    tenantId: params.tenantId,
    customerId: params.customerId || '',
    leadId: params.leadId || '',
    agentName: params.agentName || '',
    to: params.to
  }).toString();

  const answerUrl = `${params.webhookBaseUrl}/api/telephony/plivo/answer-xml?${qs}`;
  const hangupUrl = `${params.webhookBaseUrl}/api/telephony/plivo/status-callback?${qs}`;

  const auth = Buffer.from(`${authId}:${authToken}`).toString('base64');
  const res = await axios.post(
    `https://api.plivo.com/v1/Account/${encodeURIComponent(authId)}/Call/`,
    {
      from: callerId,
      to: params.to.replace(/\s+/g, ''),
      answer_url: answerUrl,
      answer_method: 'POST',
      hangup_url: hangupUrl,
      hangup_method: 'POST',
      ring_timeout: 30
    },
    {
      headers: {
        Authorization: `Basic ${auth}`,
        'Content-Type': 'application/json'
      },
      timeout: 12000
    }
  );

  const requestUuid = res.data?.request_uuid || `PLIVO_${Date.now()}`;
  return { callSid: String(requestUuid), status: 'initiated', provider: 'plivo' };
}

/**
 * Generates Plivo Answer XML:
 * - Free dual-channel MP3 recording (Plivo native transcription ₹0.81/min intentionally NEVER enabled)
 * - Unanswered outbound ring capped at timeout="30" (prevents WebRTC ring-time bleed)
 * - timeLimit bounded by remaining Wallet 2 balance
 */
export function buildPlivoAnswerXml(params: {
  to: string;
  callerId: string;
  recordingCallbackUrl: string;
  maxDurationSeconds?: number;
}): string {
  const safeTo = escapeXml(params.to);
  const safeCallerId = escapeXml(params.callerId);
  const safeRecUrl = escapeXml(params.recordingCallbackUrl);
  const timeLimit = Math.min(3600, Math.max(60, Math.floor(params.maxDurationSeconds ?? 1800)));

  return `<?xml version="1.0" encoding="UTF-8"?>
<Response>
  <Record action="${safeRecUrl}" method="POST" redirect="false" recordSession="true" fileFormat="mp3" maxLength="${timeLimit}" />
  <Dial callerId="${safeCallerId}" timeout="30" timeLimit="${timeLimit}">
    <Number>${safeTo}</Number>
  </Dial>
</Response>`;
}

/**
 * Verifies Plivo X-Plivo-Signature-V2 HMAC when Auth Token is configured.
 */
export function verifyPlivoWebhookSignature(req: Request, authToken?: string): boolean {
  if (process.env.ALLOW_UNSIGNED_TELEPHONY_WEBHOOKS === 'true') return true;
  if (!authToken) {
    return process.env.NODE_ENV !== 'production';
  }

  const nonce = String(req.header('x-plivo-signature-v2-nonce') || '');
  const sig = String(req.header('x-plivo-signature-v2') || '');
  if (!nonce || !sig) return false;

  const baseUrl = process.env.PUBLIC_BACKEND_URL || `${req.protocol}://${req.get('host')}`;
  const fullUrl = `${baseUrl}${req.originalUrl}`.split('?')[0];
  const digest = crypto.createHmac('sha256', authToken).update(`${fullUrl}${nonce}`).digest('base64');

  const a = Buffer.from(digest);
  const b = Buffer.from(sig);
  return a.length > 0 && a.length === b.length && crypto.timingSafeEqual(a, b);
}

/**
 * Validates external recording URLs cleanly against private IP ranges (SSRF guard)
 * and downloads the .mp3 recording for Soniox Async transcription.
 */
export async function downloadPlivoRecording(recordingUrl: string): Promise<{ buffer: Buffer; extension: 'mp3' | 'wav' }> {
  const parsed = new URL(recordingUrl);
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw new Error('Invalid recording URL protocol.');
  }
  const host = parsed.hostname.toLowerCase();
  if (
    host === 'localhost' ||
    host === '127.0.0.1' ||
    host === '0.0.0.0' ||
    host.startsWith('10.') ||
    host.startsWith('192.168.') ||
    /^172\.(1[6-9]|2\d|3[01])\./.test(host) ||
    host === '169.254.169.254'
  ) {
    throw new Error('Blocked private/internal recording URL.');
  }

  const res = await axios.get(recordingUrl, { responseType: 'arraybuffer', timeout: 25000 });
  return {
    buffer: Buffer.from(res.data),
    extension: recordingUrl.toLowerCase().endsWith('.wav') ? 'wav' : 'mp3'
  };
}
