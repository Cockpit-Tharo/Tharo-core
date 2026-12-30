import mongoose from 'mongoose';
import getThemePresetModel, { IThemeTokens } from '../models/ThemePreset';
import getCommunityTonePackModel from '../models/CommunityTonePack';
import getWeddingModelDef, { IWedding } from '../models/Wedding';
import getCeremonyModel from '../models/Ceremony';
import getHouseholdModel from '../models/Household';
import getRoomModel from '../models/Room';
import getTravelBatchModel from '../models/TravelBatch';
import getInboundReplyModel from '../models/InboundReply';
import getMediaPostModel from '../models/MediaPost';
import getWeddingGameModel from '../models/WeddingGame';
import getWeddingUserModel from '../models/WeddingUser';
import getCrewPassModel from '../models/CrewPass';
import getGuestGroupModel from '../models/GuestGroup';
import getActivityLogModel from '../models/ActivityLog';
import getWeddingContactModel from '../models/WeddingContact';
import { generateUrlToken, hashWeddingSecret } from '../utils/cryptoUtils';
import { buildDefaultRoyalHaveliEtiquette } from './coupleStoryService';
import {
  buildStarterInviteTiersFromCeremonies,
  RSVP_SUGGESTION_PRESETS,
} from '../data/rsvpSuggestionRegistry';

