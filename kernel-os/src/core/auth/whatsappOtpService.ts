import axios from 'axios';
import crypto from 'node:crypto';
import { buildMetaGraphUrl, getMetaGraphVersion } from '../meta/metaGraphConfig';

export function normalizeOtpPhoneDigits(raw?: string | null): string {
  const digits = String(raw || '').replace(/\D/g, '');
  if (!digits) return '';
  // Default 10-digit Indian mobile numbers to country code 91
  if (digits.length === 10 && /^[6-9]/.test(digits)) {
    return `91${digits}`;
  }
  return digits;
}

export function isValidOtpPhoneDigits(digits: string): boolean {
  return /^\d{10,15}$/.test(digits);
}

export function formatMaskedPhone(digits: string): string {
  const clean = String(digits || '').replace(/\D/g, '');
  if (clean.length <= 4) return clean;
  const last4 = clean.slice(-4);
  const cc = clean.length > 10 ? `+${clean.slice(0, clean.length - 10)} ` : '';
  return `${cc}••••••${last4}`;
}

export function generateNumericOtp(): string {
  return String(crypto.randomInt(100000, 1000000));
}

function getOtpHmacSecret(): string {
  return (
    process.env.OTP_HMAC_SECRET ||
    process.env.JWT_ACCESS_SECRET ||
    'dev-tharo-otp-hmac-secret-change-in-prod'
  ).trim();
}

export function hashOtpCode(phone: string, purpose: string, code: string): string {
  return crypto
    .createHmac('sha256', getOtpHmacSecret())
    .update(`${purpose}:${phone}:${code}`)
    .digest('hex');
}

export function verifyOtpHashConstantTime(expectedHex: string, candidateHex: string): boolean {
  const a = Buffer.from(expectedHex || '', 'hex');
  const b = Buffer.from(candidateHex || '', 'hex');
  if (a.length === 0 || a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export function getPlatformWhatsAppOtpConfig() {
  const phoneNumberId = (
    process.env.THARO_PLATFORM_WA_PHONE_NUMBER_ID ||
    process.env.PLATFORM_WA_PHONE_NUMBER_ID ||
    process.env.WEDDING_PLATFORM_WA_PHONE_NUMBER_ID ||
    process.env.WHATSAPP_PHONE_NUMBER_ID ||
    ''
  ).trim();

  const accessToken = (
    process.env.THARO_PLATFORM_WA_ACCESS_TOKEN ||
    process.env.PLATFORM_WA_ACCESS_TOKEN ||
    process.env.WEDDING_PLATFORM_WA_ACCESS_TOKEN ||
    process.env.WHATSAPP_ACCESS_TOKEN ||
    process.env.META_SYSTEM_USER_TOKEN ||
    ''
  ).trim();

  const templateName = (
    process.env.THARO_OTP_TEMPLATE_NAME ||
    'tharo_auth_otp_v1'
  ).trim();

  const templateLanguage = (
    process.env.THARO_OTP_TEMPLATE_LANGUAGE ||
    'en'
  ).trim();

  const graphVersion = getMetaGraphVersion();

  const configured = Boolean(phoneNumberId && accessToken);
  return {
    phoneNumberId,
    accessToken,
    templateName,
    templateLanguage,
    graphVersion,
    configured,
  };
}

export interface SendPlatformOtpResult {
  delivered: boolean;
  channel: 'whatsapp_template' | 'whatsapp_text' | 'dev_console';
  devPreviewCode?: string;
}

export async function sendPlatformWhatsAppOtp(params: {
  phoneDigits: string;
  code: string;
  purpose: 'signup' | 'login';
}): Promise<SendPlatformOtpResult> {
  const isProd = process.env.NODE_ENV === 'production';
  const cfg = getPlatformWhatsAppOtpConfig();
  const baseUrl = buildMetaGraphUrl(`/${encodeURIComponent(cfg.phoneNumberId)}/messages`);

  if (cfg.configured) {
    // 1. Primary path: Official Meta AUTHENTICATION template
    try {
      await axios.post(
        baseUrl,
        {
          messaging_product: 'whatsapp',
          recipient_type: 'individual',
          to: params.phoneDigits,
          type: 'template',
          template: {
            name: cfg.templateName,
            language: { code: cfg.templateLanguage },
            components: [
              {
                type: 'body',
                parameters: [{ type: 'text', text: params.code }],
              },
              {
                type: 'button',
                sub_type: 'url',
                index: '0',
                parameters: [{ type: 'text', text: params.code }],
              },
            ],
          },
        },
        {
          headers: {
            Authorization: `Bearer ${cfg.accessToken}`,
            'Content-Type': 'application/json',
          },
          timeout: 12000,
        }
      );

      return {
        delivered: true,
        channel: 'whatsapp_template',
        ...(isProd ? {} : { devPreviewCode: params.code }),
      };
    } catch (tplErr: any) {
      const tplMsg = tplErr?.response?.data?.error?.message || tplErr?.message || 'Template send failed';
      console.warn('[Platform WhatsApp OTP Template Fallback]', tplMsg);

      // 2. Secondary fallback: plain text message (succeeds within open 24h window)
      try {
        await axios.post(
          baseUrl,
          {
            messaging_product: 'whatsapp',
            recipient_type: 'individual',
            to: params.phoneDigits,
            type: 'text',
            text: {
              body: `Your Tharo verification code is ${params.code}. It expires in 10 minutes. Do not share this code with anyone.`,
            },
          },
          {
            headers: {
              Authorization: `Bearer ${cfg.accessToken}`,
              'Content-Type': 'application/json',
            },
            timeout: 12000,
          }
        );

        return {
          delivered: true,
          channel: 'whatsapp_text',
          ...(isProd ? {} : { devPreviewCode: params.code }),
        };
      } catch (textErr: any) {
        const textMsg = textErr?.response?.data?.error?.message || textErr?.message || tplMsg;
        if (isProd) {
          const err: any = new Error(`Could not deliver WhatsApp OTP: ${textMsg}`);
          err.statusCode = 502;
          err.code = 'OTP_DELIVERY_FAILED';
          throw err;
        }
      }
    }
  } else if (isProd) {
    const err: any = new Error(
      'Platform WhatsApp OTP sender credentials are not configured on the server.'
    );
    err.statusCode = 503;
    err.code = 'OTP_PROVIDER_UNCONFIGURED';
    throw err;
  }

  console.log(`[Platform WhatsApp OTP :: ${params.purpose}] To +${params.phoneDigits}: ${params.code}`);
  return {
    delivered: true,
    channel: 'dev_console',
    devPreviewCode: params.code,
  };
}
