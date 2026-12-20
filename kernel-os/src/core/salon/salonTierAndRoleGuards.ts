import { NextFunction, Request, Response } from 'express';
import mongoose from 'mongoose';
import Tenant from '../tenant/Tenant';
import Membership from '../auth/Membership';
import SalonStaff from '../../models/salon/SalonStaff';
import {
  EffectiveTenantCapabilities,
  REQUIRED_TIER_FOR_FEATURE,
  resolveEffectiveTenantCapabilities,
  SalonPlanFeatureKey,
} from '../billing/planCatalog';
import {
  getTenantQueryValue,
  normalizeSalonBranchId,
  resolveMongoTenantId,
} from './salonHelpers';

export type SalonPersona =
  | 'owner'
  | 'branch_manager'
  | 'receptionist'
  | 'stylist'
  | 'accountant'
  | 'viewer';

export interface SalonPersonaContext {
  persona: SalonPersona;
  isExplicitPersona: boolean;
  salonStaffId: string | null;
  salonStaffName: string | null;
  assignedBranchId: string | null;
}

const TIER_CACHE_TTL_MS = 15_000;
const tierCapabilitiesCache = new Map<
  string,
  { value: EffectiveTenantCapabilities; expiresAt: number }
>();

const PERSONA_CACHE_TTL_MS = 30_000;
const salonPersonaCache = new Map<
  string,
  { value: SalonPersonaContext; expiresAt: number }
>();

export function invalidateSalonTierCache(tenantId?: string | null, slug?: string | null): void {
  if (!tenantId && !slug) {
    tierCapabilitiesCache.clear();
    return;
  }
  if (tenantId) tierCapabilitiesCache.delete(String(tenantId).trim());
  if (slug) tierCapabilitiesCache.delete(String(slug).trim().toLowerCase());
}

export function invalidateSalonPersonaCache(tenantId?: string | null, email?: string | null): void {
  if (!tenantId && !email) {
    salonPersonaCache.clear();
    return;
  }
  const tidStr = tenantId ? String(tenantId) : '';
  const cleanEmail = email ? String(email).trim().toLowerCase() : '';
  for (const key of Array.from(salonPersonaCache.keys())) {
    if ((tidStr && key.startsWith(`${tidStr}:`)) || (cleanEmail && key.endsWith(`:${cleanEmail}`))) {
      salonPersonaCache.delete(key);
    }
  }
}

export function resolveSalonRequestTenantId(req: Request): string {
  const user = (req as any).user;
  if (user?.role === 'SUPER_ADMIN') {
    const requested =
      (req.query?.tenantId as string) ||
      (req.body?.tenantId as string) ||
      (req.headers['x-tenant-id'] as string);
    if (requested) return String(requested);
  }
  return String(user?.tenantId || req.headers['x-tenant-id'] || '');
}

export async function loadSalonTenantCapabilities(
  tenantId: string
): Promise<EffectiveTenantCapabilities> {
  const cleanId = String(tenantId || '').trim();
  if (!cleanId) {
    return resolveEffectiveTenantCapabilities(null);
  }

  const cachedDirect = tierCapabilitiesCache.get(cleanId);
  if (cachedDirect && Date.now() < cachedDirect.expiresAt) {
    return cachedDirect.value;
  }

  const { mongoTenantId } = await resolveMongoTenantId(cleanId).catch(() => ({
    mongoTenantId: mongoose.Types.ObjectId.isValid(cleanId) ? cleanId : null,
  }));

  if (mongoTenantId) {
    const cachedCanonical = tierCapabilitiesCache.get(mongoTenantId);
    if (cachedCanonical && Date.now() < cachedCanonical.expiresAt) {
      return cachedCanonical.value;
    }
  }

  const tenantDoc: any = mongoTenantId
    ? await Tenant.findById(mongoTenantId)
        .select('_id slug planTier entitlements pipoCredits.planTierKey')
        .lean()
    : await Tenant.findOne({ slug: cleanId.toLowerCase() })
        .select('_id slug planTier entitlements pipoCredits.planTierKey')
        .lean();

  const resolved = resolveEffectiveTenantCapabilities(tenantDoc);
  const canonicalKey = tenantDoc?._id ? String(tenantDoc._id) : cleanId;
  const slugKey = tenantDoc?.slug ? String(tenantDoc.slug).trim().toLowerCase() : null;
  if (tierCapabilitiesCache.size >= 1000) {
    const oldest = tierCapabilitiesCache.keys().next().value;
    if (oldest !== undefined) tierCapabilitiesCache.delete(oldest);
  }
  const entry = {
    value: resolved,
    expiresAt: Date.now() + TIER_CACHE_TTL_MS,
  };
  tierCapabilitiesCache.set(canonicalKey, entry);
  if (slugKey && slugKey !== canonicalKey) {
    tierCapabilitiesCache.set(slugKey, entry);
  }
  if (cleanId !== canonicalKey && cleanId !== slugKey) {
    tierCapabilitiesCache.set(cleanId, entry);
  }
  return resolved;
}

