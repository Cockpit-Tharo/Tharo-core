import axios from 'axios';
import crypto from 'crypto';
import { decryptSecret } from '../../core/security/secretCrypto';

const GRAPH_URL = `https://graph.facebook.com/${(process.env.META_GRAPH_API_VERSION || 'v24.0').trim() || 'v24.0'}`;

export type MetaCAPIEventName =
  | 'Schedule'
  | 'Purchase'
  | 'Lead'
  | 'QualifiedLead'
  | 'Contact'
  | 'CompleteRegistration'
  | (string & {});

export interface IMetaCAPIEventOptions {
  pixelId: string;
  accessToken: string;
  eventName: MetaCAPIEventName;
  eventTime?: number; // Unix timestamp in seconds
  userPhone?: string;
  userEmail?: string;
  leadId?: string;    // Meta Leadgen ID for 100% Match Rate on Conversion Leads
  value?: number;
  currency?: string;
  customData?: Record<string, any>;
  eventId?: string; // For deduplication against browser pixel
  testEventCode?: string; // Optional Meta Events Manager test_event_code for diagnostics
}

function hashSHA256(value: string): string {
  const clean = value.trim().toLowerCase();
  return crypto.createHash('sha256').update(clean).digest('hex');
}

/**
 * Meta Conversions API (CAPI) Closed Loop Feedback
 * Sends down-funnel offline milestones back to Meta.
 * Cuts customer acquisition cost (CPL) by 24-40% by training the ad algorithm on actual buyers.
 */
export async function sendMetaCAPIEvent(options: IMetaCAPIEventOptions) {
  const {
    pixelId,
    accessToken,
    eventName,
    eventTime = Math.floor(Date.now() / 1000),
    userPhone,
    userEmail,
    leadId,
    value = 0,
    currency = 'INR',
    customData = {},
    eventId,
    testEventCode
  } = options;

  const resolvedToken = decryptSecret(accessToken);
  if (!pixelId || !resolvedToken) {
    return {
      success: false,
      error: 'Meta Pixel ID or Access Token is missing.',
      statusCode: 400
    };
  }

  // Clean and hash phone number (E.164 without leading +)
  const cleanDigits = userPhone ? userPhone.replace(/[^0-9]/g, '') : '';
  if (!cleanDigits && !userEmail && !leadId) {
    return {
      success: false,
      error: 'At least one user identifier (phone, email, or leadId) is required for CAPI.',
      statusCode: 400,
    };
  }

  const userData: any = {};
  if (cleanDigits) {
    userData.ph = [hashSHA256(cleanDigits)];
  }

  if (userEmail) {
    userData.em = [hashSHA256(userEmail)];
  }

  if (leadId) {
    userData.lead_id = leadId; // Critical for Meta Conversion Leads CRM optimization
  }

  const payload: Record<string, any> = {
    data: [
      {
        event_name: eventName,
        event_time: eventTime,
        action_source: leadId ? 'system_generated' : 'physical_store', // CRM conversion source
        event_id: eventId || `crm_${Date.now()}_${Math.random().toString(36).substring(7)}`,
        user_data: userData,
        custom_data: {
          currency,
          value,
          ...customData
        }
      }
    ]
  };

  if (testEventCode && testEventCode.trim()) {
    payload.test_event_code = testEventCode.trim();
  }

  try {
    const url = `${GRAPH_URL}/${pixelId}/events?access_token=${encodeURIComponent(resolvedToken)}`;
    const response = await axios.post(url, payload);
    console.log(`[Meta CAPI] Dispatched "${eventName}" event to Pixel ${pixelId} (Events received: ${response.data.events_received})`);
    return { success: true, eventsReceived: response.data.events_received };
  } catch (err: any) {
    const graphError = err.response?.data?.error?.message || err.message;
    console.error('[Meta CAPI Error] Failed to send conversion event:', err.response?.data || err.message);
    return {
      success: false,
      error: graphError,
      statusCode: err.response?.status
    };
  }
}
