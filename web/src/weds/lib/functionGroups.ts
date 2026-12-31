/**
 * Client-side Function Group & Guest Geography normalization helpers for Wedding OS.
 * Non-destructive fallbacks preserve legacy payloads (`inviteTiers`, `inviteTierId`, `tierId`,
 * `defaultInviteTiers`, `'local'`, `'outstation'`).
 */

export type ClientInviteScope = 'individual' | 'couple' | 'sahparivar' | 'named_only';

export interface ClientFunctionGroup {
  groupId: string;
  label: string;
  description?: string;
  ceremonyIds: string[];
  defaultInviteScope: ClientInviteScope;
  defaultSeatCap: number;
  questionVisibility: {
    showStayNeeded: boolean;
    showTravelArrival: boolean;
    showAccessibility: boolean;
  };
  sortOrder: number;
}

export const WEDDING_PENDING_CONFIG_TAB_STORAGE_KEY = 'wed_pending_config_tab';

export const GUEST_GEOGRAPHY_OPTIONS = [
  { value: 'local', label: 'Native' },
  { value: 'outstation', label: 'Domestic' },
  { value: 'nri', label: 'NRI' },
] as const;

export function readWeddingFunctionGroupsClient(wedding: any): ClientFunctionGroup[] {
  const canonical = Array.isArray(wedding?.functionGroups) ? wedding.functionGroups : [];
  const legacy = Array.isArray(wedding?.inviteTiers) ? wedding.inviteTiers : [];
  const source = canonical.length > 0 ? canonical : legacy;

  return source
    .map((raw: any, index: number): ClientFunctionGroup | null => {
      const groupId = String(raw?.groupId || raw?.tierId || '').trim();
      if (!groupId) return null;
      const scopeRaw = String(raw?.defaultInviteScope || 'sahparivar').trim();
      const defaultInviteScope: ClientInviteScope =
        scopeRaw === 'individual' || scopeRaw === 'couple' || scopeRaw === 'sahparivar' || scopeRaw === 'named_only'
          ? scopeRaw
          : 'sahparivar';
      const cap = Number(raw?.defaultSeatCap);
      const qv = raw?.questionVisibility && typeof raw.questionVisibility === 'object' ? raw.questionVisibility : {};
      return {
        groupId,
        label: String(raw?.label || raw?.name || groupId).trim(),
        ...(raw?.description ? { description: String(raw.description).trim() } : {}),
        ceremonyIds: Array.isArray(raw?.ceremonyIds)
          ? raw.ceremonyIds.map((c: any) => String(c?._id || c || '').trim()).filter(Boolean)
          : [],
        defaultInviteScope,
        defaultSeatCap: Number.isFinite(cap) && cap >= 1 ? Math.round(cap) : 4,
        questionVisibility: {
          showStayNeeded: qv.showStayNeeded !== false,
          showTravelArrival: qv.showTravelArrival !== false,
          showAccessibility: qv.showAccessibility !== false,
        },
        sortOrder: Number.isFinite(Number(raw?.sortOrder)) ? Number(raw.sortOrder) : index,
      };
    })
    .filter((item: ClientFunctionGroup | null): item is ClientFunctionGroup => item !== null)
    .sort((a: ClientFunctionGroup, b: ClientFunctionGroup) => a.sortOrder - b.sortOrder);
}

export function findWeddingFunctionGroupByIdClient(
  wedding: any,
  groupId?: string | null
): ClientFunctionGroup | undefined {
  const id = String(groupId || '').trim();
  if (!id) return undefined;
  return readWeddingFunctionGroupsClient(wedding).find((g) => g.groupId === id);
}

export function readHouseholdFunctionGroupIdClient(household: any): string {
  return String(household?.functionGroupId || household?.inviteTierId || '').trim();
}

export function readAgencyDefaultFunctionGroupsClient(agency: any): Array<{
  groupId: string;
  label: string;
  description?: string;
  defaultInviteScope: ClientInviteScope;
  defaultSeatCap: number;
}> {
  const canonical = Array.isArray(agency?.catalogs?.defaultFunctionGroups)
    ? agency.catalogs.defaultFunctionGroups
    : [];
  const legacy = Array.isArray(agency?.catalogs?.defaultInviteTiers)
    ? agency.catalogs.defaultInviteTiers
    : [];
  const source = canonical.length > 0 ? canonical : legacy;
  return source
    .map((raw: any) => {
      const groupId = String(raw?.groupId || raw?.tierId || '').trim();
      if (!groupId) return null;
      const scopeRaw = String(raw?.defaultInviteScope || 'sahparivar').trim();
      const defaultInviteScope: ClientInviteScope =
        scopeRaw === 'individual' || scopeRaw === 'couple' || scopeRaw === 'sahparivar' || scopeRaw === 'named_only'
          ? scopeRaw
          : 'sahparivar';
      const cap = Number(raw?.defaultSeatCap);
      return {
        groupId,
        label: String(raw?.label || raw?.name || groupId).trim(),
        ...(raw?.description ? { description: String(raw.description).trim() } : {}),
        defaultInviteScope,
        defaultSeatCap: Number.isFinite(cap) && cap >= 1 ? Math.round(cap) : 4,
      };
    })
    .filter((x: any): x is NonNullable<typeof x> => x !== null);
}

export function openFunctionGroupsManager() {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.setItem(WEDDING_PENDING_CONFIG_TAB_STORAGE_KEY, 'tiers');
  } catch {
    // ignore storage errors
  }
  window.dispatchEvent(
    new CustomEvent('tharo:wedding-navigate-subtab', {
      detail: { subTab: 'wedding_setup', focusConfigTab: 'tiers' },
    })
  );
  window.dispatchEvent(
    new CustomEvent('tharo:wedding-focus-config-tab', {
      detail: { tab: 'tiers' },
    })
  );
}
