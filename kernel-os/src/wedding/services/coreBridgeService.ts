import { Request } from 'express';
import mongoose, { Types } from 'mongoose';
import crypto from 'node:crypto';
import Tenant, { ITenant, IWhatsAppChannel, invalidateTenantCache, isCoexConnectionMode } from '../../core/tenant/Tenant';
import User, { IUser } from '../../core/auth/User';
import UserSession from '../../core/auth/UserSession';
import Membership, { MembershipRole, mapMembershipRoleToLegacyRole } from '../../core/auth/Membership';
import { verifyAccessToken } from '../../core/auth/authService';
import { terminateUserTenantStreams } from '../../core/events/realtimeEventHub';
import { invalidateAuthStatusCache } from '../../core/auth/authStatusCache';
import { decryptSecret, encryptSecret, isEncryptedSecret } from '../../core/security/secretCrypto';
import { cacheDel } from '../../core/resilience/redisClient';
import { isWorkspaceBillingActive } from '../../core/billing/subscriptionGuard';
import getWeddingAgencyModel, { IWeddingAgency, WeddingPlanType } from '../models/Agency';
import getWeddingUserModel, { IWeddingUser } from '../models/WeddingUser';
import getWeddingModelDef from '../models/Wedding';

function ensureEncryptedToken(token?: string | null): string {
  const raw = typeof token === 'string' ? token.trim() : '';
  if (!raw) return '';
  if (isEncryptedSecret(raw)) return raw;
  return encryptSecret(raw);
}

function mapAgencyPlanToCorePlan(
  planType?: string | null
): {
  planTier: 'standard_pro' | 'enterprise';
  subscriptionStatus: 'trialing' | 'active' | 'past_due' | 'cancelled' | 'paused';
  billingStatus: 'active' | 'past_due' | 'cancelled';
} {
  switch (planType) {
    case 'single_event':
    case 'season_pack':
      return { planTier: 'standard_pro', subscriptionStatus: 'active', billingStatus: 'active' };
    case 'pro_agency':
    case 'custom_plan':
      return { planTier: 'enterprise', subscriptionStatus: 'active', billingStatus: 'active' };
    default:
      return { planTier: 'standard_pro', subscriptionStatus: 'trialing', billingStatus: 'active' };
  }
}

function mapCorePlanToAgencyEntitlements(tenant: ITenant): IWeddingAgency['entitlements'] {
  const isEnterprise = tenant.planTier === 'enterprise';
  const planType: WeddingPlanType =
    tenant.subscriptionStatus === 'trialing'
      ? 'free_sandbox'
      : isEnterprise
      ? 'pro_agency'
      : 'season_pack';
  return {
    planType,
    eventCreditsRemaining: planType === 'free_sandbox' ? 0 : isEnterprise ? 25 : 5,
    maxActiveWeddings: planType === 'free_sandbox' ? 0 : isEnterprise ? 100 : 10,
    maxGuestsPerWedding: planType === 'free_sandbox' ? 250 : isEnterprise ? 2500 : 750,
    maxAdminSeats: tenant.entitlements?.maxAgentSeats || (isEnterprise ? 25 : 5),
    enabledModules: isEnterprise
      ? ['bts', 'games', 'custom_domain', 'extra_wa_pack', 'crew_pwa']
      : ['bts', 'games', 'crew_pwa'],
    whatsappCreditBalance: Math.max(0, Number(tenant.wallet?.balance || 0)),
    updatedAt: new Date(),
  };
}

function mapWeddingUserRoleToMembershipRole(
  weddingUser: Pick<IWeddingUser, 'role' | 'agencyRole'>
): MembershipRole {
  if (weddingUser.role === 'host') return 'event_host';
  if (weddingUser.role === 'planner' && weddingUser.agencyRole === 'super_admin') return 'owner';
  return 'manager';
}

