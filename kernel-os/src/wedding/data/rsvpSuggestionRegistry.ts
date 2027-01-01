import type {
  GuestRsvpSectionKey,
  IDietaryOptionConfig,
  IFunctionGroupConfig,
  IHospQuestionConfig,
  IWeddingRsvpConfig,
  PlannerRsvpCanvasKey,
  WeddingCommunity,
} from '../models/Wedding';

export type RsvpSuggestionPresetKey =
  | 'jain_strict'
  | 'pure_veg_marwari_gujarati'
  | 'north_indian_fusion'
  | 'muslim_nikah'
  | 'south_indian_coastal'
  | 'christian_grace'
  | 'custom_blank';

export interface RsvpSuggestionPresetInfo {
  presetKey: RsvpSuggestionPresetKey;
  label: string;
  subtitle: string;
  rsvpConfig: IWeddingRsvpConfig;
  functionGroupTemplates: Array<{
    key: string;
    label: string;
    description: string;
    ceremonyMatchMode: 'all' | 'main' | 'wedding_reception' | 'reception_only';
    defaultInviteScope: 'individual' | 'couple' | 'sahparivar' | 'named_only';
    defaultSeatCap: number;
    questionVisibility: {
      showStayNeeded: boolean;
      showTravelArrival: boolean;
      showAccessibility: boolean;
    };
  }>;
}

const DEFAULT_HOSPITALITY_QUESTIONS: IHospQuestionConfig[] = [
  {
    key: 'stay_needed',
    label: 'Hotel / Accommodation Needed',
    type: 'boolean',
    required: false,
    enabled: true,
    pageGroup: 'travel_stay',
    sortOrder: 1,
  },
  {
    key: 'arrival_travel',
    label: 'Flight / Train Arrival Details',
    type: 'text',
    required: false,
    enabled: true,
    pageGroup: 'travel_stay',
    sortOrder: 2,
  },
  {
    key: 'wheelchair_assist',
    label: 'Senior / Wheelchair Mobility Support',
    type: 'boolean',
    required: false,
    enabled: true,
    pageGroup: 'travel_stay',
    sortOrder: 3,
  },
  {
    key: 'baby_crib',
    label: 'Baby Crib / High Chair Needed',
    type: 'boolean',
    required: false,
    enabled: false,
    pageGroup: 'travel_stay',
    sortOrder: 4,
  },
  {
    key: 'song_request',
    label: 'Song Request for Sangeet / DJ',
    type: 'text',
    required: false,
    enabled: false,
    pageGroup: 'attendance',
    sortOrder: 5,
  },
];

export const DEFAULT_MEAL_TAGS = ['Veg', 'Non-Veg', 'Jain'] as const;

export interface ICommunityCeremonyTemplate {
  phaseKey: 'haldi' | 'mehendi' | 'sangeet' | 'pheras' | 'reception' | 'custom';
  title: string;
  dayOffset: number;
  startHour: number;
  startMinute: number;
  durationHours: number;
  isPrivate?: boolean;
  isSolemnRitual?: boolean;
  dressCode: string;
}

