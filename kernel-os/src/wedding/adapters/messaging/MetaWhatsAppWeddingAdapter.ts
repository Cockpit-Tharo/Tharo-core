import axios from 'axios';
import {
  IWeddingMessagingAdapter,
  MessagingSendFreeFormInput,
  MessagingSendReactionInput,
  MessagingSendResult,
  MessagingSendTemplateInput,
  ParsedWebhookInboundEvent,
} from '../interfaces';
import { parseMetaWebhookEventsZeroAudioDownload } from './MockMessagingAdapter';
import { decryptSecret } from '../../../core/security/secretCrypto';

export function getWeddingMetaGraphVersion(): string {
  return (process.env.META_GRAPH_API_VERSION || 'v27.0').trim() || 'v27.0';
}

export function getWeddingMetaGraphBaseUrl(): string {
  return `https://graph.facebook.com/${getWeddingMetaGraphVersion()}`;
}

const PERMANENT_META_ERROR_CODES = new Set<number>([
  100, // Invalid parameter
  190, // Invalid/expired OAuth token
  131026, // Message undeliverable
  131042, // Business eligibility / payment issue
  131047, // Re-engagement message (>24h window)
  131051, // Unsupported message type
  132000, // Template param count mismatch
  132001, // Template does not exist
  132012, // Template paused/disabled
  133010, // Account not registered
]);

// Per-recipient ecosystem/quality/max-price marketing caps:
// Non-retryable for this single dispatch only; NEVER marks guest opted_out or invalid_phone.
const NON_RETRYABLE_MARKETING_CAP_CODES = new Set<number>([
  131049,
  131066,
]);

const TRANSIENT_META_ERROR_CODES = new Set<number>([
  4, // App rate limit
  17, // User rate limit
  80007, // WABA rate limit
  130429, // Throughput limit
  131048, // Spam rate limit
  131056, // Pair rate limit (same recipient too fast)
]);

function classifyMetaAxiosError(err: any, fallbackMessage: string): MessagingSendResult {
  const httpStatus = typeof err?.response?.status === 'number' ? err.response.status : undefined;
  const metaErr = err?.response?.data?.error;
  const rawCode = metaErr?.code !== undefined ? Number(metaErr.code) : undefined;
  const metaErrorCode = rawCode !== undefined && Number.isFinite(rawCode) ? rawCode : undefined;
  const msg = metaErr?.message || err?.message || fallbackMessage;

  const retryAfterHeader = err?.response?.headers?.['retry-after'];
  let retryAfterMs: number | undefined;
  if (retryAfterHeader !== undefined) {
    const secs = Number(retryAfterHeader);
    if (Number.isFinite(secs) && secs > 0) {
      retryAfterMs = Math.min(secs * 1000, 10 * 60 * 1000);
    }
  }
  if (metaErrorCode === 131056 && !retryAfterMs) {
    // Pair rate limit (same recipient hit too fast): back off cleanly for 10s
    retryAfterMs = 10_000;
  }

  let retryable = true;
  if (
    metaErrorCode !== undefined &&
    (PERMANENT_META_ERROR_CODES.has(metaErrorCode) ||
      NON_RETRYABLE_MARKETING_CAP_CODES.has(metaErrorCode))
  ) {
    retryable = false;
  } else if (
    httpStatus !== undefined &&
    httpStatus >= 400 &&
    httpStatus < 500 &&
    httpStatus !== 429 &&
    httpStatus !== 408 &&
    !(metaErrorCode !== undefined && TRANSIENT_META_ERROR_CODES.has(metaErrorCode))
  ) {
    retryable = false;
  }

  return {
    success: false,
    simulated: false,
    error: metaErrorCode ? `[Meta ${metaErrorCode}] ${msg}` : msg,
    httpStatus,
    metaErrorCode,
    retryable,
    retryAfterMs,
  };
}

/**
 * Meta WhatsApp Cloud API Adapter for Wedding OS.
 * Enforces ZERO audio download on inbound webhooks and cleanly handles template & 24h free-form sends.
 */
export class MetaWhatsAppWeddingAdapter implements IWeddingMessagingAdapter {
  readonly adapterName = 'meta_whatsapp_cloud_wedding';

  async sendTemplate(input: MessagingSendTemplateInput): Promise<MessagingSendResult> {
    const resolvedToken = decryptSecret(input.accessToken);
    if (!input.phoneNumberId || !resolvedToken) {
      return { success: false, simulated: false, error: 'Missing Meta WABA phoneNumberId or accessToken' };
    }

    const components: any[] = [];
    if (input.bodyParams.length > 0) {
      components.push({
        type: 'body',
        parameters: input.bodyParams.map((val) => ({ type: 'text', text: val })),
      });
    }
    if (input.buttonUrlSuffix) {
      components.push({
        type: 'button',
        sub_type: 'url',
        index: '0',
        parameters: [{ type: 'text', text: input.buttonUrlSuffix }],
      });
    }

    try {
      const response = await axios.post(
        `${getWeddingMetaGraphBaseUrl()}/${input.phoneNumberId}/messages`,
        {
          messaging_product: 'whatsapp',
          recipient_type: 'individual',
          to: input.toPhoneE164.replace('+', ''),
          type: 'template',
          template: {
            name: input.templateName,
            language: { code: input.languageCode || 'en' },
            ...(components.length > 0 ? { components } : {}),
          },
        },
        {
          headers: {
            Authorization: `Bearer ${resolvedToken}`,
            'Content-Type': 'application/json',
          },
          timeout: 10000,
        }
      );

      const wamid = response.data?.messages?.[0]?.id;
      return { success: true, wamid, simulated: false };
    } catch (err: any) {
      return classifyMetaAxiosError(err, 'Meta template send failed');
    }
  }

