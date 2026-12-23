import type { WeddingThemePlugin } from './contract';

export type WeddingThemeLoaderFn = () => Promise<WeddingThemePlugin>;

/**
 * Single Dynamic `import()` Theme Plugin Registry (`THEME_REGISTRY`):
 * - Ships 0 KB of unused themes to any Guest phone.
 * - Creative team registers new custom themes by adding one line here after duplicating `_starter_template/`.
 * - Any DB-registered theme key not yet mapped in code gracefully falls back to `royal_rajasthani`
 *   while still honoring its MongoDB `baseThemeTokens`, `sacredCrest`, and designer overrides!
 */
export const THEME_REGISTRY: Record<string, WeddingThemeLoaderFn> = {
  royal_haveli: () => import('./plugins/royal_haveli').then((m) => m.default),
  royal_rajasthani: () => import('./plugins/royal_rajasthani').then((m) => m.default),
  south_indian_gold: () => import('./plugins/south_indian_gold').then((m) => m.default),
  heritage_courtyard: () => import('./plugins/heritage_courtyard').then((m) => m.default),
  jain_sangam: () => import('./plugins/jain_sangam').then((m) => m.default),
  anand_karaj: () => import('./plugins/anand_karaj').then((m) => m.default),
  classic_nikah: () => import('./plugins/classic_nikah').then((m) => m.default),
  christian_grace: () => import('./plugins/christian_grace').then((m) => m.default),
  minimal_ivory: () => import('./plugins/minimal_ivory').then((m) => m.default),
  modern_dark: () => import('./plugins/modern_dark').then((m) => m.default),
  royal_aangan_story: () => import('./plugins/royal_aangan_story').then((m) => m.default),
};

const LEGACY_ALIASES: Record<string, string> = {
  classic_nikah_anand: 'classic_nikah',
  pastel_floral: 'christian_grace',
  'royal-haveli': 'royal_haveli',
};

export function resolveRegistryKey(key?: string | null): string {
  const clean = String(key || 'royal_haveli').toLowerCase().trim();
  const aliased = LEGACY_ALIASES[clean] || clean;
  return THEME_REGISTRY[aliased] ? aliased : 'royal_haveli';
}

export async function loadWeddingThemePlugin(key?: string | null): Promise<WeddingThemePlugin> {
  const resolvedKey = resolveRegistryKey(key);
  const loader = THEME_REGISTRY[resolvedKey] || THEME_REGISTRY.royal_haveli;
  return loader();
}