export const CEREMONY_TEMPLATES_BY_COMMUNITY: Record<WeddingCommunity, ICommunityCeremonyTemplate[]> = {
  hindu: [
    { phaseKey: 'haldi', title: 'Haldi & Mayra', dayOffset: 0, startHour: 10, startMinute: 30, durationHours: 3, isPrivate: true, dressCode: 'Marigold Yellows' },
    { phaseKey: 'mehendi', title: 'Mehendi & Hi-Tea', dayOffset: 0, startHour: 16, startMinute: 0, durationHours: 3, dressCode: 'Emerald & Gota Patti' },
    { phaseKey: 'sangeet', title: 'Sangeet & Cocktail Night', dayOffset: 1, startHour: 19, startMinute: 30, durationHours: 4, dressCode: 'Indo-Western Glam' },
    { phaseKey: 'pheras', title: 'Baraat & Sacred Pheras', dayOffset: 2, startHour: 16, startMinute: 0, durationHours: 4, isSolemnRitual: true, dressCode: 'Crimson Silk & Ivory' },
    { phaseKey: 'reception', title: 'Grand Reception', dayOffset: 2, startHour: 20, startMinute: 30, durationHours: 3, dressCode: 'Formal Evening' },
  ],
  jain: [
    { phaseKey: 'haldi', title: 'Pithi & Ganesh Sthapana', dayOffset: 0, startHour: 10, startMinute: 0, durationHours: 2, isPrivate: true, dressCode: 'Saffron & Ivory' },
    { phaseKey: 'mehendi', title: 'Mehendi & Sangeet Lunch', dayOffset: 0, startHour: 13, startMinute: 0, durationHours: 4, dressCode: 'Pastel Florals' },
    { phaseKey: 'sangeet', title: 'Bhakti & Garba Sandhya', dayOffset: 1, startHour: 18, startMinute: 30, durationHours: 3, dressCode: 'Festive Chaniya Choli' },
    { phaseKey: 'pheras', title: 'Varmala & Hasta Milap', dayOffset: 2, startHour: 10, startMinute: 30, durationHours: 3, isSolemnRitual: true, dressCode: 'Heritage Pastel' },
    { phaseKey: 'reception', title: 'Sattvic Reception Feast', dayOffset: 2, startHour: 18, startMinute: 0, durationHours: 3, dressCode: 'Royal Traditional' },
  ],
  sikh: [
    { phaseKey: 'haldi', title: 'Maiyan & Choora Ceremony', dayOffset: 0, startHour: 10, startMinute: 30, durationHours: 3, isPrivate: true, dressCode: 'Warm Mustard & Phulkari' },
    { phaseKey: 'mehendi', title: 'Mehendi & Sangeet Dhol', dayOffset: 0, startHour: 17, startMinute: 0, durationHours: 3, dressCode: 'Jewel Tones' },
    { phaseKey: 'sangeet', title: 'Jago & Ladies Sangeet', dayOffset: 1, startHour: 19, startMinute: 0, durationHours: 4, dressCode: 'Velvet & Patiala' },
    { phaseKey: 'pheras', title: 'Milni & Anand Karaj', dayOffset: 2, startHour: 9, startMinute: 30, durationHours: 3, isSolemnRitual: true, dressCode: 'Blush Pastel & Modest Headwear' },
    { phaseKey: 'reception', title: 'Grand Wedding Reception', dayOffset: 2, startHour: 20, startMinute: 0, durationHours: 4, dressCode: 'Black Tie & Sherwani' },
  ],
  muslim: [
    { phaseKey: 'mehendi', title: 'Rasm-e-Heena (Mehendi)', dayOffset: 0, startHour: 16, startMinute: 0, durationHours: 3, dressCode: 'Emerald & Gold Sharara' },
    { phaseKey: 'sangeet', title: 'Sangeet & Qawwali Evening', dayOffset: 1, startHour: 19, startMinute: 30, durationHours: 4, dressCode: 'Nizam Velvet & Sequins' },
    { phaseKey: 'pheras', title: 'Nikah-e-Khair & Aarsi Mushaf', dayOffset: 2, startHour: 16, startMinute: 30, durationHours: 3, isSolemnRitual: true, dressCode: 'Ivory Zardozi' },
    { phaseKey: 'reception', title: 'Walima Reception', dayOffset: 2, startHour: 20, startMinute: 30, durationHours: 3, dressCode: 'Evening Couture' },
  ],
  christian: [
    { phaseKey: 'mehendi', title: 'Roce & Welcome Brunch', dayOffset: 0, startHour: 11, startMinute: 0, durationHours: 3, dressCode: 'Linen & Coastal Pastel' },
    { phaseKey: 'sangeet', title: 'Rehearsal Dinner & Toasts', dayOffset: 1, startHour: 19, startMinute: 0, durationHours: 3, dressCode: 'Cocktail Attire' },
    { phaseKey: 'pheras', title: 'Holy Matrimony Vows', dayOffset: 2, startHour: 15, startMinute: 30, durationHours: 2, isSolemnRitual: true, dressCode: 'Champagne & Classic Suits' },
    { phaseKey: 'reception', title: 'Dinner & First Dance', dayOffset: 2, startHour: 19, startMinute: 30, durationHours: 4, dressCode: 'Black Tie Optional' },
  ],
  interfaith: [
    { phaseKey: 'haldi', title: 'Morning Blessing & Haldi', dayOffset: 0, startHour: 10, startMinute: 30, durationHours: 3, isPrivate: true, dressCode: 'Sunny Yellow & Mint' },
    { phaseKey: 'sangeet', title: 'Fusion Sangeet & Toasts', dayOffset: 1, startHour: 19, startMinute: 0, durationHours: 4, dressCode: 'Cocktail Fusion' },
    { phaseKey: 'pheras', title: 'Dual-Tradition Ceremony & Vows', dayOffset: 2, startHour: 16, startMinute: 0, durationHours: 3, isSolemnRitual: true, dressCode: 'Pastel Formal' },
    { phaseKey: 'reception', title: 'Celebration Gala', dayOffset: 2, startHour: 20, startMinute: 0, durationHours: 4, dressCode: 'Evening Formals' },
  ],
  other: [
    { phaseKey: 'mehendi', title: 'Welcome High Tea & Gathering', dayOffset: 0, startHour: 16, startMinute: 0, durationHours: 3, dressCode: 'Festive Casual' },
    { phaseKey: 'sangeet', title: 'Music & Celebration Night', dayOffset: 1, startHour: 19, startMinute: 30, durationHours: 4, dressCode: 'Cocktail Festive' },
    { phaseKey: 'pheras', title: 'Main Wedding Ceremony', dayOffset: 2, startHour: 16, startMinute: 0, durationHours: 3, isSolemnRitual: true, dressCode: 'Traditional Formal' },
    { phaseKey: 'reception', title: 'Grand Reception', dayOffset: 2, startHour: 20, startMinute: 0, durationHours: 3, dressCode: 'Evening Formal' },
  ],
};