  async sendFreeForm(input: MessagingSendFreeFormInput): Promise<MessagingSendResult> {
    const resolvedToken = decryptSecret(input.accessToken);
    if (!input.phoneNumberId || !resolvedToken) {
      return { success: false, simulated: false, error: 'Missing Meta WABA phoneNumberId or accessToken' };
    }

    try {
      const response = await axios.post(
        `${getWeddingMetaGraphBaseUrl()}/${input.phoneNumberId}/messages`,
        {
          messaging_product: 'whatsapp',
          recipient_type: 'individual',
          to: input.toPhoneE164.replace('+', ''),
          ...(input.replyToWamid ? { context: { message_id: input.replyToWamid } } : {}),
          type: 'text',
          text: {
            preview_url: true,
            body: input.text,
          },
        },
        {
          headers: {
            Authorization: `Bearer ${resolvedToken}`,
            'Content-Type': 'application/json',
          },
          timeout: 10000,
        }
      );

      const wamid = response.data?.messages?.[0]?.id;
      return { success: true, wamid, simulated: false };
    } catch (err: any) {
      return classifyMetaAxiosError(err, 'Meta free-form send failed');
    }
  }

  async sendReaction(input: MessagingSendReactionInput): Promise<MessagingSendResult> {
    const resolvedToken = decryptSecret(input.accessToken);
    if (!input.phoneNumberId || !resolvedToken) {
      return { success: false, simulated: false, error: 'Missing Meta WABA phoneNumberId or accessToken' };
    }
    try {
      const response = await axios.post(
        `${getWeddingMetaGraphBaseUrl()}/${input.phoneNumberId}/messages`,
        {
          messaging_product: 'whatsapp',
          recipient_type: 'individual',
          to: input.toPhoneE164.replace('+', ''),
          type: 'reaction',
          reaction: {
            message_id: input.targetWamid,
            emoji: input.emoji,
          },
        },
        {
          headers: {
            Authorization: `Bearer ${resolvedToken}`,
            'Content-Type': 'application/json',
          },
          timeout: 10000,
        }
      );
      const wamid = response.data?.messages?.[0]?.id;
      return { success: true, wamid, simulated: false };
    } catch (err: any) {
      return classifyMetaAxiosError(err, 'Meta reaction send failed');
    }
  }

  parseWebhook(payload: any): ParsedWebhookInboundEvent[] {
    return parseMetaWebhookEventsZeroAudioDownload(payload);
  }
}

const ALLOWED_OCR_META_MIMES = new Set(['image/jpeg', 'image/jpg', 'image/png', 'image/webp', 'application/pdf']);
const DEFAULT_META_MEDIA_MAX_BYTES = 10 * 1024 * 1024;

/**
 * Downloads non-audio WhatsApp Cloud API media strictly into an in-memory Buffer (never touches disk).
 * Enforces the ZERO-AUDIO-DOWNLOAD guardrail and 10 MB cap.
 */
