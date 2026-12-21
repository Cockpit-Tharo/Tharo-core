import { parsePhoneNumberFromString, CountryCode } from 'libphonenumber-js';

const COUNTRY_TO_ISO2: Record<string, CountryCode> = {
  india: 'IN',
  in: 'IN',
  uae: 'AE',
  'united arab emirates': 'AE',
  dubai: 'AE',
  ae: 'AE',
  usa: 'US',
  'united states': 'US',
  'united states of america': 'US',
  us: 'US',
  uk: 'GB',
  'united kingdom': 'GB',
  gb: 'GB',
  canada: 'CA',
  ca: 'CA',
  australia: 'AU',
  au: 'AU',
  singapore: 'SG',
  sg: 'SG',
  thailand: 'TH',
  th: 'TH',
  indonesia: 'ID',
  bali: 'ID',
  id: 'ID',
  italy: 'IT',
  it: 'IT',
  oman: 'OM',
  om: 'OM',
  turkey: 'TR',
  tr: 'TR',
  mauritius: 'MU',
  mu: 'MU',
};

/**
 * Resolves a wedding's venueCountry string into an ISO-3166 alpha-2 CountryCode (defaults to 'IN').
 */
export function resolveCountryIso2(venueCountry?: string | null): CountryCode {
  const key = String(venueCountry || '').trim().toLowerCase();
  return COUNTRY_TO_ISO2[key] || 'IN';
}

/**
 * Normalizes any Indian or international phone number into strict E.164 format (e.g. `+919820112233`).
 * Returns `null` if invalid or unparseable.
 */
export function normalizeToE164(
  raw: string | undefined | null,
  defaultCountry: CountryCode = 'IN'
): string | null {
  if (!raw || typeof raw !== 'string') return null;
  const cleaned = raw.trim().replace(/^00/, '+');
  if (!cleaned) return null;

  const parsed = parsePhoneNumberFromString(cleaned, defaultCountry);
  if (parsed && parsed.isValid()) {
    return parsed.number;
  }

  // Fallback for 10-digit Indian mobile numbers starting 6-9 with spacing/dashes
  const digits = cleaned.replace(/[^0-9]/g, '');
  if (digits.length === 10 && /^[6-9]/.test(digits)) {
    const retry = parsePhoneNumberFromString(`+91${digits}`, 'IN');
    if (retry && retry.isValid()) return retry.number;
  }
  if (digits.length === 11 && digits.startsWith('0') && /^0[6-9]/.test(digits)) {
    const retry = parsePhoneNumberFromString(`+91${digits.slice(1)}`, 'IN');
    if (retry && retry.isValid()) return retry.number;
  }
  if (digits.length === 12 && digits.startsWith('91')) {
    const retry = parsePhoneNumberFromString(`+${digits}`, 'IN');
    if (retry && retry.isValid()) return retry.number;
  }

  return null;
}

/**
 * Extracts normalized last-10-digits suffix for forgiving matching when needed.
 */
export function getPhoneLast10Digits(phoneE164: string | undefined | null): string {
  if (!phoneE164) return '';
  return phoneE164.replace(/[^0-9]/g, '').slice(-10);
}
