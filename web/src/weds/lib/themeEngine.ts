import type { CSSProperties } from 'react';

export interface WeddingThemeTokens {
  background: string;
  surface: string;
  primary: string;
  accent: string;
  ink: string;
  mutedInk: string;
  motifAsset: string;
  headerBanner?: string;
}

export interface WeddingPaletteOverrides {
  background?: string;
  surface?: string;
  primary?: string;
  accent?: string;
  ink?: string;
  mutedInk?: string;
}

/**
 * Pure isomorphic helper (safe in both React Server Components and Client Components)
 * that merges optional custom designer hex overrides onto resolved WeddingThemeTokens.
 */
export function mergeDesignerTokens(
  base: WeddingThemeTokens,
  overrides?: WeddingPaletteOverrides | null
): WeddingThemeTokens {
  if (!overrides) return base;
  return {
    ...base,
    background: overrides.background || base.background,
    surface: overrides.surface || base.surface,
    primary: overrides.primary || base.primary,
    accent: overrides.accent || base.accent,
    ink: overrides.ink || base.ink,
    mutedInk: overrides.mutedInk || base.mutedInk,
  };
}

export type CeremonyPhaseKey =
  | 'pre_wedding'
  | 'haldi'
  | 'mehendi'
  | 'sangeet'
  | 'pheras'
  | 'reception'
  | 'post_wedding';

export type WeddingVenueSetting =
  | 'palace_fort'
  | 'beach_resort'
  | 'hills_garden'
  | 'temple_heritage'
  | 'city_banquet';

export type WeddingThemePresetKey =
  | 'royal_rajasthani'
  | 'south_indian_gold'
  | 'heritage_courtyard'
  | 'jain_sangam'
  | 'anand_karaj'
  | 'classic_nikah'
  | 'christian_grace'
  | 'minimal_ivory'
  | 'modern_dark'
  | 'royal_aangan_story'
  | 'royal_haveli'
  | 'pastel_floral'
  | 'classic_nikah_anand';

export type CanonicalWeddingThemeKey =
  | 'royal_rajasthani'
  | 'south_indian_gold'
  | 'heritage_courtyard'
  | 'jain_sangam'
  | 'anand_karaj'
  | 'classic_nikah'
  | 'christian_grace'
  | 'minimal_ivory'
  | 'modern_dark'
  | 'royal_aangan_story'
  | 'royal_haveli';

export interface WeddingThemeCatalogEntry {
  key: CanonicalWeddingThemeKey;
  name: string;
  tradition: string;
  subtitle: string;
  defaultSacredCrest: string;
  ceremonySkins: Record<CeremonyPhaseKey, WeddingThemeTokens>;
}

export const VENUE_SETTING_OPTIONS: Array<{
  key: WeddingVenueSetting;
  label: string;
  subtitle: string;
}> = [
    { key: 'palace_fort', label: 'Palace & Fort', subtitle: 'Chhatri domes, sandstone arches & royal courtyards' },
    { key: 'beach_resort', label: 'Beach & Coastal', subtitle: 'Sunlit waves, palm breeze & sunset horizons' },
    { key: 'hills_garden', label: 'Hills & Garden', subtitle: 'Misty ridges, lawns & botanical pavilions' },
    { key: 'temple_heritage', label: 'Temple & Heritage', subtitle: 'Gopuram spires, haveli pillars & brass lamps' },
    { key: 'city_banquet', label: 'City Banquet', subtitle: 'Grand chandelier ballroom & architectural arches' },
  ];

export const DEFAULT_WEDDING_THEME_TOKENS: WeddingThemeTokens = {
  background: '#FFFDF7',
  surface: '#F9F1E4',
  primary: '#8B1E2B',
  accent: '#8D5B10',
  ink: '#2B1115',
  mutedInk: '#6B4E4F',
  motifAsset: 'rajasthani_jharokha',
};

/**
 * 9 Developer-Crafted Indian & Contemporary Religion/Tradition Themes
 * mirroring `tharo_wedding_os` ThemePreset records with all 7 ceremony-phase palettes.
 */
