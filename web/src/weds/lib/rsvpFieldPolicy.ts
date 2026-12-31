import {
  findWeddingFunctionGroupByIdClient,
  readHouseholdFunctionGroupIdClient,
} from './functionGroups';

/**
 * Isomorphic frontend mirror of `kernel-os/src/wedding/utils/rsvpFieldPolicy.ts`.
 * Prefers server-resolved `rsvpFieldPolicy` from guest portal responses when present,
 * and falls back cleanly for client previews or offline hydration.
 */

export interface FrontendRsvpFieldPolicy {
  rsvpDeadline: string | null;
  allowMaybeRsvp: boolean;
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
  }>;
  giftPolicy: 'none' | 'blessings_only' | 'no_boxed_gifts' | 'custom';
  giftPolicyNote: string;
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

  return {
    rsvpDeadline,
    allowMaybeRsvp: cfg.allowMaybeRsvp !== false,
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
          }))
      : [],
    giftPolicy: (cfg.giftPolicy || 'none') as FrontendRsvpFieldPolicy['giftPolicy'],
    giftPolicyNote: String(cfg.giftPolicyNote || ''),
  };
}