const DEFAULT_FUNCTION_GROUP_TEMPLATES: RsvpSuggestionPresetInfo['functionGroupTemplates'] = [
  {
    key: 'fg_close_family',
    label: 'Close Family — All Ceremonies',
    description: 'Full sahparivar access across Haldi, Mehendi, Sangeet, Wedding & Reception with stay & pickup.',
    ceremonyMatchMode: 'all',
    defaultInviteScope: 'sahparivar',
    defaultSeatCap: 5,
    questionVisibility: { showStayNeeded: true, showTravelArrival: true, showAccessibility: true },
  },
  {
    key: 'fg_main_celebrations',
    label: 'Main Celebrations — Sangeet + Wedding + Reception',
    description: 'Core celebration events for extended relatives and Domestic / NRI friends.',
    ceremonyMatchMode: 'main',
    defaultInviteScope: 'sahparivar',
    defaultSeatCap: 4,
    questionVisibility: { showStayNeeded: true, showTravelArrival: true, showAccessibility: true },
  },
  {
    key: 'fg_wedding_reception',
    label: 'Wedding & Reception Only',
    description: 'Main ceremony & banquet reception invitation for couple or family circles.',
    ceremonyMatchMode: 'wedding_reception',
    defaultInviteScope: 'couple',
    defaultSeatCap: 2,
    questionVisibility: { showStayNeeded: false, showTravelArrival: false, showAccessibility: true },
  },
  {
    key: 'fg_reception_only',
    label: 'Native Reception Only',
    description: 'Reception evening pass — hides hotel stay and airport pickup forms automatically.',
    ceremonyMatchMode: 'reception_only',
    defaultInviteScope: 'individual',
    defaultSeatCap: 1,
    questionVisibility: { showStayNeeded: false, showTravelArrival: false, showAccessibility: false },
  },
];

function cloneQuestions(overrides?: Partial<Record<string, boolean>>): IHospQuestionConfig[] {
  return DEFAULT_HOSPITALITY_QUESTIONS.map((q) => ({
    ...q,
    enabled: overrides && q.key in overrides ? Boolean(overrides[q.key]) : q.enabled,
  }));
}