export const WEDDING_THEME_CATALOG: WeddingThemeCatalogEntry[] = [
  {
    key: 'royal_haveli',
    name: 'Royal Haveli Baraat',
    tradition: 'Hindu Miniature Storybook',
    subtitle: '3D haveli doors, horizontal Baraat street parade, jarokha portals & Pushpa Varsha canvas',
    defaultSacredCrest: '|| श्री गणेशाय नमः ||',
    ceremonySkins: {
      pre_wedding: { background: '#F9F7F2', surface: '#F5EFE2', primary: '#8B1E24', accent: '#C69749', ink: '#3C2F2F', mutedInk: '#6B4E4F', motifAsset: 'royal_haveli' },
      haldi: { background: '#FFF8E1', surface: '#F5EFE2', primary: '#8B1E24', accent: '#C69749', ink: '#2E1402', mutedInk: '#5E4229', motifAsset: 'haldi_jhoola' },
      mehendi: { background: '#F9F7F2', surface: '#EFE8D6', primary: '#1E5631', accent: '#C69749', ink: '#2E1402', mutedInk: '#5E4229', motifAsset: 'haldi_jhoola' },
      sangeet: { background: '#131D35', surface: '#1C2A4D', primary: '#C69749', accent: '#FFFDF7', ink: '#FFFDF7', mutedInk: '#D9CFC0', motifAsset: 'sangeet_mogra' },
      pheras: { background: '#F9F7F2', surface: '#F5EFE2', primary: '#8B1E24', accent: '#C69749', ink: '#2E1402', mutedInk: '#5C3A28', motifAsset: 'lakeside_mandap' },
      reception: { background: '#131D35', surface: '#1E2A48', primary: '#C69749', accent: '#F5EFE2', ink: '#F9F7F2', mutedInk: '#D6CCBE', motifAsset: 'lakeside_mandap' },
      post_wedding: { background: '#F9F7F2', surface: '#F5EFE2', primary: '#8B1E24', accent: '#C69749', ink: '#3C2F2F', mutedInk: '#6B4E4F', motifAsset: 'heirloom_feet' },
    },
  },
];

