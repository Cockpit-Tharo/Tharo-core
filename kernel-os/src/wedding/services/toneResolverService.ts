import { IToneCopyLocaleBlock, IWedding } from '../models/Wedding';

/**
 * Pure deterministic placeholder template formatter (~1ms, ZERO AI).
 * Example: `renderPhrase("Khamma Ghani, {salutation} {householdName}!", { salutation: "Rajesh Ji &", householdName: "Verma Parivar" })`
 */
export function renderTonePhrase(template: string, vars: Record<string, string | undefined | null>): string {
  return String(template || '').replace(/\{(\w+)\}/g, (_match, key) => {
    const val = vars[key];
    return val !== undefined && val !== null ? String(val) : '';
  }).replace(/\s{2,}/g, ' ').trim();
}

/**
 * Maps locale tokens like `marwari_en`, `jain_en` cleanly to UI script files (`en.json`, `hi.json`, etc.)
 * so cultural tones never require duplicating ~80 generic UI button keys.
 */
export function extractUiScriptCode(localeOrToneKey?: string | null): string {
  if (!localeOrToneKey) return 'en';
  const normalized = localeOrToneKey.toLowerCase().trim();
  if (normalized.endsWith('_en') || normalized.endsWith('_roman')) return 'en';
  const supportedScripts = new Set(['en', 'hi', 'gu', 'mr', 'bn', 'ta', 'te', 'kn', 'ml']);
  if (supportedScripts.has(normalized)) return normalized;
  const prefix = normalized.split('_')[0];
  return supportedScripts.has(prefix) ? prefix : 'en';
}

/**
 * Priority order for resolving Guest Portal locale:
 * 1. Guest cookie / query switcher choice
 * 2. Household `preferredLocale`
 * 3. Wedding `defaultLocale`
 * 4. Hard fallback `'en'`
 */
export function resolveActiveGuestLocale(params: {
  cookieLocale?: string | null;
  householdPreferredLocale?: string | null;
  weddingDefaultLocale?: string | null;
  enabledLocales?: string[];
}): { activeLocale: string; uiScript: string } {
  const candidates = [
    params.cookieLocale,
    params.householdPreferredLocale,
    params.weddingDefaultLocale,
    'en',
  ].filter((x): x is string => Boolean(x && x.trim()));

  const enabled = params.enabledLocales && params.enabledLocales.length > 0 ? params.enabledLocales : null;
  let chosen = candidates[0] || 'en';
  if (enabled) {
    chosen = candidates.find((c) => enabled.includes(c)) || params.weddingDefaultLocale || 'en';
  }

  return {
    activeLocale: chosen,
    uiScript: extractUiScriptCode(chosen),
  };
}

/**
 * Resolves localized wedding cultural copy + substitutes household variables deterministically.
 */
export function resolveWeddingToneCopy(
  wedding: Pick<IWedding, 'toneCopy' | 'defaultLocale'>,
  activeLocale: string,
  vars: Record<string, string | undefined | null>
): IToneCopyLocaleBlock {
  const base = wedding.toneCopy?.default || {
    blessingHeader: '',
    greeting: 'Namaste, {salutation} {householdName}!',
    welcomeLine: 'We are delighted to invite your family.',
    rsvpPrompt: 'Please confirm your presence below.',
    thankYou: 'Thank you for blessing our celebration!',
    whatsappClosing: 'Warm regards',
    arrivalWelcome: 'Welcome! Here are your logistics details.',
  };

  const override = wedding.toneCopy?.locales?.[activeLocale] || {};
  const merged: IToneCopyLocaleBlock = {
    blessingHeader: override.blessingHeader ?? base.blessingHeader,
    greeting: override.greeting ?? base.greeting,
    welcomeLine: override.welcomeLine ?? base.welcomeLine,
    rsvpPrompt: override.rsvpPrompt ?? base.rsvpPrompt,
    thankYou: override.thankYou ?? base.thankYou,
    whatsappClosing: override.whatsappClosing ?? base.whatsappClosing,
    arrivalWelcome: override.arrivalWelcome ?? base.arrivalWelcome,
  };

  return {
    blessingHeader: renderTonePhrase(merged.blessingHeader, vars),
    greeting: renderTonePhrase(merged.greeting, vars),
    welcomeLine: renderTonePhrase(merged.welcomeLine, vars),
    rsvpPrompt: renderTonePhrase(merged.rsvpPrompt, vars),
    thankYou: renderTonePhrase(merged.thankYou, vars),
    whatsappClosing: renderTonePhrase(merged.whatsappClosing, vars),
    arrivalWelcome: renderTonePhrase(merged.arrivalWelcome, vars),
  };
}
