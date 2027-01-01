import {
  findWeddingFunctionGroupByIdClient,
  readHouseholdFunctionGroupIdClient,
} from './functionGroups';

/**
 * Isomorphic frontend mirror of `kernel-os/src/wedding/utils/rsvpFieldPolicy.ts`.
 * Prefers server-resolved `rsvpFieldPolicy` from guest portal responses when present,
 * and falls back cleanly for client previews or offline hydration.
 */

export type FrontendSectionNoteKey = 'meals' | 'drinks' | 'rooms' | 'travel' | 'general';

export type FrontendPlannerRsvpCanvasKey =
  | 'function_groups'
  | 'rsvp_questions'
  | 'meals_drinks'
  | 'travel_privacy';

export type FrontendGuestRsvpSectionKey =
  | 'ceremonies'
  | 'meals'
  | 'stay_travel'
  | 'questions'
  | 'extras'
  | 'gift_helpdesk'
  | 'general';

export const DEFAULT_FRONTEND_PLANNER_CANVAS_ORDER: FrontendPlannerRsvpCanvasKey[] = [
  'function_groups',
  'meals_drinks',
  'travel_privacy',
  'rsvp_questions',
];

export const DEFAULT_FRONTEND_GUEST_SECTION_ORDER: FrontendGuestRsvpSectionKey[] = [
  'ceremonies',
  'meals',
  'stay_travel',
  'extras',
  'gift_helpdesk',
  'questions',
  'general',
];