const LEGACY_THEME_CATALOG_ENTRIES: WeddingThemeCatalogEntry[] = [
  {
    key: 'royal_rajasthani',
    name: 'Royal Rajasthani',
    tradition: 'Hindu North / Rajasthani',
    subtitle: 'Jharokha Palace Arch, marigold brass filigree & sandstone warmth',
    defaultSacredCrest: '|| Shree Ganeshay Namah ||',
    ceremonySkins: {
      pre_wedding: DEFAULT_WEDDING_THEME_TOKENS,
      haldi: { background: '#FFF6D6', surface: '#FFECB3', primary: '#9A3412', accent: '#8F4D04', ink: '#3B1806', mutedInk: '#78350F', motifAsset: 'marigold_garland' },
      mehendi: { background: '#F2F7F2', surface: '#E4EFE4', primary: '#1E5631', accent: '#7D5C1E', ink: '#102819', mutedInk: '#3D5A45', motifAsset: 'henna_paisley' },
      sangeet: { background: '#11162B', surface: '#1B2240', primary: '#E2B857', accent: '#C084FC', ink: '#F8FAFC', mutedInk: '#CBD5E1', motifAsset: 'starlight_chandeliers' },
      pheras: { background: '#FFF8F3', surface: '#FDECE4', primary: '#881337', accent: '#855A02', ink: '#2A0813', mutedInk: '#6E3B46', motifAsset: 'mandap_lotus' },
      reception: { background: '#1C1917', surface: '#292524', primary: '#D4AF37', accent: '#F5F5F4', ink: '#FAF7F2', mutedInk: '#D6D3D1', motifAsset: 'champagne_arch' },
      post_wedding: { background: '#FAF8F5', surface: '#F2EDE4', primary: '#7C2D12', accent: '#994607', ink: '#292524', mutedInk: '#57534E', motifAsset: 'keepsake_seal' },
    },
  },
  {
    key: 'south_indian_gold',
    name: 'South Indian Kanjeevaram Gold',
    tradition: 'Hindu South Indian',
    subtitle: 'Temple silk crest, kasavu ivory, vermilion kumkum & brass lamp toran',
    defaultSacredCrest: '|| Shubha Muhurtham ||',
    ceremonySkins: {
      pre_wedding: { background: '#FFFDF5', surface: '#FBF3DB', primary: '#7C1D1D', accent: '#994607', ink: '#260A0A', mutedInk: '#5C3A21', motifAsset: 'temple_gopuram' },
      haldi: { background: '#FFFBEB', surface: '#FDE68A', primary: '#78350F', accent: '#8D4006', ink: '#2D1604', mutedInk: '#663C12', motifAsset: 'turmeric_mango_leaf' },
      mehendi: { background: '#ECFDF5', surface: '#D1FAE5', primary: '#065F46', accent: '#8E4E04', ink: '#022C22', mutedInk: '#255243', motifAsset: 'banana_leaf_border' },
      sangeet: { background: '#042F2E', surface: '#115E59', primary: '#FCD34D', accent: '#F59E0B', ink: '#F0FDFA', mutedInk: '#CCFBF1', motifAsset: 'lamp_nilavilakku' },
      pheras: { background: '#FFFBF0', surface: '#F7E7C4', primary: '#991B1B', accent: '#914207', ink: '#240909', mutedInk: '#633827', motifAsset: 'muhurtham_silk' },
      reception: { background: '#2A0E12', surface: '#43141B', primary: '#FBBF24', accent: '#FDE68A', ink: '#FFFBEB', mutedInk: '#FDE68A', motifAsset: 'kanjeevaram_zari' },
      post_wedding: { background: '#FFFDF7', surface: '#F6EEDF', primary: '#7C2D12', accent: '#855A02', ink: '#29170D', mutedInk: '#5E4636', motifAsset: 'brass_kolam' },
    },
  },
  {
    key: 'heritage_courtyard',
    name: 'Heritage Courtyard',
    tradition: 'Hindu Marathi / Bengali / Gujarati',
    subtitle: 'Paithani silk crimson, Alpana lotus & paisley courtyard borders',
    defaultSacredCrest: '|| Shubho Bibaho ||',
    ceremonySkins: {
      pre_wedding: { background: '#FFFBF5', surface: '#F9EFE2', primary: '#9F1239', accent: '#994607', ink: '#2B0D14', mutedInk: '#6E454C', motifAsset: 'alpana_lotus' },
      haldi: { background: '#FFF9DB', surface: '#FEF08A', primary: '#854D0E', accent: '#9F3708', ink: '#2E1805', mutedInk: '#6D481A', motifAsset: 'paithani_marigold' },
      mehendi: { background: '#F1F8F3', surface: '#E0F0E5', primary: '#166534', accent: '#964507', ink: '#0E2918', mutedInk: '#3D5C48', motifAsset: 'courtyard_paisley' },
      sangeet: { background: '#27101E', surface: '#3A192D', primary: '#F5C451', accent: '#FB7185', ink: '#FFF7FA', mutedInk: '#F2C6D5', motifAsset: 'garba_lanterns' },
      pheras: { background: '#FFF8F4', surface: '#FCEAE1', primary: '#991B1B', accent: '#855A02', ink: '#2A0B0B', mutedInk: '#6E3F3F', motifAsset: 'antarpat_silk' },
      reception: { background: '#1F1619', surface: '#312328', primary: '#E5B857', accent: '#FDE68A', ink: '#FFFBF5', mutedInk: '#DECBC2', motifAsset: 'zari_courtyard' },
      post_wedding: { background: '#FCF9F4', surface: '#F4EDE2', primary: '#881337', accent: '#994607', ink: '#29151A', mutedInk: '#62484F', motifAsset: 'shankha_seal' },
    },
  },
  {
    key: 'jain_sangam',
    name: 'Jain Sangam',
    tradition: 'Jain Celebration',
    subtitle: 'Ashtamangala lotus emblem, serene pearl-ivory, saffron & antique gold',
    defaultSacredCrest: '|| Jai Jinendra ||',
    ceremonySkins: {
      pre_wedding: { background: '#FFFEFA', surface: '#F8F2E4', primary: '#9A3412', accent: '#8D5B10', ink: '#2B190B', mutedInk: '#6B533F', motifAsset: 'ashtamangala_lotus' },
      haldi: { background: '#FFFBEB', surface: '#FDE68A', primary: '#92400E', accent: '#8E4D04', ink: '#2E1605', mutedInk: '#6E461C', motifAsset: 'saffron_kalash' },
      mehendi: { background: '#F4F8F4', surface: '#E4EFE4', primary: '#1E5631', accent: '#88580F', ink: '#122618', mutedInk: '#435E4B', motifAsset: 'pearl_vine' },
      sangeet: { background: '#1D1829', surface: '#2B243D', primary: '#F0C46C', accent: '#FDE68A', ink: '#FAF8FF', mutedInk: '#D5CCE6', motifAsset: 'sangam_stars' },
      pheras: { background: '#FFFDF7', surface: '#F6EBD8', primary: '#9A3412', accent: '#994607', ink: '#2A1408', mutedInk: '#6C4B38', motifAsset: 'hastamilap_lotus' },
      reception: { background: '#261D17', surface: '#382B22', primary: '#E6BC63', accent: '#FAF3E6', ink: '#FFFDF8', mutedInk: '#D8C7B6', motifAsset: 'pearl_arch' },
      post_wedding: { background: '#FDFBF7', surface: '#F4EEE2', primary: '#7C2D12', accent: '#994607', ink: '#26170E', mutedInk: '#614D40', motifAsset: 'sangam_keepsake' },
    },
  },
  {
    key: 'anand_karaj',
    name: 'Anand Karaj',
    tradition: 'Sikh / Punjabi',
    subtitle: 'Ik Onkar floral medallion crest, royal sapphire, saffron & antique gold',
    defaultSacredCrest: '|| Ik Onkar Satnam ||',
    ceremonySkins: {
      pre_wedding: { background: '#FAFBFD', surface: '#ECF1F8', primary: '#1E3A8A', accent: '#8F4D04', ink: '#0F1B3D', mutedInk: '#47577A', motifAsset: 'ik_onkar_medallion' },
      haldi: { background: '#FFFBEB', surface: '#FDE68A', primary: '#92400E', accent: '#8E4D04', ink: '#2C1504', mutedInk: '#6A441A', motifAsset: 'vatna_marigold' },
      mehendi: { background: '#F2F9F5', surface: '#DFEFE6', primary: '#0F5132', accent: '#8F4D04', ink: '#0B291B', mutedInk: '#3C5E4E', motifAsset: 'phulkari_frame' },
      sangeet: { background: '#0D1733', surface: '#172554', primary: '#F59E0B', accent: '#FDE68A', ink: '#F8FAFC', mutedInk: '#CBD5E1', motifAsset: 'royal_darbar' },
      pheras: { background: '#FCFBF7', surface: '#F3EFE2', primary: '#1E3A8A', accent: '#8F4D04', ink: '#0F172A', mutedInk: '#475569', motifAsset: 'palki_gold_dome' },
      reception: { background: '#0F172A', surface: '#1E293B', primary: '#FBBF24', accent: '#E2E8F0', ink: '#FFFFFF', mutedInk: '#CBD5E1', motifAsset: 'sapphire_crest' },
      post_wedding: { background: '#F8FAFC', surface: '#EDF2F7', primary: '#1E3A8A', accent: '#7D600B', ink: '#0F172A', mutedInk: '#475569', motifAsset: 'anand_keepsake' },
    },
  },
  {
    key: 'classic_nikah',
    name: 'Classic Nikah',
    tradition: 'Muslim Nikah & Walima',
    subtitle: 'Bismillah ornament, geometric jaali lattice, emerald & pearl ivory',
    defaultSacredCrest: 'Bismillahir Rahmanir Rahim',
    ceremonySkins: {
      pre_wedding: { background: '#F7FAF8', surface: '#EBF3EE', primary: '#064E3B', accent: '#994607', ink: '#06241B', mutedInk: '#35574C', motifAsset: 'mughal_arch' },
      haldi: { background: '#FFFDF0', surface: '#FEF3C7', primary: '#854D0E', accent: '#855A02', ink: '#2C1804', mutedInk: '#6B4915', motifAsset: 'saffron_jasmine' },
      mehendi: { background: '#ECFDF5', surface: '#D1FAE5', primary: '#047857', accent: '#8E4E04', ink: '#03291E', mutedInk: '#2F5E4E', motifAsset: 'emerald_lattice' },
      sangeet: { background: '#0F2922', surface: '#173E33', primary: '#FCD34D', accent: '#A7F3D0', ink: '#F0FDF9', mutedInk: '#CCFBF1', motifAsset: 'lantern_glow' },
      pheras: { background: '#F4F9F6', surface: '#E4F0E9', primary: '#065F46', accent: '#994607', ink: '#05231A', mutedInk: '#36584D', motifAsset: 'nikah_jaali' },
      reception: { background: '#102A22', surface: '#1A3C31', primary: '#EAB308', accent: '#F3F4F6', ink: '#FFFFFF', mutedInk: '#D1FAE5', motifAsset: 'crescent_pearl' },
      post_wedding: { background: '#F9FAF9', surface: '#EEF2EF', primary: '#065F46', accent: '#994607', ink: '#0B251C', mutedInk: '#405A50', motifAsset: 'heirloom_crest' },
    },
  },
  {
    key: 'christian_grace',
    name: 'Christian Grace',
    tradition: 'Christian Chapel & Garden',
    subtitle: 'Botanical alabaster arch, floral cross & rings emblem, sage & champagne',
    defaultSacredCrest: 'In His Grace & Love',
    ceremonySkins: {
      pre_wedding: { background: '#FCFDFB', surface: '#F1F5EF', primary: '#2F4F3E', accent: '#7B5F32', ink: '#18261E', mutedInk: '#4E6357', motifAsset: 'botanical_arch' },
      haldi: { background: '#FFFDF2', surface: '#FAF3D4', primary: '#6B5218', accent: '#7B5D1C', ink: '#261D09', mutedInk: '#5F5130', motifAsset: 'champagne_wreath' },
      mehendi: { background: '#F3F8F3', surface: '#E4F0E5', primary: '#24523A', accent: '#765D2F', ink: '#142B1F', mutedInk: '#466153', motifAsset: 'eucalyptus_sprig' },
      sangeet: { background: '#16201B', surface: '#213028', primary: '#E2C68B', accent: '#D1E3D6', ink: '#F7FAF7', mutedInk: '#BDD0C4', motifAsset: 'candlelight_chapel' },
      pheras: { background: '#FDFDFB', surface: '#F3F5F0', primary: '#2C493A', accent: '#7B5F32', ink: '#17231C', mutedInk: '#4F6157', motifAsset: 'grace_rings' },
      reception: { background: '#1A1F1D', surface: '#28302D', primary: '#DEC184', accent: '#F4F4F0', ink: '#FAFBF9', mutedInk: '#C8CFCB', motifAsset: 'alabaster_gala' },
      post_wedding: { background: '#FCFCFA', surface: '#F2F4EF', primary: '#2F4F3E', accent: '#7B5F32', ink: '#19261E', mutedInk: '#526359', motifAsset: 'olive_seal' },
    },
  },
  {
    key: 'minimal_ivory',
    name: 'Minimal Ivory',
    tradition: 'Modern Editorial',
    subtitle: 'Clean asymmetrical typography, warm alabaster & optional religion crest',
    defaultSacredCrest: 'Together With Our Families',
    ceremonySkins: {
      pre_wedding: { background: '#FAF9F6', surface: '#F2EFE9', primary: '#1F2937', accent: '#7C542D', ink: '#111827', mutedInk: '#4B5563', motifAsset: 'minimal_monogram' },
      haldi: { background: '#FEFCE8', surface: '#FEF9C3', primary: '#713F12', accent: '#784F00', ink: '#271705', mutedInk: '#6B4F1D', motifAsset: 'botanical_citron' },
      mehendi: { background: '#F4F7F4', surface: '#E7EFE7', primary: '#2D4F38', accent: '#4A5D36', ink: '#142419', mutedInk: '#4A6150', motifAsset: 'olive_branch' },
      sangeet: { background: '#18181B', surface: '#27272A', primary: '#E4C590', accent: '#F4F4F5', ink: '#FAFAFA', mutedInk: '#A1A1AA', motifAsset: 'geometric_noir' },
      pheras: { background: '#FDFBF7', surface: '#F6F1E7', primary: '#7F1D1D', accent: '#85390C', ink: '#1C1917', mutedInk: '#57534E', motifAsset: 'ivory_pillar' },
      reception: { background: '#F8FAFC', surface: '#E2E8F0', primary: '#0F172A', accent: '#475569', ink: '#0F172A', mutedInk: '#475569', motifAsset: 'silver_crest' },
      post_wedding: { background: '#FFFFFF', surface: '#F4F4F5', primary: '#27272A', accent: '#7C542D', ink: '#18181B', mutedInk: '#52525B', motifAsset: 'linen_frame' },
    },
  },
  {
    key: 'modern_dark',
    name: 'After-Hours Velvet',
    tradition: 'Evening & Destination Gala',
    subtitle: 'High-contrast obsidian velvet & burnished gold art-deco frames',
    defaultSacredCrest: 'An Evening of Celebration',
    ceremonySkins: {
      pre_wedding: { background: '#09090B', surface: '#18181B', primary: '#EAB308', accent: '#FDE047', ink: '#FAFAFA', mutedInk: '#A1A1AA', motifAsset: 'obsidian_line' },
      haldi: { background: '#FEF3C7', surface: '#FDE68A', primary: '#451A03', accent: '#8D4006', ink: '#1F0C02', mutedInk: '#5C320E', motifAsset: 'sunlit_terracotta' },
      mehendi: { background: '#064E3B', surface: '#065F46', primary: '#A7F3D0', accent: '#FCD34D', ink: '#ECFDF5', mutedInk: '#D1FAE5', motifAsset: 'emerald_fern' },
      sangeet: { background: '#0F172A', surface: '#1E293B', primary: '#38BDF8', accent: '#F472B6', ink: '#F8FAFC', mutedInk: '#CBD5E1', motifAsset: 'cocktail_prism' },
      pheras: { background: '#18181B', surface: '#27272A', primary: '#F59E0B', accent: '#FCA5A5', ink: '#FAFAF9', mutedInk: '#D6D3D1', motifAsset: 'midnight_flame' },
      reception: { background: '#020617', surface: '#0F172A', primary: '#E2E8F0', accent: '#FACC15', ink: '#FFFFFF', mutedInk: '#94A3B8', motifAsset: 'gala_spotlight' },
      post_wedding: { background: '#111827', surface: '#1F2937', primary: '#FBBF24', accent: '#93C5FD', ink: '#F9FAFB', mutedInk: '#D1D5DB', motifAsset: 'film_reel_gold' },
    },
  },
  {
    key: 'royal_aangan_story',
    name: 'Royal Aangan Story',
    tradition: 'Cinematic Heritage Story',
    subtitle: 'Mobile-first scroll story uniting Mughal arch doors, kalire & baraat art, and floating RSVP pill',
    defaultSacredCrest: '|| Shree Ganeshay Namah ||',
    ceremonySkins: {
      pre_wedding: { background: '#FBF6EC', surface: '#F3E8D4', primary: '#8B1E2B', accent: '#B87D20', ink: '#231416', mutedInk: '#5F4546', motifAsset: 'royal_aangan_story' },
      haldi: { background: '#FFF7DE', surface: '#FCEFC7', primary: '#9A3412', accent: '#C27411', ink: '#311906', mutedInk: '#6B4217', motifAsset: 'temple_pillar' },
      mehendi: { background: '#F2F7F2', surface: '#E2EEE3', primary: '#133A29', accent: '#9E7018', ink: '#122219', mutedInk: '#435C4D', motifAsset: 'mandala_branch' },
      sangeet: { background: '#FCF5F5', surface: '#F6E6E8', primary: '#741A36', accent: '#A9712A', ink: '#29131B', mutedInk: '#6D4B55', motifAsset: 'peacock_chandelier' },
      pheras: { background: '#FAF4EB', surface: '#F1E5D2', primary: '#8B1E2B', accent: '#B87D20', ink: '#231416', mutedInk: '#5F4546', motifAsset: 'royal_aangan_story' },
      reception: { background: '#141214', surface: '#1E1A1D', primary: '#D9A74A', accent: '#E6BD74', ink: '#FAF4EB', mutedInk: '#C8BCB0', motifAsset: 'aangan_twilight' },
      post_wedding: { background: '#FBF6EC', surface: '#F3E8D4', primary: '#8B1E2B', accent: '#B87D20', ink: '#231416', mutedInk: '#5F4546', motifAsset: 'keepsake_seal' },
    },
  },
];