const DEVELOPER_THEME_PRESETS = [
  {
    presetKey: 'royal_haveli',
    name: 'Royal Haveli Baraat',
    description: 'Udaipur heirloom miniature storybook with animated baraat courtyard, jarokha portals, and antique gold typography.',
    ceremonySkins: {
      pre_wedding: { background: '#FAF6EE', surface: '#F3EAD8', primary: '#8B1E24', accent: '#C69749', ink: '#3C2F2F', mutedInk: '#6B5246', motifAsset: 'royal_haveli' },
      haldi: { background: '#FFFDF5', surface: '#FDF2CE', primary: '#8B1E24', accent: '#C69749', ink: '#3C2F2F', mutedInk: '#6E5034', motifAsset: 'royal_haveli' },
      mehendi: { background: '#F6F9F3', surface: '#E8F0E2', primary: '#2D4F38', accent: '#C69749', ink: '#253328', mutedInk: '#4B6350', motifAsset: 'royal_haveli' },
      sangeet: { background: '#131D35', surface: '#1E2A4A', primary: '#E5C787', accent: '#C69749', ink: '#FAF6EE', mutedInk: '#D4C5A9', motifAsset: 'royal_haveli' },
      pheras: { background: '#FFF8F3', surface: '#FBECE2', primary: '#8B1E24', accent: '#C69749', ink: '#3C2F2F', mutedInk: '#6A4742', motifAsset: 'royal_haveli' },
      reception: { background: '#FAF6EE', surface: '#F1E6D2', primary: '#8B1E24', accent: '#C69749', ink: '#3C2F2F', mutedInk: '#624A3E', motifAsset: 'royal_haveli' },
      post_wedding: { background: '#FAF6EE', surface: '#F3EAD8', primary: '#8B1E24', accent: '#C69749', ink: '#3C2F2F', mutedInk: '#6B5246', motifAsset: 'royal_haveli' },
    },
  },
  {
    presetKey: 'royal_rajasthani',
    name: 'Royal Rajasthani',
    description: 'Marigold saffron, deep maroon ink, antique brass borders, and palace motifs.',
    ceremonySkins: {
      pre_wedding: { background: '#FFFDF7', surface: '#F9F1E4', primary: '#8B1E2B', accent: '#C68B2C', ink: '#2B1115', mutedInk: '#6B4E4F', motifAsset: 'rajasthani_jharokha' },
      haldi: { background: '#FFF6D6', surface: '#FFECB3', primary: '#9A3412', accent: '#D97706', ink: '#3B1806', mutedInk: '#78350F', motifAsset: 'marigold_garland' },
      mehendi: { background: '#F2F7F2', surface: '#E4EFE4', primary: '#1E5631', accent: '#B68D40', ink: '#102819', mutedInk: '#3D5A45', motifAsset: 'henna_paisley' },
      sangeet: { background: '#11162B', surface: '#1B2240', primary: '#E2B857', accent: '#C084FC', ink: '#F8FAFC', mutedInk: '#CBD5E1', motifAsset: 'starlight_chandeliers' },
      pheras: { background: '#FFF8F3', surface: '#FDECE4', primary: '#881337', accent: '#CA8A04', ink: '#2A0813', mutedInk: '#6E3B46', motifAsset: 'mandap_lotus' },
      reception: { background: '#1C1917', surface: '#292524', primary: '#D4AF37', accent: '#F5F5F4', ink: '#FAF7F2', mutedInk: '#D6D3D1', motifAsset: 'champagne_arch' },
      post_wedding: { background: '#FAF8F5', surface: '#F2EDE4', primary: '#7C2D12', accent: '#B45309', ink: '#292524', mutedInk: '#57534E', motifAsset: 'keepsake_seal' },
    },
  },
  {
    presetKey: 'minimal_ivory',
    name: 'Minimal Ivory',
    description: 'Clean warm alabaster cards, obsidian serif contrast, and subtle champagne rules.',
    ceremonySkins: {
      pre_wedding: { background: '#FAF9F6', surface: '#F2EFE9', primary: '#1F2937', accent: '#A67C52', ink: '#111827', mutedInk: '#4B5563', motifAsset: 'minimal_monogram' },
      haldi: { background: '#FEFCE8', surface: '#FEF9C3', primary: '#713F12', accent: '#CA8A04', ink: '#271705', mutedInk: '#6B4F1D', motifAsset: 'botanical_citron' },
      mehendi: { background: '#F4F7F4', surface: '#E7EFE7', primary: '#2D4F38', accent: '#8F9779', ink: '#142419', mutedInk: '#4A6150', motifAsset: 'olive_branch' },
      sangeet: { background: '#18181B', surface: '#27272A', primary: '#E4C590', accent: '#F4F4F5', ink: '#FAFAFA', mutedInk: '#A1A1AA', motifAsset: 'geometric_noir' },
      pheras: { background: '#FDFBF7', surface: '#F6F1E7', primary: '#7F1D1D', accent: '#B45309', ink: '#1C1917', mutedInk: '#57534E', motifAsset: 'ivory_pillar' },
      reception: { background: '#F8FAFC', surface: '#E2E8F0', primary: '#0F172A', accent: '#94A3B8', ink: '#0F172A', mutedInk: '#475569', motifAsset: 'silver_crest' },
      post_wedding: { background: '#FFFFFF', surface: '#F4F4F5', primary: '#27272A', accent: '#A67C52', ink: '#18181B', mutedInk: '#52525B', motifAsset: 'linen_frame' },
    },
  },
  {
    presetKey: 'pastel_floral',
    name: 'Pastel Floral',
    description: 'Blush rosewater, sage botanicals, and deep plum typography with high legibility.',
    ceremonySkins: {
      pre_wedding: { background: '#FFF9FB', surface: '#FCEEF3', primary: '#701A3C', accent: '#DB2777', ink: '#2E0A18', mutedInk: '#6E3B4E', motifAsset: 'english_rose' },
      haldi: { background: '#FFFBEA', surface: '#FEF3C7', primary: '#7C2D12', accent: '#EA580C', ink: '#341307', mutedInk: '#784421', motifAsset: 'sunflower_bloom' },
      mehendi: { background: '#F0FDF4', surface: '#DCFCE7', primary: '#14532D', accent: '#15803D', ink: '#052E16', mutedInk: '#365314', motifAsset: 'jasmine_vine' },
      sangeet: { background: '#2E1065', surface: '#3B0764', primary: '#F9A8D4', accent: '#FDE047', ink: '#FDF4FF', mutedInk: '#E9D5FF', motifAsset: 'bougainvillea_night' },
      pheras: { background: '#FFF5F7', surface: '#FFE4E8', primary: '#881337', accent: '#BE123C', ink: '#310715', mutedInk: '#703244', motifAsset: 'lotus_garland' },
      reception: { background: '#FAF5FF', surface: '#F3E8FF', primary: '#581C87', accent: '#C084FC', ink: '#240A3A', mutedInk: '#5B3A75', motifAsset: 'orchid_canopy' },
      post_wedding: { background: '#FFFDFD', surface: '#F9F2F4', primary: '#6D2842', accent: '#C08497', ink: '#2D121C', mutedInk: '#644450', motifAsset: 'pressed_petal' },
    },
  },
  {
    presetKey: 'south_indian_gold',
    name: 'South Indian Kanjeevaram Gold',
    description: 'Temple ivory silk, vermilion kumkum, peacock emerald, and kasavu gold accents.',
    ceremonySkins: {
      pre_wedding: { background: '#FFFDF5', surface: '#FBF3DB', primary: '#7C1D1D', accent: '#B45309', ink: '#260A0A', mutedInk: '#5C3A21', motifAsset: 'temple_gopuram' },
      haldi: { background: '#FFFBEB', surface: '#FDE68A', primary: '#78350F', accent: '#B45309', ink: '#2D1604', mutedInk: '#663C12', motifAsset: 'turmeric_mango_leaf' },
      mehendi: { background: '#ECFDF5', surface: '#D1FAE5', primary: '#065F46', accent: '#D97706', ink: '#022C22', mutedInk: '#255243', motifAsset: 'banana_leaf_border' },
      sangeet: { background: '#042F2E', surface: '#115E59', primary: '#FCD34D', accent: '#F59E0B', ink: '#F0FDFA', mutedInk: '#CCFBF1', motifAsset: 'lamp_nilavilakku' },
      pheras: { background: '#FFFBF0', surface: '#F7E7C4', primary: '#991B1B', accent: '#B45309', ink: '#240909', mutedInk: '#633827', motifAsset: 'muhurtham_silk' },
      reception: { background: '#2A0E12', surface: '#43141B', primary: '#FBBF24', accent: '#FDE68A', ink: '#FFFBEB', mutedInk: '#FDE68A', motifAsset: 'kanjeevaram_zari' },
      post_wedding: { background: '#FFFDF7', surface: '#F6EEDF', primary: '#7C2D12', accent: '#CA8A04', ink: '#29170D', mutedInk: '#5E4636', motifAsset: 'brass_kolam' },
    },
  },
  {
    presetKey: 'modern_dark',
    name: 'Modern Midnight',
    description: 'Sleek charcoal obsidian surfaces with champagne gold typography for destination parties.',
    ceremonySkins: {
      pre_wedding: { background: '#09090B', surface: '#18181B', primary: '#EAB308', accent: '#FDE047', ink: '#FAFAFA', mutedInk: '#A1A1AA', motifAsset: 'obsidian_line' },
      haldi: { background: '#FEF3C7', surface: '#FDE68A', primary: '#451A03', accent: '#D97706', ink: '#1F0C02', mutedInk: '#5C320E', motifAsset: 'sunlit_terracotta' },
      mehendi: { background: '#064E3B', surface: '#065F46', primary: '#A7F3D0', accent: '#FCD34D', ink: '#ECFDF5', mutedInk: '#D1FAE5', motifAsset: 'emerald_fern' },
      sangeet: { background: '#0F172A', surface: '#1E293B', primary: '#38BDF8', accent: '#F472B6', ink: '#F8FAFC', mutedInk: '#CBD5E1', motifAsset: 'cocktail_prism' },
      pheras: { background: '#18181B', surface: '#27272A', primary: '#F59E0B', accent: '#FCA5A5', ink: '#FAFAF9', mutedInk: '#D6D3D1', motifAsset: 'midnight_flame' },
      reception: { background: '#020617', surface: '#0F172A', primary: '#E2E8F0', accent: '#FACC15', ink: '#FFFFFF', mutedInk: '#94A3B8', motifAsset: 'gala_spotlight' },
      post_wedding: { background: '#111827', surface: '#1F2937', primary: '#FBBF24', accent: '#93C5FD', ink: '#F9FAFB', mutedInk: '#D1D5DB', motifAsset: 'film_reel_gold' },
    },
  },
  {
    presetKey: 'classic_nikah',
    name: 'Classic Nikah',
    description: 'Bismillah calligraphy, emerald geometric jaali lattice, pearl ivory, and antique gold.',
    ceremonySkins: {
      pre_wedding: { background: '#F7FAF8', surface: '#EBF3EE', primary: '#064E3B', accent: '#B45309', ink: '#06241B', mutedInk: '#35574C', motifAsset: 'mughal_arch' },
      haldi: { background: '#FFFDF0', surface: '#FEF3C7', primary: '#854D0E', accent: '#CA8A04', ink: '#2C1804', mutedInk: '#6B4915', motifAsset: 'saffron_jasmine' },
      mehendi: { background: '#ECFDF5', surface: '#D1FAE5', primary: '#047857', accent: '#D97706', ink: '#03291E', mutedInk: '#2F5E4E', motifAsset: 'emerald_lattice' },
      sangeet: { background: '#0F2922', surface: '#173E33', primary: '#FCD34D', accent: '#A7F3D0', ink: '#F0FDF9', mutedInk: '#CCFBF1', motifAsset: 'lantern_glow' },
      pheras: { background: '#F4F9F6', surface: '#E4F0E9', primary: '#065F46', accent: '#B45309', ink: '#05231A', mutedInk: '#36584D', motifAsset: 'nikah_jaali' },
      reception: { background: '#102A22', surface: '#1A3C31', primary: '#EAB308', accent: '#F3F4F6', ink: '#FFFFFF', mutedInk: '#D1FAE5', motifAsset: 'crescent_pearl' },
      post_wedding: { background: '#F9FAF9', surface: '#EEF2EF', primary: '#065F46', accent: '#B45309', ink: '#0B251C', mutedInk: '#405A50', motifAsset: 'heirloom_crest' },
    },
  },
  {
    presetKey: 'heritage_courtyard',
    name: 'Heritage Courtyard',
    description: 'Paithani silk crimson, Alpana lotus & paisley courtyard frames for Marathi, Bengali & Gujarati celebrations.',
    ceremonySkins: {
      pre_wedding: { background: '#FFFBF5', surface: '#F9EFE2', primary: '#9F1239', accent: '#B45309', ink: '#2B0D14', mutedInk: '#6E454C', motifAsset: 'alpana_lotus' },
      haldi: { background: '#FFF9DB', surface: '#FEF08A', primary: '#854D0E', accent: '#EA580C', ink: '#2E1805', mutedInk: '#6D481A', motifAsset: 'paithani_marigold' },
      mehendi: { background: '#F1F8F3', surface: '#E0F0E5', primary: '#166534', accent: '#B45309', ink: '#0E2918', mutedInk: '#3D5C48', motifAsset: 'courtyard_paisley' },
      sangeet: { background: '#27101E', surface: '#3A192D', primary: '#F5C451', accent: '#FB7185', ink: '#FFF7FA', mutedInk: '#F2C6D5', motifAsset: 'garba_lanterns' },
      pheras: { background: '#FFF8F4', surface: '#FCEAE1', primary: '#991B1B', accent: '#CA8A04', ink: '#2A0B0B', mutedInk: '#6E3F3F', motifAsset: 'antarpat_silk' },
      reception: { background: '#1F1619', surface: '#312328', primary: '#E5B857', accent: '#FDE68A', ink: '#FFFBF5', mutedInk: '#DECBC2', motifAsset: 'zari_courtyard' },
      post_wedding: { background: '#FCF9F4', surface: '#F4EDE2', primary: '#881337', accent: '#B45309', ink: '#29151A', mutedInk: '#62484F', motifAsset: 'shankha_seal' },
    },
  },
  {
    presetKey: 'jain_sangam',
    name: 'Jain Sangam',
    description: 'Ashtamangala lotus emblem, serene pearl-ivory parchment, saffron & antique gold.',
    ceremonySkins: {
      pre_wedding: { background: '#FFFEFA', surface: '#F8F2E4', primary: '#9A3412', accent: '#C68B2C', ink: '#2B190B', mutedInk: '#6B533F', motifAsset: 'ashtamangala_lotus' },
      haldi: { background: '#FFFBEB', surface: '#FDE68A', primary: '#92400E', accent: '#D97706', ink: '#2E1605', mutedInk: '#6E461C', motifAsset: 'saffron_kalash' },
      mehendi: { background: '#F4F8F4', surface: '#E4EFE4', primary: '#1E5631', accent: '#C68B2C', ink: '#122618', mutedInk: '#435E4B', motifAsset: 'pearl_vine' },
      sangeet: { background: '#1D1829', surface: '#2B243D', primary: '#F0C46C', accent: '#FDE68A', ink: '#FAF8FF', mutedInk: '#D5CCE6', motifAsset: 'sangam_stars' },
      pheras: { background: '#FFFDF7', surface: '#F6EBD8', primary: '#9A3412', accent: '#B45309', ink: '#2A1408', mutedInk: '#6C4B38', motifAsset: 'hastamilap_lotus' },
      reception: { background: '#261D17', surface: '#382B22', primary: '#E6BC63', accent: '#FAF3E6', ink: '#FFFDF8', mutedInk: '#D8C7B6', motifAsset: 'pearl_arch' },
      post_wedding: { background: '#FDFBF7', surface: '#F4EEE2', primary: '#7C2D12', accent: '#B45309', ink: '#26170E', mutedInk: '#614D40', motifAsset: 'sangam_keepsake' },
    },
  },
  {
    presetKey: 'anand_karaj',
    name: 'Anand Karaj',
    description: 'Ik Onkar floral medallion crest, royal sapphire, saffron & antique gold.',
    ceremonySkins: {
      pre_wedding: { background: '#FAFBFD', surface: '#ECF1F8', primary: '#1E3A8A', accent: '#D97706', ink: '#0F1B3D', mutedInk: '#47577A', motifAsset: 'ik_onkar_medallion' },
      haldi: { background: '#FFFBEB', surface: '#FDE68A', primary: '#92400E', accent: '#D97706', ink: '#2C1504', mutedInk: '#6A441A', motifAsset: 'vatna_marigold' },
      mehendi: { background: '#F2F9F5', surface: '#DFEFE6', primary: '#0F5132', accent: '#D97706', ink: '#0B291B', mutedInk: '#3C5E4E', motifAsset: 'phulkari_frame' },
      sangeet: { background: '#0D1733', surface: '#172554', primary: '#F59E0B', accent: '#FDE68A', ink: '#F8FAFC', mutedInk: '#CBD5E1', motifAsset: 'royal_darbar' },
      pheras: { background: '#FCFBF7', surface: '#F3EFE2', primary: '#1E3A8A', accent: '#D97706', ink: '#0F172A', mutedInk: '#475569', motifAsset: 'palki_gold_dome' },
      reception: { background: '#0F172A', surface: '#1E293B', primary: '#FBBF24', accent: '#E2E8F0', ink: '#FFFFFF', mutedInk: '#CBD5E1', motifAsset: 'sapphire_crest' },
      post_wedding: { background: '#F8FAFC', surface: '#EDF2F7', primary: '#1E3A8A', accent: '#C59B27', ink: '#0F172A', mutedInk: '#475569', motifAsset: 'anand_keepsake' },
    },
  },
  {
    presetKey: 'christian_grace',
    name: 'Christian Grace',
    description: 'Botanical alabaster arch, delicate cross & rings emblem, sage eucalyptus & champagne.',
    ceremonySkins: {
      pre_wedding: { background: '#FCFDFB', surface: '#F1F5EF', primary: '#2F4F3E', accent: '#B8955A', ink: '#18261E', mutedInk: '#4E6357', motifAsset: 'botanical_arch' },
      haldi: { background: '#FFFDF2', surface: '#FAF3D4', primary: '#6B5218', accent: '#C69B3D', ink: '#261D09', mutedInk: '#5F5130', motifAsset: 'champagne_wreath' },
      mehendi: { background: '#F3F8F3', surface: '#E4F0E5', primary: '#24523A', accent: '#A68851', ink: '#142B1F', mutedInk: '#466153', motifAsset: 'eucalyptus_sprig' },
      sangeet: { background: '#16201B', surface: '#213028', primary: '#E2C68B', accent: '#D1E3D6', ink: '#F7FAF7', mutedInk: '#BDD0C4', motifAsset: 'candlelight_chapel' },
      pheras: { background: '#FDFDFB', surface: '#F3F5F0', primary: '#2C493A', accent: '#B8955A', ink: '#17231C', mutedInk: '#4F6157', motifAsset: 'grace_rings' },
      reception: { background: '#1A1F1D', surface: '#28302D', primary: '#DEC184', accent: '#F4F4F0', ink: '#FAFBF9', mutedInk: '#C8CFCB', motifAsset: 'alabaster_gala' },
      post_wedding: { background: '#FCFCFA', surface: '#F2F4EF', primary: '#2F4F3E', accent: '#B8955A', ink: '#19261E', mutedInk: '#526359', motifAsset: 'olive_seal' },
    },
  },
  {
    presetKey: 'classic_nikah_anand',
    name: 'Classic Crescent & Heritage (Legacy)',
    description: 'Backward-compatible emerald & pearl preset.',
    ceremonySkins: {
      pre_wedding: { background: '#F7FAF8', surface: '#EBF3EE', primary: '#064E3B', accent: '#B45309', ink: '#06241B', mutedInk: '#35574C', motifAsset: 'mughal_arch' },
      haldi: { background: '#FFFDF0', surface: '#FEF3C7', primary: '#854D0E', accent: '#CA8A04', ink: '#2C1804', mutedInk: '#6B4915', motifAsset: 'saffron_jasmine' },
      mehendi: { background: '#ECFDF5', surface: '#D1FAE5', primary: '#047857', accent: '#D97706', ink: '#03291E', mutedInk: '#2F5E4E', motifAsset: 'emerald_lattice' },
      sangeet: { background: '#0F2922', surface: '#173E33', primary: '#FCD34D', accent: '#A7F3D0', ink: '#F0FDF9', mutedInk: '#CCFBF1', motifAsset: 'lantern_glow' },
      pheras: { background: '#FAFAF5', surface: '#EFECE1', primary: '#1E3A8A', accent: '#C59B27', ink: '#0F172A', mutedInk: '#475569', motifAsset: 'palki_gold_dome' },
      reception: { background: '#102A22', surface: '#1A3C31', primary: '#EAB308', accent: '#F3F4F6', ink: '#FFFFFF', mutedInk: '#D1FAE5', motifAsset: 'crescent_pearl' },
      post_wedding: { background: '#F9FAF9', surface: '#EEF2EF', primary: '#065F46', accent: '#B45309', ink: '#0B251C', mutedInk: '#405A50', motifAsset: 'heirloom_crest' },
    },
  },
  {
    presetKey: 'royal_aangan_story',
    name: 'Royal Aangan Story',
    description: 'Interactive mobile-first scroll story uniting Mughal arch reveals, kalire & baraat illustrations, wax seal countdown, and 5 heritage palettes.',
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

const COMMUNITY_TONE_PACKS = [
  {
    packKey: 'pack_marwari_roman',
    scope: 'system',
    name: 'Marwari / North Indian (Hinglish)',
    defaultScript: 'en',
    recommendedThemeKey: 'royal_haveli',
    recommendedSacredCrest: '|| Shree Ganeshay Namah ||',
    phrases: {
      blessingHeader: '|| Shree Ganeshay Namah ||',
      greeting: 'Khamma Ghani, {salutation} {householdName}!',
      welcomeLine: 'Padharo sa! We are overjoyed to welcome your family to our celebrations.',
      rsvpPrompt: 'Kripya confirm your presence & arrival details below',
      thankYou: 'Ghani Khamma & heartfelt thanks for blessing us!',
      whatsappClosing: 'Padharo sa! Warm regards',
      arrivalWelcome: 'Padharo sa! Welcome to the celebration — your stay details are ready below.',
    },
    defaultCeremonies: [
      { phaseKey: 'haldi', title: 'Pithi & Mayra', dressCode: 'Marigold Yellows & Bandhani', isSolemnRitual: false, isPrivateByDefault: true },
      { phaseKey: 'mehendi', title: 'Mehendi & Chaak', dressCode: 'Emerald Green & Gota Patti', isSolemnRitual: false, isPrivateByDefault: false },
      { phaseKey: 'sangeet', title: 'Sangeet & Mahfil', dressCode: 'Royal Indo-Western', isSolemnRitual: false, isPrivateByDefault: false },
      { phaseKey: 'pheras', title: 'Nikasi & Pheras', dressCode: 'Traditional Crimson & Silk', isSolemnRitual: true, isPrivateByDefault: false },
    ],
  },
  {
    packKey: 'pack_jain_roman',
    scope: 'system',
    name: 'Jain (English Script)',
    defaultScript: 'en',
    recommendedThemeKey: 'royal_haveli',
    recommendedSacredCrest: '|| Jai Jinendra ||',
    phrases: {
      blessingHeader: '|| Jai Jinendra ||',
      greeting: 'Jai Jinendra, {salutation} {householdName}!',
      welcomeLine: 'With warm affection, we invite your family to grace this auspicious occasion.',
      rsvpPrompt: 'Kindly confirm your attendance and Jain/Navkarsi meal preferences below',
      thankYou: 'Pranam & thank you for your blessings!',
      whatsappClosing: 'Jai Jinendra!',
      arrivalWelcome: 'Jai Jinendra! Welcome — your room & hospitality details are ready.',
    },
    defaultCeremonies: [
      { phaseKey: 'haldi', title: 'Bana Betai & Pithi', dressCode: 'Pastel Yellows', isSolemnRitual: false, isPrivateByDefault: true },
      { phaseKey: 'mehendi', title: 'Mehendi Rasam', dressCode: 'Sage & Ivory', isSolemnRitual: false, isPrivateByDefault: false },
      { phaseKey: 'sangeet', title: 'Sangeet Sandhya', dressCode: 'Evening Festive', isSolemnRitual: false, isPrivateByDefault: false },
      { phaseKey: 'pheras', title: 'Ghudchadi & Hastamilap', dressCode: 'Traditional Silk', isSolemnRitual: true, isPrivateByDefault: false },
    ],
  },
  {
    packKey: 'pack_gujarati_roman',
    scope: 'system',
    name: 'Gujarati (English Script)',
    defaultScript: 'en',
    recommendedThemeKey: 'royal_haveli',
    recommendedSacredCrest: '|| Shree Ganeshay Namah ||',
    phrases: {
      blessingHeader: '|| Shree Ganeshay Namah ||',
      greeting: 'Kem Cho, {salutation} {householdName}!',
      welcomeLine: 'Padharjo! Come celebrate love, garba, and blessings with us.',
      rsvpPrompt: 'Please share your attendance & travel plan below',
      thankYou: 'Aabhar! Thank you for making our wedding unforgettable!',
      whatsappClosing: 'Aavjo & Padharjo!',
      arrivalWelcome: 'Swagat che! Your hotel stay and pickup schedule are live below.',
    },
    defaultCeremonies: [
      { phaseKey: 'haldi', title: 'Mandap Muhurat & Pithi', dressCode: 'Bright Yellow', isSolemnRitual: false, isPrivateByDefault: true },
      { phaseKey: 'sangeet', title: 'Garba & Sangeet Night', dressCode: 'Chaniya Choli / Kediyu', isSolemnRitual: false, isPrivateByDefault: false },
      { phaseKey: 'pheras', title: 'Jaan & Hastamilap', dressCode: 'Panetar & Ivory', isSolemnRitual: true, isPrivateByDefault: false },
      { phaseKey: 'reception', title: 'Swagatam Reception', dressCode: 'Cocktail Ethnic', isSolemnRitual: false, isPrivateByDefault: false },
    ],
  },
  {
    packKey: 'pack_punjabi_roman',
    scope: 'system',
    name: 'Punjabi / Sikh Anand Karaj',
    defaultScript: 'en',
    recommendedThemeKey: 'royal_haveli',
    recommendedSacredCrest: '|| Ik Onkar Satnam ||',
    phrases: {
      blessingHeader: '|| Ik Onkar Satnam ||',
      greeting: 'Sat Sri Akal, {salutation} {householdName}!',
      welcomeLine: 'Ji Aayan Nu! Bring your highest energy for dhol, laughter, and blessings.',
      rsvpPrompt: 'Confirm your family headcount & flight arrival below',
      thankYou: 'Dhanvaad! Thank you for showering us with pyaar and blessings!',
      whatsappClosing: 'Ji Aayan Nu!',
      arrivalWelcome: 'Ji Aayan Nu! Welcome — check your room and today’s schedule below.',
    },
    defaultCeremonies: [
      { phaseKey: 'haldi', title: 'Vatna & Chooda', dressCode: 'Mustard Yellows', isSolemnRitual: false, isPrivateByDefault: true },
      { phaseKey: 'mehendi', title: 'Mehendi & Dholki', dressCode: 'Vibrant Greens & Phulkari', isSolemnRitual: false, isPrivateByDefault: false },
      { phaseKey: 'sangeet', title: 'Cocktail & Sangeet', dressCode: 'Glamorous Western / Indo-Western', isSolemnRitual: false, isPrivateByDefault: false },
      { phaseKey: 'pheras', title: 'Milni & Anand Karaj', dressCode: 'Pastel & Traditional Indian', isSolemnRitual: true, isPrivateByDefault: false },
    ],
  },
  {
    packKey: 'pack_marathi_roman',
    scope: 'system',
    name: 'Marathi (English Script)',
    defaultScript: 'en',
    recommendedThemeKey: 'royal_haveli',
    recommendedSacredCrest: '|| Shree ||',
    phrases: {
      blessingHeader: '|| Shree ||',
      greeting: 'Namaskar, {salutation} {householdName}!',
      welcomeLine: 'Aapli upasthiti prarthaniya aahe — join us in celebrating this sacred bond.',
      rsvpPrompt: 'Please confirm your family attendance & arrival below',
      thankYou: 'Manapasun Aabhar for blessing the newlyweds!',
      whatsappClosing: 'Snehi Namaskar!',
      arrivalWelcome: 'Suswagatam! Your room details and ceremony timings are ready.',
    },
    defaultCeremonies: [
      { phaseKey: 'haldi', title: 'Halad Chadavane', dressCode: 'Yellow Cotton & Paithani Accents', isSolemnRitual: false, isPrivateByDefault: true },
      { phaseKey: 'sangeet', title: 'Sangeet & Sakhar Puda', dressCode: 'Traditional Festive', isSolemnRitual: false, isPrivateByDefault: false },
      { phaseKey: 'pheras', title: 'Muhurta & Antarpat', dressCode: 'Nauvari / Pheta Silk', isSolemnRitual: true, isPrivateByDefault: false },
    ],
  },
  {
    packKey: 'pack_bengali_roman',
    scope: 'system',
    name: 'Bengali (English Script)',
    defaultScript: 'en',
    recommendedThemeKey: 'royal_haveli',
    recommendedSacredCrest: '|| Shubho Bibaho ||',
    phrases: {
      blessingHeader: '|| Shubho Bibaho ||',
      greeting: 'Nomoshkar, {salutation} {householdName}!',
      welcomeLine: 'We warmly welcome your family to share joy, music, and blessings.',
      rsvpPrompt: 'Kindly confirm your presence and travel schedule below',
      thankYou: 'Dhonnobad for making our Shubho Bibaho truly special!',
      whatsappClosing: 'Bhalobasha & Nomoshkar!',
      arrivalWelcome: 'Shubho Agomon! Here are your stay and ceremony details.',
    },
    defaultCeremonies: [
      { phaseKey: 'haldi', title: 'Gaye Holud', dressCode: 'Shades of Turmeric & White', isSolemnRitual: false, isPrivateByDefault: true },
      { phaseKey: 'sangeet', title: 'Ashirbaad & Sangeet', dressCode: 'Tant & Jamdani Festive', isSolemnRitual: false, isPrivateByDefault: false },
      { phaseKey: 'pheras', title: 'Shubho Drishti & Saat Paak', dressCode: 'Red & White Benarasi', isSolemnRitual: true, isPrivateByDefault: false },
      { phaseKey: 'reception', title: 'Bou Bhaat Reception', dressCode: 'Silk & Pastel', isSolemnRitual: false, isPrivateByDefault: false },
    ],
  },
  {
    packKey: 'pack_south_indian_roman',
    scope: 'system',
    name: 'South Indian (English Script)',
    defaultScript: 'en',
    recommendedThemeKey: 'royal_haveli',
    recommendedSacredCrest: '|| Shubha Muhurtham ||',
    phrases: {
      blessingHeader: '|| Shubha Muhurtham ||',
      greeting: 'Vanakkam / Namaskaram, {salutation} {householdName}!',
      welcomeLine: 'With joyous hearts we invite your family to bless our sacred union.',
      rsvpPrompt: 'Kindly confirm attendance and travel details below',
      thankYou: 'Nandri / Dhanyavadalu for your warm blessings!',
      whatsappClosing: 'With warm regards & blessings',
      arrivalWelcome: 'Swagatam! Your stay room and muhurtham schedule are live below.',
    },
    defaultCeremonies: [
      { phaseKey: 'haldi', title: 'Mangala Snanam & Nalangu', dressCode: 'Haldi Yellow & Kasavu Cream', isSolemnRitual: false, isPrivateByDefault: true },
      { phaseKey: 'sangeet', title: 'Sangeet & Mehendi', dressCode: 'Festive Indo-Western', isSolemnRitual: false, isPrivateByDefault: false },
      { phaseKey: 'pheras', title: 'Kashi Yatra & Muhurtham', dressCode: 'Kanjeevaram Silk & Veshti', isSolemnRitual: true, isPrivateByDefault: false },
    ],
  },
  {
    packKey: 'pack_muslim_nikah',
    scope: 'system',
    name: 'Muslim Nikah & Walima',
    defaultScript: 'en',
    recommendedThemeKey: 'royal_haveli',
    recommendedSacredCrest: 'Bismillahir Rahmanir Rahim',
    phrases: {
      blessingHeader: 'Bismillahir Rahmanir Rahim',
      greeting: 'Assalamu Alaikum, {salutation} {householdName}!',
      welcomeLine: 'We humbly request your presence and duas at the Nikah & Walima.',
      rsvpPrompt: 'Please confirm your family attendance and travel details below',
      thankYou: 'JazakAllahu Khayran for blessing our union with your presence!',
      whatsappClosing: 'Fi Amanillah & Warm Regards',
      arrivalWelcome: 'Khush Amdeed! Your stay room and event timings are ready below.',
    },
    defaultCeremonies: [
      { phaseKey: 'haldi', title: 'Mayoun & Manjha', dressCode: 'Yellow & Marigold Festive', isSolemnRitual: false, isPrivateByDefault: true },
      { phaseKey: 'mehendi', title: 'Rasm-e-Heena (Mehendi)', dressCode: 'Emerald & Gold', isSolemnRitual: false, isPrivateByDefault: false },
      { phaseKey: 'pheras', title: 'Nikah Ceremony', dressCode: 'Ivory, Pastel & Regal Traditional', isSolemnRitual: true, isPrivateByDefault: false },
      { phaseKey: 'reception', title: 'Dawat-e-Walima', dressCode: 'Formal Evening Elegance', isSolemnRitual: false, isPrivateByDefault: false },
    ],
  },
  {
    packKey: 'pack_christian_grace',
    scope: 'system',
    name: 'Christian Wedding & Reception',
    defaultScript: 'en',
    recommendedThemeKey: 'royal_haveli',
    recommendedSacredCrest: 'In His Grace & Love',
    phrases: {
      blessingHeader: 'In His Grace & Love',
      greeting: 'Warmest blessings, {salutation} {householdName}!',
      welcomeLine: 'Together with our families, we joyfully invite you to witness our vows.',
      rsvpPrompt: 'Please confirm your attendance and travel plans below',
      thankYou: 'Thank you for sharing in our joy and blessing our new beginning!',
      whatsappClosing: 'With love and gratitude',
      arrivalWelcome: 'Welcome! Your stay details and celebration schedule are ready below.',
    },
    defaultCeremonies: [
      { phaseKey: 'haldi', title: 'Roce & Family Blessing', dressCode: 'Ivory & Pastel Florals', isSolemnRitual: false, isPrivateByDefault: true },
      { phaseKey: 'mehendi', title: 'Garden Welcome Brunch', dressCode: 'Botanical Sage & Linen', isSolemnRitual: false, isPrivateByDefault: false },
      { phaseKey: 'pheras', title: 'Holy Matrimony & Vows', dressCode: 'Formal Chapel Attire', isSolemnRitual: true, isPrivateByDefault: false },
      { phaseKey: 'reception', title: 'Candlelight Dinner & Toast', dressCode: 'Black Tie / Evening Gown', isSolemnRitual: false, isPrivateByDefault: false },
    ],
  },
  {
    packKey: 'pack_modern_en',
    scope: 'system',
    name: 'Modern Contemporary English',
    defaultScript: 'en',
    recommendedThemeKey: 'royal_haveli',
    recommendedSacredCrest: 'Together With Our Families',
    phrases: {
      blessingHeader: 'Together With Our Families',
      greeting: 'Warmest greetings, {salutation} {householdName}!',
      welcomeLine: 'We cannot wait to celebrate this weekend with you.',
      rsvpPrompt: 'Please RSVP and share your arrival schedule below',
      thankYou: 'Thank you so much for celebrating with us!',
      whatsappClosing: 'See you soon!',
      arrivalWelcome: 'Welcome! Your room assignment and schedule are ready below.',
    },
    defaultCeremonies: [
      { phaseKey: 'haldi', title: 'Welcome Poolside Brunch & Haldi', dressCode: 'Breezy Citrus & Whites', isSolemnRitual: false, isPrivateByDefault: true },
      { phaseKey: 'mehendi', title: 'Garden Mehendi', dressCode: 'Botanical Pastels', isSolemnRitual: false, isPrivateByDefault: false },
      { phaseKey: 'sangeet', title: 'Sangeet & Afterparty', dressCode: 'Midnight Glamour', isSolemnRitual: false, isPrivateByDefault: false },
      { phaseKey: 'pheras', title: 'Wedding Vows & Pheras', dressCode: 'Classic Heritage', isSolemnRitual: true, isPrivateByDefault: false },
    ],
  },
];

let inFlightPresetSeed: Promise<void> | null = null;
let systemPresetsSeededInProcess = false;

/**
 * Seeds system theme presets and regional/religious community tone packs idempotently.
 * Uses a single-flight lock so concurrent cold-start requests never contend on duplicate upserts.
 */
export async function ensureSystemPresetsSeeded(): Promise<void> {
  if (inFlightPresetSeed) {
    return inFlightPresetSeed;
  }

  inFlightPresetSeed = (async () => {
    const ThemePreset = getThemePresetModel();
    const CommunityTonePack = getCommunityTonePackModel();

    if (systemPresetsSeededInProcess) {
      const [themeCount, packCount] = await Promise.all([
        ThemePreset.countDocuments({ isSystem: true }),
        CommunityTonePack.countDocuments({ scope: 'system' }),
      ]);
      if (
        themeCount >= DEVELOPER_THEME_PRESETS.length &&
        packCount >= COMMUNITY_TONE_PACKS.length
      ) {
        return;
      }
    }

    for (const preset of DEVELOPER_THEME_PRESETS) {
      await ThemePreset.updateOne(
        { presetKey: preset.presetKey },
        { $setOnInsert: { ...preset, isSystem: true } },
        { upsert: true }
      );
    }

    for (const pack of COMMUNITY_TONE_PACKS) {
      const { recommendedThemeKey, recommendedSacredCrest, ...insertPack } = pack;
      await CommunityTonePack.updateOne(
        { packKey: pack.packKey },
        {
          $setOnInsert: insertPack,
          $set: {
            recommendedThemeKey,
            recommendedSacredCrest,
          },
        },
        { upsert: true }
      );
    }

    systemPresetsSeededInProcess = true;
  })().finally(() => {
    inFlightPresetSeed = null;
  });

  return inFlightPresetSeed;
}

/**
 * Checks Demo Wedding visibility & availability.
 * Real vs. Demo Isolation rule:
 * 1. NEVER accessible to Guests or unauthenticated outsiders (public gets 404).
 * 2. Creating or running real weddings NEVER hides or deletes the Agency's Demo Wedding;
 *    real weddings live strictly in `All Weddings` (`isDemo: false`), while Demo lives in
 *    the isolated Pre-Sale Demo Mode (`GET /planner/demo`, disabled in production by default).
 */
export async function getAgencyDemoVisibility(agencyId: string): Promise<{
  demoVisible: boolean;
  demoModeAvailable: boolean;
  reason?: string;
  activeLiveWeddingCount: number;
}> {
  const Wedding = getWeddingModelDef();
  const activeLiveWeddingCount = await Wedding.countDocuments({
    agencyId,
    isDemo: false,
    status: { $in: ['active', 'live'] },
  });
  const demoModeAvailable =
    process.env.NODE_ENV !== 'production' || process.env.ALLOW_DEMO_IN_PROD === '1';

  return {
    demoVisible: demoModeAvailable,
    demoModeAvailable,
    ...(demoModeAvailable ? {} : { reason: 'DISABLED_IN_PRODUCTION' }),
    activeLiveWeddingCount,
  };
}

const IST_OFFSET_MS = 330 * 60 * 1000;

function istTimestamp(baseUtcDayStartMs: number, dayOffset: number, hourIst: number, minuteIst = 0): Date {
  return new Date(
    baseUtcDayStartMs +
      dayOffset * 24 * 60 * 60 * 1000 +
      (hourIst * 60 + minuteIst) * 60 * 1000 -
      IST_OFFSET_MS
  );
}

const inFlightDemoWeddingSeeds = new Map<string, Promise<IWedding>>();

/**
 * Ensures an interactive 40-household, 5-ceremony, 15-room, 6-shuttle Demo Wedding exists for `agencyId`.
 * Automatically upgrades stale local dev demo seeds (non-:00/:30 IST ceremony timestamps, Room #200,
 * missing saved groups, or missing departure shuttles) while preserving the demo slug.
 * Single-flight locked per agencyId so concurrent requests never treat an in-progress seed as stale.
 */
export async function ensureDemoWeddingForAgency(agencyId: string): Promise<IWedding> {
  const key = String(agencyId);
  const existingPromise = inFlightDemoWeddingSeeds.get(key);
  if (existingPromise) {
    return existingPromise;
  }
  const run = ensureDemoWeddingForAgencyInner(key).finally(() => {
    inFlightDemoWeddingSeeds.delete(key);
  });
  inFlightDemoWeddingSeeds.set(key, run);
  return run;
}

async function ensureDemoWeddingForAgencyInner(agencyId: string): Promise<IWedding> {
  await ensureSystemPresetsSeeded();
  const Wedding = getWeddingModelDef();
  const existing = await Wedding.findOne({ agencyId, isDemo: true });
  if (existing) {
    const [groupCount, firstCeremony, departureCount, badRoom200, genericRajeshExists, gameCount, legacyDemoMedia] = await Promise.all([
      getGuestGroupModel().countDocuments({ weddingId: existing._id }),
      getCeremonyModel().findOne({ weddingId: existing._id }).sort({ sortOrder: 1 }).select('startTime').lean(),
      getTravelBatchModel().countDocuments({ weddingId: existing._id, direction: 'departure' }),
      getRoomModel().exists({ weddingId: existing._id, roomNumber: '200' }),
      getHouseholdModel().exists({ weddingId: existing._id, 'members.0.fullName': /^Rajesh / }),
      getWeddingGameModel().countDocuments({ weddingId: existing._id }),
      getMediaPostModel().exists({ weddingId: existing._id, storageKey: /^demo\// }),
    ]);

    const firstStartIstMins = firstCeremony?.startTime
      ? new Date(new Date(firstCeremony.startTime).getTime() + IST_OFFSET_MS).getUTCMinutes()
      : 1;
    const hasInvalidSlug = !/^[a-z0-9](?:[a-z0-9-]{1,61}[a-z0-9])?$/.test(
      String(existing.subdomainSlug || '')
    );
    const isStaleDemo =
      hasInvalidSlug ||
      Boolean(legacyDemoMedia) ||
      groupCount === 0 ||
      departureCount === 0 ||
      Boolean(badRoom200) ||
      Boolean(genericRajeshExists) ||
      gameCount < 4 ||
      !existing.hospitalityDirectory?.hotelDeskPhone ||
      firstStartIstMins % 30 !== 0;

    if (isStaleDemo) {
      const vis = await getAgencyDemoVisibility(agencyId);
      if (vis.demoVisible) {
        return resetDemoWeddingForAgency(
          agencyId,
          hasInvalidSlug ? undefined : existing.subdomainSlug
        );
      }
    }
    await ensureDemoContactsSeeded(agencyId, existing._id as mongoose.Types.ObjectId);
    return existing;
  }

  return seedDemoWeddingData(agencyId);
}

/**
 * Seeds 18 isolated sample Demo Contacts (`isDemo: true`) across 3 realistic source files
 * (`.vcf`, Google CSV, `.xlsx`), including 8 already linked to the Demo Wedding (`In Wedding`)
 * and 10 unpromoted (`Ready` — with 2 shared-phone couples for live grouping demos).
 * Never touches real agency contacts (`isDemo: false`).
 */
export async function ensureDemoContactsSeeded(
  agencyId: string,
  demoWeddingId: mongoose.Types.ObjectId | string
): Promise<void> {
  const WeddingContact = getWeddingContactModel();
  const existingCount = await WeddingContact.countDocuments({ agencyId, isDemo: true });
  if (existingCount > 0) return;

  const demoWidObj = new mongoose.Types.ObjectId(String(demoWeddingId));
  const existingDemoHouseholds = await getHouseholdModel()
    .find({ agencyId, weddingId: demoWidObj })
    .sort({ createdAt: 1 })
    .limit(8)
    .select('householdName salutation primaryPhoneE164 primaryEmail side guestOrigin members')
    .lean();

  const docs: Array<Record<string, any>> = [];

  // 1. 8 contacts already linked to the Udaipur Demo Wedding ("In Wedding")
  existingDemoHouseholds.forEach((hh: any, idx: number) => {
    const firstMemberName = hh.members?.[0]?.fullName || hh.householdName;
    docs.push({
      agencyId,
      fullName: firstMemberName,
      salutation: hh.salutation || 'Dear',
      phoneE164: hh.primaryPhoneE164,
      ...(hh.primaryEmail ? { email: hh.primaryEmail } : {}),
      sourceFile: idx < 4 ? 'Bride_Family_iPhone.vcf' : 'Groom_Friends_Google.csv',
      sourceType: idx < 4 ? 'vcf' : 'google_csv',
      defaultSide: hh.side || (idx < 4 ? 'bride' : 'groom'),
      defaultOrigin: hh.guestOrigin || 'outstation',
      familyTag: idx < 4 ? 'Bride Close Family' : 'Groom Inner Circle',
      isDemo: true,
      linkedWeddingIds: [demoWidObj],
    });
  });

  // 2. 10 unpromoted sample contacts ("Ready" — includes 2 shared-phone couples for live Promote & Group demos)
  const readySamples: Array<{
    fullName: string;
    salutation: string;
    phoneE164: string;
    email?: string;
    sourceFile: string;
    sourceType: 'vcf' | 'google_csv' | 'xlsx';
    defaultSide: 'bride' | 'groom' | 'both' | 'vip';
    defaultOrigin: 'local' | 'outstation' | 'nri';
    familyTag: string;
  }> = [
    {
      fullName: 'Suresh Bafna',
      salutation: 'Shri',
      phoneE164: '+919829099101',
      email: 'suresh.bafna@example.in',
      sourceFile: 'Bride_Family_iPhone.vcf',
      sourceType: 'vcf',
      defaultSide: 'bride',
      defaultOrigin: 'outstation',
      familyTag: 'Mama Side (Jaipur)',
    },
    {
      fullName: 'Kavita Bafna',
      salutation: 'Smt.',
      phoneE164: '+919829099101', // Shared phone with Suresh Bafna -> demonstrates 1-Household grouping!
      sourceFile: 'Bride_Family_iPhone.vcf',
      sourceType: 'vcf',
      defaultSide: 'bride',
      defaultOrigin: 'outstation',
      familyTag: 'Mama Side (Jaipur)',
    },
    {
      fullName: 'Dr. Vikramaditya Sen',
      salutation: 'Dr.',
      phoneE164: '+919829099102',
      email: 'vikram.sen@example.in',
      sourceFile: 'VIP_Udaipur_List.xlsx',
      sourceType: 'xlsx',
      defaultSide: 'vip',
      defaultOrigin: 'outstation',
      familyTag: 'VIP & Dignitaries',
    },
    {
      fullName: 'Aarav Singhal',
      salutation: 'Mr.',
      phoneE164: '+919829099103',
      sourceFile: 'Groom_Friends_Google.csv',
      sourceType: 'google_csv',
      defaultSide: 'groom',
      defaultOrigin: 'nri',
      familyTag: 'London College Friends',
    },
    {
      fullName: 'Rohan Kapoor',
      salutation: 'Mr.',
      phoneE164: '+919829099104',
      sourceFile: 'Groom_Friends_Google.csv',
      sourceType: 'google_csv',
      defaultSide: 'groom',
      defaultOrigin: 'outstation',
      familyTag: 'Delhi Cousins',
    },
    {
      fullName: 'Diya Kapoor',
      salutation: 'Ms.',
      phoneE164: '+919829099104', // Shared phone with Rohan Kapoor -> demonstrates 1-Household grouping!
      sourceFile: 'Groom_Friends_Google.csv',
      sourceType: 'google_csv',
      defaultSide: 'groom',
      defaultOrigin: 'outstation',
      familyTag: 'Delhi Cousins',
    },
    {
      fullName: 'Meenakshi Jhaveri',
      salutation: 'Smt.',
      phoneE164: '+919829099105',
      sourceFile: 'Bride_Family_iPhone.vcf',
      sourceType: 'vcf',
      defaultSide: 'bride',
      defaultOrigin: 'nri',
      familyTag: 'Dubai Relatives',
    },
    {
      fullName: 'Prakash Jain',
      salutation: 'Shri',
      phoneE164: '+919829099106',
      sourceFile: 'VIP_Udaipur_List.xlsx',
      sourceType: 'xlsx',
      defaultSide: 'both',
      defaultOrigin: 'local',
      familyTag: 'Udaipur Local Hosts',
    },
    {
      fullName: 'Neha & Siddharth Rao',
      salutation: 'Dear',
      phoneE164: '+919829099107',
      email: 'neha.rao@example.in',
      sourceFile: 'Groom_Friends_Google.csv',
      sourceType: 'google_csv',
      defaultSide: 'groom',
      defaultOrigin: 'outstation',
      familyTag: 'Mumbai Office Friends',
    },
    {
      fullName: 'Rajendra Chaturvedi',
      salutation: 'Shri',
      phoneE164: '+919829099108',
      sourceFile: 'VIP_Udaipur_List.xlsx',
      sourceType: 'xlsx',
      defaultSide: 'bride',
      defaultOrigin: 'local',
      familyTag: 'Udaipur Local Hosts',
    },
  ];

  for (const s of readySamples) {
    docs.push({
      agencyId,
      ...s,
      isDemo: true,
      linkedWeddingIds: [],
    });
  }

  for (const doc of docs) {
    await WeddingContact.updateOne(
      { agencyId, phoneE164: doc.phoneE164, fullName: doc.fullName },
      { $setOnInsert: doc },
      { upsert: true }
    ).catch(() => null);
  }
}

/**
 * Resets and rebuilds the Demo Wedding cleanly inside Pre-Sale Demo Mode
 * without affecting any real weddings. Disabled in production by default.
 */
export async function resetDemoWeddingForAgency(
  agencyId: string,
  preserveSlug?: string
): Promise<IWedding> {
  const vis = await getAgencyDemoVisibility(agencyId);
  if (!vis.demoModeAvailable) {
    const err: any = new Error('Demo Wedding sandbox is disabled in production.');
    err.status = 403;
    err.code = 'DEMO_DISABLED_IN_PRODUCTION';
    throw err;
  }

  const Wedding = getWeddingModelDef();
  const oldDemos = await Wedding.find({ agencyId, isDemo: true }).select('_id').lean();
  const oldIds = oldDemos.map((d) => d._id);

  if (oldIds.length > 0) {
    await Promise.all([
      getCeremonyModel().deleteMany({ weddingId: { $in: oldIds } }),
      getHouseholdModel().deleteMany({ weddingId: { $in: oldIds } }),
      getRoomModel().deleteMany({ weddingId: { $in: oldIds } }),
      getTravelBatchModel().deleteMany({ weddingId: { $in: oldIds } }),
      getInboundReplyModel().deleteMany({ weddingId: { $in: oldIds } }),
      getMediaPostModel().deleteMany({ weddingId: { $in: oldIds } }),
      getWeddingGameModel().deleteMany({ weddingId: { $in: oldIds } }),
      getCrewPassModel().deleteMany({ weddingId: { $in: oldIds } }),
      getGuestGroupModel().deleteMany({ weddingId: { $in: oldIds } }),
      getActivityLogModel().deleteMany({ weddingId: { $in: oldIds } }),
      getWeddingContactModel().deleteMany({ agencyId, isDemo: true }),
      Wedding.deleteMany({ _id: { $in: oldIds } }),
    ]);
  }

  return seedDemoWeddingData(agencyId, preserveSlug);
}

async function seedDemoWeddingData(agencyId: string, preserveSlug?: string): Promise<IWedding> {
  const ThemePreset = getThemePresetModel();
  const CommunityTonePack = getCommunityTonePackModel();
  const Wedding = getWeddingModelDef();
  const Ceremony = getCeremonyModel();
  const Household = getHouseholdModel();
  const Room = getRoomModel();
  const TravelBatch = getTravelBatchModel();
  const InboundReply = getInboundReplyModel();
  const MediaPost = getMediaPostModel();
  const WeddingGame = getWeddingGameModel();

  const preset = await ThemePreset.findOne({ presetKey: 'royal_haveli' }).lean();
  const tonePack = await CommunityTonePack.findOne({ packKey: 'pack_marwari_roman' }).lean();
  const baseSkin: IThemeTokens = preset?.ceremonySkins.pre_wedding || DEVELOPER_THEME_PRESETS[0].ceremonySkins.pre_wedding;

  const now = Date.now();
  const istNowPlus3d = new Date(now + 3 * 24 * 60 * 60 * 1000 + IST_OFFSET_MS);
  const baseUtcDayStartMs = Date.UTC(
    istNowPlus3d.getUTCFullYear(),
    istNowPlus3d.getUTCMonth(),
    istNowPlus3d.getUTCDate()
  );
  const startDate = istTimestamp(baseUtcDayStartMs, 0, 9, 0);
  const endDate = istTimestamp(baseUtcDayStartMs, 2, 23, 30);
  const idRetentionDays = 10;
  const galleryRetentionDays = 45;

  const safePreserveSlug =
    preserveSlug && /^[a-z0-9](?:[a-z0-9-]{1,61}[a-z0-9])?$/.test(preserveSlug)
      ? preserveSlug
      : undefined;
  const safeAgencyTag = agencyId.slice(-6).toLowerCase().replace(/[^a-z0-9]/g, '') || 'demo';
  const safeRandomSuffix =
    generateUrlToken(4)
      .toLowerCase()
      .replace(/[^a-z0-9]/g, '')
      .slice(0, 4) || 'live';

  const wedding = await Wedding.create({
    agencyId,
    title: 'Ananya & Kabir — Demo Royal Udaipur Wedding',
    coupleNames: {
      partner1: 'Ananya',
      partner2: 'Kabir',
      partner1Role: 'bride',
      partner2Role: 'groom',
    },
    parentsNames: {
      brideFather: 'Shri Rajeshwar Singhania',
      brideMother: 'Smt. Kavita Singhania',
      groomFather: 'Shri Devendra Malhotra',
      groomMother: 'Smt. Meenakshi Malhotra',
      brideParents: 'Smt. Kavita & Shri Rajeshwar Singhania',
      groomParents: 'Smt. Meenakshi & Shri Devendra Malhotra',
    },
    weddingMode: 'destination',
    community: 'hindu',
    venueName: 'Heritage Lake Resort Udaipur',
    venueMapUrl: 'https://maps.google.com/?q=Heritage+Lake+Resort+Udaipur',
    subdomainSlug: safePreserveSlug || `demo-${safeAgencyTag}-${safeRandomSuffix}`,
    startDate,
    endDate,
    venueCity: 'Udaipur',
    venueSetting: 'palace_fort',
    sacredCrest: '|| Shree Ganeshay Namah ||',
    hospitalityDeskPhoneE164: '+919820110001',
    hospitalityDirectory: {
      hotelDeskPhone: '+919820110001',
      transportDeskPhone: '+919820110002',
      medicalDeskPhone: '+919820110003',
      plannerConciergePhone: '+919820111222',
    },
    themeConfirmedByHost: false,
    leadPartnerName: 'Riya Kapoor',
    leadPartnerPhoneE164: '+919820111222',
    isDemo: true,
    isPublished: true,
    status: 'active',
    rsvpConfig: RSVP_SUGGESTION_PRESETS.north_indian_fusion.rsvpConfig,
    themePresetKey: 'royal_haveli',
    royalHaveliEtiquette: buildDefaultRoyalHaveliEtiquette({
      partner1: 'Ananya',
      partner2: 'Kabir',
      brideParents: 'Smt. Kavita & Shri Rajeshwar Singhania',
      groomParents: 'Smt. Meenakshi & Shri Devendra Malhotra',
      venueCity: 'Udaipur',
      sacredCrest: '|| श्री गणेशाय नमः ||',
    }),
    baseThemeTokens: baseSkin,
    postWeddingThemeTokens: preset?.ceremonySkins.post_wedding || baseSkin,
    defaultLocale: 'marwari_en',
    enabledLocales: ['marwari_en', 'hi', 'en'],
    tonePackKey: 'pack_marwari_roman',
    toneCopy: {
      default: tonePack?.phrases || COMMUNITY_TONE_PACKS[0].phrases,
      locales: {
        hi: {
          greeting: 'खम्मा घणी, {salutation} {householdName}!',
          welcomeLine: 'पधारो सा! हमारे विवाह उत्सव में आपका हार्दिक स्वागत है।',
        },
      },
    },
    idRetentionDays,
    galleryRetentionDays,
    retentionState: {
      idReminderScheduledFor: new Date(endDate.getTime() + 7 * 24 * 60 * 60 * 1000),
      idPurgeScheduledFor: new Date(endDate.getTime() + idRetentionDays * 24 * 60 * 60 * 1000),
      galleryReminderScheduledFor: new Date(endDate.getTime() + 38 * 24 * 60 * 60 * 1000),
      galleryPurgeScheduledFor: new Date(endDate.getTime() + galleryRetentionDays * 24 * 60 * 60 * 1000),
    },
  });

  // 5 Realistic IST-snapped Ceremonies (Day 1 Haldi + Mehendi, Day 2 Sangeet, Day 3 Pheras + Reception)
  const ceremonyConfigs = [
    {
      phaseKey: 'haldi' as const,
      title: 'Private Family Pithi & Mayra',
      dayOffset: 0,
      startHour: 11,
      startMinute: 0,
      durationHours: 3,
      isPrivate: true,
      isSolemnRitual: false,
      venueName: 'Zana Courtyard Pool',
      venueMode: 'in_property' as const,
      wayfindingNote: 'Exit Main Heritage Lobby via Gate B; poolside stone walkway is on the left.',
      dressCode: 'Marigold Yellows & Bandhani',
      dressColorSwatches: [
        { label: 'Marigold', hex: '#F59E0B' },
        { label: 'Sunshine', hex: '#FDE047' },
        { label: 'Ivory', hex: '#FFFBEB' },
      ],
    },
    {
      phaseKey: 'mehendi' as const,
      title: 'Sunset Mehendi & Folk Hi-Tea',
      dayOffset: 0,
      startHour: 16,
      startMinute: 30,
      durationHours: 3,
      isPrivate: false,
      isSolemnRitual: false,
      venueName: 'Lakeview Verandah',
      venueMode: 'in_property' as const,
      wayfindingNote: 'Garden Level Lawn behind Lakeview Wing; golf carts available at Porch.',
      dressCode: 'Emerald Green & Gota Patti',
      dressColorSwatches: [
        { label: 'Emerald', hex: '#15803D' },
        { label: 'Gota Gold', hex: '#B68D40' },
        { label: 'Mint Pistachio', hex: '#ECFDF5' },
      ],
    },
    {
      phaseKey: 'sangeet' as const,
      title: 'Sangeet Gala & Sufi Cocktails',
      dayOffset: 1,
      startHour: 19,
      startMinute: 30,
      durationHours: 4,
      isPrivate: false,
      isSolemnRitual: false,
      venueName: 'Darbar Ballroom',
      venueMode: 'in_property' as const,
      wayfindingNote: 'Lobby Level East Foyer — take Grand Lift or Courtyard steps beside Reception.',
      dressCode: 'Royal Indo-Western & Sequins',
      dressColorSwatches: [
        { label: 'Midnight Navy', hex: '#1E1B4B' },
        { label: 'Zari Gold', hex: '#E2B857' },
        { label: 'Lilac Shimmer', hex: '#C084FC' },
      ],
    },
    {
      phaseKey: 'pheras' as const,
      title: 'Safa, Baraat & Sacred Pheras',
      dayOffset: 2,
      startHour: 16,
      startMinute: 0,
      durationHours: 4,
      isPrivate: false,
      isSolemnRitual: true,
      venueName: 'Zenana Mahal Courtyard',
      venueMode: 'external_map' as const,
      wayfindingNote: 'Shuttle buggies depart Royal Porch from 3:30 PM; wheelchair ramp via East Arch.',
      dressCode: 'Crimson Silk & Pastel Ivory',
      dressColorSwatches: [
        { label: 'Vermilion Rose', hex: '#9F1239' },
        { label: 'Antique Saffron', hex: '#D97706' },
        { label: 'Alabaster Ivory', hex: '#FAF7F2' },
      ],
    },
    {
      phaseKey: 'reception' as const,
      title: 'Grand Reception & Dawat-e-Khas',
      dayOffset: 2,
      startHour: 20,
      startMinute: 30,
      durationHours: 3,
      isPrivate: false,
      isSolemnRitual: false,
      venueName: 'Lotus Heritage Terrace',
      venueMode: 'in_property' as const,
      wayfindingNote: 'Upper Terrace above Zenana Courtyard — take Palace Lift directly to Floor 3.',
      dressCode: 'Velvet Noir & Zari Gold',
      dressColorSwatches: [
        { label: 'Velvet Noir', hex: '#1C1917' },
        { label: 'Champagne Gold', hex: '#D4AF37' },
        { label: 'Pearl Silk', hex: '#F5F5F4' },
      ],
    },
  ];

  const ceremonies = await Ceremony.insertMany(
    ceremonyConfigs.map((cfg, idx) => {
      const start = istTimestamp(baseUtcDayStartMs, cfg.dayOffset, cfg.startHour, cfg.startMinute);
      const end = new Date(start.getTime() + cfg.durationHours * 3600 * 1000);
      const skin = preset?.ceremonySkins[cfg.phaseKey] || baseSkin;
      const isBarCeremony = cfg.phaseKey === 'sangeet' || cfg.phaseKey === 'reception';
      const isDryPureVegRitual = cfg.phaseKey === 'haldi' || cfg.phaseKey === 'pheras';
      return {
        agencyId,
        weddingId: wedding._id,
        title: cfg.title,
        phaseKey: cfg.phaseKey,
        sortOrder: idx + 1,
        startTime: start,
        endTime: end,
        preEventLeadMinutes: 120,
        delayMinutes: 0,
        state: 'scheduled',
        servesFood: true,
        servesBar: isBarCeremony,
        rsvpOverrides: {
          pureVegOnly: isDryPureVegRitual,
          barDisabled: !isBarCeremony,
          skipRsvp: false,
        },
        isPrivate: cfg.isPrivate,
        isSolemnRitual: cfg.isSolemnRitual,
        venueName: cfg.venueName,
        venueMode: cfg.venueMode,
        wayfindingNote: cfg.wayfindingNote,
        venueMapUrl: cfg.venueMode === 'external_map' ? 'https://maps.google.com/?q=Zenana+Mahal+Udaipur' : undefined,
        backupVenueName: `${cfg.venueName} Indoor Pavilion`,
        dressCode: cfg.dressCode,
        dressColorSwatches: cfg.dressColorSwatches,
        themeTokens: skin,
      };
    })
  );

  const allCeremonyIds = ceremonies.map((c) => c._id);
  const publicCeremonyIds = ceremonies.filter((c) => !c.isPrivate).map((c) => c._id);

  // Attach default customizable Invite Tiers + Hospitality & Assistance Directory cleanly to the Demo Wedding
  const demoTiers = buildStarterInviteTiersFromCeremonies(ceremonies);
  const demoHelpdeskContacts = [
    {
      contactId: 'hd_hotel_desk',
      category: 'hotel_desk',
      label: 'Hotel Check-In & Hospitality Desk',
      contactName: 'Anjali Deshmukh (Lobby Captain)',
      phoneE164: '+919820110001',
      deskLocation: 'Main Heritage Lobby — Counter 2',
      notes: 'Room keys, extra beds, early check-in lounge & hamper support',
    },
    {
      contactId: 'hd_transport',
      category: 'transport',
      label: 'Airport & Station Pickup Coordinator',
      contactName: 'Vikram Rathore (Fleet Lead)',
      phoneE164: '+919820110002',
      deskLocation: 'Palace Porch Dispatch Desk',
      notes: 'Flight/train transfers, Innovas & buggy shuttles',
    },
    {
      contactId: 'hd_medical',
      category: 'medical_wheelchair',
      label: 'Doctor On-Call & Wheelchair Assist',
      contactName: 'Dr. Kavita Joshi & Elder Care Desk',
      phoneE164: '+919820110003',
      deskLocation: 'Ground Floor Courtyard Wellness Room',
      notes: '24x7 physician on call, wheelchair & golf-cart mobility support',
    },
    {
      contactId: 'hd_planner',
      category: 'planner_desk',
      label: 'Shadow Planner & Family Concierge',
      contactName: 'Riya Kapoor (Lead Planner)',
      phoneE164: '+919820111222',
      deskLocation: 'Royal Events Control Room',
      notes: 'Ceremony timings, attire & VIP family assistance',
    },
  ];
  await Wedding.updateOne(
    { _id: wedding._id },
    {
      $set: {
        inviteTiers: demoTiers,
        venueTimezone: 'Asia/Kolkata',
        helpdeskContacts: demoHelpdeskContacts,
        hospitalityDeskPhoneE164: '+919820110001',
        allowCrewWatermarkedIdView: false,
        privacyContactEmail: 'privacy@tharoevents.dev',
        privacyContactPhoneE164: '+919820111222',
        'rsvpConfig.hotelCheckInHour': 14,
        'rsvpConfig.hotelCheckOutHour': 11,
        'rsvpConfig.hotelCheckoutNote': 'Express bag-drop is available at the Royal Lobby Concierge from 9:30 AM.',
      },
    }
  );

  // 16 Multi-Hotel / Multi-Wing Inventory Units (Suites, Lakeview Rooms & Garden Cottages with realistic wing/floor names)
  const roomSpecs = [
    { hotel: 'Heritage Lake Resort Udaipur', wing: 'Royal Courtyard', floor: '3rd Floor', num: '301', unitType: 'suite', roomType: 'suite', cap: 4, pref: 'vip', elder: false, access: false, early: true, note: 'VIP Suite near Royal Courtyard for Parents (Early-Arrival Hold)' },
    { hotel: 'Heritage Lake Resort Udaipur', wing: 'Royal Courtyard', floor: '3rd Floor', num: '302', unitType: 'suite', roomType: 'suite', cap: 4, pref: 'vip', elder: false, access: false, early: false, note: 'Bridal Suite — extra dressing mirror arranged' },
    { hotel: 'Heritage Lake Resort Udaipur', wing: 'Royal Courtyard', floor: '3rd Floor', num: '303', unitType: 'suite', roomType: 'suite', cap: 4, pref: 'vip', elder: false, access: false, early: false, note: 'Groom Parents Suite' },
    { hotel: 'Heritage Lake Resort Udaipur', wing: 'Lakeview Wing', floor: '1st Floor', num: '101', unitType: 'room', roomType: 'deluxe', cap: 3, pref: 'bride', elder: true, access: true, early: false, note: 'Ground-floor near elevator for elders' },
    { hotel: 'Heritage Lake Resort Udaipur', wing: 'Lakeview Wing', floor: '1st Floor', num: '102', unitType: 'room', roomType: 'deluxe', cap: 3, pref: 'groom', elder: true, access: true, early: false, note: 'Close to East Lift' },
    { hotel: 'Heritage Lake Resort Udaipur', wing: 'Lakeview Wing', floor: '1st Floor', num: '103', unitType: 'room', roomType: 'deluxe', cap: 3, pref: 'bride', elder: true, access: true, early: false },
    { hotel: 'Heritage Lake Resort Udaipur', wing: 'Lakeview Wing', floor: '1st Floor', num: '104', unitType: 'room', roomType: 'deluxe', cap: 3, pref: 'groom', elder: true, access: true, early: false },
    { hotel: 'Heritage Lake Resort Udaipur', wing: 'Lakeview Wing', floor: '1st Floor', num: '105', unitType: 'room', roomType: 'deluxe', cap: 3, pref: 'bride', elder: true, access: true, early: false },
    { hotel: 'Heritage Lake Resort Udaipur', wing: 'Lakeview Wing', floor: '1st Floor', num: '106', unitType: 'room', roomType: 'deluxe', cap: 3, pref: 'groom', elder: true, access: true, early: false },
    { hotel: 'Heritage Lake Resort Udaipur', wing: 'Lakeview Wing', floor: '2nd Floor', num: '201', unitType: 'room', roomType: 'deluxe', cap: 3, pref: 'bride', elder: false, access: false, early: false },
    { hotel: 'Heritage Lake Resort Udaipur', wing: 'Lakeview Wing', floor: '2nd Floor', num: '202', unitType: 'room', roomType: 'deluxe', cap: 3, pref: 'groom', elder: false, access: false, early: false },
    { hotel: 'Heritage Lake Resort Udaipur', wing: 'Lakeview Wing', floor: '2nd Floor', num: '203', unitType: 'room', roomType: 'deluxe', cap: 3, pref: 'bride', elder: false, access: false, early: false },
    { hotel: 'Heritage Lake Resort Udaipur', wing: 'Lakeview Wing', floor: '2nd Floor', num: '204', unitType: 'room', roomType: 'deluxe', cap: 3, pref: 'groom', elder: false, access: false, early: false },
    { hotel: 'Lakeview Garden Annexe', wing: 'Palace Garden Cottages', floor: 'Garden Level', num: 'G01', unitType: 'cottage', roomType: 'suite', cap: 4, pref: 'any', elder: true, access: true, early: false, note: 'Quiet garden cottage for multi-gen family' },
    { hotel: 'Lakeview Garden Annexe', wing: 'Palace Garden Cottages', floor: 'Poolside', num: 'G02', unitType: 'cottage', roomType: 'suite', cap: 4, pref: 'any', elder: false, access: false, early: false },
    { hotel: 'Lakeview Garden Annexe', wing: 'Palace Garden Cottages', floor: 'Poolside', num: 'G03', unitType: 'cottage', roomType: 'suite', cap: 4, pref: 'any', elder: false, access: false, early: false },
  ];
  const rooms = await Room.insertMany(
    roomSpecs.map((spec, i) => ({
      agencyId,
      weddingId: wedding._id,
      hotelName: spec.hotel,
      wing: spec.wing,
      floor: spec.floor,
      roomNumber: spec.num,
      unitType: spec.unitType,
      roomType: spec.roomType,
      capacity: spec.cap,
      extraBedCount: 0,
      isAccessible: spec.access,
      elderFriendly: spec.elder,
      preferredSide: spec.pref,
      earlyArrivalReserved: spec.early,
      visibility: 'available' as const,
      hamperPlaced: i < 7,
      hostPreferenceNote: spec.note,
    }))
  );

  // 40 Realistic Indian Baraati Households with diverse multi-generational names & guestOrigin tiers
  const lastNames = [
    'Verma', 'Singhania', 'Agarwal', 'Mehta', 'Patel', 'Kothari', 'Maheshwari', 'Joshi',
    'Bhandari', 'Malhotra', 'Kapoor', 'Rathore', 'Parekh', 'Shah', 'Bansal', 'Chaudhary',
    'Garg', 'Khanna', 'Desai', 'Nair', 'Reddy', 'Kulkarni', 'Sharma', 'Gupta',
    'Saxena', 'Bhatia', 'Doshi', 'Soni', 'Tandon', 'Arora', 'Chopra', 'Mittal',
    'Sethi', 'Birla', 'Poddar', 'Somani', 'Singhi', 'Kabra', 'Taparia', 'Bangur',
  ];
  const primaryFirstNames = [
    'Aarav', 'Vikramaditya', 'Nandini', 'Harshvardhan', 'Devansh', 'Suhani', 'Karan', 'Aditi',
    'Siddharth', 'Anirudh', 'Meera', 'Pranav', 'Rohan', 'Kavya', 'Arjun', 'Niharika',
    'Vivek', 'Shruti', 'Manish', 'Deepak', 'Aakash', 'Pallavi', 'Nikhil', 'Tanvi',
    'Gaurav', 'Ritu', 'Saurabh', 'Isha', 'Abhinav', 'Priyanka', 'Varun', 'Aanchal',
    'Tushar', 'Divya', 'Hemant', 'Neha', 'Raghav', 'Sakshi', 'Kunal', 'Shreya',
  ];
  const companionFirstNames = [
    'Ritika', 'Ananya', 'Mahesh', 'Gayatri', 'Pankaj', 'Pooja', 'Neha', 'Keshav',
    'Vasudha', 'Shashank', 'Radhika', 'Sneha', 'Akshita', 'Sameer', 'Payal', 'Chetan',
    'Bhavna', 'Rahul', 'Mansi', 'Kirti', 'Nidhi', 'Alok', 'Preeti', 'Harsh',
    'Swati', 'Tarun', 'Garima', 'Yash', 'Komal', 'Mohit', 'Aarti', 'Vikas',
    'Shilpa', 'Ritesh', 'Anjali', 'Sandeep', 'Kanak', 'Mayank', 'Richa', 'Ashish',
  ];
  const elderFirstNames = ['Dada Ji', 'Dadi Ji', 'Nana Ji', 'Nani Ji', 'Bua Ji', 'Tau Ji', 'Chacha Ji', 'Mausa Ji'];

  const householdDocs = lastNames.map((surname, idx) => {
    const isPrivateHaldiInvited = idx < 18;
    const invitedIds = isPrivateHaldiInvited ? allCeremonyIds : publicCeremonyIds;
    const assignedTierId = isPrivateHaldiInvited
      ? 'tier_close_family'
      : idx >= 34
      ? 'tier_wedding_reception'
      : 'tier_main_celebrations';
    const assignedScope = idx >= 36 ? 'couple' : 'sahparivar';
    const assignedSeatCap = assignedScope === 'couple' ? 2 : 6;
    const confirmed = idx < 25;
    const partial = idx >= 25 && idx < 29;
    const declined = idx >= 29 && idx < 32;
    const rsvpStatus = confirmed ? 'confirmed' : partial ? 'partial' : declined ? 'declined' : 'pending';
    const vipTier = idx < 4 ? 'vvip' : idx < 14 ? 'vip' : 'standard';
    const guestOrigin = idx >= 34 ? 'local' : idx === 2 || idx === 9 || idx === 16 ? 'nri' : 'outstation';
    const earlyArrivalRequested = idx === 12 || idx === 13;
    const phoneNum = `+9198201${String(10000 + idx).slice(-5)}`;
    const member1Id = new mongoose.Types.ObjectId();
    const member2Id = new mongoose.Types.ObjectId();
    const member3Id = new mongoose.Types.ObjectId();

    const isAudioHousehold = idx === 1 || idx === 3;
    const isTextHousehold = idx === 2 || idx === 4 || idx === 6;
    const hasChangedFollowUp = idx === 5 || idx === 7;
    const replyChannels: Array<'audio' | 'text'> = isAudioHousehold
      ? ['audio']
      : isTextHousehold || hasChangedFollowUp
      ? ['text']
      : [];

    const membersList: any[] = [
      {
        _id: member1Id,
        fullName: `${primaryFirstNames[idx]} ${surname}`,
        salutation: 'Ji',
        isPrimary: true,
        phoneE164: phoneNum,
        ageGroup: idx % 5 === 0 ? 'elder' : 'adult',
        invitedCeremonyIds: invitedIds,
        ceremonyRsvps: invitedIds.map((cid) => ({
          ceremonyId: cid,
          status: confirmed || partial ? 'attending' : declined ? 'declined' : 'pending',
        })),
        dietaryTags: idx % 3 === 0 ? ['Jain (No Onion/Garlic)'] : idx % 7 === 0 ? ['Non-Vegetarian'] : ['Vegetarian'],
        beverageChoice: idx % 3 === 0 ? 'Mocktails / Non-Alcoholic' : idx % 2 === 0 ? 'Beer & Wine' : 'Cocktails & Spirits',
        accessibilityTags: idx % 5 === 0 ? ['Wheelchair Assist'] : [],
        travelLegs:
          (confirmed || partial) && guestOrigin !== 'local'
            ? (() => {
                const batchSlot = Math.floor(idx / 3) % 4;
                const arrivalSpecs = [
                  { hour: 9, minute: 30, mode: 'flight' as const, carrier: '6E-2045', origin: 'Mumbai', gate: 'UDR Terminal 1' },
                  { hour: 10, minute: 30, mode: 'flight' as const, carrier: 'AI-471', origin: 'Delhi', gate: 'UDR Terminal 1' },
                  { hour: 11, minute: 30, mode: 'train' as const, carrier: '12964 Mewar Exp', origin: 'Jaipur', gate: 'UDZ Junction PF-1' },
                  { hour: 13, minute: 0, mode: 'flight' as const, carrier: 'UK-613', origin: 'Bengaluru', gate: 'UDR Terminal 1' },
                ];
                const spec = arrivalSpecs[batchSlot];
                const legs: any[] = [
                  {
                    direction: 'arrival',
                    mode: spec.mode,
                    carrierCode: spec.carrier,
                    arrivalTime: istTimestamp(baseUtcDayStartMs, earlyArrivalRequested ? -1 : 0, spec.hour, spec.minute),
                    originCity: spec.origin,
                    terminalOrStation: spec.gate,
                    pickupStatus: idx < 6 ? 'picked_up' : 'pending',
                  },
                ];
                if (idx < 12) {
                  const depHour = idx < 6 ? 9 : 11;
                  legs.push({
                    direction: 'departure',
                    mode: 'flight',
                    carrierCode: idx < 6 ? '6E-2046' : 'AI-472',
                    departureTime: istTimestamp(baseUtcDayStartMs, 3, depHour, 30),
                    arrivalTime: istTimestamp(baseUtcDayStartMs, 3, depHour, 30),
                    originCity: 'Udaipur',
                    terminalOrStation: 'Heritage Lake Resort Porch',
                    pickupStatus: 'pending',
                  });
                }
                return legs;
              })()
            : [],
      },
      {
        _id: member2Id,
        fullName: `${companionFirstNames[idx]} ${surname}`,
        salutation: 'Ji',
        ageGroup: 'adult',
        invitedCeremonyIds: invitedIds,
        ceremonyRsvps: invitedIds.map((cid) => ({
          ceremonyId: cid,
          status: confirmed ? 'attending' : declined ? 'declined' : 'pending',
        })),
        dietaryTags: idx % 3 === 0 ? ['Jain (No Onion/Garlic)'] : ['Vegetarian'],
        beverageChoice: idx % 2 === 0 ? 'Mocktails / Non-Alcoholic' : 'Cocktails & Spirits',
        accessibilityTags: [],
        travelLegs: [],
      },
    ];

    if (idx % 4 === 0) {
      const elderIdx = Math.floor(idx / 4) % elderFirstNames.length;
      membersList.push({
        _id: member3Id,
        fullName: idx % 8 === 0 ? `Little Ira ${surname}` : `${elderFirstNames[elderIdx]} (${surname})`,
        salutation: idx % 8 === 0 ? '' : 'Ji',
        ageGroup: idx % 8 === 0 ? 'child' : 'elder',
        invitedCeremonyIds: invitedIds,
        ceremonyRsvps: invitedIds.map((cid) => ({
          ceremonyId: cid,
          status: confirmed ? 'attending' : declined ? 'declined' : 'pending',
        })),
        dietaryTags: idx % 8 === 0 ? ['Pure Veg'] : ['Veg'],
        accessibilityTags: idx % 8 === 0 ? [] : ['Wheelchair Assist'],
        travelLegs: [],
      });
    }

    return {
      agencyId,
      weddingId: wedding._id,
      householdName: `${surname} Parivar`,
      salutation: idx % 2 === 0 ? 'Shri & Smt.' : 'Dear',
      accessToken: `${surname.toLowerCase()}-${String(100 + idx)}`,
      familyInviteCode: `${surname.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 6)}-${String(400 + idx)}`,
      inviteTierId: assignedTierId,
      inviteScope: assignedScope,
      invitedSeatCap: assignedSeatCap,
      maxMembersCap: assignedSeatCap,
      side: idx % 2 === 0 ? 'bride' : 'groom',
      vipTier,
      guestOrigin,
      earlyArrivalRequested,
      songRequest: confirmed && idx < 8 ? (idx % 2 === 0 ? 'London Thumakda' : 'Kesariya — Sangeet Medley') : undefined,
      primaryPhoneE164: phoneNum,
      preferredLocale: idx < 20 ? 'marwari_en' : 'hi',
      inviteStatus: idx < 36 ? 'sent' : 'pending',
      rsvpStatus,
      rsvpSource: isAudioHousehold ? 'whatsapp_audio' : isTextHousehold ? 'whatsapp_text' : 'portal',
      replyChannels,
      latestReplyType: isAudioHousehold ? 'audio' : isTextHousehold || hasChangedFollowUp ? 'text' : undefined,
      hasUnreviewedReply: isAudioHousehold || isTextHousehold || hasChangedFollowUp,
      lastInboundAt:
        isAudioHousehold || isTextHousehold || hasChangedFollowUp
          ? new Date(now - (idx + 1) * 1800 * 1000)
          : undefined,
      declineBlessingNote: declined
        ? 'Warmest blessings to Ananya & Kabir — unable to travel due to prior family commitments!'
        : undefined,
      elderlyFlag: idx % 5 === 0,
      accessibilityNeeds: idx % 5 === 0 ? ['Ground/1st Floor Near Lift'] : [],
      roomIds: idx < 12 ? [rooms[idx]._id] : [],
      members: membersList,
    };
  });

  const households = await Household.insertMany(householdDocs);

  // Sync first 12 rooms: 6 published (immediately visible to Guests) + 6 hidden drafts (Reveal Lock demo!)
  for (let i = 0; i < 12; i++) {
    await Room.updateOne(
      { _id: rooms[i]._id },
      {
        $set: {
          assignedHouseholdId: households[i]._id,
          visibility: i < 6 ? 'published' : 'draft_assigned',
        },
      }
    );
  }

  // Saved Broadcast Groups for Wedding Broadcast Composer
  const guestGroupModel = getGuestGroupModel();
  await guestGroupModel.create([
    {
      agencyId,
      weddingId: wedding._id,
      name: 'Bride Side VIPs & Elders',
      description: 'Priority suite & ground-floor hospitality guests from Bride side',
      kind: 'smart_filter',
      filterCriteria: { side: 'bride', vipTier: 'vvip' },
    },
    {
      agencyId,
      weddingId: wedding._id,
      name: 'Groom Side Baraatis',
      description: 'All Groom side families receiving Safa & Baraat departure timings',
      kind: 'smart_filter',
      filterCriteria: { side: 'groom', rsvpStatus: 'confirmed' },
    },
    {
      agencyId,
      weddingId: wedding._id,
      name: 'Private Haldi Inner Circle',
      description: 'Immediate family invited to Gate 1 Private Pithi & Mayra',
      kind: 'static',
      householdIds: households.slice(0, 18).map((h) => h._id),
    },
    {
      agencyId,
      weddingId: wedding._id,
      name: 'Pending RSVP Gentle Reminder',
      description: 'Invited households yet to confirm headcount or flight PNR',
      kind: 'smart_filter',
      filterCriteria: { rsvpStatus: 'pending' },
    },
  ]);

  // 4 Staggered Arrival Pickup Batches (Day 1 morning IST windows aligned with member flights/trains)
  const drivers = ['Mahendra Singh', 'Ramesh Yadav', 'Kishan Lal', 'Bhawani Singh'];
  const arrivalBatchMeta = [
    { label: 'Car #1 — Innova Crysta (6E-2045)', carrier: '6E-2045', mode: 'flight' as const, gate: 'UDR Arrival Gate 2', hour: 9, minute: 30 },
    { label: 'Car #2 — Innova Crysta (AI-471)', carrier: 'AI-471', mode: 'flight' as const, gate: 'UDR Arrival Gate 2', hour: 10, minute: 30 },
    { label: 'Car #3 — Tempo Traveller (12964 Mewar Exp)', carrier: '12964 Mewar Exp', mode: 'train' as const, gate: 'UDZ Junction PF-1 Porch', hour: 11, minute: 30 },
    { label: 'Car #4 — Innova Hycross (UK-613)', carrier: 'UK-613', mode: 'flight' as const, gate: 'UDR Arrival Gate 1', hour: 13, minute: 0 },
  ];
  for (let b = 0; b < 4; b++) {
    const slice = households.slice(b * 3, b * 3 + 3);
    const meta = arrivalBatchMeta[b];
    const winStart = istTimestamp(baseUtcDayStartMs, 0, meta.hour, meta.minute);
    const winEnd = new Date(winStart.getTime() + 45 * 60 * 1000);
    const batch = await TravelBatch.create({
      agencyId,
      weddingId: wedding._id,
      batchLabel: meta.label,
      direction: 'arrival',
      mode: meta.mode,
      carrierCode: meta.carrier,
      windowStart: winStart,
      windowEnd: winEnd,
      vehicleLabel: `Innova #${b + 1}`,
      vehiclePlate: `RJ-27-TA-${4010 + b}`,
      driverName: drivers[b],
      driverPhoneE164: `+91982900110${b}`,
      pickupGate: meta.gate,
      memberStops: slice.map((hh) => ({
        householdId: hh._id,
        memberId: hh.members[0]._id,
        travelLegId: (hh.members[0].travelLegs[0] as any)?._id || new mongoose.Types.ObjectId(),
        memberName: hh.members[0].fullName,
        householdName: hh.householdName,
        paxCount: hh.members.length,
        arrivalTime: hh.members[0].travelLegs[0]?.arrivalTime || winStart,
      })),
      status: b < 2 ? 'picked_up' : 'scheduled',
    });
    for (const hh of slice) {
      const legId = (hh.members[0].travelLegs[0] as any)?._id;
      if (legId) {
        await Household.updateOne(
          { _id: hh._id, 'members._id': hh.members[0]._id },
          { $set: { 'members.$.travelLegs.$[leg].batchId': batch._id } },
          { arrayFilters: [{ 'leg._id': legId }] }
        );
      }
    }
  }

  // 2 Post-Wedding Departure Drop-Off Shuttles (Day 4 morning IST)
  const departureSpecs = [
    { label: 'Drop-Off #1 — Airport Morning Shuttle (6E-2046)', carrier: '6E-2046', hour: 9, minute: 30, slice: households.slice(0, 3), driver: 'Pratap Singh', plate: 'RJ-27-TA-4021' },
    { label: 'Drop-Off #2 — Airport Late-Morning Shuttle (AI-472)', carrier: 'AI-472', hour: 11, minute: 30, slice: households.slice(6, 9), driver: 'Harish Meena', plate: 'RJ-27-TA-4022' },
  ];
  for (let d = 0; d < departureSpecs.length; d++) {
    const dep = departureSpecs[d];
    const depStart = istTimestamp(baseUtcDayStartMs, 3, dep.hour, dep.minute);
    const depEnd = new Date(depStart.getTime() + 45 * 60 * 1000);
    const depBatch = await TravelBatch.create({
      agencyId,
      weddingId: wedding._id,
      batchLabel: dep.label,
      direction: 'departure',
      mode: 'flight',
      carrierCode: dep.carrier,
      windowStart: depStart,
      windowEnd: depEnd,
      vehicleLabel: `Shuttle #${d + 1}`,
      vehiclePlate: dep.plate,
      driverName: dep.driver,
      driverPhoneE164: `+91982900120${d}`,
      pickupGate: 'Heritage Lake Resort Main Porch',
      memberStops: dep.slice.map((hh) => {
        const depLeg = (hh.members[0].travelLegs || []).find((l: any) => l.direction === 'departure');
        return {
          householdId: hh._id,
          memberId: hh.members[0]._id,
          travelLegId: (depLeg as any)?._id || new mongoose.Types.ObjectId(),
          memberName: hh.members[0].fullName,
          householdName: hh.householdName,
          paxCount: hh.members.length,
          arrivalTime: depLeg?.departureTime || depStart,
        };
      }),
      status: 'scheduled',
    });
    for (const hh of dep.slice) {
      const depLeg = (hh.members[0].travelLegs || []).find((l: any) => l.direction === 'departure');
      if ((depLeg as any)?._id) {
        await Household.updateOne(
          { _id: hh._id, 'members._id': hh.members[0]._id },
          { $set: { 'members.$.travelLegs.$[leg].batchId': depBatch._id } },
          { arrayFilters: [{ 'leg._id': (depLeg as any)._id }] }
        );
      }
    }
  }

  // Rich Baraati WhatsApp Inbound Replies across ALL triage buckets (2 Audio zero-download, 3 Text, 2 Changed Follow-up, 2 Unlinked numbers)
  await InboundReply.create([
    {
      agencyId,
      weddingId: wedding._id,
      householdId: households[1]._id,
      fromPhoneE164: households[1].primaryPhoneE164,
      senderProfileName: households[1].members[0].fullName,
      wamid: `wamid.demo.audio.1.${String(wedding._id)}`,
      channelPhoneNumberId: 'demo_channel',
      replyType: 'audio',
      voiceMeta: { isVoiceNote: true, mimeType: 'audio/ogg; codecs=opus', noAudioDownloadEnforced: true },
      whatsappOpenLink: `https://wa.me/${households[1].primaryPhoneE164.replace('+', '')}`,
      needsWeddingTag: false,
      isUnlinkedNumber: false,
      reviewStatus: 'unreviewed',
    },
    {
      agencyId,
      weddingId: wedding._id,
      householdId: households[3]._id,
      fromPhoneE164: households[3].primaryPhoneE164,
      senderProfileName: households[3].members[0].fullName,
      wamid: `wamid.demo.audio.2.${String(wedding._id)}`,
      channelPhoneNumberId: 'demo_channel',
      replyType: 'audio',
      voiceMeta: { isVoiceNote: true, mimeType: 'audio/ogg; codecs=opus', noAudioDownloadEnforced: true },
      whatsappOpenLink: `https://wa.me/${households[3].primaryPhoneE164.replace('+', '')}`,
      needsWeddingTag: false,
      isUnlinkedNumber: false,
      reviewStatus: 'unreviewed',
    },
    {
      agencyId,
      weddingId: wedding._id,
      householdId: households[2]._id,
      fromPhoneE164: households[2].primaryPhoneE164,
      senderProfileName: households[2].members[0].fullName,
      wamid: `wamid.demo.text.1.${String(wedding._id)}`,
      channelPhoneNumberId: 'demo_channel',
      replyType: 'text',
      textBody: 'Khamma Ghani! Hum 3 log 6E-2045 se subah 10:15 AM pahuch rahe hain, strictly Jain food please.',
      whatsappOpenLink: `https://wa.me/${households[2].primaryPhoneE164.replace('+', '')}`,
      needsWeddingTag: false,
      isUnlinkedNumber: false,
      reviewStatus: 'unreviewed',
    },
    {
      agencyId,
      weddingId: wedding._id,
      householdId: households[4]._id,
      fromPhoneE164: households[4].primaryPhoneE164,
      senderProfileName: households[4].members[0].fullName,
      wamid: `wamid.demo.text.2.${String(wedding._id)}`,
      channelPhoneNumberId: 'demo_channel',
      replyType: 'text',
      textBody: 'Namaste Beta, Patel Chacha & family confirmed for Mehendi, Sangeet & Pheras. Ground floor room near lift needed.',
      whatsappOpenLink: `https://wa.me/${households[4].primaryPhoneE164.replace('+', '')}`,
      needsWeddingTag: false,
      isUnlinkedNumber: false,
      reviewStatus: 'unreviewed',
    },
    {
      agencyId,
      weddingId: wedding._id,
      householdId: households[5]._id,
      fromPhoneE164: households[5].primaryPhoneE164,
      senderProfileName: households[5].members[0].fullName,
      wamid: `wamid.demo.followup.1.${String(wedding._id)}`,
      channelPhoneNumberId: 'demo_channel',
      replyType: 'text',
      textBody: 'Quick update: our daughter Aditi is joining AI-471 tomorrow, please add +1 plate & airport pickup seat.',
      whatsappOpenLink: `https://wa.me/${households[5].primaryPhoneE164.replace('+', '')}`,
      needsWeddingTag: false,
      isUnlinkedNumber: false,
      reviewStatus: 'unreviewed',
    },
    {
      agencyId,
      weddingId: wedding._id,
      householdId: null,
      fromPhoneE164: '+919820999801',
      senderProfileName: 'Ritu Bua (Kapoor Cousin Spouse)',
      wamid: `wamid.demo.unlinked.1.${String(wedding._id)}`,
      channelPhoneNumberId: 'demo_channel',
      replyType: 'text',
      textBody: 'Hi! Sending flight ticket from my alternate WhatsApp — we reach Udaipur at 2:30 PM.',
      whatsappOpenLink: 'https://wa.me/919820999801',
      needsWeddingTag: false,
      isUnlinkedNumber: true,
      reviewStatus: 'unreviewed',
    },
    {
      agencyId,
      weddingId: wedding._id,
      householdId: null,
      fromPhoneE164: '+919820999802',
      senderProfileName: 'Aarav Rathore (Groom Friend)',
      wamid: `wamid.demo.unlinked.2.${String(wedding._id)}`,
      channelPhoneNumberId: 'demo_channel',
      replyType: 'audio',
      voiceMeta: { isVoiceNote: true, mimeType: 'audio/ogg; codecs=opus', noAudioDownloadEnforced: true },
      whatsappOpenLink: 'https://wa.me/919820999802',
      needsWeddingTag: false,
      isUnlinkedNumber: true,
      reviewStatus: 'unreviewed',
    },
  ]);

  // Sample BTS Stories, Feed Moments & Blessings
  const storyExpiresAt = new Date(Date.now() + 24 * 3600 * 1000);
  await MediaPost.create([
    {
      agencyId,
      weddingId: wedding._id,
      ceremonyId: ceremonies[1]._id,
      authorType: 'content_creator',
      authorName: 'Studio Udaipur BTS',
      mediaType: 'story_video',
      storyTitle: 'Mandap Floral Setup',
      storageKey: `wedding/${String(agencyId)}/${String(wedding._id)}/bts_media/bts-mandap-setup.mp4`,
      mimeType: 'video/mp4',
      caption: 'Sunset mandap floral reveal preview from Lakeview courtyard!',
      moderationStatus: 'published',
      expiresAt: storyExpiresAt,
      reactions: { heart: 14, fire: 9, pray: 4 },
    },
    {
      agencyId,
      weddingId: wedding._id,
      ceremonyId: ceremonies[2]._id,
      authorType: 'content_creator',
      authorName: 'DJ & Sangeet Crew',
      mediaType: 'story_video',
      storyTitle: 'Sangeet Soundcheck',
      storageKey: `wedding/${String(agencyId)}/${String(wedding._id)}/bts_media/sangeet-rehearsal.mp4`,
      mimeType: 'video/mp4',
      caption: 'Family choreo rehearsal lighting check in Darbar Ballroom!',
      moderationStatus: 'published',
      expiresAt: storyExpiresAt,
      reactions: { heart: 21, fire: 12, pray: 2 },
    },
    {
      agencyId,
      weddingId: wedding._id,
      ceremonyId: ceremonies[1]._id,
      authorType: 'content_creator',
      authorName: 'Ananya & Kabir Feed',
      mediaType: 'photo',
      isOfficialHighlight: true,
      storageKey: `wedding/${String(agencyId)}/${String(wedding._id)}/bts_media/mehendi-courtyard.jpg`,
      mimeType: 'image/jpeg',
      caption: 'Fresh marigold garlands & lake breeze ahead of Sunset Mehendi.',
      moderationStatus: 'published',
      reactions: { heart: 28, fire: 7, pray: 6 },
    },
    {
      agencyId,
      weddingId: wedding._id,
      ceremonyId: ceremonies[3]._id,
      authorType: 'guest',
      authorHouseholdId: households[0]._id,
      authorName: `${households[0].householdName}`,
      mediaType: 'photo',
      storageKey: `wedding/${String(agencyId)}/${String(wedding._id)}/guest_uploads/guest-welcome-hamper.jpg`,
      mimeType: 'image/jpeg',
      caption: 'Touchdown in Udaipur! Thank you Singhania & Malhotra families for the sweetest room hamper.',
      moderationStatus: 'published',
      reactions: { heart: 19, fire: 4, pray: 5 },
    },
  ]);

  // 4 Interactive Demo Wedding Games + Seeded Responses for Live Leaderboard
  const sampleResponses = (baseScore: number) =>
    households.slice(0, 8).map((hh, i) => ({
      householdId: hh._id,
      memberName: hh.members[0].fullName,
      answers: { q1: i % 3 },
      score: baseScore + ((8 - i) * 5),
      submittedAt: new Date(now - (i + 1) * 1200 * 1000),
    }));

  await WeddingGame.create([
    {
      agencyId,
      weddingId: wedding._id,
      ceremonyId: ceremonies[2]._id,
      type: 'trivia',
      title: 'How Well Do You Know Ananya & Kabir?',
      isEnabled: true,
      lockedDuringSolemnRitual: true,
      questions: [
        {
          questionId: 'q1',
          prompt: 'Where did Ananya & Kabir first meet?',
          options: ['Mumbai Coffee Shop', 'Jaipur Literature Fest', 'Bengaluru Office'],
          correctOptionIndex: 1,
        },
        {
          questionId: 'q2',
          prompt: 'Where did Kabir propose to Ananya?',
          options: ['Gulmarg Gondola', 'Udaipur Lake Pichola', 'Alibaug Sunset Pier'],
          correctOptionIndex: 1,
        },
        {
          questionId: 'q3',
          prompt: 'Which song will definitely bring both families onto the floor?',
          options: ['London Thumakda', 'Badtameez Dil', 'Kesariya'],
          correctOptionIndex: 0,
        },
      ],
      responses: sampleResponses(10),
    },
    {
      agencyId,
      weddingId: wedding._id,
      ceremonyId: ceremonies[1]._id,
      type: 'bingo',
      title: 'Shaadi Moment Bingo (3x3)',
      isEnabled: true,
      lockedDuringSolemnRitual: true,
      bingoTiles: [
        { tileId: 'b1', label: 'Found an Aunty in sunglasses indoors' },
        { tileId: 'b2', label: 'Caught Uncle practicing Baraat step' },
        { tileId: 'b3', label: 'Selfie with the Couple' },
        { tileId: 'b4', label: 'Jalebi / Chaat second helping' },
        { tileId: 'b5', label: 'Bride & Groom happy tear moment' },
        { tileId: 'b6', label: 'Spotted matching family outfits' },
        { tileId: 'b7', label: 'Zero-phone Pheras blessing' },
        { tileId: 'b8', label: 'Dhol player steals the spotlight' },
        { tileId: 'b9', label: 'Late-night chai at the courtyard' },
      ],
      responses: households.slice(0, 6).map((hh, i) => ({
        householdId: hh._id,
        memberName: hh.members[0].fullName,
        answers: { b1: true, b2: true, b3: i % 2 === 0, b5: true },
        score: i % 2 === 0 ? 65 : 30,
        submittedAt: new Date(now - (i + 2) * 900 * 1000),
      })),
    },
    {
      agencyId,
      weddingId: wedding._id,
      ceremonyId: ceremonies[3]._id,
      type: 'predictions',
      title: 'Sangeet & Baraat Predictions',
      isEnabled: true,
      lockedDuringSolemnRitual: true,
      questions: [
        {
          questionId: 'p1',
          prompt: 'Which side will win the Sangeet dance-off?',
          options: ['Bride Squad (#TeamAnanya)', 'Ladkewale (#TeamKabir)', 'Grand Tie!'],
        },
        {
          questionId: 'p2',
          prompt: 'Who cries happy tears first during the Vidaai?',
          options: ['Kabir', 'Ananya’s Dad', 'Bridesmaids & Brothers'],
        },
      ],
      responses: sampleResponses(10),
    },
    {
      agencyId,
      weddingId: wedding._id,
      ceremonyId: ceremonies[2]._id,
      type: 'this_or_that',
      title: 'This or That: Couple Edition',
      isEnabled: true,
      lockedDuringSolemnRitual: false,
      questions: [
        {
          questionId: 'tot1',
          prompt: 'Late-night post-Sangeet craving?',
          options: ['Kadak Masala Chai + Pakora', 'Filter Coffee + Tiramisu'],
        },
        {
          questionId: 'tot2',
          prompt: 'Who takes longer to get ready?',
          options: ['Always Kabir (hair check!)', 'Ananya (kalire & dupatta pin)'],
        },
        {
          questionId: 'tot3',
          prompt: 'Dream honeymoon vibe?',
          options: ['Swiss Alps Chalet', 'Amalfi Coast Yacht'],
        },
      ],
      responses: sampleResponses(10),
    },
  ]);

  // Manual Host/Planner concierge announcements for Guest Updates Bell
  await getActivityLogModel().create([
    {
      agencyId,
      weddingId: wedding._id,
      actorRole: 'planner',
      actorName: 'Riya Kapoor (Lead Planner)',
      action: 'guest.announcement',
      summary: 'Welcome to Udaipur! Airport buggy shuttles & welcome drinks await you at the Royal Porch.',
      entityType: 'wedding',
      entityId: String(wedding._id),
      hostVisible: true,
    },
    {
      agencyId,
      weddingId: wedding._id,
      actorRole: 'host',
      actorName: 'Singhania & Malhotra Families',
      action: 'guest.announcement',
      summary: 'Evening reminder: Carry a warm shawl for Sunset Mehendi & Sufi Sangeet by the lakeside lawns.',
      entityType: 'wedding',
      entityId: String(wedding._id),
      hostVisible: true,
    },
  ]);

  // Sample demo Host user bound to this demo wedding
  const hostPhone = '+919820000999';
  const existingHost = await getWeddingUserModel().findOne({ agencyId, role: 'host', phoneE164: hostPhone });
  if (existingHost) {
    if (!existingHost.allowedWeddingIds.some((id) => String(id) === String(wedding._id))) {
      existingHost.allowedWeddingIds.push(wedding._id);
      await existingHost.save();
    }
  } else {
    await getWeddingUserModel().create({
      agencyId,
      role: 'host',
      name: 'Singhania Parents (Demo Host)',
      phoneE164: hostPhone,
      allowedWeddingIds: [wedding._id],
    });
  }

  // Sample 72h crew passes (PIN 1234) across Airport, Hotel Desk, Ceremony Runner & BTS Creator
  const crewExpiry = new Date(Date.now() + 72 * 3600 * 1000);
  const crewCreatorId = new mongoose.Types.ObjectId();
  await getCrewPassModel().create([
    {
      agencyId,
      weddingId: wedding._id,
      role: 'airport_desk',
      label: 'UDR Airport Runner Team (Demo)',
      passToken: `demo-crew-airport-${generateUrlToken(5)}`,
      pinRequired: true,
      pinHash: hashWeddingSecret('1234', 'crew_pin_v1'),
      createdByRole: 'planner',
      createdByUserId: crewCreatorId,
      expiresAt: crewExpiry,
    },
    {
      agencyId,
      weddingId: wedding._id,
      role: 'hotel_desk',
      label: 'Heritage Resort Check-In & Hamper Desk (Demo)',
      passToken: `demo-crew-hotel-${generateUrlToken(5)}`,
      pinRequired: true,
      pinHash: hashWeddingSecret('1234', 'crew_pin_v1'),
      assignedHotelNames: ['Heritage Lake Resort Udaipur'],
      createdByRole: 'planner',
      createdByUserId: crewCreatorId,
      expiresAt: crewExpiry,
    },
    {
      agencyId,
      weddingId: wedding._id,
      role: 'ceremony_runner',
      label: 'Darbar & Zenana Stage Runner (Demo)',
      passToken: `demo-crew-stage-${generateUrlToken(5)}`,
      pinRequired: true,
      pinHash: hashWeddingSecret('1234', 'crew_pin_v1'),
      assignedCeremonyIds: [ceremonies[2]._id, ceremonies[3]._id],
      createdByRole: 'planner',
      createdByUserId: crewCreatorId,
      expiresAt: crewExpiry,
    },
    {
      agencyId,
      weddingId: wedding._id,
      role: 'bts_uploader',
      label: 'Studio Udaipur BTS Creator (Demo)',
      passToken: `demo-crew-bts-${generateUrlToken(5)}`,
      pinRequired: true,
      pinHash: hashWeddingSecret('1234', 'crew_pin_v1'),
      createdByRole: 'planner',
      createdByUserId: crewCreatorId,
      expiresAt: crewExpiry,
    },
  ]);

  await ensureDemoContactsSeeded(agencyId, wedding._id as mongoose.Types.ObjectId);
  return wedding;
}

/**
 * Ensures Demo Wedding routes never leak to non-demo public surfaces while remaining
 * safely accessible to authorized agency Planners/Hosts in Pre-Sale Demo Mode even
 * when real weddings exist.
 */
export async function assertWeddingVisibleForRole(
  wedding: IWedding,
  role: 'planner' | 'host' | 'guest' | 'crew'
): Promise<void> {
  if (!wedding.isDemo) return;

  if (role === 'guest') {
    const err: any = new Error('Not found.');
    err.status = 404;
    throw err;
  }

  const vis = await getAgencyDemoVisibility(String(wedding.agencyId));
  if (!vis.demoModeAvailable) {
    const err: any = new Error('Demo Wedding sandbox is disabled in production.');
    err.status = 403;
    err.code = 'DEMO_DISABLED_IN_PRODUCTION';
    throw err;
  }
}
