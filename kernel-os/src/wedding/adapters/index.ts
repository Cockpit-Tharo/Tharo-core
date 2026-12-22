import { IWeddingMessagingAdapter, IWeddingOtpAdapter, IWeddingStorageAdapter } from './interfaces';
import { MockMessagingAdapter } from './messaging/MockMessagingAdapter';
import { MetaWhatsAppWeddingAdapter } from './messaging/MetaWhatsAppWeddingAdapter';
import { MetaWhatsAppOtpAdapter } from './otp/MetaWhatsAppOtpAdapter';
import { PrivateR2WeddingAdapter } from './storage/PrivateR2WeddingAdapter';
import {
  GeminiWeddingOcrAdapter,
  IWeddingOcrAdapter,
  MockWeddingOcrAdapter,
} from './WeddingOcrAdapter';

export const mockMessagingAdapter = new MockMessagingAdapter();
export const metaMessagingAdapter = new MetaWhatsAppWeddingAdapter();
export const mockOcrAdapter = new MockWeddingOcrAdapter();
export const geminiOcrAdapter = new GeminiWeddingOcrAdapter();

let activeOtpAdapter: IWeddingOtpAdapter = new MetaWhatsAppOtpAdapter();
let activeStorageAdapter: IWeddingStorageAdapter = new PrivateR2WeddingAdapter();
let customOcrAdapter: IWeddingOcrAdapter | null = null;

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

export function getOcrAdapter(): IWeddingOcrAdapter {
  if (customOcrAdapter) return customOcrAdapter;
  if (process.env.WEDDING_FORCE_MOCK_OCR === 'true') return mockOcrAdapter;
  if ((process.env.GEMINI_API_KEY || '').trim()) return geminiOcrAdapter;
  return mockOcrAdapter;
}

export function setOcrAdapter(adapter: IWeddingOcrAdapter | null): void {
  customOcrAdapter = adapter;
}
