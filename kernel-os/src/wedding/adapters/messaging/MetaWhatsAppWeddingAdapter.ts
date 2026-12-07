import axios from 'axios';
import {
  IWeddingMessagingAdapter,
  MessagingSendFreeFormInput,
  MessagingSendResult,
  MessagingSendTemplateInput,
  ParsedWebhookInboundEvent,
} from '../interfaces';
import { parseMetaWebhookEventsZeroAudioDownload } from './MockMessagingAdapter';
import { decryptSecret } from '../../../core/security/secretCrypto';

const GRAPH_URL = 'https://graph.facebook.com/v22.0';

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
      const msg = err?.response?.data?.error?.message || err.message || 'Meta template send failed';
      return { success: false, simulated: false, error: msg };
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
      const msg = err?.response?.data?.error?.message || err.message || 'Meta free-form send failed';
      return { success: false, simulated: false, error: msg };
    }
  }

  parseWebhook(payload: any): ParsedWebhookInboundEvent[] {
    return parseMetaWebhookEventsZeroAudioDownload(payload);
  }
}