export async function downloadNonAudioMetaMediaBuffer(input: {
  mediaId: string;
  accessToken: string;
  mimeTypeHint?: string;
  maxBytes?: number;
}): Promise<{ buffer: Buffer; mimeType: string }> {
  if (input.mimeTypeHint && String(input.mimeTypeHint).trim().toLowerCase().startsWith('audio/')) {
    const err: any = new Error('Wedding OS strictly prohibits downloading WhatsApp audio/voice notes.');
    err.status = 403;
    err.code = 'AUDIO_DOWNLOAD_FORBIDDEN';
    throw err;
  }
  const maxBytes = Math.min(input.maxBytes || DEFAULT_META_MEDIA_MAX_BYTES, DEFAULT_META_MEDIA_MAX_BYTES);
  const resolvedToken = decryptSecret(input.accessToken);
  if (!input.mediaId || !resolvedToken) {
    const err: any = new Error('Missing Meta mediaId or access token.');
    err.status = 400;
    throw err;
  }

  const metaRes = await axios.get(`${getWeddingMetaGraphBaseUrl()}/${encodeURIComponent(input.mediaId)}`, {
    headers: { Authorization: `Bearer ${resolvedToken}` },
    timeout: 10000,
  });

  const mimeType = String(metaRes.data?.mime_type || '').trim().toLowerCase();
  if (mimeType.startsWith('audio/')) {
    const err: any = new Error('Wedding OS strictly prohibits downloading WhatsApp audio/voice notes.');
    err.status = 403;
    err.code = 'AUDIO_DOWNLOAD_FORBIDDEN';
    throw err;
  }
  if (!ALLOWED_OCR_META_MIMES.has(mimeType)) {
    const err: any = new Error(`Unsupported media type for document scan: ${mimeType || 'unknown'}`);
    err.status = 415;
    throw err;
  }
  const declaredSize = Number(metaRes.data?.file_size || 0);
  if (declaredSize > maxBytes) {
    const err: any = new Error('Media exceeds the 10 MB document scan limit.');
    err.status = 413;
    throw err;
  }

  const mediaUrl = String(metaRes.data?.url || '').trim();
  if (!mediaUrl.startsWith('https://')) {
    const err: any = new Error('Invalid Meta media URL.');
    err.status = 502;
    throw err;
  }

  const binRes = await axios.get(mediaUrl, {
    headers: { Authorization: `Bearer ${resolvedToken}` },
    responseType: 'arraybuffer',
    maxContentLength: maxBytes,
    maxBodyLength: maxBytes,
    timeout: 20000,
  });

  const buf = Buffer.from(binRes.data);
  if (buf.length > maxBytes) {
    buf.fill(0);
    const err: any = new Error('Downloaded media exceeds the 10 MB limit.');
    err.status = 413;
    throw err;
  }
  return {
    buffer: buf,
    mimeType: mimeType === 'image/jpg' ? 'image/jpeg' : mimeType,
  };
}

const DEFAULT_CHAT_MEDIA_MAX_BYTES = 25 * 1024 * 1024;

/**
 * Fetches inbound WhatsApp Cloud API media (voice note, image, video, or document) for planner
 * inline playback / download within WhatsApp's ~14-day media retention window.
 * Kept strictly separate from `downloadNonAudioMetaMediaBuffer` so AI OCR continues to forbid audio.
 */
export async function fetchWeddingChatMediaFromMeta(input: {
  mediaId: string;
  accessToken: string;
  maxBytes?: number;
}): Promise<{ buffer: Buffer; mimeType: string; fileSize: number }> {
  const maxBytes = Math.min(input.maxBytes || DEFAULT_CHAT_MEDIA_MAX_BYTES, DEFAULT_CHAT_MEDIA_MAX_BYTES);
  const resolvedToken = decryptSecret(input.accessToken);
  if (!input.mediaId || !resolvedToken) {
    const err: any = new Error('Live WhatsApp access token or media ID is unavailable.');
    err.status = 400;
    throw err;
  }

  let metaRes: any;
  try {
    metaRes = await axios.get(`${getWeddingMetaGraphBaseUrl()}/${encodeURIComponent(input.mediaId)}`, {
      headers: { Authorization: `Bearer ${resolvedToken}` },
      timeout: 12000,
    });
  } catch (err: any) {
    const st = err?.response?.status;
    if (st === 404 || st === 410) {
      const expiredErr: any = new Error(
        'This media is no longer available on WhatsApp (WhatsApp stores media for ~14 days).'
      );
      expiredErr.status = 410;
      expiredErr.code = 'WHATSAPP_MEDIA_EXPIRED';
      throw expiredErr;
    }
    throw err;
  }

  const mimeType = String(metaRes.data?.mime_type || 'application/octet-stream').trim().toLowerCase();
  const declaredSize = Number(metaRes.data?.file_size || 0);
  if (declaredSize > maxBytes) {
    const err: any = new Error('Media file exceeds the 25 MB download limit.');
    err.status = 413;
    throw err;
  }

  const mediaUrl = String(metaRes.data?.url || '').trim();
  if (!mediaUrl.startsWith('https://')) {
    const err: any = new Error('Invalid Meta media download URL.');
    err.status = 502;
    throw err;
  }

  let binRes: any;
  try {
    binRes = await axios.get(mediaUrl, {
      headers: { Authorization: `Bearer ${resolvedToken}` },
      responseType: 'arraybuffer',
      maxContentLength: maxBytes,
      maxBodyLength: maxBytes,
      timeout: 25000,
    });
  } catch (err: any) {
    const st = err?.response?.status;
    if (st === 404 || st === 410) {
      const expiredErr: any = new Error(
        'This media has expired from WhatsApp servers (stored for ~14 days).'
      );
      expiredErr.status = 410;
      expiredErr.code = 'WHATSAPP_MEDIA_EXPIRED';
      throw expiredErr;
    }
    throw err;
  }

  const buffer = Buffer.from(binRes.data);
  if (buffer.length > maxBytes) {
    buffer.fill(0);
    const err: any = new Error('Downloaded media exceeds 25 MB limit.');
    err.status = 413;
    throw err;
  }

  return {
    buffer,
    mimeType: mimeType === 'image/jpg' ? 'image/jpeg' : mimeType,
    fileSize: buffer.length,
  };
}