const ALL_THEME_CATALOG_ENTRIES: WeddingThemeCatalogEntry[] = [
  ...WEDDING_THEME_CATALOG,
  ...LEGACY_THEME_CATALOG_ENTRIES,
];

export const LEGACY_BUILTIN_THEME_KEYS: readonly string[] = [
  ...LEGACY_THEME_CATALOG_ENTRIES.map((t) => t.key),
  'classic_nikah_anand',
  'pastel_floral',
];

export interface StoryColorSchemePreset {
  key: string;
  label: string;
  tagline: string;
  tokens: WeddingPaletteOverrides;
}

export const ROYAL_AANGAN_STORY_PALETTES: StoryColorSchemePreset[] = [
  {
    key: 'royal_sandstone',
    label: 'Sandstone & Sindoor',
    tagline: 'Warm handmade cotton cream, sindoor crimson & antique brass',
    tokens: {
      background: '#FBF6EC',
      surface: '#F3E8D4',
      primary: '#8B1E2B',
      accent: '#B87D20',
      ink: '#231416',
      mutedInk: '#5F4546',
    },
  },
  {
    key: 'emerald_grove',
    label: 'Amrai Emerald & Brass',
    tagline: 'Lush mango-grove forest green on warm heritage ivory',
    tokens: {
      background: '#FAF6EC',
      surface: '#EFE6D1',
      primary: '#133A29',
      accent: '#9E7018',
      ink: '#16241B',
      mutedInk: '#4B6153',
    },
  },
  {
    key: 'udaipur_blush',
    label: 'Lotus Blush & Wine',
    tagline: 'Soft petal rose stationery paired with deep jamun wine',
    tokens: {
      background: '#FCF5F5',
      surface: '#F6E6E8',
      primary: '#741A36',
      accent: '#A9712A',
      ink: '#29131B',
      mutedInk: '#6D4B55',
    },
  },
  {
    key: 'jodhpur_peacock',
    label: 'Neel Courtyard & Saffron',
    tagline: 'Jodhpur mineral stone paired with sapphire blue & marigold',
    tokens: {
      background: '#F6F7FA',
      surface: '#EAEFF6',
      primary: '#17406B',
      accent: '#B56E16',
      ink: '#141D29',
      mutedInk: '#4F5E72',
    },
  },
  {
    key: 'midnight_haveli',
    label: 'Midnight Haveli & Gold',
    tagline: 'Candlelit obsidian velvet canvas with burnished champagne',
    tokens: {
      background: '#141214',
      surface: '#1E1A1D',
      primary: '#D9A74A',
      accent: '#E6BD74',
      ink: '#FAF4EB',
      mutedInk: '#C8BCB0',
    },
  },
];

