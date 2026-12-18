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

const GRAPH_URL = 'https://graph.facebook.com/v22.0';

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

  let retryable = true;
  if (metaErrorCode !== undefined && PERMANENT_META_ERROR_CODES.has(metaErrorCode)) {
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
        `${GRAPH_URL}/${input.phoneNumberId}/messages`,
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
        `${GRAPH_URL}/${input.phoneNumberId}/messages`,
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
        `${GRAPH_URL}/${input.phoneNumberId}/messages`,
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