export const RSVP_SUGGESTION_PRESETS: Record<RsvpSuggestionPresetKey, RsvpSuggestionPresetInfo> = {
  jain_strict: {
    presetKey: 'jain_strict',
    label: 'Jain Celebration (Pure Veg)',
    subtitle: 'Strictly pure-veg dry celebration with Jain & Regular Veg dining options.',
    rsvpConfig: {
      presetSource: 'jain_strict',
      rsvpDeadline: null,
      dietaryOptions: [
        { key: 'jain', label: 'Jain (No Onion/Garlic/Roots)', description: 'Prepared separately without root vegetables', enabled: true, sortOrder: 1 },
        { key: 'regular_veg', label: 'Regular Pure Veg', enabled: true, sortOrder: 2 },
      ],
      beverageConfig: { enabled: false, label: 'Drinks & Bar Preference', options: [] },
      questions: cloneQuestions(),
      allowMomentsViewerSharing: false,
      momentsViewerCapPerHousehold: 10,
      allowDeclinedGuestMomentsAccess: true,
    },
    functionGroupTemplates: DEFAULT_FUNCTION_GROUP_TEMPLATES,
  },
  pure_veg_marwari_gujarati: {
    presetKey: 'pure_veg_marwari_gujarati',
    label: 'Pure Veg Heritage (Marwari / Gujarati / Swaminarayan)',
    subtitle: 'Zero Non-Veg or Bar references — Swaminarayan, Jain & Regular Veg profiles.',
    rsvpConfig: {
      presetSource: 'pure_veg_marwari_gujarati',
      rsvpDeadline: null,
      dietaryOptions: [
        { key: 'regular_veg', label: 'Regular Veg', enabled: true, sortOrder: 1 },
        { key: 'jain', label: 'Jain (No Onion/Garlic/Roots)', enabled: true, sortOrder: 2 },
        { key: 'swaminarayan', label: 'Swaminarayan / No Onion-Garlic', enabled: true, sortOrder: 3 },
      ],
      beverageConfig: { enabled: false, label: 'Drinks & Bar Preference', options: [] },
      questions: cloneQuestions(),
      allowMomentsViewerSharing: false,
      momentsViewerCapPerHousehold: 10,
      allowDeclinedGuestMomentsAccess: true,
    },
    functionGroupTemplates: DEFAULT_FUNCTION_GROUP_TEMPLATES,
  },
  north_indian_fusion: {
    presetKey: 'north_indian_fusion',
    label: 'North Indian & Modern Fusion',
    subtitle: 'Veg, Non-Veg & Jain meal profiles + ceremony-aware Bar & Drinks options.',
    rsvpConfig: {
      presetSource: 'north_indian_fusion',
      rsvpDeadline: null,
      dietaryOptions: [
        { key: 'vegetarian', label: 'Vegetarian', enabled: true, sortOrder: 1 },
        { key: 'non_vegetarian', label: 'Non-Vegetarian', enabled: true, isNonVeg: true, sortOrder: 2 },
        { key: 'jain', label: 'Jain (No Onion/Garlic)', enabled: true, sortOrder: 3 },
      ],
      beverageConfig: {
        enabled: true,
        label: 'Drinks & Bar Preference',
        options: [
          { key: 'mocktails', label: 'Mocktails / Non-Alcoholic', enabled: true },
          { key: 'wine_beer', label: 'Beer & Wine', enabled: true },
          { key: 'spirits', label: 'Cocktails & Spirits', enabled: true },
        ],
      },
      questions: cloneQuestions(),
      allowMomentsViewerSharing: false,
      momentsViewerCapPerHousehold: 10,
      allowDeclinedGuestMomentsAccess: true,
    },
    functionGroupTemplates: DEFAULT_FUNCTION_GROUP_TEMPLATES,
  },
  muslim_nikah: {
    presetKey: 'muslim_nikah',
    label: 'Nikah & Walima Dawat',
    subtitle: 'Halal Non-Veg, Pure Vegetarian & Dry celebration defaults.',
    rsvpConfig: {
      presetSource: 'muslim_nikah',
      rsvpDeadline: null,
      dietaryOptions: [
        { key: 'halal_non_veg', label: 'Halal Non-Veg', enabled: true, isNonVeg: true, sortOrder: 1 },
        { key: 'pure_veg', label: 'Pure Vegetarian', enabled: true, sortOrder: 2 },
      ],
      beverageConfig: { enabled: false, label: 'Drinks & Bar Preference', options: [] },
      questions: cloneQuestions(),
      allowMomentsViewerSharing: false,
      momentsViewerCapPerHousehold: 10,
      allowDeclinedGuestMomentsAccess: true,
    },
    functionGroupTemplates: DEFAULT_FUNCTION_GROUP_TEMPLATES,
  },
  south_indian_coastal: {
    presetKey: 'south_indian_coastal',
    label: 'South Indian & Coastal Feast',
    subtitle: 'Traditional Sattvic Sadya Veg, Non-Veg, Seafood & Eggetarian with optional Reception bar.',
    rsvpConfig: {
      presetSource: 'south_indian_coastal',
      rsvpDeadline: null,
      dietaryOptions: [
        { key: 'sattvic_veg', label: 'Traditional Sattvic Veg', enabled: true, sortOrder: 1 },
        { key: 'non_vegetarian', label: 'Non-Veg', enabled: true, isNonVeg: true, sortOrder: 2 },
        { key: 'seafood', label: 'Coastal Seafood', enabled: true, isNonVeg: true, sortOrder: 3 },
        { key: 'eggetarian', label: 'Eggetarian', enabled: true, isNonVeg: true, sortOrder: 4 },
      ],
      beverageConfig: {
        enabled: true,
        label: 'Drinks & Bar Preference',
        options: [
          { key: 'mocktails', label: 'Mocktails / Filter Coffee', enabled: true },
          { key: 'wine_beer', label: 'Beer & Wine (Reception)', enabled: true },
        ],
      },
      questions: cloneQuestions(),
      allowMomentsViewerSharing: false,
      momentsViewerCapPerHousehold: 10,
      allowDeclinedGuestMomentsAccess: true,
    },
    functionGroupTemplates: DEFAULT_FUNCTION_GROUP_TEMPLATES,
  },
  christian_grace: {
    presetKey: 'christian_grace',
    label: 'Chapel Vows & Coastal Reception',
    subtitle: 'Non-Veg, Vegetarian & Vegan/Dairy-Free with Reception Toast Bar.',
    rsvpConfig: {
      presetSource: 'christian_grace',
      rsvpDeadline: null,
      dietaryOptions: [
        { key: 'non_vegetarian', label: 'Non-Vegetarian', enabled: true, isNonVeg: true, sortOrder: 1 },
        { key: 'vegetarian', label: 'Vegetarian', enabled: true, sortOrder: 2 },
        { key: 'vegan_gf', label: 'Vegan / Dairy-Free', enabled: true, sortOrder: 3 },
      ],
      beverageConfig: {
        enabled: true,
        label: 'Reception Toast & Bar',
        options: [
          { key: 'non_alcoholic', label: 'Mocktails & Zero-Proof', enabled: true },
          { key: 'wine_champagne', label: 'Wine & Champagne', enabled: true },
          { key: 'cocktails', label: 'Full Cocktail Bar', enabled: true },
        ],
      },
      questions: cloneQuestions(),
      allowMomentsViewerSharing: false,
      momentsViewerCapPerHousehold: 10,
      allowDeclinedGuestMomentsAccess: true,
    },
    functionGroupTemplates: DEFAULT_FUNCTION_GROUP_TEMPLATES,
  },
  custom_blank: {
    presetKey: 'custom_blank',
    label: 'Custom Planner Setup (Start Simple)',
    subtitle: 'Editable Veg / Non-Veg starter options — configure every rule from scratch.',
    rsvpConfig: {
      presetSource: 'custom_blank',
      rsvpDeadline: null,
      dietaryOptions: [
        { key: 'vegetarian', label: 'Vegetarian', enabled: true, sortOrder: 1 },
        { key: 'non_vegetarian', label: 'Non-Vegetarian', enabled: true, isNonVeg: true, sortOrder: 2 },
      ],
      beverageConfig: { enabled: false, label: 'Drinks & Bar Preference', options: [] },
      questions: cloneQuestions(),
      allowMomentsViewerSharing: false,
      momentsViewerCapPerHousehold: 10,
      allowDeclinedGuestMomentsAccess: true,
    },
    functionGroupTemplates: DEFAULT_FUNCTION_GROUP_TEMPLATES,
  },
};

export function inferSuggestedPresetFromTonePack(tonePackKey?: string): RsvpSuggestionPresetKey {
  const k = String(tonePackKey || '').toLowerCase();
  if (k.includes('jain')) return 'jain_strict';
  if (k.includes('gujarati') || k.includes('marwadi') || k.includes('marwari') || k.includes('swaminarayan')) {
    return 'pure_veg_marwari_gujarati';
  }
  if (k.includes('nikah') || k.includes('muslim') || k.includes('walima')) return 'muslim_nikah';
  if (k.includes('south') || k.includes('tamil') || k.includes('telugu') || k.includes('malayali') || k.includes('konkani')) {
    return 'south_indian_coastal';
  }
  if (k.includes('christian') || k.includes('catholic') || k.includes('goan')) return 'christian_grace';
  if (k.includes('punjabi') || k.includes('anand') || k.includes('royal') || k.includes('modern')) {
    return 'north_indian_fusion';
  }
  return 'custom_blank';
}