export const COMMUNITY_TONE_RECOMMENDATIONS: Record<
  string,
  { themeKey: CanonicalWeddingThemeKey; sacredCrest: string }
> = {
  pack_marwari_roman: { themeKey: 'royal_haveli', sacredCrest: '|| श्री गणेशाय नमः ||' },
  pack_jain_roman: { themeKey: 'royal_haveli', sacredCrest: '|| Jai Jinendra ||' },
  pack_gujarati_roman: { themeKey: 'royal_haveli', sacredCrest: '|| श्री गणेशाय नमः ||' },
  pack_punjabi_roman: { themeKey: 'royal_haveli', sacredCrest: '|| Ik Onkar Satnam ||' },
  pack_marathi_roman: { themeKey: 'royal_haveli', sacredCrest: '|| Shree ||' },
  pack_bengali_roman: { themeKey: 'royal_haveli', sacredCrest: '|| Shubho Bibaho ||' },
  pack_south_indian_roman: { themeKey: 'royal_haveli', sacredCrest: '|| Shubha Muhurtham ||' },
  pack_muslim_nikah: { themeKey: 'royal_haveli', sacredCrest: 'Bismillahir Rahmanir Rahim' },
  pack_christian_grace: { themeKey: 'royal_haveli', sacredCrest: 'In His Grace & Love' },
  pack_modern_en: { themeKey: 'royal_haveli', sacredCrest: 'Together With Our Families' },
};

