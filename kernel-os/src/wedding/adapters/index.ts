import { IWeddingMessagingAdapter, IWeddingOtpAdapter, IWeddingStorageAdapter } from './interfaces';
import { MockMessagingAdapter } from './messaging/MockMessagingAdapter';
import { MetaWhatsAppWeddingAdapter } from './messaging/MetaWhatsAppWeddingAdapter';
import { MetaWhatsAppOtpAdapter } from './otp/MetaWhatsAppOtpAdapter';
import { PrivateR2WeddingAdapter } from './storage/PrivateR2WeddingAdapter';

export const mockMessagingAdapter = new MockMessagingAdapter();
export const metaMessagingAdapter = new MetaWhatsAppWeddingAdapter();

let activeOtpAdapter: IWeddingOtpAdapter = new MetaWhatsAppOtpAdapter();
let activeStorageAdapter: IWeddingStorageAdapter = new PrivateR2WeddingAdapter();

/**
 * Selects messaging adapter with hard Demo & Dev-Safety Guardrails:
 * - `isDemo === true` ALWAYS routes to MockMessagingAdapter (never sends external WhatsApp).
 * - In non-production (`NODE_ENV !== 'production'`), missing WABA token safely falls back
 *   to MockMessagingAdapter so live dev tests work without Meta billing or credential errors.
 * - In production (`NODE_ENV === 'production'`), real weddings strictly use MetaWhatsAppWeddingAdapter.
 */
export function resolveMessagingAdapter(
  isDemo: boolean,
  hasWabaCredentials = true
): IWeddingMessagingAdapter {
  if (
    isDemo ||
    process.env.WEDDING_FORCE_MOCK_MESSAGING === 'true' ||
    (!hasWabaCredentials && process.env.NODE_ENV !== 'production')
  ) {
    return mockMessagingAdapter;
  }
  return metaMessagingAdapter;
}

export function getOtpAdapter(): IWeddingOtpAdapter {
  return activeOtpAdapter;
}

export function setOtpAdapter(adapter: IWeddingOtpAdapter): void {
  activeOtpAdapter = adapter;
}

export function getStorageAdapter(): IWeddingStorageAdapter {
  return activeStorageAdapter;
}

export function setStorageAdapter(adapter: IWeddingStorageAdapter): void {
  activeStorageAdapter = adapter;
}