export const SECTION_NOTE_KEYS = ['meals', 'drinks', 'rooms', 'travel', 'general'] as const;
export type SectionNoteKeyType = (typeof SECTION_NOTE_KEYS)[number];

export interface ResolvedSectionNote {
  enabled: boolean;
  label: string;
  placeholder: string;
  required: boolean;
}

export const DEFAULT_SECTION_NOTES: Record<SectionNoteKeyType, ResolvedSectionNote> = {
  meals: {
    enabled: true,
    label: 'Food Allergies & Dietary Notes',
    placeholder: 'e.g. Nut allergy, no onion/garlic for elders...',
    required: false,
  },
  drinks: {
    enabled: false,
    label: 'Drinks & Bar Notes',
    placeholder: 'e.g. Prefer specific mixer, non-alcoholic preference...',
    required: false,
  },
  rooms: {
    enabled: false,
    label: 'Hotel Stay & Room Requests',
    placeholder: 'e.g. Special bedding, extra pillow, adjoining rooms...',
    required: false,
  },
  travel: {
    enabled: false,
    label: 'Travel & Pickup Notes',
    placeholder: 'e.g. Extra luggage, wheelchair van, late flight...',
    required: false,
  },
  general: {
    enabled: false,
    label: 'Additional RSVP Notes',
    placeholder: 'Anything else the hosts or planners should know...',
    required: false,
  },
};

export function resolveSectionNotes(cfg: any): Record<SectionNoteKeyType, ResolvedSectionNote> {
  const raw = cfg?.sectionNotes && typeof cfg.sectionNotes === 'object' ? cfg.sectionNotes : {};
  const build = (key: SectionNoteKeyType, fallbackEnabled: boolean): ResolvedSectionNote => {
    const def = DEFAULT_SECTION_NOTES[key];
    const entry = raw[key] && typeof raw[key] === 'object' ? raw[key] : {};
    const enabled =
      entry.enabled !== undefined ? Boolean(entry.enabled) : fallbackEnabled;
    const label =
      typeof entry.label === 'string' && entry.label.trim()
        ? entry.label.trim().slice(0, 80)
        : def.label;
    const placeholder =
      typeof entry.placeholder === 'string'
        ? entry.placeholder.trim().slice(0, 160)
        : def.placeholder;
    return {
      enabled,
      label,
      placeholder,
      required: Boolean(entry.required),
    };
  };

  return {
    meals: build('meals', cfg?.askFoodAllergies !== false),
    drinks: build('drinks', false),
    rooms: build('rooms', false),
    travel: build('travel', false),
    general: build('general', false),
  };
}

export const DEFAULT_PLANNER_CANVAS_ORDER: PlannerRsvpCanvasKey[] = [
  'function_groups',
  'meals_drinks',
  'travel_privacy',
  'rsvp_questions',
];

export const DEFAULT_GUEST_SECTION_ORDER: GuestRsvpSectionKey[] = [
  'ceremonies',
  'meals',
  'stay_travel',
  'extras',
  'gift_helpdesk',
  'questions',
  'general',
];

function resolveCanonicalOrder<T extends string>(raw: unknown, defaults: readonly T[]): T[] {
  const allowed = new Set<T>(defaults);
  const seen = new Set<T>();
  const out: T[] = [];
  if (Array.isArray(raw)) {
    for (const item of raw) {
      const candidate = String(item || '').trim() as T;
      if (allowed.has(candidate) && !seen.has(candidate)) {
        seen.add(candidate);
        out.push(candidate);
      }
    }
  }
  for (const fallbackKey of defaults) {
    if (!seen.has(fallbackKey)) {
      seen.add(fallbackKey);
      out.push(fallbackKey);
    }
  }
  return out;
}

export function resolvePlannerCanvasOrder(raw: unknown): PlannerRsvpCanvasKey[] {
  return resolveCanonicalOrder<PlannerRsvpCanvasKey>(raw, DEFAULT_PLANNER_CANVAS_ORDER);
}

export function resolveGuestSectionOrder(raw: unknown): GuestRsvpSectionKey[] {
  return resolveCanonicalOrder<GuestRsvpSectionKey>(raw, DEFAULT_GUEST_SECTION_ORDER);
}