export function normalizeThemeKey(key?: string | null): CanonicalWeddingThemeKey {
  const lower = String(key || 'royal_haveli').toLowerCase().trim();
  if (lower === 'classic_nikah_anand') return 'classic_nikah';
  if (lower === 'pastel_floral') return 'christian_grace';
  if (lower === 'royal-haveli' || lower === 'royal_haveli') return 'royal_haveli';
  const match = ALL_THEME_CATALOG_ENTRIES.find((t) => t.key === lower);
  return match ? match.key : 'royal_haveli';
}

export function getThemeCatalogEntry(key?: string | null): WeddingThemeCatalogEntry {
  const normalized = normalizeThemeKey(key);
  return ALL_THEME_CATALOG_ENTRIES.find((t) => t.key === normalized) || WEDDING_THEME_CATALOG[0];
}

export function getThemeTokensForPhase(
  presetKey?: string | null,
  phase: CeremonyPhaseKey = 'pre_wedding'
): WeddingThemeTokens {
  const entry = getThemeCatalogEntry(presetKey);
  return entry.ceremonySkins[phase] || entry.ceremonySkins.pre_wedding;
}

export const WEDDING_THEME_FALLBACKS: Record<WeddingThemePresetKey, WeddingThemeTokens> = {
  royal_rajasthani: getThemeTokensForPhase('royal_rajasthani', 'pre_wedding'),
  south_indian_gold: getThemeTokensForPhase('south_indian_gold', 'pre_wedding'),
  heritage_courtyard: getThemeTokensForPhase('heritage_courtyard', 'pre_wedding'),
  jain_sangam: getThemeTokensForPhase('jain_sangam', 'pre_wedding'),
  anand_karaj: getThemeTokensForPhase('anand_karaj', 'pre_wedding'),
  classic_nikah: getThemeTokensForPhase('classic_nikah', 'pre_wedding'),
  christian_grace: getThemeTokensForPhase('christian_grace', 'pre_wedding'),
  minimal_ivory: getThemeTokensForPhase('minimal_ivory', 'pre_wedding'),
  modern_dark: getThemeTokensForPhase('modern_dark', 'pre_wedding'),
  royal_aangan_story: getThemeTokensForPhase('royal_aangan_story', 'pre_wedding'),
  royal_haveli: getThemeTokensForPhase('royal_haveli', 'pre_wedding'),
  pastel_floral: {
    background: '#FFF9FB',
    surface: '#FCEEF3',
    primary: '#701A3C',
    accent: '#AE1659',
    ink: '#2E0A18',
    mutedInk: '#6E3B4E',
    motifAsset: 'english_rose',
  },
  classic_nikah_anand: getThemeTokensForPhase('classic_nikah', 'pre_wedding'),
};

