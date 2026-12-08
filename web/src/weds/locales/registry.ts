import type { SupportedUiScript } from '../lib/fontLoader';

export type WeddingUiDictionary = typeof import('./en.json');

export interface LocalePillMeta {
  code: string;
  label: string;
  script: SupportedUiScript;
}

export const LOCALE_PILL_CATALOG: Record<string, LocalePillMeta> = {
  en: { code: 'en', label: 'English', script: 'en' },
  marwari_en: { code: 'marwari_en', label: 'Marwari', script: 'en' },
  jain_en: { code: 'jain_en', label: 'Jain', script: 'en' },
  gujarati_en: { code: 'gujarati_en', label: 'Gujarati (Eng)', script: 'en' },
  punjabi_en: { code: 'punjabi_en', label: 'Punjabi (Eng)', script: 'en' },
  hi: { code: 'hi', label: 'हिन्दी', script: 'hi' },
  gu: { code: 'gu', label: 'ગુજરાતી', script: 'gu' },
  mr: { code: 'mr', label: 'मराठी', script: 'mr' },
  bn: { code: 'bn', label: 'বাংলা', script: 'bn' },
  ta: { code: 'ta', label: 'தமிழ்', script: 'ta' },
  te: { code: 'te', label: 'తెలుగు', script: 'te' },
  kn: { code: 'kn', label: 'ಕನ್ನಡ', script: 'kn' },
  ml: { code: 'ml', label: 'മലയാളം', script: 'ml' },
};

/**
 * Dynamic import() loader so only ONE ~3 KB JSON dictionary is fetched per active script.
 * Extensible: drop `gu.json`, `mr.json`, `bn.json`, `ta.json`, `te.json`, `kn.json`, `ml.json`
 * into `web/src/weds/locales/` and add a dynamic branch with zero bundle bloat.
 */
export async function loadUiDictionary(script: SupportedUiScript): Promise<WeddingUiDictionary> {
  switch (script) {
    case 'hi':
    case 'mr': {
      const mod = await import('./hi.json');
      return mod.default;
    }
    case 'en':
    default: {
      const mod = await import('./en.json');
      return mod.default;
    }
  }
}

export function getEnabledLocalePills(enabledLocales?: string[]): LocalePillMeta[] {
  const list = enabledLocales && enabledLocales.length > 0 ? enabledLocales : ['en', 'hi'];
  return list.slice(0, 4).map((code) => {
    const known = LOCALE_PILL_CATALOG[code.toLowerCase()];
    if (known) return known;
    return {
      code,
      label: code.replace(/_/g, ' ').replace(/\b\w/g, (m) => m.toUpperCase()),
      script: 'en',
    };
  });
}