function buildSyncedChannels(
  agency: IWeddingAgency,
  existingChannels: IWhatsAppChannel[] = [],
  opts: {
    removedPhoneNumberIds?: string[];
    overrideChannels?: Array<{
      weddingId: string;
      label?: string;
      brandName?: string;
      wabaId: string;
      phoneNumberId: string;
      displayPhoneNumber?: string;
      accessToken?: string;
      coExEnabled?: boolean;
    }>;
  } = {}
): IWhatsAppChannel[] {
  const removedSet = new Set(
    (opts.removedPhoneNumberIds || [])
      .map((id) => String(id || '').trim())
      .filter(Boolean)
  );
  const byPhoneId = new Map<string, IWhatsAppChannel>();
  for (const ch of existingChannels) {
    if (ch.phoneNumberId) byPhoneId.set(String(ch.phoneNumberId), ch);
  }

  const synced: IWhatsAppChannel[] = [];
  const seenPhoneIds = new Set<string>();
  const poolHasDefault = Boolean(agency.wabaPool?.some((p) => p.isDefault));

  if (
    agency.wabaConfig?.mode === 'agency_waba' &&
    agency.wabaConfig.phoneNumberId &&
    agency.wabaConfig.wabaId
  ) {
    const pid = String(agency.wabaConfig.phoneNumberId).trim();
    if (!removedSet.has(pid)) {
      const prev = byPhoneId.get(pid);
      const coex = agency.wabaConfig.coExEnabled !== false;
      seenPhoneIds.add(pid);
      synced.push({
        ...(prev ? ((prev as any).toObject ? (prev as any).toObject() : prev) : {}),
        channelId: prev?.channelId || 'wedding_primary',
        label: agency.wabaConfig.brandName || agency.name || 'Agency Primary Line',
        wabaId: String(agency.wabaConfig.wabaId).trim(),
        phoneNumberId: pid,
        displayPhoneNumber: String(agency.wabaConfig.displayPhoneNumber || pid).trim(),
        accessToken: ensureEncryptedToken(agency.wabaConfig.accessToken) || prev?.accessToken || '',
        webhookVerifyToken: prev?.webhookVerifyToken || 'tharo_webhook_verify',
        qualityRating: prev?.qualityRating || 'UNKNOWN',
        messagingLimitTier: prev?.messagingLimitTier || 'TIER_1K',
        isDefault: !poolHasDefault,
        assignedQueues: prev?.assignedQueues || ['Wedding Hospitality'],
        status: prev?.status || 'CONNECTED',
        connectionMode: coex ? 'coexistence' : 'cloud_api_only',
        coexStatus: coex ? prev?.coexStatus || 'active' : undefined,
        healthStatus: prev?.healthStatus || 'active',
        connectedAt: prev?.connectedAt || agency.createdAt || new Date(),
      });
    }
  }

  for (const entry of agency.wabaPool || []) {
    const pid = String(entry.phoneNumberId || '').trim();
    const wid = String(entry.wabaId || '').trim();
    if (!pid || !wid || seenPhoneIds.has(pid) || removedSet.has(pid)) continue;
    seenPhoneIds.add(pid);
    const prev = byPhoneId.get(pid);
    const coex = entry.coExEnabled !== false;
    synced.push({
      ...(prev ? ((prev as any).toObject ? (prev as any).toObject() : prev) : {}),
      channelId: entry.entryId || prev?.channelId || `wed_${pid.slice(-6)}`,
      label: entry.label || entry.brandName || 'Connected WABA',
      wabaId: wid,
      phoneNumberId: pid,
      displayPhoneNumber: String(entry.displayPhoneNumber || pid).trim(),
      accessToken: ensureEncryptedToken(entry.accessToken) || prev?.accessToken || '',
      webhookVerifyToken: prev?.webhookVerifyToken || 'tharo_webhook_verify',
      qualityRating: prev?.qualityRating || 'UNKNOWN',
      messagingLimitTier: prev?.messagingLimitTier || 'TIER_1K',
      isDefault: Boolean(entry.isDefault),
      assignedQueues: prev?.assignedQueues || ['Wedding Hospitality'],
      status: prev?.status || 'CONNECTED',
      connectionMode: coex ? 'coexistence' : 'cloud_api_only',
      coexStatus: coex ? prev?.coexStatus || 'active' : undefined,
      healthStatus: prev?.healthStatus || 'active',
      connectedAt: entry.connectedAt || prev?.connectedAt || new Date(),
    });
  }

  // Preserve per-wedding WABA overrides so wedding-specific lines remain routed cleanly
  for (const ov of opts.overrideChannels || []) {
    const pid = String(ov.phoneNumberId || '').trim();
    const wid = String(ov.wabaId || '').trim();
    if (!pid || !wid || seenPhoneIds.has(pid) || removedSet.has(pid)) continue;
    seenPhoneIds.add(pid);
    const prev = byPhoneId.get(pid);
    const coex = ov.coExEnabled !== false;
    synced.push({
      ...(prev ? ((prev as any).toObject ? (prev as any).toObject() : prev) : {}),
      channelId: prev?.channelId || `wed_ov_${String(ov.weddingId).slice(-6)}`,
      label: ov.label || ov.brandName || 'Wedding Override WABA',
      wabaId: wid,
      phoneNumberId: pid,
      displayPhoneNumber: String(ov.displayPhoneNumber || pid).trim(),
      accessToken: ensureEncryptedToken(ov.accessToken) || prev?.accessToken || '',
      webhookVerifyToken: prev?.webhookVerifyToken || 'tharo_webhook_verify',
      qualityRating: prev?.qualityRating || 'UNKNOWN',
      messagingLimitTier: prev?.messagingLimitTier || 'TIER_1K',
      isDefault: false,
      assignedQueues: prev?.assignedQueues || ['Wedding Hospitality'],
      status: prev?.status || 'CONNECTED',
      connectionMode: coex ? 'coexistence' : 'cloud_api_only',
      coexStatus: coex ? prev?.coexStatus || 'active' : undefined,
      healthStatus: prev?.healthStatus || 'active',
      connectedAt: prev?.connectedAt || new Date(),
    });
  }

  // Keep any Core-only connected channels that were NOT explicitly removed from Agency
  for (const existing of existingChannels) {
    const pid = String(existing.phoneNumberId || '').trim();
    if (pid && !seenPhoneIds.has(pid) && !removedSet.has(pid)) {
      seenPhoneIds.add(pid);
      synced.push((existing as any).toObject ? (existing as any).toObject() : existing);
    }
  }

  return synced;
}

