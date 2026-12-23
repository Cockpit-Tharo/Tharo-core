import { safeAxiosRequest } from '../../core/security/safeHttpClient';

const GRAPH_URL = `https://graph.facebook.com/${(process.env.META_GRAPH_API_VERSION || 'v24.0').trim() || 'v24.0'}`;

export interface IWhatsAppCallEvent {
  id: string; // Meta call ID
  from: string; // E.164 phone of caller
  to: string; // Business phone number
  status: 'ringing' | 'connected' | 'ended' | 'missed' | 'rejected';
  direction: 'inbound' | 'outbound';
  timestamp: string;
  duration?: number; // seconds
  transcription?: {
    id: string;
    text?: string;
  };
}

/**
 * Validates and parses inbound WhatsApp Calling webhooks.
 * Under Meta Cloud API, inbound WhatsApp calls have ₹0 platform fees.
 */
export function parseWhatsAppCallWebhook(entry: any): IWhatsAppCallEvent | null {
  try {
    const changes = entry?.changes?.[0]?.value;
    if (!changes || !changes.calls) return null;

    const callData = changes.calls[0];
    if (!callData) return null;

    return {
      id: callData.id,
      from: callData.from,
      to: changes.metadata?.display_phone_number || '',
      status: callData.status,
      direction: callData.direction || 'inbound',
      timestamp: callData.timestamp || new Date().toISOString(),
      duration: callData.duration ? parseInt(callData.duration, 10) : undefined,
      transcription: callData.transcription
    };
  } catch (err) {
    console.error('[WhatsApp Calling] Error parsing call webhook payload:', err);
    return null;
  }
}

/**
 * Downloads Meta native call transcript JSON if enabled on the call leg.
 */
export async function fetchMetaCallTranscript(mediaId: string, accessToken: string): Promise<string> {
  try {
    // 1. Retrieve Media URL
    const mediaMetaRes = await safeAxiosRequest(`${GRAPH_URL}/${encodeURIComponent(mediaId)}`, {
      method: 'GET',
      headers: { Authorization: `Bearer ${accessToken}` },
      timeout: 10000,
    });
    const downloadUrl = mediaMetaRes.data?.url;
    if (!downloadUrl) return '';

    // 2. Fetch the transcript JSON
    const transcriptRes = await safeAxiosRequest(downloadUrl, {
      method: 'GET',
      headers: { Authorization: `Bearer ${accessToken}` },
      timeout: 15000,
      maxResponseBytes: 10 * 1024 * 1024,
    });

    if (typeof transcriptRes.data === 'string') {
      return transcriptRes.data;
    }
    return transcriptRes.data?.text || JSON.stringify(transcriptRes.data);
  } catch (err: any) {
    console.error('[WhatsApp Calling] Failed to download transcript from Meta:', err.response?.data || err.message);
    return '';
  }
}