export function requireSalonPlanFeature(feature: SalonPlanFeatureKey, customMessage?: string) {
  return async (req: Request, res: Response, next: NextFunction) => {
    try {
      const tenantId = resolveSalonRequestTenantId(req);
      const caps = await loadSalonTenantCapabilities(tenantId);
      if (caps.features[feature]) {
        return next();
      }
      const requiredTier = REQUIRED_TIER_FOR_FEATURE[feature];
      const tierTitle = requiredTier === 'ultra' ? 'Ultra' : 'Pro';
      return res.status(403).json({
        success: false,
        code: 'PLAN_UPGRADE_REQUIRED',
        feature,
        currentTier: caps.id,
        requiredTier,
        error:
          customMessage ||
          `This capability requires the Salon ${tierTitle} plan. Upgrade your subscription to unlock it.`,
      });
    } catch {
      return res.status(503).json({
        success: false,
        error: 'Unable to verify salon plan entitlement.',
      });
    }
  };
}

export async function resolveSalonPersonaContext(req: Request): Promise<SalonPersonaContext> {
  const user = (req as any).user || {};
  const roleUpper = String(user.role || '').toUpperCase();
  const tenantId = resolveSalonRequestTenantId(req);
  const userIdStr = user.userId ? String(user.userId) : '';
  const emailLower = user.email ? String(user.email).trim().toLowerCase() : '';
  const cacheKey = `${tenantId}:${roleUpper}:${userIdStr}:${emailLower}`;

  const cached = salonPersonaCache.get(cacheKey);
  if (cached && Date.now() < cached.expiresAt) {
    return cached.value;
  }

  let sStaff: any = null;
  if (tenantId && (userIdStr || emailLower)) {
    const tenantScope = await getTenantQueryValue(tenantId).catch(() => tenantId);
    const staffOr: any[] = [];
    if (userIdStr) staffOr.push({ userId: userIdStr });
    if (emailLower) staffOr.push({ email: emailLower });
    if (staffOr.length > 0) {
      sStaff = await SalonStaff.findOne({
        tenantId: tenantScope,
        isActive: { $ne: false },
        $or: staffOr,
      })
        .select('_id name role roleId branchId')
        .lean()
        .catch(() => null);
    }
  }

  let membershipRole = '';
  if (
    userIdStr &&
    mongoose.Types.ObjectId.isValid(tenantId) &&
    mongoose.Types.ObjectId.isValid(userIdStr)
  ) {
    const mem: any = await Membership.findOne({
      tenantId,
      userId: userIdStr,
      status: 'active',
    })
      .select('role')
      .lean()
      .catch(() => null);
    membershipRole = String(mem?.role || '').toLowerCase();
  }

  const assignedBranchId =
    sStaff?.branchId && sStaff.branchId !== 'all'
      ? normalizeSalonBranchId(String(sStaff.branchId))
      : null;

  const staffRoleId = String(sStaff?.roleId || '').toLowerCase();
  const staffRoleTitle = String(sStaff?.role || '').toLowerCase();

  let persona: SalonPersona = 'receptionist';
  let isExplicitPersona = Boolean(sStaff);

  if (roleUpper === 'SUPER_ADMIN' || roleUpper === 'TENANT_ADMIN' || membershipRole === 'owner' || membershipRole === 'super_admin') {
    persona = 'owner';
    isExplicitPersona = true;
  } else if (
    staffRoleId === 'role_inventory_accountant' ||
    /\b(accountant|finance|ca|auditor|bookkeeper|controller)\b/.test(staffRoleTitle)
  ) {
    persona = 'accountant';
    isExplicitPersona = true;
  } else if (roleUpper === 'VIEWER') {
    persona = 'viewer';
    isExplicitPersona = true;
  } else if (
    roleUpper === 'MANAGER' ||
    membershipRole === 'manager' ||
    staffRoleId === 'role_salon_director' ||
    /\b(manager|director|lead|head)\b/.test(staffRoleTitle)
  ) {
    persona = 'branch_manager';
    isExplicitPersona = true;
  } else if (
    sStaff &&
    (staffRoleId === 'role_master_stylist' ||
      (/\b(stylist|therapist|esthetician|beautician|barber|artist|colorist|technician|masseuse)\b/.test(
        staffRoleTitle
      ) &&
        !/\b(reception|receptionist|front\s*desk|cashier|coordinator)\b/.test(staffRoleTitle)))
  ) {
    persona = 'stylist';
    isExplicitPersona = true;
  } else if (
    sStaff &&
    (staffRoleId === 'role_front_desk' ||
      /\b(reception|receptionist|front\s*desk|cashier|executive|coordinator)\b/.test(staffRoleTitle))
  ) {
    persona = 'receptionist';
    isExplicitPersona = true;
  } else if (roleUpper === 'AGENT' && !sStaff) {
    persona = 'receptionist';
    isExplicitPersona = false;
  }

  const ctx: SalonPersonaContext = {
    persona,
    isExplicitPersona,
    salonStaffId: sStaff?._id ? String(sStaff._id) : null,
    salonStaffName: sStaff?.name ? String(sStaff.name) : null,
    assignedBranchId,
  };

  if (salonPersonaCache.size >= 1000) {
    const oldest = salonPersonaCache.keys().next().value;
    if (oldest !== undefined) salonPersonaCache.delete(oldest);
  }
  salonPersonaCache.set(cacheKey, {
    value: ctx,
    expiresAt: Date.now() + PERSONA_CACHE_TTL_MS,
  });
  return ctx;
}