/**
 * Ensures a Wedding OS Agency is materialized onto the unified Core `Tenant` document
 * (`vertical: 'wedding'`) with linked `agency.coreTenantId` and synchronized `Tenant.channels`.
 */
export async function syncAgencyToCoreTenant(
  agency: IWeddingAgency,
  opts: { removedPhoneNumberIds?: string[] } = {}
): Promise<ITenant | null> {
  if (!agency?._id || mongoose.connection.readyState !== 1) return null;

  const plan = mapAgencyPlanToCorePlan(agency.entitlements?.planType);
  let tenant: ITenant | null = null;

  if (agency.coreTenantId) {
    tenant = await Tenant.findById(agency.coreTenantId);
  }

  // Load any active per-wedding WABA overrides so syncing agency channels never drops them
  const Wedding = getWeddingModelDef();
  const weddingOverrides = await Wedding.find({
    agencyId: agency._id,
    'wabaOverride.useAgencyDefault': false,
    'wabaOverride.phoneNumberId': { $exists: true, $ne: '' },
    'wabaOverride.wabaId': { $exists: true, $ne: '' },
  })
    .select('_id wabaOverride')
    .lean()
    .catch(() => []);
  const overrideChannels = (weddingOverrides || [])
    .filter((w: any) => w?.wabaOverride?.phoneNumberId && w?.wabaOverride?.wabaId)
    .map((w: any) => ({
      weddingId: String(w._id),
      label: w.wabaOverride.label,
      brandName: w.wabaOverride.brandName,
      wabaId: String(w.wabaOverride.wabaId),
      phoneNumberId: String(w.wabaOverride.phoneNumberId),
      displayPhoneNumber: w.wabaOverride.displayPhoneNumber,
      accessToken: w.wabaOverride.accessToken,
      coExEnabled: w.wabaOverride.coExEnabled,
    }));

  if (!tenant) {
    const baseSlug =
      String(agency.slug || 'wedding-agency')
        .toLowerCase()
        .replace(/[^a-z0-9-]+/g, '-')
        .replace(/^-|-$/g, '') || 'wedding-agency';
    let candidateSlug = baseSlug;
    const collision = await Tenant.findOne({ slug: candidateSlug }).select('_id vertical').lean();
    if (collision) {
      candidateSlug = `wed-${baseSlug}-${String(agency._id).slice(-6)}`;
    }

    tenant = await Tenant.create({
      name: agency.name,
      slug: candidateSlug,
      vertical: 'wedding',
      planTier: plan.planTier,
      subscriptionStatus: plan.subscriptionStatus,
      billingStatus: plan.billingStatus,
      entitlements: {
        maxWhatsAppNumbers: Math.max(5, (agency.wabaPool?.length || 0) + overrideChannels.length + 1),
        maxAgentSeats: agency.entitlements?.maxAdminSeats || 25,
        hasMultiBranchRouting: true,
        hasCustomDomainAdapter: false,
        hasVoiceTranscription: false,
      },
      channels: buildSyncedChannels(agency, [], {
        removedPhoneNumberIds: opts.removedPhoneNumberIds,
        overrideChannels,
      }),
      active: agency.isActive !== false,
    });
  } else {
    const prevPhoneIds = (tenant.channels || []).map((c) => c.phoneNumberId).filter(Boolean);
    const coreBillingCurrentlyActive = isWorkspaceBillingActive(tenant);
    tenant.name = agency.name;
    tenant.vertical = 'wedding';
    tenant.planTier = plan.planTier;
    // Never overwrite a lapsed/cancelled/past_due Core Cashfree subscription back to active/trialing
    if (coreBillingCurrentlyActive) {
      tenant.subscriptionStatus = plan.subscriptionStatus;
      tenant.billingStatus = plan.billingStatus;
    }
    if (agency.isActive === false) {
      tenant.active = false;
    }
    if (agency.entitlements?.maxAdminSeats && tenant.entitlements) {
      tenant.entitlements.maxAgentSeats = agency.entitlements.maxAdminSeats;
    }
    if (tenant.entitlements) {
      tenant.entitlements.maxWhatsAppNumbers = Math.max(
        tenant.entitlements.maxWhatsAppNumbers || 5,
        (agency.wabaPool?.length || 0) + overrideChannels.length + 1
      );
    }
    tenant.channels = buildSyncedChannels(agency, tenant.channels || [], {
      removedPhoneNumberIds: opts.removedPhoneNumberIds,
      overrideChannels,
    });
    tenant.markModified('channels');
    await tenant.save();
    await invalidateTenantCache(tenant, {
      extraPhoneNumberIds: Array.from(
        new Set([...prevPhoneIds, ...(opts.removedPhoneNumberIds || [])])
      ),
    });
  }

  if (!agency.coreTenantId || String(agency.coreTenantId) !== String(tenant._id)) {
    const Agency = getWeddingAgencyModel();
    agency.coreTenantId = tenant._id as Types.ObjectId;
    await Agency.updateOne({ _id: agency._id }, { $set: { coreTenantId: tenant._id } });
  }

  await invalidateTenantCache(tenant);
  return tenant;
}