export function resolveThemeTokens(
  incoming?: Partial<WeddingThemeTokens> | null,
  presetKey?: string
): WeddingThemeTokens {
  const fallback =
    (presetKey && WEDDING_THEME_FALLBACKS[presetKey as WeddingThemePresetKey]) ||
    DEFAULT_WEDDING_THEME_TOKENS;

  return {
    background: incoming?.background || fallback.background,
    surface: incoming?.surface || fallback.surface,
    primary: incoming?.primary || fallback.primary,
    accent: incoming?.accent || fallback.accent,
    ink: incoming?.ink || fallback.ink,
    mutedInk: incoming?.mutedInk || fallback.mutedInk,
    motifAsset: incoming?.motifAsset || fallback.motifAsset,
    headerBanner: incoming?.headerBanner,
  };
}

export function isDarkHexColor(hex?: string | null): boolean {
  const raw = String(hex || '').replace('#', '').trim();
  const full =
    raw.length === 3
      ? raw
        .split('')
        .map((c) => c + c)
        .join('')
      : raw;
  if (!/^[0-9a-fA-F]{6}$/.test(full)) return false;
  const r = parseInt(full.slice(0, 2), 16) / 255;
  const g = parseInt(full.slice(2, 4), 16) / 255;
  const b = parseInt(full.slice(4, 6), 16) / 255;
  const lin = (c: number) => (c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
  const lum = 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
  return lum < 0.22;
}

export function computeHexContrastRatio(hexA?: string | null, hexB?: string | null): number | null {
  const toLum = (hex?: string | null): number | null => {
    const raw = String(hex || '').replace('#', '').trim();
    const full =
      raw.length === 3
        ? raw
          .split('')
          .map((c) => c + c)
          .join('')
        : raw.length >= 6
          ? raw.slice(0, 6)
          : '';
    if (!/^[0-9a-fA-F]{6}$/.test(full)) return null;
    const r = parseInt(full.slice(0, 2), 16) / 255;
    const g = parseInt(full.slice(2, 4), 16) / 255;
    const b = parseInt(full.slice(4, 6), 16) / 255;
    const lin = (c: number) => (c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
    return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
  };
  const l1 = toLum(hexA);
  const l2 = toLum(hexB);
  if (l1 === null || l2 === null) return null;
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return Number(((lighter + 0.05) / (darker + 0.05)).toFixed(2));
}

/**
 * Converts WeddingThemeTokens into isolated `--wed-*` CSS custom properties,
 * including WCAG AA/AAA semantic badge tokens for both light & dark ceremony skins.
 */
export function buildWeddingThemeCssVars(tokens: WeddingThemeTokens): CSSProperties {
  const dark = isDarkHexColor(tokens.background);
  const pickReadableInk = (bgHex?: string | null): string => {
    const lightContrast = computeHexContrastRatio(bgHex, '#FFFDF9');
    const darkContrast = computeHexContrastRatio(bgHex, '#16110D');
    if (lightContrast !== null && darkContrast !== null) {
      return lightContrast >= darkContrast ? '#FFFDF9' : '#16110D';
    }
    return isDarkHexColor(bgHex) ? '#FFFDF9' : '#16110D';
  };
  const primaryInk = pickReadableInk(tokens.primary);
  let resolvedAccent = tokens.accent;
  if (!dark) {
    const parseHex = (h: string): [number, number, number] | null => {
      const raw = String(h || '').replace('#', '').trim();
      const full =
        raw.length === 3
          ? raw
              .split('')
              .map((c) => c + c)
              .join('')
          : raw.length >= 6
            ? raw.slice(0, 6)
            : '';
      if (!/^[0-9a-fA-F]{6}$/.test(full)) return null;
      return [parseInt(full.slice(0, 2), 16), parseInt(full.slice(2, 4), 16), parseInt(full.slice(4, 6), 16)];
    };
    const rgb = parseHex(tokens.accent);
    if (rgb) {
      let [r, g, b] = rgb;
      for (let i = 0; i < 12; i++) {
        const cand = `#${[r, g, b].map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('')}`;
        const cBg = computeHexContrastRatio(cand, tokens.background) ?? 4.5;
        const cSurf = computeHexContrastRatio(cand, tokens.surface) ?? 4.5;
        if (cBg >= 4.5 && cSurf >= 4.5) {
          resolvedAccent = cand;
          break;
        }
        r *= 0.86;
        g *= 0.86;
        b *= 0.86;
      }
    }
  }
  const accentInk = pickReadableInk(resolvedAccent);
  return {
    ['--wed-bg' as string]: tokens.background,
    ['--wed-surface' as string]: tokens.surface,
    ['--wed-primary' as string]: tokens.primary,
    ['--wed-primary-ink' as string]: primaryInk,
    ['--wed-accent' as string]: resolvedAccent,
    ['--wed-accent-ink' as string]: accentInk,
    ['--wed-ink' as string]: tokens.ink,
    ['--wed-muted-ink' as string]: tokens.mutedInk,
    ['--wed-motif' as string]: tokens.motifAsset,
    ['--wed-color-scheme' as string]: dark ? 'dark' : 'light',
    ['--wed-border-subtle' as string]: dark ? 'rgba(255, 255, 255, 0.14)' : 'rgba(24, 24, 27, 0.10)',
    ['--wed-glass-bg' as string]: dark
      ? 'color-mix(in srgb, var(--wed-bg) 84%, transparent)'
      : 'color-mix(in srgb, var(--wed-bg) 88%, transparent)',
    ['--wed-badge-ok-bg' as string]: dark ? 'rgba(16, 185, 129, 0.22)' : 'rgba(5, 150, 105, 0.12)',
    ['--wed-badge-ok-ink' as string]: dark ? '#A7F3D0' : '#065F46',
    ['--wed-badge-warn-bg' as string]: dark ? 'rgba(245, 158, 11, 0.24)' : 'rgba(245, 158, 11, 0.14)',
    ['--wed-badge-warn-ink' as string]: dark ? '#FDE68A' : '#92400E',
    ['--wed-badge-danger-bg' as string]: dark ? 'rgba(244, 63, 94, 0.24)' : 'rgba(225, 29, 72, 0.12)',
    ['--wed-badge-danger-ink' as string]: dark ? '#FECDD3' : '#9F1239',
    ['--wed-badge-neutral-bg' as string]: dark ? 'rgba(255, 255, 255, 0.12)' : 'rgba(15, 23, 42, 0.07)',
    ['--wed-badge-neutral-ink' as string]: dark ? '#E2E8F0' : '#334155',
    colorScheme: dark ? 'dark' : 'light',
  };
}