export function buildDefaultRsvpConfig(tonePackKey?: string): IWeddingRsvpConfig {
  const key = inferSuggestedPresetFromTonePack(tonePackKey);
  const src = RSVP_SUGGESTION_PRESETS[key].rsvpConfig;
  return {
    presetSource: src.presetSource,
    rsvpDeadline: src.rsvpDeadline ?? null,
    askMeals: true,
    mealQuestionLabel: 'Meal & Dietary Preference',
    askFoodAllergies: true,
    sectionNotes: {
      meals: { ...DEFAULT_SECTION_NOTES.meals },
      drinks: { ...DEFAULT_SECTION_NOTES.drinks },
      rooms: { ...DEFAULT_SECTION_NOTES.rooms },
      travel: { ...DEFAULT_SECTION_NOTES.travel },
      general: { ...DEFAULT_SECTION_NOTES.general },
    },
    plannerCanvasOrder: [...DEFAULT_PLANNER_CANVAS_ORDER],
    guestSectionOrder: [...DEFAULT_GUEST_SECTION_ORDER],
    dietaryOptions: src.dietaryOptions.map((d) => ({ ...d })),
    beverageConfig: {
      enabled: src.beverageConfig.enabled,
      label: src.beverageConfig.label,
      options: src.beverageConfig.options.map((o) => ({ ...o })),
    },
    questions: src.questions.map((q) => ({ ...q })),
    allowMomentsViewerSharing: src.allowMomentsViewerSharing,
    momentsViewerCapPerHousehold: src.momentsViewerCapPerHousehold,
    allowDeclinedGuestMomentsAccess: src.allowDeclinedGuestMomentsAccess,
    allowMaybeRsvp: (src as any).allowMaybeRsvp !== undefined ? Boolean((src as any).allowMaybeRsvp) : true,
    allowDanceOptIn: (src as any).allowDanceOptIn !== undefined ? Boolean((src as any).allowDanceOptIn) : false,
    askHotelStay: true,
    askPickupNeed: true,
    allowTicketUploadInRsvp: true,
    allowPlusOneRequests: (src as any).allowPlusOneRequests !== undefined ? Boolean((src as any).allowPlusOneRequests) : true,
    autoRsvpNudgeEnabled:
      (src as any).autoRsvpNudgeEnabled !== undefined ? Boolean((src as any).autoRsvpNudgeEnabled) : true,
    autoRoomRevealGuardEnabled:
      (src as any).autoRoomRevealGuardEnabled !== undefined
        ? Boolean((src as any).autoRoomRevealGuardEnabled)
        : true,
    prepReminderEnabled: src.prepReminderEnabled !== undefined ? Boolean(src.prepReminderEnabled) : true,
    prepReminderLeadMinutes:
      src.prepReminderLeadMinutes !== undefined ? Math.max(15, Math.min(360, Number(src.prepReminderLeadMinutes))) : 120,
    gate3TravelFilterEnabled:
      src.gate3TravelFilterEnabled !== undefined ? Boolean(src.gate3TravelFilterEnabled) : true,
    transitBufferMinutes:
      src.transitBufferMinutes !== undefined ? Math.max(0, Math.min(360, Number(src.transitBufferMinutes))) : 45,
    minAttendanceWindowMinutes:
      src.minAttendanceWindowMinutes !== undefined ? Math.max(0, Math.min(180, Number(src.minAttendanceWindowMinutes))) : 60,
  };
}

export function buildStarterFunctionGroupsFromCeremonies(
  ceremonies: Array<{ _id: any; title?: string; phaseKey?: string }>
): IFunctionGroupConfig[] {
  const allIds = ceremonies.map((c) => c._id);
  const mainIds = ceremonies
    .filter((c) => ['sangeet', 'pheras', 'reception', 'mehendi'].includes(String(c.phaseKey)))
    .map((c) => c._id);
  const weddingRecIds = ceremonies
    .filter((c) => ['pheras', 'reception'].includes(String(c.phaseKey)))
    .map((c) => c._id);
  const receptionIds = ceremonies
    .filter((c) => String(c.phaseKey) === 'reception')
    .map((c) => c._id);

  return DEFAULT_FUNCTION_GROUP_TEMPLATES.map((tpl, idx) => {
    const matched =
      tpl.ceremonyMatchMode === 'all'
        ? allIds
        : tpl.ceremonyMatchMode === 'main'
        ? mainIds.length > 0
          ? mainIds
          : allIds
        : tpl.ceremonyMatchMode === 'wedding_reception'
        ? weddingRecIds.length > 0
          ? weddingRecIds
          : allIds
        : receptionIds.length > 0
        ? receptionIds
        : allIds.slice(-1);

    return {
      groupId: tpl.key,
      label: tpl.label,
      description: tpl.description,
      ceremonyIds: matched,
      defaultInviteScope: tpl.defaultInviteScope,
      defaultSeatCap: tpl.defaultSeatCap,
      questionVisibility: { ...tpl.questionVisibility },
      sortOrder: idx + 1,
    };
  });
}

/** @deprecated Prefer buildStarterFunctionGroupsFromCeremonies. */
export const buildStarterInviteTiersFromCeremonies = buildStarterFunctionGroupsFromCeremonies;