/**
 * Ensures a Core `vertical: 'wedding'` Tenant (e.g. provisioned by Cashfree SaaS checkout)
 * has a linked Wedding `Agency` (`coreTenantId`) and optional owner `WeddingUser`.
 */
export async function ensureWeddingAgencyForCoreTenant(
  tenant: ITenant,
  ownerUser?: IUser | null
): Promise<{ agency: IWeddingAgency; weddingUser?: IWeddingUser | null } | null> {
  if (!tenant?._id || tenant.vertical !== 'wedding' || mongoose.connection.readyState !== 1) {
    return null;
  }

  const Agency = getWeddingAgencyModel();
  let agency = await Agency.findOne({ coreTenantId: tenant._id });

  if (!agency) {
    const cleanSlugBase =
      String(tenant.slug || tenant.name || 'wedding-agency')
        .toLowerCase()
        .replace(/[^a-z0-9-]+/g, '-')
        .replace(/^-|-$/g, '') || 'wedding-agency';
    let agencySlug = cleanSlugBase;
    const slugCollision = await Agency.findOne({ slug: agencySlug }).select('_id').lean();
    if (slugCollision) {
      agencySlug = `${cleanSlugBase}-${String(tenant._id).slice(-6)}`;
    }

    agency = await Agency.create({
      name: tenant.name,
      slug: agencySlug,
      coreTenantId: tenant._id as unknown as Types.ObjectId,
      wabaConfig: { mode: 'platform_shared', coExEnabled: true },
      wabaPool: [],
      entitlements: mapCorePlanToAgencyEntitlements(tenant),
      isActive: tenant.active !== false,
    });
  }

  if (Array.isArray(tenant.channels) && tenant.channels.length > 0) {
    await syncCoreTenantChannelsToWeddingAgency(tenant, agency);
  }

  let weddingUser: IWeddingUser | null = null;
  if (ownerUser) {
    const WeddingUser = getWeddingUserModel();
    const email = typeof ownerUser.email === 'string' ? ownerUser.email.trim().toLowerCase() : '';
    const phone = typeof ownerUser.primaryMobile === 'string' ? ownerUser.primaryMobile.trim() : '';
    if (email || phone) {
      weddingUser = await WeddingUser.findOne({
        agencyId: agency._id,
        role: 'planner',
        $or: [...(email ? [{ email }] : []), ...(phone ? [{ phoneE164: phone }] : [])],
      });
      if (!weddingUser) {
        weddingUser = await WeddingUser.create({
          agencyId: agency._id,
          role: 'planner',
          agencyRole: 'super_admin',
          name: ownerUser.name || 'Wedding Agency Owner',
          ...(email ? { email } : {}),
          ...(phone ? { phoneE164: phone } : {}),
          allowedWeddingIds: [],
          weddingPermissions: [],
          isActive: ownerUser.isActive !== false,
        });
      }
    }
  }

  return { agency, weddingUser };
}

/**
 * Synchronizes Core `Tenant.channels` (e.g. connected via Embedded Signup v5) back into the
 * linked Wedding `Agency.wabaConfig` & `Agency.wabaPool` so outbound Wedding schedulers
 * (`messagingOrchestrator`) use the exact channel credentials & numbers.
 */
