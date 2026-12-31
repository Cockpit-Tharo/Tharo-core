import crypto from 'node:crypto';
import {
  IWeddingMessagingAdapter,
  MessagingSendFreeFormInput,
  MessagingSendReactionInput,
  MessagingSendResult,
  MessagingSendTemplateInput,
  ParsedWebhookInboundEvent,
} from '../interfaces';
import { normalizeToE164 } from '../../utils/phoneUtils';

export interface SimulatedSendRecord {
  kind: 'template' | 'free_form' | 'reaction';
  toPhoneE164: string;
  templateName?: string;
  body: string;
  wamid: string;
  createdAt: Date;
}

/**
 * MockMessagingAdapter: Used strictly for `isDemo: true` weddings and test/local dev runs.
 * Guarantees zero external Meta API calls and zero paid WhatsApp charges.
 */
const MAX_SIMULATED_SENT_LOG = 500;

export class MockMessagingAdapter implements IWeddingMessagingAdapter {
  readonly adapterName = 'mock_wedding_messaging';
  public readonly sentLog: SimulatedSendRecord[] = [];

  private appendSentRecord(record: SimulatedSendRecord): void {
    this.sentLog.push(record);
    if (this.sentLog.length > MAX_SIMULATED_SENT_LOG) {
      this.sentLog.splice(0, this.sentLog.length - MAX_SIMULATED_SENT_LOG);
    }
  }

  async sendTemplate(input: MessagingSendTemplateInput): Promise<MessagingSendResult> {
    const wamid = `wamid.sim.${crypto.randomUUID()}`;
    this.appendSentRecord({
      kind: 'template',
      toPhoneE164: input.toPhoneE164,
      templateName: input.templateName,
      body: input.bodyParams.join(' | '),
      wamid,
      createdAt: new Date(),
    });
    return { success: true, wamid, simulated: true };
  }

  async sendFreeForm(input: MessagingSendFreeFormInput): Promise<MessagingSendResult> {
    const wamid = `wamid.sim.${crypto.randomUUID()}`;
    this.appendSentRecord({
      kind: 'free_form',
      toPhoneE164: input.toPhoneE164,
      body: input.text,
      wamid,
      createdAt: new Date(),
    });
    return { success: true, wamid, simulated: true };
  }

  async sendReaction(input: MessagingSendReactionInput): Promise<MessagingSendResult> {
    const wamid = `wamid.sim.react.${crypto.randomUUID()}`;
    this.appendSentRecord({
      kind: 'reaction',
      toPhoneE164: input.toPhoneE164,
      body: `${input.emoji} -> ${input.targetWamid}`,
      wamid,
      createdAt: new Date(),
    });
    return { success: true, wamid, simulated: true };
  }

  parseWebhook(payload: any): ParsedWebhookInboundEvent[] {
    return parseMetaWebhookEventsZeroAudioDownload(payload);
  }
}

/**
 * Shared deterministic Meta webhook parser enforcing ZERO audio binary download.
 * Only extracts message type ('audio' | 'text'), voice flag, sender phone, context wamid, and timestamp.
 */
