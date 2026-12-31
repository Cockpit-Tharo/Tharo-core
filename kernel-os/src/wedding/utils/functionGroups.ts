/**
 * Canonical Function Group & Guest Geography normalization utilities for Wedding OS.
 * Non-destructive read fallbacks preserve legacy MongoDB documents (`inviteTiers`, `inviteTierId`,
 * `tierId`, `defaultInviteTiers`, `suggestedTierId`, `targetType: 'invite_tier'`, `'local'`, `'outstation'`)
 * without requiring destructive database migrations.
 */

export type CanonicalInviteScope = 'individual' | 'couple' | 'sahparivar' | 'named_only';
export type CanonicalHeroOverrideTargetType = 'guest_group' | 'function_group';
export type CanonicalGuestOrigin = 'local' | 'outstation' | 'nri';

export interface IFunctionGroupNormalized {
  groupId: string;
  label: string;
  description?: string;
  ceremonyIds: string[];
  defaultInviteScope: CanonicalInviteScope;
  defaultSeatCap: number;
  questionVisibility: {
    showStayNeeded: boolean;
    showTravelArrival: boolean;
    showAccessibility: boolean;
  };
  sortOrder: number;
}

export interface IAgencyDefaultFunctionGroupNormalized {
  groupId: string;
  label: string;
  description?: string;
  defaultInviteScope: CanonicalInviteScope;
  defaultSeatCap: number;
}

const VALID_INVITE_SCOPES = new Set<string>(['individual', 'couple', 'sahparivar', 'named_only']);

export function normalizeInviteScope(raw: unknown, fallback: CanonicalInviteScope = 'sahparivar'): CanonicalInviteScope {
  const s = String(raw || '').trim().toLowerCase();
  return VALID_INVITE_SCOPES.has(s) ? (s as CanonicalInviteScope) : fallback;
}

/**
 * Read Function Groups from a Wedding document (plain, lean, or hydrated Mongoose doc),
 * preferring canonical `functionGroups` and falling back non-destructively to legacy `inviteTiers`.
 */
export function readWeddingFunctionGroups(wedding: any): IFunctionGroupNormalized[] {
  const canonical = Array.isArray(wedding?.functionGroups) ? wedding.functionGroups : [];
  const legacy = Array.isArray(wedding?.inviteTiers) ? wedding.inviteTiers : [];
  const source = canonical.length > 0 ? canonical : legacy;

  return source
    .map((raw: any, index: number): IFunctionGroupNormalized | null => {
      const groupId = String(raw?.groupId || raw?.tierId || '').trim();
      if (!groupId) return null;
      const label = String(raw?.label || raw?.name || groupId).trim();
      const description =
        raw?.description !== undefined && raw?.description !== null && String(raw.description).trim()
          ? String(raw.description).trim()
          : undefined;
      const ceremonyIds: string[] = Array.isArray(raw?.ceremonyIds)
        ? Array.from(
            new Set(
              raw.ceremonyIds
                .map((id: unknown) => String(id || '').trim())
                .filter(Boolean)
            )
          )
        : [];
      const defaultSeatCapRaw = Number(raw?.defaultSeatCap);
      const defaultSeatCap = Number.isFinite(defaultSeatCapRaw) && defaultSeatCapRaw >= 1
        ? Math.round(defaultSeatCapRaw)
        : 4;
      const sortOrderRaw = Number(raw?.sortOrder);
      const sortOrder = Number.isFinite(sortOrderRaw) ? sortOrderRaw : index;
      const qv = raw?.questionVisibility && typeof raw.questionVisibility === 'object' ? raw.questionVisibility : {};
      const questionVisibility = {
        showStayNeeded: qv.showStayNeeded !== false,
        showTravelArrival: qv.showTravelArrival !== false,
        showAccessibility: qv.showAccessibility !== false,
      };

      return {
        groupId,
        label,
        ...(description ? { description } : {}),
        ceremonyIds,
        defaultInviteScope: normalizeInviteScope(raw?.defaultInviteScope, 'sahparivar'),
        defaultSeatCap,
        questionVisibility,
        sortOrder,
      };
    })
    .filter((item: IFunctionGroupNormalized | null): item is IFunctionGroupNormalized => item !== null)
    .sort((a: IFunctionGroupNormalized, b: IFunctionGroupNormalized) => a.sortOrder - b.sortOrder);
}