export async function syncCoreTenantChannelsToWeddingAgency(
  tenant: ITenant,
  preloadedAgency?: IWeddingAgency | null
): Promise<IWeddingAgency | null> {
  if (!tenant?._id || tenant.vertical !== 'wedding') return null;

  const Agency = getWeddingAgencyModel();
  const agency = preloadedAgency || (await Agency.findOne({ coreTenantId: tenant._id }));
  if (!agency) return null;

  const channels = Array.isArray(tenant.channels) ? tenant.channels : [];
  const defaultCh = channels.find((c) => c.isDefault) || channels[0];

  const nextWabaConfig: IWeddingAgency['wabaConfig'] =
    defaultCh && defaultCh.phoneNumberId && defaultCh.wabaId
      ? {
          mode: 'agency_waba',
          brandName: defaultCh.label || agency.name,
          wabaId: defaultCh.wabaId,
          phoneNumberId: defaultCh.phoneNumberId,
          displayPhoneNumber: defaultCh.displayPhoneNumber || defaultCh.phoneNumberId,
          accessToken: ensureEncryptedToken(defaultCh.accessToken),
          coExEnabled: isCoexConnectionMode(defaultCh.connectionMode),
        }
      : { mode: 'platform_shared', coExEnabled: true };

  const prevPoolByPid = new Map<string, any>();
  for (const p of agency.wabaPool || []) {
    if (p.phoneNumberId) prevPoolByPid.set(String(p.phoneNumberId), p);
  }

  const nextWabaPool = channels
    .filter((c) => c.phoneNumberId && c.wabaId)
    .map((c) => {
      const existing = prevPoolByPid.get(String(c.phoneNumberId));
      return {
        entryId: c.channelId,
        label: c.label || c.displayPhoneNumber || 'Connected WABA',
        brandName: c.label || agency.name,
        wabaId: c.wabaId,
        phoneNumberId: c.phoneNumberId,
        displayPhoneNumber: c.displayPhoneNumber || c.phoneNumberId,
        accessToken: ensureEncryptedToken(c.accessToken),
        coExEnabled: isCoexConnectionMode(c.connectionMode),
        isDefault: Boolean(c.isDefault),
        connectedAt: c.connectedAt || existing?.connectedAt || new Date(),
      };
    });

  const normalizeConfigForDiff = (cfg: any) => ({
    mode: cfg?.mode || 'platform_shared',
    brandName: cfg?.brandName || '',
    wabaId: cfg?.wabaId || '',
    phoneNumberId: cfg?.phoneNumberId || '',
    displayPhoneNumber: cfg?.displayPhoneNumber || '',
    accessToken: cfg?.accessToken ? decryptSecret(String(cfg.accessToken)) : '',
    coExEnabled: cfg?.coExEnabled !== false,
  });

  const normalizePoolForDiff = (pool: any[]) =>
    (pool || []).map((p) => ({
      entryId: p.entryId || '',
      label: p.label || '',
      brandName: p.brandName || '',
      wabaId: p.wabaId || '',
      phoneNumberId: p.phoneNumberId || '',
      displayPhoneNumber: p.displayPhoneNumber || '',
      accessToken: p.accessToken ? decryptSecret(String(p.accessToken)) : '',
      coExEnabled: p.coExEnabled !== false,
      isDefault: Boolean(p.isDefault),
    }));

  const configUnchanged =
    JSON.stringify(normalizeConfigForDiff(agency.wabaConfig)) ===
    JSON.stringify(normalizeConfigForDiff(nextWabaConfig));
  const poolUnchanged =
    JSON.stringify(normalizePoolForDiff(agency.wabaPool || [])) ===
    JSON.stringify(normalizePoolForDiff(nextWabaPool));

  if (configUnchanged && poolUnchanged) {
    return agency;
  }

  agency.wabaConfig = nextWabaConfig;
  agency.wabaPool = nextWabaPool;

  agency.markModified('wabaConfig');
  agency.markModified('wabaPool');
  await agency.save();

  for (const ch of channels) {
    if (ch.phoneNumberId) {
      await cacheDel(`wed:pid:${ch.phoneNumberId}`).catch(() => null);
    }
  }
  return agency;
}

/**
 * Syncs a WeddingUser (`planner` / `host`) with a verified email onto unified Core `User`
 * + `Membership` records so SSO & unified `/api/auth/workspaces` switching recognize Wedding teams.
 * Preserves existing `User.tenantId` when the user already belongs to another Core workspace.
 */
export async function syncWeddingUserToCoreMembership(
  weddingUser: IWeddingUser,
  agencyDoc?: IWeddingAgency | null
): Promise<void> {
  if (!weddingUser?._id || mongoose.connection.readyState !== 1) return;

  const Agency = getWeddingAgencyModel();
  const agency = agencyDoc || (await Agency.findById(weddingUser.agencyId));
  if (!agency) return;

  const coreTenant = await syncAgencyToCoreTenant(agency);
  if (!coreTenant) return;

  const normalizedEmail =
    typeof weddingUser.email === 'string' ? weddingUser.email.trim().toLowerCase() : '';
  const normalizedPhone =
    typeof weddingUser.phoneE164 === 'string' ? weddingUser.phoneE164.trim() : '';
  if (!normalizedEmail && !normalizedPhone) return;

  const phoneDigits = normalizedPhone.replace(/\D/g, '');
  const syntheticEmail = phoneDigits ? `phone-${phoneDigits}@wedding-phone.tharo.local` : '';
  const effectiveEmail = normalizedEmail || syntheticEmail;

  const membershipRole = mapWeddingUserRoleToMembershipRole(weddingUser);
  const mappedLegacyRole = mapMembershipRoleToLegacyRole(membershipRole);

  const userLookupClauses: Array<Record<string, any>> = [];
  if (normalizedEmail) userLookupClauses.push({ email: normalizedEmail });
  if (normalizedPhone) userLookupClauses.push({ primaryMobile: normalizedPhone });
  if (syntheticEmail && syntheticEmail !== normalizedEmail) {
    userLookupClauses.push({ email: syntheticEmail });
  }

  let coreUser =
    userLookupClauses.length > 0 ? await User.findOne({ $or: userLookupClauses }) : null;
  if (!coreUser) {
    coreUser = await User.create({
      name: weddingUser.name || 'Wedding User',
      email: effectiveEmail,
      passwordHash: `wedding_otp_${crypto.randomBytes(24).toString('hex')}`,
      tenantId: coreTenant._id,
      role: mappedLegacyRole,
      isActive: weddingUser.isActive !== false,
      primaryMobile: normalizedPhone || undefined,
    });
  } else {
    let dirty = false;
    if (!coreUser.tenantId && coreUser.role !== 'SUPER_ADMIN') {
      coreUser.tenantId = coreTenant._id as mongoose.Types.ObjectId;
      coreUser.role = mappedLegacyRole;
      dirty = true;
    }
    if (normalizedPhone && !coreUser.primaryMobile) {
      coreUser.primaryMobile = normalizedPhone;
      dirty = true;
    }
    if (dirty) {
      await coreUser.save();
    }
  }

  const subEntityId =
    weddingUser.role === 'host' &&
    Array.isArray(weddingUser.allowedWeddingIds) &&
    weddingUser.allowedWeddingIds[0]
      ? String(weddingUser.allowedWeddingIds[0])
      : undefined;

  await Membership.findOneAndUpdate(
    { userId: coreUser._id, tenantId: coreTenant._id },
    {
      $set: {
        role: membershipRole,
        status: weddingUser.isActive === false ? 'revoked' : 'active',
        ...(subEntityId ? { subEntityId } : {}),
        ...(weddingUser.isActive === false
          ? { revokedAt: new Date() }
          : { revokedAt: null, revokedBy: null }),
      },
      $setOnInsert: { joinedAt: new Date() },
    },
    { upsert: true, new: true }
  );
  invalidateAuthStatusCache({ userId: String(coreUser._id), tenantId: String(coreTenant._id) });
}

