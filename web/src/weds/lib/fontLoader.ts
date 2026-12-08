/**
 * Zero-Google-Fonts, On-Demand Self-Hosted Script Font Loader.
 * - Latin scripts (English, Marwari-Hinglish, Jain-Roman, Gujarati-Roman, etc.)
 *   download 0 KB of regional Indic fonts and render immediately using crisp local editorial serif/sans stacks.
 * - Non-Latin Indic scripts lazily attach a self-hosted subsetted stylesheet from `/weds-fonts/<script>.css`
 *   ONLY when the user explicitly selects that script, falling back gracefully to native OS Indic fonts
 *   (Nirmala UI / Kohinoor Devanagari / Noto Sans) offline.
 */

export type SupportedUiScript = 'en' | 'hi' | 'gu' | 'mr' | 'bn' | 'ta' | 'te' | 'kn' | 'ml';

const INDIC_SCRIPT_FONT_STACKS: Record<SupportedUiScript, string> = {
  en: 'var(--wed-font-sans-latin)',
  hi: '"WedIndicDevanagari", "Kohinoor Devanagari", "Nirmala UI", "Noto Sans Devanagari", system-ui, sans-serif',
  mr: '"WedIndicDevanagari", "Kohinoor Devanagari", "Nirmala UI", "Noto Sans Devanagari", system-ui, sans-serif',
  gu: '"WedIndicGujarati", "Kohinoor Gujarati", "Shruti", "Nirmala UI", "Noto Sans Gujarati", system-ui, sans-serif',
  bn: '"WedIndicBengali", "Kohinoor Bangla", "Vrinda", "Nirmala UI", "Noto Sans Bengali", system-ui, sans-serif',
  ta: '"WedIndicTamil", "Tamil Sangam MN", "Latha", "Nirmala UI", "Noto Sans Tamil", system-ui, sans-serif',
  te: '"WedIndicTelugu", "Kohinoor Telugu", "Gautami", "Nirmala UI", "Noto Sans Telugu", system-ui, sans-serif',
  kn: '"WedIndicKannada", "Kannada Sangam MN", "Tunga", "Nirmala UI", "Noto Sans Kannada", system-ui, sans-serif',
  ml: '"WedIndicMalayalam", "Malayalam Sangam MN", "Kartika", "Nirmala UI", "Noto Sans Malayalam", system-ui, sans-serif',
};

const loadedIndicScripts = new Set<string>();

export function extractScriptFromLocale(locale?: string | null): SupportedUiScript {
  if (!locale) return 'en';
  const clean = locale.toLowerCase().trim();
  if (clean.endsWith('_en') || clean.endsWith('_roman')) return 'en';
  if (clean in INDIC_SCRIPT_FONT_STACKS) return clean as SupportedUiScript;
  const prefix = clean.split('_')[0];
  if (prefix in INDIC_SCRIPT_FONT_STACKS) return prefix as SupportedUiScript;
  return 'en';
}

export function getFontFamilyForScript(script: SupportedUiScript): string {
  return INDIC_SCRIPT_FONT_STACKS[script] || INDIC_SCRIPT_FONT_STACKS.en;
}

/**
 * Lazily requests a self-hosted subsetted font CSS bundle ONLY when a non-Latin script is chosen.
 * Never contacts external Google Fonts endpoints (`fonts.googleapis.com`).
 */
export function ensureSelfHostedIndicFontLoaded(script: SupportedUiScript): void {
  if (typeof document === 'undefined') return;
  if (script === 'en') return; // 0 KB download for Latin / Marwari-Hinglish!

  const fontBundleKey = script === 'mr' ? 'hi' : script;
  if (loadedIndicScripts.has(fontBundleKey)) return;
  loadedIndicScripts.add(fontBundleKey);

  // Apply script font stack immediately via CSS variable; optionally load local subsetted woff2 stylesheet if bundled
  document.documentElement.style.setProperty('--wed-font-active', getFontFamilyForScript(script));

  const existingLink = document.querySelector(`link[data-wed-font="${fontBundleKey}"]`);
  if (!existingLink) {
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = `/weds-fonts/${fontBundleKey}.css`;
    link.dataset.wedFont = fontBundleKey;
    link.onerror = () => {
      // Gracefully rely on native OS Indic fonts (Kohinoor / Nirmala UI / Sangam MN) if local woff2 not provisioned yet
      link.remove();
    };
    document.head.appendChild(link);
  }
}
