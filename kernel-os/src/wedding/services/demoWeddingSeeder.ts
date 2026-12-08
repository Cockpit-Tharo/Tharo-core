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
import { generateUrlToken, hashWeddingSecret } from '../utils/cryptoUtils';
import {
  buildStarterInviteTiersFromCeremonies,
  RSVP_SUGGESTION_PRESETS,
} from '../data/rsvpSuggestionRegistry';

const DEVELOPER_THEME_PRESETS = [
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
];

const COMMUNITY_TONE_PACKS = [
  {
    packKey: 'pack_marwari_roman',
    scope: 'system',
    name: 'Marwari / North Indian (Hinglish)',
    defaultScript: 'en',
    recommendedThemeKey: 'royal_rajasthani',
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
    recommendedThemeKey: 'jain_sangam',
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
    recommendedThemeKey: 'heritage_courtyard',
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
    recommendedThemeKey: 'anand_karaj',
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
    recommendedThemeKey: 'heritage_courtyard',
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
    recommendedThemeKey: 'heritage_courtyard',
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
    recommendedThemeKey: 'south_indian_gold',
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
    recommendedThemeKey: 'classic_nikah',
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
    recommendedThemeKey: 'christian_grace',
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
    recommendedThemeKey: 'minimal_ivory',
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

/**
 * Seeds system theme presets and regional/religious community tone packs idempotently.
 */
export async function ensureSystemPresetsSeeded(): Promise<void> {
  const ThemePreset = getThemePresetModel();
  const CommunityTonePack = getCommunityTonePackModel();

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
}

/**
 * Checks Demo Wedding visibility & lock state per locked rules:
 * 1. NEVER accessible to Guests or unauthenticated outsiders.
 * 2. Automatically hidden & locked for Planner/Host whenever the agency has an active/live non-demo wedding.
 */
export async function getAgencyDemoVisibility(agencyId: string): Promise<{
  demoVisible: boolean;
  reason?: string;
  activeLiveWeddingCount: number;
}> {
  const Wedding = getWeddingModelDef();
  const activeLiveWeddingCount = await Wedding.countDocuments({
    agencyId,
    isDemo: false,
    status: { $in: ['active', 'live'] },
  });

  if (activeLiveWeddingCount > 0) {
    return {
      demoVisible: false,
      reason: 'AUTO_HIDDEN_LIVE_WEDDING_RUNNING',
      activeLiveWeddingCount,
    };
  }

  return {
    demoVisible: true,
    activeLiveWeddingCount: 0,
  };
}

/**
 * Ensures an interactive 40-household, 4-ceremony, 15-room, 4-batch Demo Wedding exists for `agencyId`.
 */
export async function ensureDemoWeddingForAgency(agencyId: string): Promise<IWedding> {
  await ensureSystemPresetsSeeded();
  const Wedding = getWeddingModelDef();
  const existing = await Wedding.findOne({ agencyId, isDemo: true });
  if (existing) {
    // Upgrade legacy sparse demo seed (missing saved broadcast groups) if demo is currently visible
    const groupCount = await getGuestGroupModel().countDocuments({ weddingId: existing._id });
    if (groupCount === 0) {
      const vis = await getAgencyDemoVisibility(agencyId);
      if (vis.demoVisible) {
        return resetDemoWeddingForAgency(agencyId);
      }
    }
    return existing;
  }

  return seedDemoWeddingData(agencyId);
}

/**
 * Resets and rebuilds the Demo Wedding cleanly (refused if a live real wedding is active).
 */
export async function resetDemoWeddingForAgency(agencyId: string): Promise<IWedding> {
  const vis = await getAgencyDemoVisibility(agencyId);
  if (!vis.demoVisible) {
    const err: any = new Error(
      'Demo Wedding is automatically hidden and locked while an active/live real wedding is running.'
    );
    err.status = 409;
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
      Wedding.deleteMany({ _id: { $in: oldIds } }),
    ]);
  }

  return seedDemoWeddingData(agencyId);
}