export function parseMetaWebhookEventsZeroAudioDownload(payload: any): ParsedWebhookInboundEvent[] {
  const results: ParsedWebhookInboundEvent[] = [];
  if (!payload || payload.object !== 'whatsapp_business_account' || !Array.isArray(payload.entry)) {
    return results;
  }

  for (const entry of payload.entry) {
    for (const change of entry.changes || []) {
      const isEchoField = change.field === 'smb_message_echoes';
      if ((change.field !== 'messages' && !isEchoField) || !change.value) continue;
      const val = change.value;
      const phoneNumberId = String(val.metadata?.phone_number_id || '');
      if (!phoneNumberId) continue;

      if (Array.isArray(val.statuses)) {
        for (const st of val.statuses) {
          if (!st.id || !st.status) continue;
          const mappedStatus =
            st.status === 'sent' || st.status === 'delivered' || st.status === 'read' || st.status === 'failed'
              ? st.status
              : undefined;
          if (!mappedStatus) continue;
          results.push({
            kind: 'status',
            phoneNumberId,
            wamid: String(st.id),
            status: mappedStatus,
            errorReason: st.errors?.[0]?.message || st.errors?.[0]?.title,
            timestamp: st.timestamp ? new Date(Number(st.timestamp) * 1000) : new Date(),
          });
        }
      }

      const rawMessages = [
        ...(Array.isArray(val.messages) ? val.messages : []),
        ...(Array.isArray(val.message_echoes) ? val.message_echoes : []),
      ];
      if (rawMessages.length > 0) {
        for (const msg of rawMessages) {
          if (!msg.id) continue;
          const isEcho = Boolean(isEchoField || (msg as any).is_echo);
          const rawRecipient = String((msg as any).to || (msg as any).recipient_id || '');
          const toPhoneE164 = rawRecipient
            ? normalizeToE164(rawRecipient, 'IN') || `+${rawRecipient.replace(/[^0-9]/g, '')}`
            : undefined;
          const fromE164 = normalizeToE164(String(msg.from || ''), 'IN') || `+${String(msg.from || '').replace(/[^0-9]/g, '')}`;
          const profileName = val.contacts?.[0]?.profile?.name || msg.profile?.name;
          let messageType: 'text' | 'audio' | 'image' | 'video' | 'document' | 'reaction' | 'other' = 'other';
          let textBody: string | undefined;
          let isVoiceNote = false;
          let audioMimeType: string | undefined;
          let mediaMeta: ParsedWebhookInboundEvent['mediaMeta'];

          if (msg.type === 'text') {
            messageType = 'text';
            textBody = String(msg.text?.body || '');
          } else if (msg.type === 'button') {
            messageType = 'text';
            textBody = String(msg.button?.text || msg.button?.payload || '');
          } else if (msg.type === 'interactive') {
            messageType = 'text';
            textBody = String(
              msg.interactive?.button_reply?.title ||
                msg.interactive?.list_reply?.title ||
                ''
            );
          } else if (msg.type === 'audio') {
            messageType = 'audio';
            isVoiceNote = Boolean(msg.audio?.voice !== false);
            audioMimeType = msg.audio?.mime_type ? String(msg.audio.mime_type) : undefined;
            if (msg.audio?.id) {
              mediaMeta = {
                mediaId: String(msg.audio.id),
                mimeType: String(msg.audio?.mime_type || 'audio/ogg').trim().toLowerCase(),
                fileName: 'voice-note.ogg',
                sha256: msg.audio?.sha256 ? String(msg.audio.sha256) : undefined,
              };
            }
          } else if (msg.type === 'video') {
            messageType = 'video';
            const vidMime = String(msg.video?.mime_type || 'video/mp4').trim().toLowerCase();
            textBody = msg.video?.caption ? String(msg.video.caption) : '[Video Attachment]';
            if (msg.video?.id) {
              mediaMeta = {
                mediaId: String(msg.video.id),
                mimeType: vidMime,
                fileName: msg.video?.filename ? String(msg.video.filename) : 'video.mp4',
                caption: msg.video?.caption ? String(msg.video.caption) : undefined,
                sha256: msg.video?.sha256 ? String(msg.video.sha256) : undefined,
              };
            }
          } else if (msg.type === 'image') {
            messageType = 'image';
            const imgMime = String(msg.image?.mime_type || 'image/jpeg').trim().toLowerCase();
            textBody = msg.image?.caption ? String(msg.image.caption) : '[Image Attachment]';
            if (msg.image?.id || msg.image?._testBufferBase64) {
              mediaMeta = {
                mediaId: String(msg.image?.id || `inline-img-${msg.id}`),
                mimeType: imgMime,
                fileName: msg.image?.filename ? String(msg.image.filename) : undefined,
                caption: msg.image?.caption ? String(msg.image.caption) : undefined,
                sha256: msg.image?.sha256 ? String(msg.image.sha256) : undefined,
                inlineBufferBase64:
                  process.env.NODE_ENV !== 'production' && typeof msg.image?._testBufferBase64 === 'string'
                    ? msg.image._testBufferBase64
                    : undefined,
              };
            }
          } else if (msg.type === 'document') {
            messageType = 'document';
            const docMime = String(msg.document?.mime_type || 'application/pdf').trim().toLowerCase();
            textBody = msg.document?.caption
              ? String(msg.document.caption)
              : msg.document?.filename
              ? `[Document: ${String(msg.document.filename)}]`
              : '[Document Attachment]';
            if (msg.document?.id || msg.document?._testBufferBase64) {
              mediaMeta = {
                mediaId: String(msg.document?.id || `inline-doc-${msg.id}`),
                mimeType: docMime,
                fileName: msg.document?.filename ? String(msg.document.filename) : 'document.pdf',
                caption: msg.document?.caption ? String(msg.document.caption) : undefined,
                sha256: msg.document?.sha256 ? String(msg.document.sha256) : undefined,
                inlineBufferBase64:
                  process.env.NODE_ENV !== 'production' && typeof msg.document?._testBufferBase64 === 'string'
                    ? msg.document._testBufferBase64
                    : undefined,
              };
            }
          } else if (msg.type === 'reaction') {
            messageType = 'reaction';
            textBody = String(msg.reaction?.emoji || '');
          }

          if (isEcho) {
            if (!toPhoneE164) continue;
            results.push({
              kind: 'echo',
              phoneNumberId,
              wamid: String(msg.id),
              fromPhoneE164: fromE164,
              toPhoneE164,
              messageType,
              textBody: textBody || (messageType === 'audio' ? '[WhatsApp Business App Voice Note]' : '[WhatsApp Business App Message]'),
              timestamp: msg.timestamp ? new Date(Number(msg.timestamp) * 1000) : new Date(),
            });
            continue;
          }

          results.push({
            kind: 'message',
            phoneNumberId,
            wamid: String(msg.id),
            fromPhoneE164: fromE164,
            profileName: profileName ? String(profileName) : undefined,
            contextWamid: msg.context?.id ? String(msg.context.id) : undefined,
            messageType,
            textBody,
            isVoiceNote,
            audioMimeType,
            ...(mediaMeta ? { mediaMeta } : {}),
            timestamp: msg.timestamp ? new Date(Number(msg.timestamp) * 1000) : new Date(),
          });
        }
      }
    }
  }

  return results;
}