export function resolveEffectiveRsvpConfigForWedding(wedding: {
  rsvpConfig?: Partial<IWeddingRsvpConfig> | null;
  tonePackKey?: string;
}): IWeddingRsvpConfig {
  const fallback = buildDefaultRsvpConfig(wedding?.tonePackKey);
  const cfg = wedding?.rsvpConfig;
  if (!cfg) return fallback;
  const resolvedDietaryOptions = Array.isArray(cfg.dietaryOptions)
    ? cfg.dietaryOptions
    : fallback.dietaryOptions;
  const resolvedBeverageConfig = cfg.beverageConfig
    ? {
        enabled: Boolean(cfg.beverageConfig.enabled),
        label: String(cfg.beverageConfig.label || 'Drinks & Bar Preference'),
        options: Array.isArray(cfg.beverageConfig.options) ? cfg.beverageConfig.options : [],
      }
    : fallback.beverageConfig;
  const derivedMealTags = resolvedDietaryOptions
    .filter((d) => d && d.enabled !== false)
    .map((d) => String(d.label || '').trim())
    .filter(Boolean);

  const hasExplicitQuestions = Array.isArray(cfg.questions);
  const resolvedQuestions = hasExplicitQuestions
    ? cfg.questions!
    : fallback.questions;
  const normalizedGiftPolicy =
    cfg.giftPolicy === 'none' ||
    cfg.giftPolicy === 'blessings_only' ||
    cfg.giftPolicy === 'no_boxed_gifts' ||
    cfg.giftPolicy === 'registry' ||
    cfg.giftPolicy === 'custom'
      ? cfg.giftPolicy
      : fallback.giftPolicy || 'none';
  const safeUrl = (raw: unknown): string | undefined => {
    if (typeof raw !== 'string') return undefined;
    const trimmed = raw.trim().slice(0, 500);
    if (!trimmed) return undefined;
    return /^https?:\/\//i.test(trimmed) ? trimmed : undefined;
  };

  return {
    presetSource: cfg.presetSource || fallback.presetSource,
    rsvpDeadline: cfg.rsvpDeadline ?? null,
    lockRsvpAfterDeadline: Boolean(cfg.lockRsvpAfterDeadline),
    askMeals: cfg.askMeals !== undefined ? Boolean(cfg.askMeals) : true,
    mealQuestionLabel:
      typeof cfg.mealQuestionLabel === 'string' && cfg.mealQuestionLabel.trim()
        ? cfg.mealQuestionLabel.trim().slice(0, 80)
        : 'Meal & Dietary Preference',
    askFoodAllergies:
      cfg.askFoodAllergies !== undefined ? Boolean(cfg.askFoodAllergies) : true,
    dietaryOptions: resolvedDietaryOptions,
    beverageConfig: resolvedBeverageConfig,
    questions: resolvedQuestions,
    mealTags:
      Array.isArray(cfg.dietaryOptions)
        ? derivedMealTags
        : Array.isArray(cfg.mealTags) && cfg.mealTags.length > 0
          ? cfg.mealTags
          : derivedMealTags,
    songRequestEnabled:
      cfg.songRequestEnabled !== undefined
        ? Boolean(cfg.songRequestEnabled)
        : Boolean(resolvedQuestions.some((q) => q.key === 'song_request' && q.enabled)),
    wheelchairToggleEnabled:
      cfg.wheelchairToggleEnabled !== undefined
        ? Boolean(cfg.wheelchairToggleEnabled)
        : Boolean(
            resolvedQuestions.some((q) => q.key === 'wheelchair_assist' && q.enabled)
          ),
    cribToggleEnabled:
      cfg.cribToggleEnabled !== undefined
        ? Boolean(cfg.cribToggleEnabled)
        : Boolean(
            resolvedQuestions.some(
              (q) => (q.key === 'baby_crib' || q.key === 'high_chair') && q.enabled
            )
          ),
    allowMomentsViewerSharing: Boolean(cfg.allowMomentsViewerSharing),
    momentsViewerCapPerHousehold: Number(cfg.momentsViewerCapPerHousehold || 10),
    allowDeclinedGuestMomentsAccess:
      cfg.allowDeclinedGuestMomentsAccess !== undefined
        ? Boolean(cfg.allowDeclinedGuestMomentsAccess)
        : true,
    collectDeclineBlessings:
      cfg.collectDeclineBlessings !== undefined
        ? Boolean(cfg.collectDeclineBlessings)
        : true,
    livestreamUrl: safeUrl(cfg.livestreamUrl) || '',
    allowMaybeRsvp: cfg.allowMaybeRsvp !== undefined ? Boolean(cfg.allowMaybeRsvp) : true,
    allowDanceOptIn:
      cfg.allowDanceOptIn !== undefined
        ? Boolean(cfg.allowDanceOptIn)
        : Boolean(resolvedQuestions.some((q) => q.key === 'sangeet_dance' && q.enabled)),
    allowPlusOneRequests:
      cfg.allowPlusOneRequests !== undefined
        ? Boolean(cfg.allowPlusOneRequests)
        : true,
    requireIdProofForOutstation:
      cfg.requireIdProofForOutstation !== undefined
        ? Boolean(cfg.requireIdProofForOutstation)
        : Boolean(fallback.requireIdProofForOutstation),
    hidePrivateVenuesUntilRsvp: Boolean(cfg.hidePrivateVenuesUntilRsvp),
    functionGroupsConfigured: Boolean(cfg.functionGroupsConfigured),
    askHotelStay: cfg.askHotelStay !== undefined ? Boolean(cfg.askHotelStay) : true,
    askPickupNeed: cfg.askPickupNeed !== undefined ? Boolean(cfg.askPickupNeed) : true,
    allowTicketUploadInRsvp:
      cfg.allowTicketUploadInRsvp !== undefined ? Boolean(cfg.allowTicketUploadInRsvp) : true,
    autoRsvpNudgeEnabled:
      cfg.autoRsvpNudgeEnabled !== undefined
        ? Boolean(cfg.autoRsvpNudgeEnabled)
        : true,
    autoRoomRevealGuardEnabled:
      cfg.autoRoomRevealGuardEnabled !== undefined
        ? Boolean(cfg.autoRoomRevealGuardEnabled)
        : true,
    prepReminderEnabled:
      cfg.prepReminderEnabled !== undefined
        ? Boolean(cfg.prepReminderEnabled)
        : fallback.prepReminderEnabled !== false,
    prepReminderLeadMinutes:
      cfg.prepReminderLeadMinutes !== undefined && Number.isFinite(Number(cfg.prepReminderLeadMinutes))
        ? Math.max(15, Math.min(360, Number(cfg.prepReminderLeadMinutes)))
        : (fallback.prepReminderLeadMinutes ?? 120),
    gate3TravelFilterEnabled:
      cfg.gate3TravelFilterEnabled !== undefined
        ? Boolean(cfg.gate3TravelFilterEnabled)
        : fallback.gate3TravelFilterEnabled !== false,
    transitBufferMinutes:
      cfg.transitBufferMinutes !== undefined && Number.isFinite(Number(cfg.transitBufferMinutes))
        ? Math.max(0, Math.min(360, Number(cfg.transitBufferMinutes)))
        : (fallback.transitBufferMinutes ?? 45),
    minAttendanceWindowMinutes:
      cfg.minAttendanceWindowMinutes !== undefined && Number.isFinite(Number(cfg.minAttendanceWindowMinutes))
        ? Math.max(0, Math.min(180, Number(cfg.minAttendanceWindowMinutes)))
        : (fallback.minAttendanceWindowMinutes ?? 60),
    hotelCheckInHour:
      cfg.hotelCheckInHour !== undefined && Number.isFinite(Number(cfg.hotelCheckInHour))
        ? Math.max(0, Math.min(23, Math.floor(Number(cfg.hotelCheckInHour))))
        : 14,
    hotelCheckInMinute:
      cfg.hotelCheckInMinute !== undefined && Number.isFinite(Number(cfg.hotelCheckInMinute))
        ? Number(cfg.hotelCheckInMinute) >= 30 ? 30 : 0
        : 0,
    hotelCheckOutHour:
      cfg.hotelCheckOutHour !== undefined && Number.isFinite(Number(cfg.hotelCheckOutHour))
        ? Math.max(0, Math.min(23, Math.floor(Number(cfg.hotelCheckOutHour))))
        : 11,
    hotelCheckOutMinute:
      cfg.hotelCheckOutMinute !== undefined && Number.isFinite(Number(cfg.hotelCheckOutMinute))
        ? Number(cfg.hotelCheckOutMinute) >= 30 ? 30 : 0
        : 0,
    hotelCheckoutNote:
      typeof cfg.hotelCheckoutNote === 'string' && cfg.hotelCheckoutNote.trim()
        ? cfg.hotelCheckoutNote.trim().slice(0, 240)
        : undefined,
    giftPolicy: normalizedGiftPolicy,
    giftPolicyNote:
      typeof cfg.giftPolicyNote === 'string'
        ? cfg.giftPolicyNote.trim().slice(0, 300)
        : fallback.giftPolicyNote || '',
    giftRegistryUrl: safeUrl(cfg.giftRegistryUrl) || '',
    sectionNotes: resolveSectionNotes(cfg),
    plannerCanvasOrder: resolvePlannerCanvasOrder(cfg.plannerCanvasOrder),
    guestSectionOrder: resolveGuestSectionOrder(cfg.guestSectionOrder),
  };
}