/**
 * Revokes a Wedding admin's Core `Membership`, `UserSession`s, and SSE streams immediately
 * when deactivated or deleted inside Wedding OS.
 */
export async function revokeWeddingUserFromCoreMembership(
  agencyId: string | Types.ObjectId,
  weddingUser: Pick<IWeddingUser, 'email' | 'phoneE164'> | null
): Promise<void> {
  if (!weddingUser || mongoose.connection.readyState !== 1) return;
  const email = typeof weddingUser.email === 'string' ? weddingUser.email.trim().toLowerCase() : '';
  const phone = typeof weddingUser.phoneE164 === 'string' ? weddingUser.phoneE164.trim() : '';
  if (!email && !phone) return;

  const Agency = getWeddingAgencyModel();
  const agency = await Agency.findById(agencyId).select('coreTenantId').lean();
  if (!agency?.coreTenantId) return;

  const phoneDigits = phone.replace(/\D/g, '');
  const lookupClauses: Array<Record<string, any>> = [];
  if (email) lookupClauses.push({ email });
  if (phone) lookupClauses.push({ primaryMobile: phone });
  if (phoneDigits) lookupClauses.push({ email: `phone-${phoneDigits}@wedding-phone.tharo.local` });

  const coreUser = await User.findOne({ $or: lookupClauses }).select('_id').lean();
  if (!coreUser) return;

  await Membership.updateOne(
    { userId: coreUser._id, tenantId: agency.coreTenantId },
    { $set: { status: 'revoked', revokedAt: new Date() } }
  );
  await UserSession.updateMany(
    { userId: coreUser._id, tenantId: agency.coreTenantId, revokedAt: null },
    { $set: { revokedAt: new Date() } }
  );
  invalidateAuthStatusCache({ userId: String(coreUser._id), tenantId: String(agency.coreTenantId) });
  terminateUserTenantStreams(String(agency.coreTenantId), String(coreUser._id));
}

/**
 * Resolves a WeddingUser directly from a Core SSO JWT (`accessToken` cookie or Bearer token)
 * when the user holds an active `Membership` on a `vertical: 'wedding'` Tenant linked to an Agency.
 */
export async function detectNonWeddingCoreSession(
  req: Request
): Promise<{ isNonWedding: boolean; vertical?: string }> {
  if (mongoose.connection.readyState !== 1) return { isNonWedding: false };

  const authHeader = req.headers.authorization;
  const rawToken =
    (typeof req.cookies?.accessToken === 'string' && req.cookies.accessToken.trim()) ||
    (authHeader && authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '');
  if (!rawToken) return { isNonWedding: false };

  let decoded: ReturnType<typeof verifyAccessToken>;
  try {
    decoded = verifyAccessToken(rawToken);
  } catch {
    return { isNonWedding: false };
  }
  if (!decoded?.userId || !decoded?.tenantId || !mongoose.Types.ObjectId.isValid(decoded.tenantId)) {
    return { isNonWedding: false };
  }
  if (decoded.sid) {
    const activeSid = await UserSession.exists({ _id: decoded.sid, revokedAt: null });
    if (!activeSid) return { isNonWedding: false };
  }

  const tenant = await Tenant.findOne({
    _id: new mongoose.Types.ObjectId(decoded.tenantId),
    active: { $ne: false },
  })
    .select('vertical')
    .lean();
  if (!tenant) return { isNonWedding: false };
  if (tenant.vertical !== 'wedding') {
    return { isNonWedding: true, vertical: String(tenant.vertical || 'unknown') };
  }
  return { isNonWedding: false };
}