function resolveCanonicalFrontendOrder<T extends string>(raw: unknown, defaults: readonly T[]): T[] {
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

export function resolveFrontendPlannerCanvasOrder(raw: unknown): FrontendPlannerRsvpCanvasKey[] {
  return resolveCanonicalFrontendOrder<FrontendPlannerRsvpCanvasKey>(
    raw,
    DEFAULT_FRONTEND_PLANNER_CANVAS_ORDER
  );
}

export function resolveFrontendGuestSectionOrder(raw: unknown): FrontendGuestRsvpSectionKey[] {
  return resolveCanonicalFrontendOrder<FrontendGuestRsvpSectionKey>(
    raw,
    DEFAULT_FRONTEND_GUEST_SECTION_ORDER
  );
}

export function reorderListItems<T>(
  items: readonly T[],
  fromIndex: number,
  toIndex: number
): T[] {
  if (
    fromIndex === toIndex ||
    fromIndex < 0 ||
    toIndex < 0 ||
    fromIndex >= items.length ||
    toIndex >= items.length
  ) {
    return [...items];
  }
  const next = [...items];
  const [moved] = next.splice(fromIndex, 1);
  next.splice(toIndex, 0, moved);
  return next;
}

export interface FrontendSectionNoteConfig {
  enabled: boolean;
  label: string;
  placeholder: string;
  required: boolean;
}

export const DEFAULT_FRONTEND_SECTION_NOTES: Record<FrontendSectionNoteKey, FrontendSectionNoteConfig> = {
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

export function resolveFrontendSectionNotes(
  cfg: any
): Record<FrontendSectionNoteKey, FrontendSectionNoteConfig> {
  const raw = cfg?.sectionNotes && typeof cfg.sectionNotes === 'object' ? cfg.sectionNotes : {};
  const build = (key: FrontendSectionNoteKey, fallbackEnabled: boolean): FrontendSectionNoteConfig => {
    const def = DEFAULT_FRONTEND_SECTION_NOTES[key];
    const entry = raw[key] && typeof raw[key] === 'object' ? raw[key] : {};
    return {
      enabled: entry.enabled !== undefined ? Boolean(entry.enabled) : fallbackEnabled,
      label:
        typeof entry.label === 'string' && entry.label.trim()
          ? entry.label.trim().slice(0, 80)
          : def.label,
      placeholder:
        typeof entry.placeholder === 'string'
          ? entry.placeholder.trim().slice(0, 160)
          : def.placeholder,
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

export interface FrontendRsvpFieldPolicy {
  rsvpDeadline: string | null;
  lockRsvpAfterDeadline: boolean;
  askMeals: boolean;
  mealQuestionLabel: string;
  askFoodAllergies: boolean;
  sectionNotes: Record<FrontendSectionNoteKey, FrontendSectionNoteConfig>;
  allowMaybeRsvp: boolean;
  collectDeclineBlessings: boolean;
  livestreamUrl: string;
  dietaryOptions: Array<{
    key: string;
    label: string;
    description?: string;
    enabled: boolean;
    isChauviharEarlyMeal?: boolean;
    isNonVeg?: boolean;
  }>;
  beverageConfig: {
    enabled: boolean;
    label: string;
    options: Array<{ key: string; label: string; enabled: boolean }>;
  };
  songRequestEnabled: boolean;
  allowDanceOptIn: boolean;
  allowPlusOneRequests: boolean;
  wheelchairToggleEnabled: boolean;
  cribToggleEnabled: boolean;
  showAccessibility: boolean;
  showStayNeeded: boolean;
  showPickupNeed: boolean;
  showTravelArrival: boolean;
  allowTicketUploadInRsvp: boolean;
  requireIdProofForOutstation: boolean;
  maskSensitiveIds: boolean;
  hidePrivateVenuesUntilRsvp: boolean;
  hotelCheckInHour: number;
  hotelCheckInMinute: number;
  hotelCheckOutHour: number;
  hotelCheckOutMinute: number;
  hotelCheckoutNote: string;
  questions: Array<{
    key: string;
    label: string;
    type: 'boolean' | 'text' | 'single_choice' | 'multi_choice';
    options?: string[];
    required?: boolean;
    enabled: boolean;
    pageGroup: 'attendance' | 'dietary' | 'travel_stay';
    ceremonyIds?: string[];
    helperText?: string;
    groupHeading?: string;
  }>;
  giftPolicy: 'none' | 'blessings_only' | 'no_boxed_gifts' | 'registry' | 'custom';
  giftPolicyNote: string;
  giftRegistryUrl: string;
  plannerCanvasOrder: FrontendPlannerRsvpCanvasKey[];
  guestSectionOrder: FrontendGuestRsvpSectionKey[];
}

export function resolveFrontendRsvpFieldPolicy(
  wedding: any,
  household?: any,
  serverPolicy?: FrontendRsvpFieldPolicy | null
): FrontendRsvpFieldPolicy {
  if (serverPolicy) return serverPolicy;

  const cfg = wedding?.rsvpConfig || {};
  const hhGroupId = readHouseholdFunctionGroupIdClient(household);
  const matchedGroup = hhGroupId ? findWeddingFunctionGroupByIdClient(wedding, hhGroupId) : null;
  const isLocal = String(household?.guestOrigin || 'outstation').toLowerCase() === 'local';
  const groupVis = matchedGroup?.questionVisibility || null;

  const stayEnabledGlobally = cfg.askHotelStay !== false;
  const pickupEnabledGlobally = cfg.askPickupNeed !== false;

  const showStayNeeded =
    stayEnabledGlobally &&
    (groupVis?.showStayNeeded !== undefined ? Boolean(groupVis.showStayNeeded) : !isLocal);
  const showPickupNeed =
    pickupEnabledGlobally &&
    (groupVis?.showTravelArrival !== undefined ? Boolean(groupVis.showTravelArrival) : !isLocal);
  const showTravelArrival = showPickupNeed;
  const allowTicketUploadInRsvp =
    cfg.allowTicketUploadInRsvp !== false && showPickupNeed;
  const showAccessibility =
    groupVis?.showAccessibility !== undefined ? Boolean(groupVis.showAccessibility) : true;
  const requireIdProofForOutstation = Boolean(cfg.requireIdProofForOutstation) && !isLocal;

  const rawDeadline = cfg.rsvpDeadline ? new Date(cfg.rsvpDeadline) : null;
  const rsvpDeadline =
    rawDeadline && !Number.isNaN(rawDeadline.getTime()) ? rawDeadline.toISOString() : null;

  const safeUrl = (raw: unknown): string => {
    const t = String(raw || '').trim();
    return /^https?:\/\//i.test(t) ? t : '';
  };

  const askMeals = cfg.askMeals !== false;
  const rawSectionNotes = resolveFrontendSectionNotes(cfg);
  const sectionNotes: Record<FrontendSectionNoteKey, FrontendSectionNoteConfig> = {
    meals: {
      ...rawSectionNotes.meals,
      enabled: rawSectionNotes.meals.enabled && askMeals,
    },
    drinks: {
      ...rawSectionNotes.drinks,
      enabled: rawSectionNotes.drinks.enabled && Boolean(cfg.beverageConfig?.enabled),
    },
    rooms: {
      ...rawSectionNotes.rooms,
      enabled: rawSectionNotes.rooms.enabled && showStayNeeded,
    },
    travel: {
      ...rawSectionNotes.travel,
      enabled: rawSectionNotes.travel.enabled && showPickupNeed,
    },
    general: { ...rawSectionNotes.general },
  };

  return {
    rsvpDeadline,
    lockRsvpAfterDeadline: Boolean(cfg.lockRsvpAfterDeadline),
    askMeals,
    mealQuestionLabel: String(cfg.mealQuestionLabel || 'Meal & Dietary Preference'),
    askFoodAllergies: sectionNotes.meals.enabled,
    sectionNotes,
    allowMaybeRsvp: cfg.allowMaybeRsvp !== false,
    collectDeclineBlessings: cfg.collectDeclineBlessings !== false,
    livestreamUrl: safeUrl(cfg.livestreamUrl),
    dietaryOptions: Array.isArray(cfg.dietaryOptions)
      ? cfg.dietaryOptions
          .filter((d: any) => d && d.enabled !== false)
          .sort((a: any, b: any) => Number(a.sortOrder || 0) - Number(b.sortOrder || 0))
          .map((d: any) => ({
            key: String(d.key),
            label: String(d.label),
            ...(d.description ? { description: String(d.description) } : {}),
            enabled: true,
            ...(d.isChauviharEarlyMeal ? { isChauviharEarlyMeal: true } : {}),
            ...(d.isNonVeg ? { isNonVeg: true } : {}),
          }))
      : [],
    beverageConfig: {
      enabled: Boolean(cfg.beverageConfig?.enabled),
      label: String(cfg.beverageConfig?.label || 'Drinks & Bar Preference'),
      options: Array.isArray(cfg.beverageConfig?.options)
        ? cfg.beverageConfig.options
            .filter((o: any) => o && o.enabled !== false)
            .map((o: any) => ({
              key: String(o.key),
              label: String(o.label),
              enabled: true,
            }))
        : [],
    },
    songRequestEnabled: Boolean(cfg.songRequestEnabled),
    allowDanceOptIn: Boolean(cfg.allowDanceOptIn),
    allowPlusOneRequests: cfg.allowPlusOneRequests !== false,
    wheelchairToggleEnabled: cfg.wheelchairToggleEnabled !== false && showAccessibility,
    cribToggleEnabled: cfg.cribToggleEnabled !== false && showAccessibility,
    showAccessibility,
    showStayNeeded,
    showPickupNeed,
    showTravelArrival,
    allowTicketUploadInRsvp,
    requireIdProofForOutstation,
    maskSensitiveIds: wedding?.maskSensitiveIds !== false,
    hidePrivateVenuesUntilRsvp: Boolean(cfg.hidePrivateVenuesUntilRsvp),
    hotelCheckInHour: Number.isFinite(Number(cfg.hotelCheckInHour))
      ? Number(cfg.hotelCheckInHour)
      : 14,
    hotelCheckInMinute: Number.isFinite(Number(cfg.hotelCheckInMinute))
      ? Number(cfg.hotelCheckInMinute)
      : 0,
    hotelCheckOutHour: Number.isFinite(Number(cfg.hotelCheckOutHour))
      ? Number(cfg.hotelCheckOutHour)
      : 11,
    hotelCheckOutMinute: Number.isFinite(Number(cfg.hotelCheckOutMinute))
      ? Number(cfg.hotelCheckOutMinute)
      : 0,
    hotelCheckoutNote: String(cfg.hotelCheckoutNote || ''),
    questions: Array.isArray(cfg.questions)
      ? cfg.questions
          .filter((q: any) => q && q.enabled !== false)
          .sort((a: any, b: any) => Number(a.sortOrder || 0) - Number(b.sortOrder || 0))
          .map((q: any) => ({
            key: String(q.key),
            label: String(q.label),
            type: q.type || 'text',
            ...(Array.isArray(q.options) ? { options: q.options.map(String) } : {}),
            ...(q.required ? { required: true } : {}),
            enabled: true,
            pageGroup: q.pageGroup || 'attendance',
            ...(Array.isArray(q.ceremonyIds) ? { ceremonyIds: q.ceremonyIds.map(String) } : {}),
            ...(q.helperText ? { helperText: String(q.helperText) } : {}),
            ...(q.groupHeading ? { groupHeading: String(q.groupHeading) } : {}),
          }))
      : [],
    giftPolicy: (['none', 'blessings_only', 'no_boxed_gifts', 'registry', 'custom'].includes(
      String(cfg.giftPolicy)
    )
      ? cfg.giftPolicy
      : 'none') as FrontendRsvpFieldPolicy['giftPolicy'],
    giftPolicyNote: String(cfg.giftPolicyNote || ''),
    giftRegistryUrl: safeUrl(cfg.giftRegistryUrl),
    plannerCanvasOrder: resolveFrontendPlannerCanvasOrder(cfg.plannerCanvasOrder),
    guestSectionOrder: resolveFrontendGuestSectionOrder(cfg.guestSectionOrder),
  };
}
