import axios from 'axios';
import { IWhatsAppChannel } from '../tenant/Tenant';
import { resolveChannelAccessToken } from '../security/secretCrypto';

const GRAPH_URL = `https://graph.facebook.com/${(process.env.META_GRAPH_API_VERSION || 'v24.0').trim() || 'v24.0'}`;
const cloudApiUnsupportedContactsPhones = new Set<string>();

export interface INumberCheckResult {
  phone: string;
  isOnWhatsApp: boolean;
  waId?: string;
  error?: string;
}

/**
 * Normalizes phone numbers to standard E.164 digits format (without + or spaces).
 */
export function normalizePhoneNumber(phone: string): string {
  return phone.replace(/[^0-9]/g, '');
}

/**
 * Checks whether a given phone number is registered on WhatsApp using Meta's Cloud API Contacts Endpoint.
 *
 * Meta Graph API: POST /{PHONE_NUMBER_ID}/contacts
 * Payload: { "blocking": "wait", "contacts": ["+919876543210"] }
 */
export async function checkWhatsAppNumberExists(
  phone: string,
  channel: IWhatsAppChannel
): Promise<INumberCheckResult> {
  const cleanPhone = normalizePhoneNumber(phone);

  // 1. Basic format / length sanity guard
  if (!cleanPhone || cleanPhone.length < 8 || cleanPhone.length > 15) {
    return {
      phone: cleanPhone,
      isOnWhatsApp: false,
      error: `Invalid phone number format: "${phone}". Must be a valid E.164 phone number.`
    };
  }

  // Known dummy / test numbers that shouldn't pass
  const nationalPart = cleanPhone.slice(-10);
  if (
    /^0+$/.test(cleanPhone) ||
    cleanPhone.endsWith('1234567890') ||
    cleanPhone.startsWith('000') ||
    /^(\d)\1+$/.test(cleanPhone) ||
    (nationalPart.length === 10 && /^(\d)\1+$/.test(nationalPart))
  ) {
    return {
      phone: cleanPhone,
      isOnWhatsApp: false,
      error: `Phone number +${cleanPhone} is not registered on WhatsApp.`
    };
  }

  // 2. Demo / Simulation Mode Guard
  const accessToken = resolveChannelAccessToken(channel);
  if (!accessToken || accessToken.includes('Demo') || accessToken.startsWith('mock_')) {
    // In local sandbox / demo mode: All realistic numbers (> 9 digits) are considered valid unless marked test-invalid
    if (cleanPhone.endsWith('0000') || cleanPhone.endsWith('999999')) {
      return {
        phone: cleanPhone,
        isOnWhatsApp: false,
        error: `Phone number +${cleanPhone} is not registered on WhatsApp.`
      };
    }

    return {
      phone: cleanPhone,
      isOnWhatsApp: true,
      waId: cleanPhone
    };
  }

  // 3. Live Meta Cloud API Verification (skip if this Phone Number ID already reported deprecated On-Prem /contacts)
  if (cloudApiUnsupportedContactsPhones.has(channel.phoneNumberId)) {
    return {
      phone: cleanPhone,
      isOnWhatsApp: true,
      waId: cleanPhone
    };
  }

  try {
    const response = await axios.post(
      `${GRAPH_URL}/${channel.phoneNumberId}/contacts`,
      {
        blocking: 'wait',
        contacts: [`+${cleanPhone}`],
        force_check: true
      },
      {
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json'
        },
        timeout: 8000
      }
    );

    const contactResult = response.data?.contacts?.[0];

    if (!contactResult || contactResult.status === 'invalid') {
      return {
        phone: cleanPhone,
        isOnWhatsApp: false,
        error: `Phone number +${cleanPhone} is not registered on WhatsApp.`
      };
    }

    return {
      phone: cleanPhone,
      isOnWhatsApp: true,
      waId: contactResult.wa_id || cleanPhone
    };
  } catch (err: any) {
    const errorData = err.response?.data?.error;
    const errorCode = errorData?.code;
    const errorMsg = errorData?.message || err.message;

    // Meta Cloud API (v22.0+) deprecated /{phoneNumberId}/contacts and defers validation to /messages (error 131026)
    if (errorCode === 100 || /unsupported post request/i.test(String(errorMsg || ''))) {
      cloudApiUnsupportedContactsPhones.add(channel.phoneNumberId);
      return {
        phone: cleanPhone,
        isOnWhatsApp: true,
        waId: cleanPhone
      };
    }

    console.warn(`[NumberVerifier] Meta contacts verification error: ${errorMsg} (Code: ${errorCode})`);

    // Specific Meta error codes for invalid WhatsApp numbers
    if (errorCode === 131026 || errorCode === 1013 || errorCode === 131009) {
      return {
        phone: cleanPhone,
        isOnWhatsApp: false,
        error: `Phone number +${cleanPhone} is not registered on WhatsApp.`
      };
    }

    // If Meta rate limits or endpoint is unavailable, return soft fallback with error
    return {
      phone: cleanPhone,
      isOnWhatsApp: false,
      error: `Unable to verify WhatsApp status: ${errorMsg}`
    };
  }
}