export async function resolveWeddingUserFromCoreToken(
  req: Request,
  opts: { allowHost?: boolean } = {}
): Promise<{
  userId: string;
  agencyId: string;
  role: 'planner' | 'host';
  agencyRole?: 'super_admin' | 'admin';
  hostSide?: 'bride' | 'groom' | 'both';
  allowedWeddingIds: string[];
  weddingPermissions?: Array<{ weddingId: string; access: 'view' | 'edit' }>;
  name: string;
} | null> {
  if (mongoose.connection.readyState !== 1) return null;

  const authHeader = req.headers.authorization;
  const rawToken =
    (typeof req.cookies?.accessToken === 'string' && req.cookies.accessToken.trim()) ||
    (authHeader && authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '');
  if (!rawToken) return null;

  let decoded: ReturnType<typeof verifyAccessToken>;
  try {
    decoded = verifyAccessToken(rawToken);
  } catch {
    return null;
  }

  if (!decoded?.userId) return null;
  if (decoded.sid) {
    const activeSid = await UserSession.exists({ _id: decoded.sid, revokedAt: null });
    if (!activeSid) return null;
  }

  const coreUser = await User.findById(decoded.userId)
    .select('_id name email tenantId role isActive primaryMobile')
    .lean();
  if (!coreUser || !coreUser.isActive) return null;

  if (!decoded.tenantId || !mongoose.Types.ObjectId.isValid(decoded.tenantId)) {
    return null;
  }

  const tenant = await Tenant.findOne({
    _id: new mongoose.Types.ObjectId(decoded.tenantId),
    vertical: 'wedding',
    active: { $ne: false },
  });
  if (!tenant) return null;

  const membership = await Membership.findOne({
    userId: coreUser._id,
    tenantId: tenant._id,
    status: 'active',
  }).lean();
  if (!membership) return null;

  const isHostMember = membership.role === 'event_host';
  if (isHostMember && !opts.allowHost) return null;

  // NEVER pass coreUser as ownerUser here — otherwise non-owner Core roles
  // (manager / agent / viewer / event_host) get provisioned as Wedding super_admin!
  const ensured = await ensureWeddingAgencyForCoreTenant(tenant, null);
  if (!ensured?.agency) return null;

  const WeddingUser = getWeddingUserModel();
  const normalizedEmail = String(coreUser.email || '').trim().toLowerCase();
  const normalizedPhone = String(coreUser.primaryMobile || '').trim();
  const isSyntheticPhoneEmail = normalizedEmail.endsWith('@wedding-phone.tharo.local');
  const wedLookupClauses: Array<Record<string, any>> = [];
  if (normalizedEmail && !isSyntheticPhoneEmail) wedLookupClauses.push({ email: normalizedEmail });
  if (normalizedPhone) wedLookupClauses.push({ phoneE164: normalizedPhone });

  let wedUser =
    wedLookupClauses.length > 0
      ? await WeddingUser.findOne({
          agencyId: ensured.agency._id,
          $or: wedLookupClauses,
        })
      : null;

  if (!wedUser) {
    const isSuper = membership.role === 'owner' || membership.role === 'super_admin';
    const subWedIds =
      membership.subEntityId && Types.ObjectId.isValid(membership.subEntityId)
        ? [new Types.ObjectId(membership.subEntityId)]
        : [];
    const defaultAccess: 'view' | 'edit' = membership.role === 'viewer' ? 'view' : 'edit';
    wedUser = await WeddingUser.create({
      agencyId: ensured.agency._id,
      role: isHostMember ? 'host' : 'planner',
      ...(isHostMember ? {} : { agencyRole: isSuper ? 'super_admin' : 'admin' }),
      name: coreUser.name || 'Wedding Planner',
      ...(normalizedEmail && !isSyntheticPhoneEmail ? { email: normalizedEmail } : {}),
      ...(normalizedPhone ? { phoneE164: normalizedPhone } : {}),
      allowedWeddingIds: subWedIds,
      weddingPermissions: isHostMember
        ? []
        : subWedIds.map((wid) => ({ weddingId: wid, access: defaultAccess, grantedAt: new Date() })),
      isActive: true,
    });
  }

  if (!wedUser.isActive) return null;

  const perms = Array.isArray(wedUser.weddingPermissions)
    ? wedUser.weddingPermissions
        .filter((p) => Boolean(p?.weddingId))
        .map((p) => ({
          weddingId: String(p.weddingId),
          access: (p.access === 'edit' ? 'edit' : 'view') as 'view' | 'edit',
        }))
    : [];
  const allowedWeddingIds = Array.from(
    new Set([...(wedUser.allowedWeddingIds || []).map(String), ...perms.map((p) => p.weddingId)])
  );

  // Enforce Core membership role ceiling so manager/agent/viewer can never escalate to super_admin
  const isCoreOwner = membership.role === 'owner' || membership.role === 'super_admin';
  const effectiveAgencyRole: 'super_admin' | 'admin' = !isCoreOwner
    ? 'admin'
    : wedUser.agencyRole === 'admin' ||
      (!wedUser.agencyRole && (allowedWeddingIds.length > 0 || perms.length > 0))
    ? 'admin'
    : 'super_admin';

  return {
    userId: String(wedUser._id),
    agencyId: String(wedUser.agencyId),
    role: wedUser.role,
    ...(wedUser.role === 'planner'
      ? {
          agencyRole: effectiveAgencyRole,
          weddingPermissions: perms,
        }
      : {
          hostSide: (
            wedUser.hostSide === 'bride' || wedUser.hostSide === 'groom'
              ? wedUser.hostSide
              : 'both'
          ) as 'bride' | 'groom' | 'both',
        }),
    allowedWeddingIds,
    name: wedUser.name,
  };
}

