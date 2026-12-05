import { sendTypingIndicator, uploadMediaToMeta } from './smartInterceptor';

/**
 * Validates an outbound WhatsApp location payload (`latitude`, `longitude`, optional `name` & `address`).
 */
export function validateLocationPayload(raw: any): {
  latitude: number;
  longitude: number;
  name?: string;
  address?: string;
} {
  if (!raw || typeof raw !== 'object') {
    throw Object.assign(new Error('location must be an object with latitude and longitude.'), {
      status: 400,
    });
  }
  const latitude = Number(raw.latitude);
  const longitude = Number(raw.longitude);
  if (
    !Number.isFinite(latitude) ||
    !Number.isFinite(longitude) ||
    latitude < -90 ||
    latitude > 90 ||
    longitude < -180 ||
    longitude > 180
  ) {
    throw Object.assign(
      new Error('location requires valid numeric latitude (-90..90) and longitude (-180..180).'),
      { status: 400 }
    );
  }
  const name = raw.name !== undefined ? String(raw.name).trim().slice(0, 120) : undefined;
  const address = raw.address !== undefined ? String(raw.address).trim().slice(0, 256) : undefined;
  return {
    latitude,
    longitude,
    ...(name ? { name } : {}),
    ...(address ? { address } : {}),
  };
}

/**
 * Uploads binary media to Meta WhatsApp Cloud API via `smartInterceptor.uploadMediaToMeta`.
 */
export async function uploadWhatsAppMedia(params: {
  tenantId: string;
  channelId?: string;
  buffer: Buffer;
  mimeType: string;
  fileName?: string;
}): Promise<{ mediaId: string; phoneNumberId: string }> {
  return uploadMediaToMeta({
    tenantId: params.tenantId,
    buffer: params.buffer,
    mimeType: params.mimeType,
    filename: params.fileName,
    channelPhoneNumberId: params.channelId,
  });
}

/**
 * Dispatches a WhatsApp Cloud API Read Receipt + Typing Indicator via `smartInterceptor.sendTypingIndicator`.
 */
export async function dispatchWhatsAppTypingIndicator(params: {
  tenantId: string;
  customerId?: string;
  phone?: string;
  messageId?: string;
  whatsappMessageId?: string;
  channelId?: string;
}) {
  return sendTypingIndicator({
    tenantId: params.tenantId,
    customerId: params.customerId,
    toPhone: params.phone,
    messageId: params.whatsappMessageId || params.messageId,
    channelPhoneNumberId: params.channelId,
  });
}