export function findWeddingFunctionGroupById(
  wedding: any,
  groupId: unknown
): IFunctionGroupNormalized | undefined {
  const id = String(groupId || '').trim();
  if (!id) return undefined;
  return readWeddingFunctionGroups(wedding).find((g) => g.groupId === id);
}

export function readHouseholdFunctionGroupId(household: any): string {
  return String(household?.functionGroupId || household?.inviteTierId || '').trim();
}

export function readAgencyDefaultFunctionGroups(agency: any): IAgencyDefaultFunctionGroupNormalized[] {
  const canonical = Array.isArray(agency?.catalogs?.defaultFunctionGroups)
    ? agency.catalogs.defaultFunctionGroups
    : [];
  const legacy = Array.isArray(agency?.catalogs?.defaultInviteTiers)
    ? agency.catalogs.defaultInviteTiers
    : [];
  const source = canonical.length > 0 ? canonical : legacy;

  return source
    .map((raw: any): IAgencyDefaultFunctionGroupNormalized | null => {
      const groupId = String(raw?.groupId || raw?.tierId || '').trim();
      if (!groupId) return null;
      const label = String(raw?.label || raw?.name || groupId).trim();
      const description =
        raw?.description !== undefined && raw?.description !== null && String(raw.description).trim()
          ? String(raw.description).trim()
          : undefined;
      const cap = Number(raw?.defaultSeatCap);
      return {
        groupId,
        label,
        ...(description ? { description } : {}),
        defaultInviteScope: normalizeInviteScope(raw?.defaultInviteScope, 'sahparivar'),
        defaultSeatCap: Number.isFinite(cap) && cap >= 1 ? Math.round(cap) : 4,
      };
    })
    .filter(
      (item: IAgencyDefaultFunctionGroupNormalized | null): item is IAgencyDefaultFunctionGroupNormalized =>
        item !== null
    );
}

export function readSuggestedFunctionGroupId(requestDoc: any): string {
  return String(requestDoc?.suggestedFunctionGroupId || requestDoc?.suggestedTierId || '').trim();
}

export function readGuestGroupFunctionGroupId(groupDoc: any): string {
  return String(
    groupDoc?.filterCriteria?.functionGroupId || groupDoc?.filterCriteria?.inviteTierId || ''
  ).trim();
}

export function isFunctionGroupHeroOverride(override: any): boolean {
  const targetType = String(override?.targetType || '').trim();
  return targetType === 'function_group' || targetType === 'invite_tier';
}

export function sanitizeHeroOverrideTargetType(raw: unknown): CanonicalHeroOverrideTargetType | null {
  const t = String(raw || '').trim();
  if (t === 'guest_group') return 'guest_group';
  if (t === 'function_group' || t === 'invite_tier') return 'function_group';
  return null;
}

/**
 * Normalize Guest Geography input strings from CSV imports, UI, or API payloads
 * into canonical DB enum values (`'local' | 'outstation' | 'nri'`).
 * Accepts both new labels (`Native`, `Domestic`, `NRI`) and legacy labels (`Local`, `Outstation`).
 */
export function normalizeGuestOriginInput(raw: unknown): CanonicalGuestOrigin | null {
  const cleaned = String(raw ?? '')
    .trim()
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/[\s/_-]+/g, ' ')
    .trim();
  if (!cleaned) return null;

  if (
    cleaned === 'native' ||
    cleaned === 'local' ||
    cleaned === 'local city' ||
    cleaned === 'city' ||
    cleaned === 'host city' ||
    cleaned === 'in city' ||
    cleaned === 'resident'
  ) {
    return 'local';
  }
  if (
    cleaned === 'domestic' ||
    cleaned === 'outstation' ||
    cleaned === 'out of city' ||
    cleaned === 'out of town' ||
    cleaned === 'domestic outstation'
  ) {
    return 'outstation';
  }
  if (
    cleaned === 'nri' ||
    cleaned === 'intl' ||
    cleaned === 'international' ||
    cleaned === 'overseas' ||
    cleaned === 'abroad' ||
    cleaned === 'nri intl' ||
    cleaned === 'nri international' ||
    cleaned === 'nri overseas'
  ) {
    return 'nri';
  }
  return null;
}

export function formatGuestOriginLabel(origin: unknown): 'Native' | 'Domestic' | 'NRI' {
  const normalized = normalizeGuestOriginInput(origin);
  if (normalized === 'outstation') return 'Domestic';
  if (normalized === 'nri') return 'NRI';
  return 'Native';
}
