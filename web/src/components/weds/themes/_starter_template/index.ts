import type { WeddingThemePlugin } from '../contract';
import { StarterThemeFrame } from './ThemeFrame';
import { StarterInviteCoverSkin } from './InviteCoverSkin';
import { StarterCeremonyCardSkin } from './CeremonyCardSkin';

/**
 * Duplicate `_starter_template/` into `plugins/<your_theme_key>.tsx` (or a folder),
 * customize the tokens + inline SVG frames (< 5 KB), and register it in `registry.ts`.
 */
export const starterTemplatePlugin: WeddingThemePlugin = {
  key: 'starter_template',
  label: 'Starter Luxury Stationery',
  religionTag: 'Custom Creative Theme',
  defaultCrest: '|| Shubh Vivah ||',
  tokens: {
    background: '#FFFDF8',
    surface: '#F8F1E5',
    primary: '#8B1E2B',
    accent: '#C68B2C',
    ink: '#2A1215',
    mutedInk: '#6B4E4F',
    motifAsset: 'starter_lotus',
  },
  ThemeFrame: StarterThemeFrame,
  InviteCoverSkin: StarterInviteCoverSkin,
  CeremonyCardSkin: StarterCeremonyCardSkin,
};

export default starterTemplatePlugin;