/**
 * Blocks callers whose explicit Salon staff assignment belongs to `blocked` personas.
 * Generic AGENT fixtures in unit tests (`isExplicitPersona === false`) keep their existing access
 * unless explicitly assigned a restricted SalonStaff role.
 */
export function requireSalonRoleOrPersona(
  allowedJwtRoles: string[],
  allowedExplicitPersonas: SalonPersona[],
  customMessage?: string
) {
  const allowedUpper = allowedJwtRoles.map((r) => r.toUpperCase());
  return async (req: Request, res: Response, next: NextFunction) => {
    try {
      const roleUpper = String((req as any).user?.role || '').toUpperCase();
      if (allowedUpper.includes(roleUpper)) {
        return next();
      }
      const ctx = await resolveSalonPersonaContext(req);
      if (ctx.isExplicitPersona && allowedExplicitPersonas.includes(ctx.persona)) {
        return next();
      }
      return res.status(403).json({
        success: false,
        code: 'ROLE_ACCESS_DENIED',
        persona: ctx.persona,
        error: customMessage || 'Insufficient role permission for this Salon resource.',
      });
    } catch {
      return res.status(403).json({
        success: false,
        code: 'ROLE_ACCESS_DENIED',
        error: customMessage || 'Insufficient role permission for this Salon resource.',
      });
    }
  };
}

export function blockExplicitSalonPersonas(
  blocked: SalonPersona[],
  customMessage?: string
) {
  return async (req: Request, res: Response, next: NextFunction) => {
    try {
      const ctx = await resolveSalonPersonaContext(req);
      if (ctx.isExplicitPersona && blocked.includes(ctx.persona)) {
        return res.status(403).json({
          success: false,
          code: 'ROLE_ACCESS_DENIED',
          persona: ctx.persona,
          error:
            customMessage ||
            `Access denied: Your role (${ctx.persona.replace('_', ' ')}) does not have permission for this data.`,
        });
      }
      return next();
    } catch {
      return next();
    }
  };
}