async function seedDemoWeddingData(agencyId: string): Promise<IWedding> {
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

  const preset = await ThemePreset.findOne({ presetKey: 'royal_rajasthani' }).lean();
  const tonePack = await CommunityTonePack.findOne({ packKey: 'pack_marwari_roman' }).lean();
  const baseSkin: IThemeTokens = preset?.ceremonySkins.pre_wedding || DEVELOPER_THEME_PRESETS[0].ceremonySkins.pre_wedding;

  const now = Date.now();
  const startDate = new Date(now + 3 * 24 * 60 * 60 * 1000);
  const endDate = new Date(now + 5 * 24 * 60 * 60 * 1000);
  const idRetentionDays = 10;
  const galleryRetentionDays = 45;

  const wedding = await Wedding.create({
    agencyId,
    title: 'Ananya & Kabir — Demo Royal Udaipur Wedding',
    coupleNames: { partner1: 'Ananya', partner2: 'Kabir' },
    subdomainSlug: `demo-${agencyId.slice(-6)}-${generateUrlToken(2).toLowerCase()}`,
    startDate,
    endDate,
    venueCity: 'Udaipur',
    venueSetting: 'palace_fort',
    sacredCrest: '|| Shree Ganeshay Namah ||',
    hospitalityDeskPhoneE164: '+919820000100',
    isDemo: true,
    isPublished: true,
    status: 'active',
    rsvpConfig: RSVP_SUGGESTION_PRESETS.north_indian_fusion.rsvpConfig,
    themePresetKey: 'royal_rajasthani',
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

  // 5 Ceremonies (Baraati-style full itinerary: Haldi private Gate 1 + Mehendi + Sangeet + Baraat & Pheras solemn ritual + Reception)
  const ceremonyConfigs = [
    { phaseKey: 'haldi' as const, title: 'Private Family Pithi & Mayra', offsetHours: 6, isPrivate: true, isSolemnRitual: false, venueName: 'Zana Courtyard Pool', dressCode: 'Marigold Yellows & Bandhani' },
    { phaseKey: 'mehendi' as const, title: 'Sunset Mehendi & Folk Hi-Tea', offsetHours: 14, isPrivate: false, isSolemnRitual: false, venueName: 'Lakeview Verandah', dressCode: 'Emerald Green & Gota Patti' },
    { phaseKey: 'sangeet' as const, title: 'Sangeet Gala & Sufi Cocktails', offsetHours: 32, isPrivate: false, isSolemnRitual: false, venueName: 'Darbar Ballroom', dressCode: 'Royal Indo-Western & Sequins' },
    { phaseKey: 'pheras' as const, title: 'Safai, Baraat & Sacred Pheras', offsetHours: 54, isPrivate: false, isSolemnRitual: true, venueName: 'Zenana Mahal Courtyard', dressCode: 'Crimson Silk & Pastel Ivory' },
    { phaseKey: 'reception' as const, title: 'Grand Reception & Dawat-e-Khas', offsetHours: 64, isPrivate: false, isSolemnRitual: false, venueName: 'Lotus Heritage Terrace', dressCode: 'Velvet Noir & Zari Gold' },
  ];

  const ceremonies = await Ceremony.insertMany(
    ceremonyConfigs.map((cfg, idx) => {
      const start = new Date(startDate.getTime() + cfg.offsetHours * 3600 * 1000);
      const end = new Date(start.getTime() + 4 * 3600 * 1000);
      const skin = preset?.ceremonySkins[cfg.phaseKey] || baseSkin;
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
        isPrivate: cfg.isPrivate,
        isSolemnRitual: cfg.isSolemnRitual,
        venueName: cfg.venueName,
        venueMapUrl: 'https://maps.google.com/?q=Udaipur+Palace',
        backupVenueName: `${cfg.venueName} Indoor Pavilion`,
        dressCode: cfg.dressCode,
        themeTokens: skin,
      };
    })
  );

  const allCeremonyIds = ceremonies.map((c) => c._id);
  const publicCeremonyIds = ceremonies.filter((c) => !c.isPrivate).map((c) => c._id);

  // Attach default customizable Invite Tiers cleanly to the Demo Wedding
  const demoTiers = buildStarterInviteTiersFromCeremonies(ceremonies);
  await Wedding.updateOne({ _id: wedding._id }, { $set: { inviteTiers: demoTiers } });

  // 15 Hotel Rooms
  const roomDocs = [];
  for (let i = 1; i <= 15; i++) {
    const isVip = i <= 3;
    const floor = isVip ? 3 : i <= 9 ? 1 : 2;
    roomDocs.push({
      agencyId,
      weddingId: wedding._id,
      hotelName: 'Heritage Lake Resort Udaipur',
      wing: isVip ? 'vip' : i % 2 === 0 ? 'bride' : 'groom',
      floor,
      roomNumber: `${floor}0${i % 10}`,
      roomType: isVip ? 'suite' : 'deluxe',
      capacity: isVip ? 4 : 3,
      extraBedCount: 0,
      isAccessible: floor === 1,
      visibility: 'available' as const,
      hamperPlaced: i <= 7,
      hostPreferenceNote:
        i === 1
          ? 'VIP Suite near Royal Courtyard for Parents'
          : i === 4
          ? 'Ground-floor near elevator for Dada-Dadi'
          : undefined,
    });
  }
  const rooms = await Room.insertMany(roomDocs);

  // 40 Realistic Indian Baraati Households (Bride & Groom sides, Elders, VIPs, Jain/Veg/Non-Veg mix, Flight & Train arrivals)
  const lastNames = [
    'Verma', 'Singhania', 'Agarwal', 'Mehta', 'Patel', 'Kothari', 'Maheshwari', 'Joshi',
    'Bhandari', 'Malhotra', 'Kapoor', 'Rathore', 'Parekh', 'Shah', 'Bansal', 'Chaudhary',
    'Garg', 'Khanna', 'Desai', 'Nair', 'Reddy', 'Kulkarni', 'Sharma', 'Gupta',
    'Saxena', 'Bhatia', 'Doshi', 'Soni', 'Tandon', 'Arora', 'Chopra', 'Mittal',
    'Sethi', 'Birla', 'Poddar', 'Somani', 'Singhi', 'Kabra', 'Taparia', 'Bangur',
  ];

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
    const phoneNum = `+9198201${String(10000 + idx).slice(-5)}`;
    const member1Id = new mongoose.Types.ObjectId();
    const member2Id = new mongoose.Types.ObjectId();

    const isAudioHousehold = idx === 1 || idx === 3;
    const isTextHousehold = idx === 2 || idx === 4 || idx === 6;
    const hasChangedFollowUp = idx === 5 || idx === 7;
    const replyChannels: Array<'audio' | 'text'> = isAudioHousehold
      ? ['audio']
      : isTextHousehold || hasChangedFollowUp
      ? ['text']
      : [];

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
      blessingNote: declined
        ? 'Warmest blessings to Ananya & Kabir — unable to travel due to prior family commitments!'
        : undefined,
      elderlyFlag: idx % 5 === 0,
      accessibilityNeeds: idx % 5 === 0 ? ['Ground/1st Floor Near Lift'] : [],
      roomIds: idx < 12 ? [rooms[idx]._id] : [],
      members: [
        {
          _id: member1Id,
          fullName: `Rajesh ${surname}`,
          salutation: 'Ji',
          phoneE164: phoneNum,
          ageGroup: idx % 5 === 0 ? 'elder' : 'adult',
          invitedCeremonyIds: invitedIds,
          ceremonyRsvps: invitedIds.map((cid) => ({
            ceremonyId: cid,
            status: confirmed || partial ? 'attending' : declined ? 'declined' : 'pending',
          })),
          dietaryTags: idx % 3 === 0 ? ['Jain'] : idx % 7 === 0 ? ['Non-Vegetarian'] : ['Vegetarian'],
          accessibilityTags: idx % 5 === 0 ? ['Wheelchair Assist'] : [],
          travelLegs:
            confirmed || partial
              ? [
                  {
                    direction: 'arrival',
                    mode: idx % 4 === 0 ? 'train' : 'flight',
                    carrierCode:
                      idx % 4 === 0 ? '12964 Mewar Exp' : idx % 2 === 0 ? '6E-2045' : 'AI-471',
                    arrivalTime: new Date(startDate.getTime() - (2 + (idx % 4)) * 3600 * 1000),
                    originCity: idx % 3 === 0 ? 'Jaipur' : idx % 2 === 0 ? 'Mumbai' : 'Delhi',
                    terminalOrStation: idx % 4 === 0 ? 'UDZ Junction PF-1' : 'UDR Terminal 1',
                    pickupStatus: idx < 6 ? 'picked_up' : 'pending',
                  },
                ]
              : [],
        },
        {
          _id: member2Id,
          fullName: `Sunita ${surname}`,
          salutation: 'Ji',
          ageGroup: 'adult',
          invitedCeremonyIds: invitedIds,
          ceremonyRsvps: invitedIds.map((cid) => ({
            ceremonyId: cid,
            status: confirmed ? 'attending' : declined ? 'declined' : 'pending',
          })),
          dietaryTags: idx % 3 === 0 ? ['Jain'] : ['Vegetarian'],
          accessibilityTags: [],
          travelLegs: [],
        },
      ],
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

  // 4 Pickup Batches
  const drivers = ['Mahendra Singh', 'Ramesh Yadav', 'Kishan Lal', 'Bhawani Singh'];
  for (let b = 0; b < 4; b++) {
    const slice = households.slice(b * 3, b * 3 + 3);
    await TravelBatch.create({
      agencyId,
      weddingId: wedding._id,
      batchLabel: `Car #${b + 1} — Innova Crysta (${b % 2 === 0 ? '6E-2045' : 'AI-471'})`,
      direction: 'arrival',
      mode: 'flight',
      carrierCode: b % 2 === 0 ? '6E-2045' : 'AI-471',
      windowStart: new Date(startDate.getTime() - 3 * 3600 * 1000),
      windowEnd: new Date(startDate.getTime() - 2 * 3600 * 1000),
      vehicleLabel: `Innova #${b + 1}`,
      vehiclePlate: `RJ-27-TA-${4010 + b}`,
      driverName: drivers[b],
      driverPhoneE164: `+91982900110${b}`,
      pickupGate: 'UDR Gate 2',
      memberStops: slice.map((hh) => ({
        householdId: hh._id,
        memberId: hh.members[0]._id,
        travelLegId: (hh.members[0].travelLegs[0] as any)?._id || new mongoose.Types.ObjectId(),
        memberName: hh.members[0].fullName,
        householdName: hh.householdName,
        paxCount: hh.members.length,
        arrivalTime: hh.members[0].travelLegs[0]?.arrivalTime || startDate,
      })),
      status: b < 2 ? 'picked_up' : 'scheduled',
    });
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

  // Sample BTS Posts & Games
  await MediaPost.create([
    {
      agencyId,
      weddingId: wedding._id,
      ceremonyId: ceremonies[1]._id,
      authorType: 'content_creator',
      authorName: 'Studio Udaipur BTS',
      mediaType: 'story_video',
      storageKey: `demo/${String(wedding._id)}/bts-mandap-setup.mp4`,
      mimeType: 'video/mp4',
      caption: 'Sunset mandap floral reveal preview!',
      moderationStatus: 'published',
      reactions: { heart: 14, fire: 9, pray: 4 },
    },
  ]);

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
      ],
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

  // Sample 72h crew passes (PIN 1234) — Airport Runner + Hotel Check-In & Hamper Desk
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
      createdByRole: 'planner',
      createdByUserId: crewCreatorId,
      expiresAt: crewExpiry,
    },
  ]);

  return wedding;
}

/**
 * Ensures Demo Wedding routes never leak to non-demo public surfaces or during active real weddings.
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
  if (!vis.demoVisible) {
    const err: any = new Error(
      'Demo Wedding is automatically hidden and locked while a real wedding is active or live.'
    );
    err.status = 403;
    err.code = 'DEMO_AUTO_HIDDEN';
    throw err;
  }
}