export type DietaryBadgeCatalog = IDietaryOptionConfig[];

export interface IContingencySuggestionPreset {
  presetKey: string;
  label: string;
  category: 'weather' | 'heat' | 'curfew' | 'timing' | 'overflow' | 'comfort' | 'custom';
  suggestedVenueSuffix?: string;
  suggestedDelayMinutes: number;
  guestNoticeTemplate: string;
}

export const CONTINGENCY_SUGGESTION_PRESETS: IContingencySuggestionPreset[] = [
  {
    presetKey: 'weather_indoor',
    label: 'Weather / Monsoon Indoor Shift',
    category: 'weather',
    suggestedVenueSuffix: 'Crystal Ballroom (Indoor)',
    suggestedDelayMinutes: 0,
    guestNoticeTemplate:
      'For everyone’s comfort due to weather, {{ceremony_title}} has moved indoors to {{venue}}. Same warmth, updated hall!',
  },
  {
    presetKey: 'afternoon_heat',
    label: 'Afternoon Sun / Heat Comfort Shift',
    category: 'heat',
    suggestedVenueSuffix: 'Shaded AC Pavilion',
    suggestedDelayMinutes: 30,
    guestNoticeTemplate:
      'To keep elders and guests comfortable in the afternoon sun, {{ceremony_title}} will now take place in {{venue}} (+30 mins).',
  },
  {
    presetKey: 'sound_curfew',
    label: '10 PM Sound Curfew Move',
    category: 'curfew',
    suggestedVenueSuffix: 'Acoustic Indoor Lounge',
    suggestedDelayMinutes: 0,
    guestNoticeTemplate:
      'The celebration continues indoors! Join us at {{venue}} for music and dinner.',
  },
  {
    presetKey: 'baraat_ritual_delay',
    label: 'Baraat / Traffic / Muhurat Timing Shift',
    category: 'timing',
    suggestedDelayMinutes: 30,
    guestNoticeTemplate:
      'Quick schedule update: {{ceremony_title}} has shifted slightly to {{start_time}} at {{venue}}. Take your time & arrive comfortably!',
  },
  {
    presetKey: 'crowd_overflow',
    label: 'Extended Gathering Space Upgrade',
    category: 'overflow',
    suggestedVenueSuffix: 'Grand Courtyard Extension',
    suggestedDelayMinutes: 0,
    guestNoticeTemplate:
      'With so much love and family arriving, {{ceremony_title}} has moved to our larger space: {{venue}}.',
  },
  {
    presetKey: 'elder_easy_access',
    label: 'Senior Citizen / Easy Access Hall',
    category: 'comfort',
    suggestedVenueSuffix: 'Ground-Level Heritage Hall',
    suggestedDelayMinutes: 0,
    guestNoticeTemplate:
      'For easy wheelchair and senior guest access, {{ceremony_title}} is hosted at {{venue}}.',
  },
];