/**
 * Idempotent startup backfill ensuring pre-existing Wedding OS Agencies and WeddingUsers
 * are linked onto Core `Tenant` (`vertical: 'wedding'`) and `Membership` collections.
 */
export async function backfillExistingWeddingAgenciesToCore(): Promise<{
  agenciesSynced: number;
  usersSynced: number;
}> {
  if (mongoose.connection.readyState !== 1) {
    return { agenciesSynced: 0, usersSynced: 0 };
  }

  const Agency = getWeddingAgencyModel();
  const WeddingUser = getWeddingUserModel();
  const agencies = await Agency.find({ isActive: { $ne: false } }).limit(500);

  let agenciesSynced = 0;
  let usersSynced = 0;

  for (const agency of agencies) {
    await syncAgencyToCoreTenant(agency);
    agenciesSynced += 1;

    const users = await WeddingUser.find({
      agencyId: agency._id,
      $or: [
        { email: { $exists: true, $ne: '' } },
        { phoneE164: { $exists: true, $ne: '' } },
      ],
    }).limit(200);
    for (const u of users) {
      await syncWeddingUserToCoreMembership(u, agency);
      usersSynced += 1;
    }
  }

  return { agenciesSynced, usersSynced };
}

/**
 * Resolves a Wedding Agency from a Core `Tenant` channel `phoneNumberId`
 * (`vertical: 'wedding'`), bridging Embedded Signup v5 channels onto Wedding OS webhook handlers.
 */
export async function findCoreWeddingTenantByPhoneNumberId(phoneNumberId: string): Promise<{
  coreTenant: ITenant;
  agency: IWeddingAgency;
} | null> {
  if (!phoneNumberId || mongoose.connection.readyState !== 1) return null;

  const coreTenant = await Tenant.findOne({
    vertical: 'wedding',
    active: { $ne: false },
    'channels.phoneNumberId': phoneNumberId,
  });
  if (!coreTenant) return null;

  const Agency = getWeddingAgencyModel();
  const agency = await Agency.findOne({ coreTenantId: coreTenant._id, isActive: { $ne: false } });
  if (!agency) return null;

  return { coreTenant, agency };
}

/**
 * Rejects any WhatsApp `phoneNumberId` already claimed by a non-Wedding Core Tenant
 * (Salon, Clinic, Dental, Real Estate, etc.) OR by another WeddingAgency / Wedding override.
 * Prevents cross-vertical inbound webhook hijacking and cross-agency channel collisions.
 */
export async function assertWeddingPhoneNumberIdAvailable(input: {
  phoneNumberId?: string | null;
  currentAgencyId: string;
  currentCoreTenantId?: string | null;
}): Promise<void> {
  const pid = String(input.phoneNumberId || '').trim();
  if (!pid) return;

  if (mongoose.connection.readyState === 1) {
    const otherVerticalTenant = await Tenant.findOne({
      'channels.phoneNumberId': pid,
      vertical: { $ne: 'wedding' },
    })
      .select('_id vertical')
      .lean();
    if (otherVerticalTenant) {
      const err: any = new Error(
        'This WhatsApp Phone Number ID is already connected to another workspace vertical.'
      );
      err.status = 409;
      err.code = 'WABA_NUMBER_IN_USE_BY_ANOTHER_VERTICAL';
      throw err;
    }

    const coreTenantFilter: Record<string, any> = {
      'channels.phoneNumberId': pid,
      vertical: 'wedding',
    };
    if (input.currentCoreTenantId && Types.ObjectId.isValid(String(input.currentCoreTenantId))) {
      coreTenantFilter._id = { $ne: new Types.ObjectId(String(input.currentCoreTenantId)) };
    }
    const otherWeddingCoreTenant = await Tenant.findOne(coreTenantFilter)
      .select('_id')
      .lean();
    if (otherWeddingCoreTenant) {
      const err: any = new Error(
        'This WhatsApp Phone Number ID is already connected to another Wedding agency.'
      );
      err.status = 409;
      err.code = 'WABA_NUMBER_IN_USE_BY_ANOTHER_AGENCY';
      throw err;
    }
  }

  if (Types.ObjectId.isValid(String(input.currentAgencyId))) {
    const agencyObjId = new Types.ObjectId(String(input.currentAgencyId));
    const [otherAgency, otherAgencyWedding] = await Promise.all([
      getWeddingAgencyModel()
        .findOne({
          _id: { $ne: agencyObjId },
          $or: [
            { 'wabaConfig.phoneNumberId': pid },
            { 'wabaPool.phoneNumberId': pid },
          ],
        })
        .select('_id')
        .lean(),
      getWeddingModelDef()
        .findOne({
          agencyId: { $ne: agencyObjId },
          'wabaOverride.phoneNumberId': pid,
        })
        .select('_id')
        .lean(),
    ]);

    if (otherAgency || otherAgencyWedding) {
      const err: any = new Error(
        'This WhatsApp Phone Number ID is already connected to another Wedding agency.'
      );
      err.status = 409;
      err.code = 'WABA_NUMBER_IN_USE_BY_ANOTHER_AGENCY';
      throw err;
    }
  }
}
