import { Readable } from 'node:stream';

export interface MessagingSendTemplateInput {
  phoneNumberId: string;
  accessToken: string;
  toPhoneE164: string;
  templateName: string;
  languageCode: string;
  bodyParams: string[];
  buttonUrlSuffix?: string;
}

export interface MessagingSendFreeFormInput {
  phoneNumberId: string;
  accessToken: string;
  toPhoneE164: string;
  text: string;
  replyToWamid?: string;
}

export interface MessagingSendReactionInput {
  phoneNumberId: string;
  accessToken: string;
  toPhoneE164: string;
  targetWamid: string;
  emoji: string;
}

export interface MessagingSendResult {
  success: boolean;
  wamid?: string;
  simulated: boolean;
  error?: string;
  httpStatus?: number;
  metaErrorCode?: number;
  retryable?: boolean;
  retryAfterMs?: number;
}

export interface ParsedWebhookInboundEvent {
  kind: 'message' | 'status' | 'echo';
  phoneNumberId: string;
  wamid: string;
  fromPhoneE164?: string;
  toPhoneE164?: string;
  profileName?: string;
  contextWamid?: string;
  messageType?: 'text' | 'audio' | 'image' | 'video' | 'document' | 'reaction' | 'other';
  textBody?: string;
  isVoiceNote?: boolean;
  audioMimeType?: string;
  mediaMeta?: {
    mediaId: string;
    mimeType: string;
    fileName?: string;
    caption?: string;
    sha256?: string;
    inlineBufferBase64?: string;
  };
  status?: 'sent' | 'delivered' | 'read' | 'failed';
  errorReason?: string;
  timestamp: Date;
}

/**
 * Swappable WhatsApp Messaging Adapter interface.
 * CRITICAL POLICY: Notice there is intentionally NO downloadAudio/transcribeAudio method;
 * Wedding OS never downloads WhatsApp voice note audio binaries.
 */
export interface IWeddingMessagingAdapter {
  readonly adapterName: string;
  sendTemplate(input: MessagingSendTemplateInput): Promise<MessagingSendResult>;
  sendFreeForm(input: MessagingSendFreeFormInput): Promise<MessagingSendResult>;
  sendReaction?(input: MessagingSendReactionInput): Promise<MessagingSendResult>;
  parseWebhook(payload: any): ParsedWebhookInboundEvent[];
}

export interface OtpDispatchInput {
  identifier: string;
  identifierType: 'phone' | 'email';
  code: string;
  purpose: string;
  weddingTitle?: string;
}

export interface IWeddingOtpAdapter {
  readonly adapterName: string;
  sendOtp(input: OtpDispatchInput): Promise<{ delivered: boolean; channel: string; devPreviewCode?: string }>;
}

export interface IWeddingStorageAdapter {
  readonly adapterName: string;
  createPresignedUploadUrl(
    key: string,
    mimeType: string,
    expiresInSeconds?: number,
    contentLengthBytes?: number,
    maxBytesCeiling?: number
  ): Promise<string>;
  createPresignedDownloadUrl(key: string, expiresInSeconds?: number, downloadFileName?: string): Promise<string>;
  putBuffer(key: string, buffer: Buffer, mimeType: string): Promise<void>;
  getObjectStream(key: string): Promise<Readable | null>;
  uploadStream(key: string, stream: Readable, mimeType: string): Promise<void>;
  deleteObject(key: string): Promise<void>;
  headObject(key: string): Promise<{ exists: boolean; contentType?: string; contentLength?: number }>;
}

export interface WeddingDomainEventPayload {
  eventId?: string;
  agencyId: string;
  weddingId: string;
  eventName: string;
  audience: 'planner' | 'host' | 'all' | 'household' | 'crew';
  householdId?: string;
  side?: 'bride' | 'groom' | 'both';
  data: Record<string, any>;
  timestamp: string;
}
