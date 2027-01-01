import type { GuestRsvpSectionKey, PlannerRsvpCanvasKey } from '../models/Wedding';
import {
  resolveEffectiveRsvpConfigForWedding,
  resolveGuestSectionOrder,
  resolvePlannerCanvasOrder,
  resolveSectionNotes,
  type ResolvedSectionNote,
  type SectionNoteKeyType,
} from '../data/rsvpSuggestionRegistry';
import { findWeddingFunctionGroupById, readHouseholdFunctionGroupId } from './functionGroups';

export interface RsvpFieldPolicy {
  rsvpDeadline: string | null;
  lockRsvpAfterDeadline: boolean;
  askMeals: boolean;
  mealQuestionLabel: string;
  askFoodAllergies: boolean;
  sectionNotes: Record<SectionNoteKeyType, ResolvedSectionNote>;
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
  plannerCanvasOrder: PlannerRsvpCanvasKey[];
  guestSectionOrder: GuestRsvpSectionKey[];
}

/**
 * Single server-side source of truth combining `wedding.rsvpConfig`
 * with the household's matching `functionGroups[].questionVisibility` (legacy `inviteTiers` fallback).
 */
export function buildRsvpFieldPolicy(wedding: any, household?: any): RsvpFieldPolicy {
  const effective = resolveEffectiveRsvpConfigForWedding(wedding || {});
  const hhGroupId = readHouseholdFunctionGroupId(household);
  const matchedGroup = hhGroupId ? findWeddingFunctionGroupById(wedding, hhGroupId) : null;

  const isLocalHousehold = String(household?.guestOrigin || 'outstation').toLowerCase() === 'local';
  const groupVis = matchedGroup?.questionVisibility || null;

  const stayEnabledGlobally = effective.askHotelStay !== false;
  const pickupEnabledGlobally = effective.askPickupNeed !== false;

  const showStayNeeded =
    stayEnabledGlobally &&
    (groupVis?.showStayNeeded !== undefined ? Boolean(groupVis.showStayNeeded) : !isLocalHousehold);
  const showPickupNeed =
    pickupEnabledGlobally &&
    (groupVis?.showTravelArrival !== undefined
      ? Boolean(groupVis.showTravelArrival)
      : !isLocalHousehold);
  const showTravelArrival = showPickupNeed;
  const allowTicketUploadInRsvp =
    effective.allowTicketUploadInRsvp !== false && showPickupNeed;
  const showAccessibility =
    groupVis?.showAccessibility !== undefined ? Boolean(groupVis.showAccessibility) : true;

  const requireIdProofForOutstation =
    Boolean(effective.requireIdProofForOutstation) && !isLocalHousehold;

  const askMeals = effective.askMeals !== false;
  const rawSectionNotes = resolveSectionNotes(effective);
  const sectionNotes: Record<SectionNoteKeyType, ResolvedSectionNote> = {
    meals: {
      ...rawSectionNotes.meals,
      enabled: rawSectionNotes.meals.enabled && askMeals,
    },
    drinks: {
      ...rawSectionNotes.drinks,
      enabled: rawSectionNotes.drinks.enabled && Boolean(effective.beverageConfig?.enabled),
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
    rsvpDeadline: effective.rsvpDeadline ? new Date(effective.rsvpDeadline).toISOString() : null,
    lockRsvpAfterDeadline: Boolean(effective.lockRsvpAfterDeadline),
    askMeals,
    mealQuestionLabel: String(effective.mealQuestionLabel || 'Meal & Dietary Preference'),
    askFoodAllergies: sectionNotes.meals.enabled,
    sectionNotes,
    allowMaybeRsvp: effective.allowMaybeRsvp !== false,
    collectDeclineBlessings: effective.collectDeclineBlessings !== false,
    livestreamUrl: String(effective.livestreamUrl || ''),
    dietaryOptions: (effective.dietaryOptions || [])
      .filter((d: any) => d && d.enabled !== false)
      .sort((a: any, b: any) => Number(a.sortOrder || 0) - Number(b.sortOrder || 0))
      .map((d: any) => ({
        key: String(d.key),
        label: String(d.label),
        ...(d.description ? { description: String(d.description) } : {}),
        enabled: true,
        ...(d.isChauviharEarlyMeal ? { isChauviharEarlyMeal: true } : {}),
        ...(d.isNonVeg ? { isNonVeg: true } : {}),
      })),
    beverageConfig: {
      enabled: Boolean(effective.beverageConfig?.enabled),
      label: String(effective.beverageConfig?.label || 'Beverage Preference'),
      options: (effective.beverageConfig?.options || [])
        .filter((o: any) => o && o.enabled !== false)
        .map((o: any) => ({
          key: String(o.key),
          label: String(o.label),
          enabled: true,
        })),
    },
    songRequestEnabled: Boolean(effective.songRequestEnabled),
    allowDanceOptIn: Boolean(effective.allowDanceOptIn),
    allowPlusOneRequests: effective.allowPlusOneRequests !== false,
    wheelchairToggleEnabled: effective.wheelchairToggleEnabled !== false && showAccessibility,
    cribToggleEnabled: effective.cribToggleEnabled !== false && showAccessibility,
    showAccessibility,
    showStayNeeded,
    showPickupNeed,
    showTravelArrival,
    allowTicketUploadInRsvp,
    requireIdProofForOutstation,
    maskSensitiveIds: wedding?.maskSensitiveIds !== false,
    hidePrivateVenuesUntilRsvp: Boolean(effective.hidePrivateVenuesUntilRsvp),
    hotelCheckInHour: Number.isFinite(Number(effective.hotelCheckInHour))
      ? Number(effective.hotelCheckInHour)
      : 14,
    hotelCheckInMinute: Number.isFinite(Number(effective.hotelCheckInMinute))
      ? Number(effective.hotelCheckInMinute)
      : 0,
    hotelCheckOutHour: Number.isFinite(Number(effective.hotelCheckOutHour))
      ? Number(effective.hotelCheckOutHour)
      : 11,
    hotelCheckOutMinute: Number.isFinite(Number(effective.hotelCheckOutMinute))
      ? Number(effective.hotelCheckOutMinute)
      : 0,
    hotelCheckoutNote: String(effective.hotelCheckoutNote || ''),
    questions: (effective.questions || [])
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
      })),
    giftPolicy: (effective.giftPolicy || 'none') as RsvpFieldPolicy['giftPolicy'],
    giftPolicyNote: String(effective.giftPolicyNote || ''),
    giftRegistryUrl: String(effective.giftRegistryUrl || ''),
    plannerCanvasOrder: resolvePlannerCanvasOrder(effective.plannerCanvasOrder),
    guestSectionOrder: resolveGuestSectionOrder(effective.guestSectionOrder),
  };
}
