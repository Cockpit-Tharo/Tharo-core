import { Router, Request, Response } from 'express';
import axios from 'axios';
import mongoose from 'mongoose';
import { z } from 'zod';
import { requireAuth, requireRole } from '../auth/authMiddleware';
import { enforceTenantScope } from '../auth/enforceTenantScope';
import Tenant, { ITenant, invalidateTenantCache, IWhatsAppChannel, isCoexConnectionMode } from '../tenant/Tenant';
import User from '../auth/User';
import Membership from '../auth/Membership';
import { syncTenantTemplates, ensureAndSubmitSalonFixedTemplates } from '../templates/templateSyncService';
import { systemLogService } from '../logging';
import { encryptSecret, resolveChannelAccessToken } from '../security/secretCrypto';
import { safeAxiosRequest } from '../security/safeHttpClient';
import {
  exchangeEmbeddedSignupOAuth,
  normalizeEmbeddedSignupSessionMeta,
  scheduleCoexHistorySyncJob,
  triggerCoexSmbAppDataSync,
} from './coexOnboardingHelper';
import { cacheGet, cacheSet, cacheDel } from '../resilience/redisClient';
import ScheduledMessage from '../queue/ScheduledMessage';
import { broadcastRealtimeEvent } from '../events/pusherService';
import { syncCoreTenantChannelsToWeddingAgency } from '../../wedding/services/coreBridgeService';
import { buildMetaGraphUrl } from '../meta/metaGraphConfig';

const router = Router();
router.use(requireAuth);
router.use(enforceTenantScope);

function resolveTenantId(req: Request): string {
  if (req.user?.role === 'SUPER_ADMIN') {
    const requested =
      (req.query?.tenantId as string) ||
      (req.body?.tenantId as string) ||
      (req.headers?.['x-tenant-id'] as string);
    if (requested && mongoose.Types.ObjectId.isValid(requested)) return requested;
  }
  return req.user?.tenantId || '';
}

function serializeChannel(c: IWhatsAppChannel) {
  return {
    channelId: c.channelId,
    label: c.label,
    branchId: c.branchId || null,
    wabaId: c.wabaId,
    phoneNumberId: c.phoneNumberId,
    displayPhoneNumber: c.displayPhoneNumber,
    qualityRating: c.qualityRating || 'GREEN',
    messagingLimitTier: c.messagingLimitTier || 'TIER_250',
    portfolioMessagingLimit: c.portfolioMessagingLimit || c.messagingLimitTier || 'TIER_250',
    portfolioMessagingLimitUpdatedAt: c.portfolioMessagingLimitUpdatedAt || null,
    verifiedName: c.verifiedName || null,
    nameStatus: c.nameStatus || null,
    pendingDisplayName: c.pendingDisplayName || null,
    newNameStatus: c.newNameStatus || null,
    displayNameApprovedAt: c.displayNameApprovedAt || null,
    marketingMessagesApiEnabled: Boolean(c.marketingMessagesApiEnabled),
    coexSyncMode: c.coexSyncMode || 'all',
    coexExcludedPhones: Array.isArray(c.coexExcludedPhones) ? c.coexExcludedPhones : [],
    offboardedAt: c.offboardedAt || null,
    circuitBreakerReason: c.circuitBreakerReason || undefined,
    isDefault: Boolean(c.isDefault),
    assignedQueues: Array.isArray(c.assignedQueues) ? c.assignedQueues : [],
    status: c.status || 'CONNECTED',
    connectionMode: c.connectionMode || 'cloud_api',
    assignedAgentId: c.assignedAgentId ? String(c.assignedAgentId) : null,
    throughputMps: c.throughputMps ?? (isCoexConnectionMode(c.connectionMode) ? 15 : 80),
    coexStatus: c.coexStatus || 'active',
    webhookSubscribed: Boolean(c.webhookSubscribed),
    historySyncRequestedAt: c.historySyncRequestedAt || null,
    historySyncStatus: c.historySyncStatus || 'not_requested',
    healthStatus: c.healthStatus || 'active',
    lastAppActivityAt: c.lastAppActivityAt || null,
    connectedAt: c.connectedAt || null,
    monthlyFreeServiceUsed: c.monthlyFreeServiceUsed ?? 0,
    businessProfile: c.businessProfile || {},
  };
}

const VALID_WA_PROFILE_VERTICALS = [
  'UNDEFINED',
  'OTHER',
  'AUTO',
  'BEAUTY',
  'APPAREL',
  'EDU',
  'ENTERTAIN',
  'EVENT_PLAN',
  'FINANCE',
  'GROCERY',
  'GOVT',
  'HOTEL',
  'HEALTH',
  'NONPROFIT',
  'PROF_SERVICES',
  'RETAIL',
  'TRAVEL',
  'RESTAURANT',
  'NOT_A_BIZ',
  'REAL_ESTATE',
] as const;

function isLiveMetaToken(token?: string): boolean {
  const t = String(token || '').trim();
  return Boolean(
    t &&
      t.length > 15 &&
      !t.startsWith('mock_') &&
      !t.startsWith('sandbox_') &&
      !t.startsWith('demo_') &&
      t !== 'mock_channel_token'
  );
}

export function normalizeCoexExcludedPhones(rawList: unknown): string[] {
  if (!Array.isArray(rawList)) return [];
  const seen = new Set<string>();
  for (const item of rawList) {
    const raw = String(item || '').trim();
    if (!raw) continue;
    const digits = raw.replace(/\D/g, '');
    if (digits.length < 7 || digits.length > 15) continue;
    const e164 = `+${digits}`;
    seen.add(e164);
  }
  return Array.from(seen).slice(0, 200);
}

export function normalizePortfolioMessagingLimit(rawLimit: unknown, fallback = 'TIER_250'): string {
  if (typeof rawLimit === 'string' && rawLimit.trim()) {
    return rawLimit.trim().toUpperCase();
  }
  if (rawLimit && typeof rawLimit === 'object') {
    const obj = rawLimit as Record<string, unknown>;
    const candidate = obj.tier || obj.current_limit || obj.limit || obj.value;
    if (typeof candidate === 'string' && candidate.trim()) {
      return candidate.trim().toUpperCase();
    }
  }
  return fallback;
}

function findTenantChannelByParam(tenant: ITenant, idOrPhoneId: string): IWhatsAppChannel | undefined {
  const key = String(idOrPhoneId || '').trim();
  if (!key) return undefined;
  return (tenant.channels || []).find((c) => c.phoneNumberId === key || c.channelId === key);
}

async function resolveReadOnlyWeddingDb(): Promise<any | null> {
  try {
    const { getWeddingConnection, WEDDING_DB_NAME } = await import('../../wedding/db/weddingConnection');
    try {
      const wedConn = getWeddingConnection();
      if (wedConn && wedConn.readyState === 1 && wedConn.db) {
        return wedConn.db;
      }
    } catch {
      // Wedding DB helper may not be initialized in standalone unit tests; fall back cleanly.
    }
    if (mongoose.connection.readyState === 1) {
      return mongoose.connection.useDb(WEDDING_DB_NAME, { useCache: true }).db || null;
    }
  } catch {
    try {
      if (mongoose.connection.readyState === 1) {
        const dbName = process.env.WEDDING_DB_NAME || 'tharo_wedding_os';
        return mongoose.connection.useDb(dbName, { useCache: true }).db || null;
      }
    } catch {
      return null;
    }
  }
  return null;
}

/**
 * Symmetric cross-vertical collision guard: verifies a Meta phoneNumberId is not already
 * claimed by Wedding OS (Agency pool/default WABA or per-Wedding WABA override).
 */
export async function assertNoWeddingPhoneNumberCollision(
  phoneNumberId: string,
  tenant?: Pick<ITenant, '_id' | 'vertical'> | null
): Promise<void> {
  const cleanId = String(phoneNumberId || '').trim();
  if (!cleanId) return;

  const weddingDb = await resolveReadOnlyWeddingDb();
  if (!weddingDb) return;

  const isWeddingTenant = tenant?.vertical === 'wedding';
  const tenantIdStr = tenant?._id ? String(tenant._id) : '';

  const agencyMatch = await weddingDb
    .collection('agencies')
    .findOne(
      {
        $or: [
          { 'wabaConfig.phoneNumberId': cleanId },
          { 'wabaPool.phoneNumberId': cleanId },
        ],
      },
      { projection: { _id: 1, coreTenantId: 1 } }
    )
    .catch(() => null);

  if (
    agencyMatch &&
    !(isWeddingTenant && tenantIdStr && agencyMatch.coreTenantId && String(agencyMatch.coreTenantId) === tenantIdStr)
  ) {
    throw Object.assign(
      new Error('This WhatsApp number is already registered in a Wedding OS workspace.'),
      { status: 409, code: 'PHONE_NUMBER_IN_USE_BY_ANOTHER_VERTICAL' }
    );
  }

  const weddingMatch = await weddingDb
    .collection('weddings')
    .findOne(
      { 'wabaOverride.phoneNumberId': cleanId },
      { projection: { _id: 1, agencyId: 1 } }
    )
    .catch(() => null);

  if (weddingMatch) {
    let ownedBySameTenant = false;
    if (isWeddingTenant && tenantIdStr && weddingMatch.agencyId) {
      const ownerAgency = await weddingDb
        .collection('agencies')
        .findOne({ _id: weddingMatch.agencyId }, { projection: { coreTenantId: 1 } })
        .catch(() => null);
      ownedBySameTenant = Boolean(
        ownerAgency?.coreTenantId && String(ownerAgency.coreTenantId) === tenantIdStr
      );
    }
    if (!ownedBySameTenant) {
      throw Object.assign(
        new Error('This WhatsApp number is already assigned to a Wedding OS event.'),
        { status: 409, code: 'PHONE_NUMBER_IN_USE_BY_ANOTHER_VERTICAL' }
      );
    }
  }
}

interface PortfolioMetadataCacheEntry {
  portfolioMessagingLimit?: string;
  verifiedName?: string;
  nameStatus?: string;
  newNameStatus?: string;
  updatedAt?: string;
}

export async function fetchAndCachePortfolioMessagingLimit(
  tenant: ITenant,
  channel: IWhatsAppChannel,
  opts?: { force?: boolean; saveTenant?: boolean }
): Promise<{
  portfolioMessagingLimit: string;
  verifiedName?: string;
  nameStatus?: string;
  newNameStatus?: string;
}> {
  const phoneId = String(channel.phoneNumberId || '').trim();
  const fallbackTier = channel.portfolioMessagingLimit || channel.messagingLimitTier || 'TIER_250';
  if (!phoneId) {
    return {
      portfolioMessagingLimit: fallbackTier,
      verifiedName: channel.verifiedName,
      nameStatus: channel.nameStatus,
      newNameStatus: channel.newNameStatus,
    };
  }

  const cacheKey = `wa:portfolio_limit:${phoneId}`;
  if (!opts?.force) {
    const cached = await cacheGet<PortfolioMetadataCacheEntry>(cacheKey).catch(() => null);
    if (cached && cached.portfolioMessagingLimit) {
      channel.portfolioMessagingLimit = cached.portfolioMessagingLimit;
      if (cached.verifiedName) channel.verifiedName = cached.verifiedName;
      if (cached.nameStatus) channel.nameStatus = cached.nameStatus;
      if (cached.newNameStatus) channel.newNameStatus = cached.newNameStatus;
      return {
        portfolioMessagingLimit: cached.portfolioMessagingLimit,
        verifiedName: cached.verifiedName || channel.verifiedName,
        nameStatus: cached.nameStatus || channel.nameStatus,
        newNameStatus: cached.newNameStatus || channel.newNameStatus,
      };
    }
  }

  const chToken = resolveChannelAccessToken(channel);
  if (!isLiveMetaToken(chToken)) {
    return {
      portfolioMessagingLimit: fallbackTier,
      verifiedName: channel.verifiedName,
      nameStatus: channel.nameStatus,
      newNameStatus: channel.newNameStatus,
    };
  }

  try {
    const res = await axios.get(
      buildMetaGraphUrl(`/${encodeURIComponent(phoneId)}`),
      {
        params: {
          fields:
            'whatsapp_business_manager_messaging_limit,verified_name,name_status,new_name_status,throughput',
        },
        headers: { Authorization: `Bearer ${chToken}` },
        timeout: 4500,
      }
    );

    const metaLimit = normalizePortfolioMessagingLimit(
      res.data?.whatsapp_business_manager_messaging_limit ?? res.data?.throughput?.level,
      fallbackTier
    );
    const verifiedName = res.data?.verified_name ? String(res.data.verified_name).trim() : channel.verifiedName;
    const nameStatus = res.data?.name_status ? String(res.data.name_status).trim() : channel.nameStatus;
    const newNameStatus = res.data?.new_name_status
      ? String(res.data.new_name_status).trim()
      : channel.newNameStatus;

    let dirty = false;
    if (metaLimit && channel.portfolioMessagingLimit !== metaLimit) {
      channel.portfolioMessagingLimit = metaLimit;
      dirty = true;
    }
    if (
      res.data?.whatsapp_business_manager_messaging_limit &&
      metaLimit &&
      channel.messagingLimitTier !== metaLimit
    ) {
      channel.messagingLimitTier = metaLimit as IWhatsAppChannel['messagingLimitTier'];
      dirty = true;
    }
    if (verifiedName && channel.verifiedName !== verifiedName) {
      channel.verifiedName = verifiedName;
      dirty = true;
    }
    if (nameStatus && channel.nameStatus !== nameStatus) {
      channel.nameStatus = nameStatus;
      dirty = true;
    }
    if (newNameStatus && channel.newNameStatus !== newNameStatus) {
      channel.newNameStatus = newNameStatus;
      dirty = true;
    }
    channel.portfolioMessagingLimitUpdatedAt = new Date();

    await cacheSet(
      cacheKey,
      {
        portfolioMessagingLimit: channel.portfolioMessagingLimit || fallbackTier,
        verifiedName: channel.verifiedName,
        nameStatus: channel.nameStatus,
        newNameStatus: channel.newNameStatus,
        updatedAt: new Date().toISOString(),
      },
      300
    ).catch(() => {});

    if (opts?.saveTenant && dirty) {
      tenant.markModified('channels');
      await tenant.save().catch(() => {});
      await invalidateTenantCache(tenant).catch(() => {});
    }

    return {
      portfolioMessagingLimit: channel.portfolioMessagingLimit || fallbackTier,
      verifiedName: channel.verifiedName,
      nameStatus: channel.nameStatus,
      newNameStatus: channel.newNameStatus,
    };
  } catch {
    return {
      portfolioMessagingLimit: fallbackTier,
      verifiedName: channel.verifiedName,
      nameStatus: channel.nameStatus,
      newNameStatus: channel.newNameStatus,
    };
  }
}

async function fetchMetaChannelBusinessProfile(channel: IWhatsAppChannel): Promise<{
  profile: NonNullable<IWhatsAppChannel['businessProfile']>;
  syncedFromMeta: boolean;
}> {
  const cached = {
    about: channel.businessProfile?.about || '',
    address: channel.businessProfile?.address || '',
    description: channel.businessProfile?.description || '',
    email: channel.businessProfile?.email || '',
    vertical: channel.businessProfile?.vertical || 'OTHER',
    websites: Array.isArray(channel.businessProfile?.websites) ? channel.businessProfile!.websites : [],
    profilePictureUrl: channel.businessProfile?.profilePictureUrl || '',
    updatedAt: channel.businessProfile?.updatedAt,
  };

  const chToken = resolveChannelAccessToken(channel);
  if (!isLiveMetaToken(chToken) || !channel.phoneNumberId) {
    return { profile: cached, syncedFromMeta: false };
  }

  try {
    const graphRes = await axios.get(
      buildMetaGraphUrl(`/${encodeURIComponent(channel.phoneNumberId)}/whatsapp_business_profile`),
      {
        params: { fields: 'about,address,description,email,profile_picture_url,websites,vertical' },
        headers: { Authorization: `Bearer ${chToken}` },
        timeout: 8000,
      }
    );
    const metaData = graphRes.data?.data?.[0];
    if (metaData) {
      return {
        syncedFromMeta: true,
        profile: {
          about: metaData.about ?? cached.about,
          address: metaData.address ?? cached.address,
          description: metaData.description ?? cached.description,
          email: metaData.email ?? cached.email,
          vertical: metaData.vertical ?? cached.vertical,
          websites: Array.isArray(metaData.websites) ? metaData.websites : cached.websites,
          profilePictureUrl: metaData.profile_picture_url ?? cached.profilePictureUrl,
          updatedAt: new Date(),
        },
      };
    }
  } catch (err: any) {
    console.warn(`[Channel Profile] Meta fetch fallback for ${channel.channelId}:`, err?.response?.data?.error?.message || err.message);
  }

  return { profile: cached, syncedFromMeta: false };
}

async function syncAgentChannelBinding(
  tenantId: mongoose.Types.ObjectId,
  channelId: string,
  newAgentId?: string | null
) {
  // Clear previous user & membership bindings to this channelId
  await Promise.all([
    User.updateMany(
      { tenantId, assignedChannelId: channelId },
      { $unset: { assignedChannelId: 1 } }
    ),
    Membership.updateMany(
      { tenantId, assignedChannelIds: channelId },
      { $pull: { assignedChannelIds: channelId } }
    ),
  ]);

  if (newAgentId && mongoose.Types.ObjectId.isValid(newAgentId)) {
    const agentObjId = new mongoose.Types.ObjectId(newAgentId);
    await Promise.all([
      User.updateOne(
        { _id: agentObjId, tenantId, isActive: true },
        { $set: { assignedChannelId: channelId } }
      ),
      Membership.updateOne(
        { userId: agentObjId, tenantId, status: 'active' },
        { $addToSet: { assignedChannelIds: channelId } }
      ),
    ]);
  }
}

export async function connectEmbeddedSignupChannelToTenant(params: {
  tenant: ITenant;
  code: string;
  label: string;
  preferredChannelId?: string;
  assignedAgentId?: string | null;
  isDefault?: boolean;
  skipQuotaCheck?: boolean;
  enforceOneChannelForMemberId?: string;
  sessionMeta?: Record<string, any>;
}): Promise<{
  channel: ReturnType<typeof serializeChannel>;
  channels: Array<ReturnType<typeof serializeChannel>>;
  multiNumberEnabled: boolean;
  detectedMode: 'coex' | 'cloud_api';
  reauthenticated: boolean;
  cloudApiRegisterSkippedReason?: string;
}> {
  const {
    tenant,
    code,
    label,
    preferredChannelId,
    assignedAgentId,
    isDefault = false,
    skipQuotaCheck = false,
    enforceOneChannelForMemberId,
    sessionMeta: rawSessionMeta,
  } = params;
  const sessionMeta = normalizeEmbeddedSignupSessionMeta(rawSessionMeta);

  const appId = process.env.META_APP_ID || '';
  const appSecret = process.env.META_APP_SECRET || '';
  if (!appId || !appSecret) {
    throw Object.assign(
      new Error('META_APP_ID and META_APP_SECRET must be configured on Kernel OS to complete Meta Embedded Signup.'),
      { status: 400 }
    );
  }

  const maxNumbers = Math.max(1, Number(tenant.entitlements?.maxWhatsAppNumbers ?? 1));

  const signupRes = await exchangeEmbeddedSignupOAuth({
    code,
    appId,
    appSecret,
    sessionMeta,
  });

  const {
    accessToken,
    targetWabaId,
    primaryPhone,
    detectedMode,
    webhookSubscribed,
    cloudApiRegisterSkippedReason,
  } = signupRes;

  const crossTenantExisting = await Tenant.findOne({
    _id: { $ne: tenant._id },
    'channels.phoneNumberId': primaryPhone.id,
  })
    .select('_id')
    .lean();
  if (crossTenantExisting) {
    throw Object.assign(new Error('This WhatsApp number is already connected to another workspace.'), { status: 409 });
  }

  await assertNoWeddingPhoneNumberCollision(primaryPhone.id, tenant);

  const existingChannelIdx = (tenant.channels || []).findIndex(
    (c) => c.phoneNumberId === primaryPhone.id
  );
  const now = new Date();
  let finalChannelDoc: IWhatsAppChannel;
  let reauthenticated = false;

  let validAgentObjectId: mongoose.Types.ObjectId | undefined;
  if (assignedAgentId && mongoose.Types.ObjectId.isValid(assignedAgentId)) {
    const agent = await User.findOne({
      _id: new mongoose.Types.ObjectId(assignedAgentId),
      isActive: true,
    })
      .select('_id tenantId')
      .lean();
    if (agent) {
      const hasActiveMember =
        (agent.tenantId && String(agent.tenantId) === String(tenant._id)) ||
        Boolean(await Membership.exists({ userId: agent._id, tenantId: tenant._id, status: 'active' }));
      if (hasActiveMember) {
        validAgentObjectId = agent._id as mongoose.Types.ObjectId;
      }
    }
  }

  if (existingChannelIdx >= 0) {
    const existingCh = tenant.channels[existingChannelIdx];
    if (
      enforceOneChannelForMemberId &&
      String(existingCh.assignedAgentId || '') !== enforceOneChannelForMemberId
    ) {
      throw Object.assign(
        new Error('This WhatsApp number is managed by the workspace admin or another team member.'),
        { status: 403, code: 'CHANNEL_REAUTH_FORBIDDEN' }
      );
    }
    existingCh.wabaId = targetWabaId;
    existingCh.accessToken = encryptSecret(accessToken);
    existingCh.displayPhoneNumber = primaryPhone.display_phone_number || existingCh.displayPhoneNumber || primaryPhone.id;
    existingCh.connectionMode = detectedMode;
    existingCh.throughputMps = detectedMode === 'coex' ? 15 : 80;
    existingCh.coexStatus = 'active';
    existingCh.status = 'CONNECTED';
    existingCh.offboardedAt = undefined;
    existingCh.healthStatus = 'active';
    existingCh.webhookSubscribed = webhookSubscribed;
    existingCh.lastAppActivityAt = detectedMode === 'coex' ? now : existingCh.lastAppActivityAt;
    if (label.trim()) existingCh.label = label.trim();
    if (validAgentObjectId && !existingCh.assignedAgentId) {
      existingCh.assignedAgentId = validAgentObjectId;
    }
    tenant.markModified('channels');
    finalChannelDoc = existingCh;
    reauthenticated = true;
  } else {
    if (!skipQuotaCheck && tenant.channels.length >= maxNumbers) {
      throw Object.assign(
        new Error(`Plan limit reached (${maxNumbers} WhatsApp numbers). Upgrade to add another number.`),
        { status: 403, code: 'PLAN_CHANNEL_LIMIT_REACHED' }
      );
    }

    if (enforceOneChannelForMemberId) {
      const memberHasOther = (tenant.channels || []).some(
        (c) => c.assignedAgentId && String(c.assignedAgentId) === enforceOneChannelForMemberId
      );
      if (memberHasOther) {
        throw Object.assign(
          new Error('You already have a WhatsApp number connected to your profile. Ask a workspace admin to add extra lines or reassign yours.'),
          { status: 403, code: 'MEMBER_CHANNEL_LIMIT_REACHED' }
        );
      }
    }

    if (isDefault) {
      tenant.channels.forEach((c) => {
        c.isDefault = false;
      });
    }

    const cleanPreferredId = preferredChannelId?.trim();
    const channelId =
      cleanPreferredId && !(tenant.channels || []).some((c) => c.channelId === cleanPreferredId)
        ? cleanPreferredId
        : `${detectedMode}_${Date.now().toString(36)}`;
    finalChannelDoc = {
      channelId,
      label: label.trim(),
      wabaId: targetWabaId,
      phoneNumberId: primaryPhone.id,
      displayPhoneNumber: primaryPhone.display_phone_number || primaryPhone.id,
      accessToken: encryptSecret(accessToken),
      webhookVerifyToken: process.env.META_WEBHOOK_VERIFY_TOKEN || 'kernel_verify_token',
      qualityRating: (primaryPhone.quality_rating || 'GREEN') as any,
      messagingLimitTier: (primaryPhone.throughput?.level || 'TIER_250') as any,
      portfolioMessagingLimit: (primaryPhone.throughput?.level || 'TIER_250') as any,
      marketingMessagesApiEnabled: false,
      coexSyncMode: 'all',
      coexExcludedPhones: [],
      isDefault: isDefault || tenant.channels.length === 0,
      assignedQueues: [],
      status: 'CONNECTED',
      connectionMode: detectedMode,
      assignedAgentId: validAgentObjectId,
      throughputMps: detectedMode === 'coex' ? 15 : 80,
      coexStatus: 'active',
      webhookSubscribed,
      historySyncStatus: detectedMode === 'coex' ? 'pending' : 'not_requested',
      healthStatus: 'active',
      lastAppActivityAt: detectedMode === 'coex' ? now : undefined,
      connectedAt: now,
      signupSessionId: sessionMeta?.sessionId,
    };

    tenant.channels.push(finalChannelDoc);
    if (tenant.channels.length > 1) {
      tenant.settings.multiNumberEnabled = true;
    }
  }

  await tenant.save();
  await syncAgentChannelBinding(
    tenant._id,
    finalChannelDoc.channelId,
    finalChannelDoc.assignedAgentId ? String(finalChannelDoc.assignedAgentId) : null
  );
  await invalidateTenantCache(tenant);
  void fetchAndCachePortfolioMessagingLimit(tenant, finalChannelDoc, {
    force: true,
    saveTenant: true,
  }).catch(() => {});
  if (tenant.vertical === 'wedding') {
    await syncCoreTenantChannelsToWeddingAgency(tenant).catch(() => null);
  }
  syncTenantTemplates(tenant._id.toString())
    .then(() =>
      tenant.vertical === 'salon'
        ? ensureAndSubmitSalonFixedTemplates(tenant._id.toString(), {
            trigger: 'embedded_signup',
            submitToMeta: true,
          })
        : undefined
    )
    .catch((err) => console.warn('[Embedded Signup Template Sync Notice]', err?.message));

  if (detectedMode === 'coex' && !reauthenticated) {
    await scheduleCoexHistorySyncJob({
      tenantId: tenant._id,
      channelId: finalChannelDoc.channelId,
      phoneNumberId: primaryPhone.id,
      delayMs: 2000,
    }).catch((err) => console.warn('[CoEx Sync Schedule Warning]', err?.message));
  }

  return {
    channel: serializeChannel(finalChannelDoc),
    channels: tenant.channels.map(serializeChannel),
    multiNumberEnabled: Boolean(tenant.settings.multiNumberEnabled),
    detectedMode,
    reauthenticated,
    ...(cloudApiRegisterSkippedReason ? { cloudApiRegisterSkippedReason } : {}),
  };
}

// ── 1. GET /api/channels : List Tenant Channels & Multi-Number Config ────────
router.get('/', async (req: Request, res: Response) => {
  try {
    const tenantId = resolveTenantId(req);
    if (!tenantId || !mongoose.Types.ObjectId.isValid(tenantId)) {
      return res.status(400).json({ error: 'Valid tenantId is required.' });
    }

    const tenant = await Tenant.findById(tenantId);
    if (!tenant) return res.status(404).json({ error: 'Tenant not found.' });

    const refreshPortfolio = String(req.query?.refreshPortfolio || '').trim() === '1';
    const staleThresholdMs = 15 * 60 * 1000;
    const nowMs = Date.now();
    const refreshTargets = (tenant.channels || []).filter((ch) => {
      if (!ch.phoneNumberId || !isLiveMetaToken(resolveChannelAccessToken(ch))) return false;
      if (refreshPortfolio) return true;
      const lastUpdated = ch.portfolioMessagingLimitUpdatedAt
        ? new Date(ch.portfolioMessagingLimitUpdatedAt).getTime()
        : 0;
      return !lastUpdated || nowMs - lastUpdated > staleThresholdMs;
    });
    if (refreshTargets.length > 0) {
      await Promise.allSettled(
        refreshTargets.slice(0, 10).map((ch) =>
          fetchAndCachePortfolioMessagingLimit(tenant, ch, { force: refreshPortfolio })
        )
      );
      if (tenant.isModified('channels')) {
        await tenant.save().catch(() => {});
        await invalidateTenantCache(tenant).catch(() => {});
      }
    }

    const maxWhatsAppNumbers = Math.max(1, Number(tenant.entitlements?.maxWhatsAppNumbers ?? 1));
    const allowMemberSelfConnectWhatsapp = tenant.settings?.allowMemberSelfConnectWhatsapp !== false;
    const isAdminUser = req.user?.role === 'SUPER_ADMIN' || req.user?.role === 'TENANT_ADMIN';
    let canSelfConnectChannel = isAdminUser;
    if (!canSelfConnectChannel && (req.user?.role === 'AGENT' || req.user?.role === 'MANAGER') && allowMemberSelfConnectWhatsapp) {
      const mem = await Membership.findOne({
        userId: req.user.userId,
        tenantId: tenant._id,
        status: 'active',
      })
        .select('role')
        .lean();
      if (mem && ['sales_rep', 'event_host', 'agent', 'manager', 'owner', 'super_admin'].includes(mem.role)) {
        const alreadyOwns = (tenant.channels || []).some(
          (c) => c.assignedAgentId && String(c.assignedAgentId) === String(req.user!.userId)
        );
        canSelfConnectChannel = !alreadyOwns && tenant.channels.length < maxWhatsAppNumbers;
      }
    }

    return res.status(200).json({
      channels: (tenant.channels || []).map(serializeChannel),
      maxWhatsAppNumbers,
      multiNumberEnabled: Boolean(tenant.settings?.multiNumberEnabled),
      allowMemberSelfConnectWhatsapp,
      canSelfConnectChannel,
      metaAppId: process.env.META_APP_ID || null,
      metaConfigId:
        process.env.META_EMBEDDED_SIGNUP_CONFIG_ID ||
        process.env.NEXT_PUBLIC_META_EMBEDDED_SIGNUP_CONFIG_ID ||
        null,
      metaAppIdConfigured: Boolean(process.env.META_APP_ID && process.env.META_APP_SECRET),
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || 'Failed to load WhatsApp channels.' });
  }
});

// ── 1B. GET /api/channels/profile : List Channel Business Profiles (<= 50 WABA filter) ──
router.get('/profile', async (req: Request, res: Response) => {
  try {
    const tenantId = resolveTenantId(req);
    if (!tenantId || !mongoose.Types.ObjectId.isValid(tenantId)) {
      return res.status(400).json({ error: 'Valid tenantId is required.' });
    }

    const rawWabaFilter = req.query.wabaNumbers || req.query.wabaIds || req.query.channels;
    const filterList: string[] = Array.isArray(rawWabaFilter)
      ? rawWabaFilter.map(String)
      : typeof rawWabaFilter === 'string' && rawWabaFilter.trim()
      ? rawWabaFilter.split(',').map((s) => s.trim()).filter(Boolean)
      : [];

    if (filterList.length > 50) {
      return res.status(400).json({ error: 'Maximum 50 WABA numbers allowed per filter query.' });
    }

    const tenant = await Tenant.findById(tenantId);
    if (!tenant) return res.status(404).json({ error: 'Tenant not found.' });

    const refreshPortfolio = String(req.query?.refreshPortfolio || '').trim() === '1';
    const staleThresholdMs = 15 * 60 * 1000;
    const nowMs = Date.now();
    const refreshTargets = (tenant.channels || []).filter((ch) => {
      if (!ch.phoneNumberId || !isLiveMetaToken(resolveChannelAccessToken(ch))) return false;
      if (refreshPortfolio) return true;
      const lastUpdated = ch.portfolioMessagingLimitUpdatedAt
        ? new Date(ch.portfolioMessagingLimitUpdatedAt).getTime()
        : 0;
      return !lastUpdated || nowMs - lastUpdated > staleThresholdMs;
    });
    if (refreshTargets.length > 0) {
      await Promise.allSettled(
        refreshTargets.slice(0, 10).map((ch) =>
          fetchAndCachePortfolioMessagingLimit(tenant, ch, { force: refreshPortfolio })
        )
      );
      if (tenant.isModified('channels')) {
        await tenant.save().catch(() => {});
        await invalidateTenantCache(tenant).catch(() => {});
      }
    }

    let matchingChannels = tenant.channels || [];
    if (req.user?.role === 'AGENT') {
      const dbUser = await User.findById(req.user.userId).select('assignedChannelId').lean();
      const assignedChId = dbUser?.assignedChannelId ? String(dbUser.assignedChannelId) : '';
      matchingChannels = matchingChannels.filter(
        (c) =>
          (assignedChId && (c.channelId === assignedChId || c.phoneNumberId === assignedChId)) ||
          (c.assignedAgentId && c.assignedAgentId.toString() === req.user?.userId)
      );
    }

    if (filterList.length > 0) {
      const normalizedSet = new Set(filterList.map((v) => v.replace(/[^0-9A-Za-z_]/g, '').toLowerCase()));
      matchingChannels = matchingChannels.filter((c) => {
        const wabaNorm = String(c.wabaId || '').replace(/[^0-9A-Za-z_]/g, '').toLowerCase();
        const phoneNorm = String(c.displayPhoneNumber || '').replace(/[^0-9A-Za-z_]/g, '').toLowerCase();
        const pidNorm = String(c.phoneNumberId || '').replace(/[^0-9A-Za-z_]/g, '').toLowerCase();
        return normalizedSet.has(wabaNorm) || normalizedSet.has(phoneNorm) || normalizedSet.has(pidNorm);
      });
    }

    const profiles = await Promise.all(
      matchingChannels.map(async (ch) => {
        const { profile, syncedFromMeta } = await fetchMetaChannelBusinessProfile(ch);
        if (syncedFromMeta) {
          ch.businessProfile = profile;
        }
        return {
          channelId: ch.channelId,
          integrationId: ch.channelId,
          label: ch.label,
          wabaId: ch.wabaId,
          phoneNumberId: ch.phoneNumberId,
          displayPhoneNumber: ch.displayPhoneNumber,
          isDefault: Boolean(ch.isDefault),
          syncedFromMeta,
          profile,
        };
      })
    );

    if (profiles.some((p) => p.syncedFromMeta)) {
      await tenant.save().catch(() => {});
      await invalidateTenantCache(tenant).catch(() => {});
    }

    return res.status(200).json({ channels: profiles, count: profiles.length });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || 'Failed to fetch channel profiles.' });
  }
});

// ── 1C. GET /api/channels/:channelId/profile : Single Channel Business Profile ──
router.get('/:channelId/profile', async (req: Request, res: Response) => {
  try {
    const tenantId = resolveTenantId(req);
    if (!tenantId || !mongoose.Types.ObjectId.isValid(tenantId)) {
      return res.status(400).json({ error: 'Valid tenantId is required.' });
    }

    const tenant = await Tenant.findById(tenantId);
    if (!tenant) return res.status(404).json({ error: 'Tenant not found.' });

    const refreshPortfolio = String(req.query?.refreshPortfolio || '').trim() === '1';
    const staleThresholdMs = 15 * 60 * 1000;
    const nowMs = Date.now();
    const refreshTargets = (tenant.channels || []).filter((ch) => {
      if (!ch.phoneNumberId || !isLiveMetaToken(resolveChannelAccessToken(ch))) return false;
      if (refreshPortfolio) return true;
      const lastUpdated = ch.portfolioMessagingLimitUpdatedAt
        ? new Date(ch.portfolioMessagingLimitUpdatedAt).getTime()
        : 0;
      return !lastUpdated || nowMs - lastUpdated > staleThresholdMs;
    });
    if (refreshTargets.length > 0) {
      await Promise.allSettled(
        refreshTargets.slice(0, 10).map((ch) =>
          fetchAndCachePortfolioMessagingLimit(tenant, ch, { force: refreshPortfolio })
        )
      );
      if (tenant.isModified('channels')) {
        await tenant.save().catch(() => {});
        await invalidateTenantCache(tenant).catch(() => {});
      }
    }

    const ch = (tenant.channels || []).find((c) => c.channelId === req.params.channelId);
    if (!ch) return res.status(404).json({ error: 'Channel not found.' });

    if (req.user?.role === 'AGENT') {
      const dbUser = await User.findById(req.user.userId).select('assignedChannelId').lean();
      const assignedChId = dbUser?.assignedChannelId ? String(dbUser.assignedChannelId) : '';
      const isAssigned =
        (assignedChId && (ch.channelId === assignedChId || ch.phoneNumberId === assignedChId)) ||
        (ch.assignedAgentId && ch.assignedAgentId.toString() === req.user?.userId);
      if (!isAssigned) {
        return res.status(403).json({ error: 'Access denied: Agents can only view their assigned channel profile.' });
      }
    }

    const { profile, syncedFromMeta } = await fetchMetaChannelBusinessProfile(ch);
    if (syncedFromMeta) {
      ch.businessProfile = profile;
      await tenant.save().catch(() => {});
      await invalidateTenantCache(tenant).catch(() => {});
    }

    return res.status(200).json({
      channelId: ch.channelId,
      integrationId: ch.channelId,
      label: ch.label,
      displayPhoneNumber: ch.displayPhoneNumber,
      phoneNumberId: ch.phoneNumberId,
      syncedFromMeta,
      profile,
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || 'Failed to fetch channel profile.' });
  }
});

const UpdateBusinessProfileSchema = z.object({
  about: z.string().max(139).optional(),
  address: z.string().max(256).optional(),
  description: z.string().max(512).optional(),
  email: z.union([z.string().email().max(128), z.literal('')]).optional(),
  vertical: z.string().max(40).optional(),
  websites: z.array(z.string().max(256)).max(2).optional(),
  profilePictureUrl: z.union([z.string().url().max(512), z.literal('')]).optional(),
  profilePictureHandle: z.string().max(512).optional(),
});

// ── 1D. PATCH /api/channels/:channelId/profile : Update Business Profile ─────
router.patch(
  '/:channelId/profile',
  requireRole('TENANT_ADMIN', 'SUPER_ADMIN'),
  async (req: Request, res: Response) => {
    const parse = UpdateBusinessProfileSchema.safeParse(req.body);
    if (!parse.success) {
      return res.status(400).json({
        error: 'Invalid WhatsApp business profile fields.',
        details: parse.error.flatten().fieldErrors,
      });
    }

    try {
      const tenantId = resolveTenantId(req);
      if (!tenantId || !mongoose.Types.ObjectId.isValid(tenantId)) {
        return res.status(400).json({ error: 'Valid tenantId is required.' });
      }

      const tenant = await Tenant.findById(tenantId);
      if (!tenant) return res.status(404).json({ error: 'Tenant not found.' });

      const ch = (tenant.channels || []).find((c) => c.channelId === req.params.channelId);
      if (!ch) return res.status(404).json({ error: 'Channel not found.' });

      if (isCoexConnectionMode(ch.connectionMode)) {
        return res.status(403).json({
          code: 'COEX_PROFILE_MANAGED_IN_PHONE_APP',
          error:
            'Profile photo, display name, and about details for Coexistence numbers must be edited directly inside the WhatsApp Business App on your phone.',
        });
      }

      const d = parse.data;
      const cleanWebsites = Array.isArray(d.websites)
        ? d.websites.map((w) => w.trim()).filter(Boolean).slice(0, 2)
        : undefined;

      const normalizedVertical =
        d.vertical !== undefined && VALID_WA_PROFILE_VERTICALS.includes(d.vertical.trim().toUpperCase() as any)
          ? d.vertical.trim().toUpperCase()
          : d.vertical;

      let syncedWithMeta = false;
      let resolvedHandle = d.profilePictureHandle ? d.profilePictureHandle.trim() : '';

      const chToken = resolveChannelAccessToken(ch);
      if (!resolvedHandle && d.profilePictureUrl && d.profilePictureUrl.trim() && isLiveMetaToken(chToken) && ch.phoneNumberId) {
        const metaAppId = process.env.META_APP_ID || '';
        if (metaAppId) {
          try {
            const imgRes = await safeAxiosRequest(d.profilePictureUrl.trim(), {
              method: 'GET',
              responseType: 'arraybuffer',
              timeout: 8000,
              maxResponseBytes: 10 * 1024 * 1024,
              allowHttp: process.env.NODE_ENV !== 'production',
            });
            const imgBuf = Buffer.from(imgRes.data);
            const rawMime = String(imgRes.headers?.['content-type'] || 'image/jpeg').split(';')[0].trim();
            const startRes = await axios.post(
              buildMetaGraphUrl(`/${encodeURIComponent(metaAppId)}/uploads`),
              null,
              {
                params: {
                  file_length: imgBuf.length,
                  file_type: rawMime,
                  file_name: 'whatsapp_profile_picture',
                },
                headers: { Authorization: `Bearer ${chToken}` },
                timeout: 10000,
              }
            );
            const uploadSessionId = startRes.data?.id;
            if (uploadSessionId) {
              const uploadRes = await axios.post(
                buildMetaGraphUrl(`/${uploadSessionId}`),
                imgBuf,
                {
                  headers: {
                    Authorization: `OAuth ${chToken}`,
                    file_offset: '0',
                    'Content-Type': rawMime,
                  },
                  timeout: 15000,
                }
              );
              if (uploadRes.data?.h) {
                resolvedHandle = String(uploadRes.data.h).trim();
              }
            }
          } catch (uploadErr: any) {
            console.warn(
              `[Channel Profile] Meta Resumable Upload skipped for ${ch.channelId}:`,
              uploadErr?.response?.data?.error?.message || uploadErr.message
            );
          }
        }
      }

      if (isLiveMetaToken(chToken) && ch.phoneNumberId) {
        const metaPayload: Record<string, any> = {
          messaging_product: 'whatsapp',
        };
        if (d.about !== undefined) metaPayload.about = d.about.trim();
        if (d.address !== undefined) metaPayload.address = d.address.trim();
        if (d.description !== undefined) metaPayload.description = d.description.trim();
        if (d.email !== undefined) metaPayload.email = d.email.trim();
        if (normalizedVertical !== undefined) metaPayload.vertical = normalizedVertical;
        if (cleanWebsites !== undefined) metaPayload.websites = cleanWebsites;
        if (resolvedHandle) metaPayload.profile_picture_handle = resolvedHandle;

        if (Object.keys(metaPayload).length > 1) {
          try {
            await axios.post(
              buildMetaGraphUrl(`/${encodeURIComponent(ch.phoneNumberId)}/whatsapp_business_profile`),
              metaPayload,
              {
                headers: {
                  Authorization: `Bearer ${chToken}`,
                  'Content-Type': 'application/json',
                },
                timeout: 10000,
              }
            );
            syncedWithMeta = true;
          } catch (metaErr: any) {
            const msg = metaErr?.response?.data?.error?.message || metaErr.message || 'Meta profile update rejected.';
            return res.status(400).json({ error: `Meta WhatsApp Profile update failed: ${msg}` });
          }
        }
      }

      const prev = ch.businessProfile || {};
      ch.businessProfile = {
        about: d.about !== undefined ? d.about.trim() : prev.about || '',
        address: d.address !== undefined ? d.address.trim() : prev.address || '',
        description: d.description !== undefined ? d.description.trim() : prev.description || '',
        email: d.email !== undefined ? d.email.trim() : prev.email || '',
        vertical: normalizedVertical !== undefined ? normalizedVertical : prev.vertical || 'OTHER',
        websites: cleanWebsites !== undefined ? cleanWebsites : prev.websites || [],
        profilePictureUrl:
          d.profilePictureUrl !== undefined ? d.profilePictureUrl.trim() : prev.profilePictureUrl || '',
        updatedAt: new Date(),
      };

      await tenant.save();
      await invalidateTenantCache(tenant);

      systemLogService.logInfo(
        'CHANNELS',
        'CHANNEL_PROFILE_UPDATED',
        `Updated WhatsApp Business Profile for ${ch.label} (${ch.displayPhoneNumber})`,
        { tenantId: tenant._id, tenantSlug: tenant.slug, target: { type: 'channel', id: ch.channelId, name: ch.label } }
      );

      return res.status(200).json({
        success: true,
        syncedWithMeta,
        profile: ch.businessProfile,
        channel: serializeChannel(ch),
      });
    } catch (err: any) {
      return res.status(500).json({ error: err.message || 'Failed to update channel business profile.' });
    }
  }
);

// ── 2. POST /api/channels/manual : Add Dedicated Cloud API or CoEx Number ────
const ManualChannelSchema = z.object({
  channelId: z.string().min(2).max(60).optional(),
  label: z.string().min(1).max(80),
  branchId: z.string().trim().max(60).optional(),
  wabaId: z.string().min(2).max(80).default('waba_multi_001'),
  phoneNumberId: z.string().min(2).max(80),
  displayPhoneNumber: z.string().min(5).max(30),
  accessToken: z.string().min(4).default('mock_channel_token'),
  connectionMode: z.enum(['cloud_api', 'coex']).default('cloud_api'),
  assignedAgentId: z.string().nullable().optional(),
  assignedQueues: z.array(z.string()).default([]),
  isDefault: z.boolean().default(false),
  throughputMps: z.number().int().min(1).max(200).optional(),
});

router.post(
  '/manual',
  requireRole('TENANT_ADMIN', 'SUPER_ADMIN'),
  async (req: Request, res: Response) => {
    const parse = ManualChannelSchema.safeParse(req.body);
    if (!parse.success) {
      return res.status(400).json({ error: 'Invalid channel configuration.', details: parse.error.flatten().fieldErrors });
    }

    try {
      const tenantId = resolveTenantId(req);
      const tenant = await Tenant.findById(tenantId);
      if (!tenant) return res.status(404).json({ error: 'Tenant not found.' });

      const maxNumbers = Math.max(1, Number(tenant.entitlements?.maxWhatsAppNumbers ?? 1));
      if (req.user?.role !== 'SUPER_ADMIN' && tenant.channels.length >= maxNumbers) {
        return res.status(403).json({
          error: `Your plan allows up to ${maxNumbers} connected WhatsApp number(s). Upgrade to Enterprise to connect more numbers.`,
        });
      }

      const cleanPhoneId = parse.data.phoneNumberId.trim();
      let cleanDisplayPhone = parse.data.displayPhoneNumber.trim();
      const phoneDigits = cleanDisplayPhone.replace(/\D/g, '');
      if (phoneDigits.length < 7) {
        return res.status(400).json({ error: 'Display phone number must contain at least 7 digits.' });
      }

      const conflict = await Tenant.findOne({ 'channels.phoneNumberId': cleanPhoneId }).select('_id').lean();
      if (conflict) {
        return res.status(409).json({
          error: `Phone Number ID "${cleanPhoneId}" is already registered.`,
        });
      }

      try {
        await assertNoWeddingPhoneNumberCollision(cleanPhoneId, tenant);
      } catch (collErr: any) {
        if (collErr?.status === 409) {
          return res.status(409).json({
            error: collErr.message,
            code: collErr.code || 'PHONE_NUMBER_IN_USE_BY_ANOTHER_VERTICAL',
          });
        }
        throw collErr;
      }

      // Live Meta verification when a real system-user token is supplied
      const rawToken = parse.data.accessToken.trim();
      const isLiveMetaToken = Boolean(
        rawToken && !rawToken.startsWith('mock_') && !rawToken.includes('Demo')
      );
      let verifiedQuality: IWhatsAppChannel['qualityRating'] = 'GREEN';
      let verifiedTier: IWhatsAppChannel['messagingLimitTier'] = 'TIER_1K';
      let portfolioLimit: string | undefined;
      let verifiedName: string | undefined;
      let nameStatus: string | undefined;
      let newNameStatus: string | undefined;
      if (isLiveMetaToken) {
        try {
          const verifyRes = await axios.get(buildMetaGraphUrl(`/${cleanPhoneId}`), {
            params: {
              fields:
                'display_phone_number,verified_name,name_status,new_name_status,whatsapp_business_manager_messaging_limit,quality_rating,throughput',
            },
            headers: { Authorization: `Bearer ${rawToken}` },
            timeout: 8000,
          });
          if (verifyRes.data?.display_phone_number) {
            cleanDisplayPhone = String(verifyRes.data.display_phone_number);
          }
          if (verifyRes.data?.quality_rating) {
            verifiedQuality = verifyRes.data.quality_rating;
          }
          if (verifyRes.data?.verified_name) {
            verifiedName = String(verifyRes.data.verified_name).trim();
          }
          if (verifyRes.data?.name_status) {
            nameStatus = String(verifyRes.data.name_status).trim();
          }
          if (verifyRes.data?.new_name_status) {
            newNameStatus = String(verifyRes.data.new_name_status).trim();
          }
          const rawTier = verifyRes.data?.whatsapp_business_manager_messaging_limit ?? verifyRes.data?.throughput?.level;
          if (rawTier) {
            portfolioLimit = normalizePortfolioMessagingLimit(rawTier, verifiedTier);
            verifiedTier = portfolioLimit as IWhatsAppChannel['messagingLimitTier'];
          }
        } catch (metaErr: any) {
          const metaMsg =
            metaErr?.response?.data?.error?.message ||
            metaErr?.message ||
            'Could not verify Phone Number ID and access token with Meta Graph API.';
          return res.status(400).json({
            error: `Meta verification failed: ${metaMsg}`,
          });
        }
      }

      const rawChannelId =
        parse.data.channelId?.trim().toLowerCase().replace(/[^a-z0-9_-]/g, '_') ||
        `${parse.data.connectionMode}_${Date.now().toString(36)}`;

      const duplicateChannelId = tenant.channels.some((c) => c.channelId === rawChannelId);
      const finalChannelId = duplicateChannelId ? `${rawChannelId}_${Math.floor(Math.random() * 1000)}` : rawChannelId;

      if (parse.data.isDefault) {
        tenant.channels.forEach((c) => {
          c.isDefault = false;
        });
      }

      let validAgentObjectId: mongoose.Types.ObjectId | undefined;
      if (parse.data.assignedAgentId) {
        if (!mongoose.Types.ObjectId.isValid(parse.data.assignedAgentId)) {
          return res.status(400).json({ error: 'Invalid assigned advisor ID.' });
        }
        const agent = await User.findOne({
          _id: new mongoose.Types.ObjectId(parse.data.assignedAgentId),
          tenantId: tenant._id,
          isActive: true,
        }).select('_id');
        if (!agent) {
          return res.status(404).json({ error: 'Selected advisor was not found or is inactive.' });
        }
        validAgentObjectId = agent._id;
      }

      const defaultMps = parse.data.connectionMode === 'coex' ? 15 : 80;
      const newChannel: IWhatsAppChannel = {
        channelId: finalChannelId,
        label: parse.data.label.trim(),
        ...(parse.data.branchId ? { branchId: parse.data.branchId.trim() } : {}),
        wabaId: parse.data.wabaId.trim(),
        phoneNumberId: cleanPhoneId,
        displayPhoneNumber: cleanDisplayPhone,
        accessToken: rawToken.startsWith('mock_') ? rawToken : encryptSecret(rawToken),
        webhookVerifyToken: process.env.META_WEBHOOK_VERIFY_TOKEN || 'kernel_verify_token',
        qualityRating: verifiedQuality,
        messagingLimitTier: verifiedTier,
        portfolioMessagingLimit: portfolioLimit || verifiedTier,
        portfolioMessagingLimitUpdatedAt: portfolioLimit ? new Date() : undefined,
        ...(verifiedName ? { verifiedName } : {}),
        ...(nameStatus ? { nameStatus } : {}),
        ...(newNameStatus ? { newNameStatus } : {}),
        marketingMessagesApiEnabled: false,
        coexSyncMode: 'all',
        coexExcludedPhones: [],
        isDefault: parse.data.isDefault || tenant.channels.length === 0,
        assignedQueues: parse.data.assignedQueues,
        status: 'CONNECTED',
        connectionMode: parse.data.connectionMode,
        assignedAgentId: validAgentObjectId,
        throughputMps: parse.data.throughputMps ?? defaultMps,
        coexStatus: 'active',
      };

      tenant.channels.push(newChannel);
      if (tenant.channels.length > 1) {
        tenant.settings.multiNumberEnabled = true;
      }

      await tenant.save();
      await syncAgentChannelBinding(tenant._id, finalChannelId, validAgentObjectId?.toString() || null);
      await invalidateTenantCache(tenant);
      if (tenant.vertical === 'wedding') {
        await syncCoreTenantChannelsToWeddingAgency(tenant).catch(() => null);
      }

      systemLogService.logInfo(
        'CHANNELS',
        'WHATSAPP_CHANNEL_ADDED',
        `Added ${newChannel.connectionMode === 'coex' ? 'CoEx' : 'Cloud API'} number "${newChannel.label}" (${newChannel.displayPhoneNumber})`,
        { tenantId: tenant._id, tenantSlug: tenant.slug }
      );

      return res.status(201).json({
        channel: serializeChannel(newChannel),
        channels: tenant.channels.map(serializeChannel),
        multiNumberEnabled: Boolean(tenant.settings.multiNumberEnabled),
      });
    } catch (err: any) {
      return res.status(500).json({ error: err.message || 'Failed to add WhatsApp channel.' });
    }
  }
);

// ── 3. POST /api/channels/embedded-signup : Meta Embedded Signup v5 (Auto CoEx/Cloud) ─────
const EmbeddedSignupSchema = z.object({
  code: z.string().min(5),
  label: z.string().min(1).max(80),
  mode: z.enum(['cloud_api', 'coex', 'cloud_api_only', 'coexistence']).optional(),
  assignedAgentId: z.string().nullable().optional(),
  isDefault: z.boolean().default(false),
  sessionMeta: z
    .object({
      sessionId: z.string().optional(),
      session_id: z.string().optional(),
      wabaId: z.string().optional(),
      waba_id: z.string().optional(),
      phoneNumberId: z.string().optional(),
      phone_number_id: z.string().optional(),
      messagingAccountIds: z.array(z.string()).optional(),
      messaging_account_ids: z.array(z.string()).optional(),
      primary_waac_ids: z.array(z.string()).optional(),
      isOnBizApp: z.boolean().optional(),
      is_on_biz_app: z.boolean().optional(),
      event: z.string().optional(),
    })
    .optional(),
});

router.post(
  '/embedded-signup',
  async (req: Request, res: Response) => {
    const parse = EmbeddedSignupSchema.safeParse(req.body);
    if (!parse.success) {
      return res.status(400).json({ error: 'Invalid Embedded Signup payload.' });
    }

    if (req.user?.role === 'VIEWER') {
      return res.status(403).json({ error: 'Read-only viewers cannot connect WhatsApp numbers.' });
    }

    try {
      const tenantId = resolveTenantId(req);
      const tenant = await Tenant.findById(tenantId);
      if (!tenant) return res.status(404).json({ error: 'Tenant not found.' });

      const isAdminCaller = req.user?.role === 'SUPER_ADMIN' || req.user?.role === 'TENANT_ADMIN';
      let enforceOneChannelForMemberId: string | undefined;
      let resolvedAssignedAgentId = parse.data.assignedAgentId || undefined;
      let resolvedIsDefault = parse.data.isDefault;

      if (!isAdminCaller) {
        if (tenant.settings?.allowMemberSelfConnectWhatsapp === false) {
          return res.status(403).json({
            error: 'Workspace admin has restricted WhatsApp number onboarding to admins only.',
            code: 'SELF_CONNECT_DISABLED',
          });
        }

        const membership = await Membership.findOne({
          userId: req.user!.userId,
          tenantId: tenant._id,
          status: 'active',
        })
          .select('role')
          .lean();
        if (!membership || membership.role === 'viewer') {
          return res.status(403).json({ error: 'Active team membership required to connect a WhatsApp number.' });
        }

        const isPrivMember = ['owner', 'super_admin', 'manager'].includes(membership.role);
        if (!isPrivMember) {
          // Non-admin reps / hosts always auto-bind strictly to their own user ID and cannot overwrite default line
          resolvedAssignedAgentId = req.user!.userId;
          resolvedIsDefault = false;
          enforceOneChannelForMemberId = req.user!.userId;
        }
      }

      const result = await connectEmbeddedSignupChannelToTenant({
        tenant,
        code: parse.data.code,
        label: parse.data.label,
        assignedAgentId: resolvedAssignedAgentId,
        isDefault: resolvedIsDefault,
        skipQuotaCheck: req.user?.role === 'SUPER_ADMIN',
        enforceOneChannelForMemberId,
        sessionMeta: normalizeEmbeddedSignupSessionMeta(parse.data.sessionMeta),
      });

      return res.status(result.reauthenticated ? 200 : 201).json(result);
    } catch (err: any) {
      const status = Number(err?.status) || Number(err?.response?.status) || 400;
      const metaMessage = err?.response?.data?.error?.message;
      return res.status(status >= 400 && status < 600 ? status : 400).json({
        error: metaMessage || err.message || 'Embedded Signup failed.',
        ...(typeof err?.code === 'string' ? { code: err.code } : {}),
      });
    }
  }
);

// ── 3B. POST /api/channels/:channelId/retry-history-sync : Manual 24h Coex Sync ──
router.post(
  '/:channelId/retry-history-sync',
  async (req: Request, res: Response) => {
    try {
      if (req.user?.role === 'VIEWER') {
        return res.status(403).json({ error: 'Read-only viewers cannot trigger history sync.' });
      }
      const tenantId = resolveTenantId(req);
      const tenant = await Tenant.findById(tenantId);
      if (!tenant) return res.status(404).json({ error: 'Tenant not found.' });

      const ch = (tenant.channels || []).find((c) => c.channelId === req.params.channelId);
      if (!ch) return res.status(404).json({ error: 'Channel not found.' });

      const isAdminCaller = req.user?.role === 'SUPER_ADMIN' || req.user?.role === 'TENANT_ADMIN';
      const isAssignedOwner = ch.assignedAgentId && String(ch.assignedAgentId) === String(req.user?.userId);
      if (!isAdminCaller && !isAssignedOwner) {
        return res.status(403).json({ error: 'Only workspace admins or the assigned line owner can retry history sync.' });
      }
      if (!isCoexConnectionMode(ch.connectionMode)) {
        return res.status(400).json({ error: 'History sync applies only to WhatsApp Coexistence numbers.' });
      }
      if (ch.historySyncStatus === 'completed') {
        return res.status(200).json({ historySyncStatus: 'completed', channel: serializeChannel(ch) });
      }
      if (ch.historySyncStatus === 'declined') {
        return res.status(200).json({
          historySyncStatus: 'declined',
          message: 'History sharing was declined inside the WhatsApp Business App (Meta 2593109).',
          channel: serializeChannel(ch),
        });
      }

      const connectedAtMs = ch.connectedAt ? new Date(ch.connectedAt).getTime() : 0;
      if (connectedAtMs > 0 && Date.now() - connectedAtMs > 24 * 60 * 60 * 1000) {
        return res.status(400).json({
          error: 'Meta allows triggering chat history & contacts sync only within 24 hours of onboarding.',
        });
      }

      const chToken = resolveChannelAccessToken(ch);
      if (!isLiveMetaToken(chToken)) {
        return res.status(400).json({ error: 'Channel access token is missing or not a live Meta token.' });
      }

      const syncRes = await triggerCoexSmbAppDataSync(ch.phoneNumberId, chToken);
      if (syncRes.outcome === 'declined') {
        ch.historySyncRequestedAt = ch.historySyncRequestedAt || new Date();
        ch.historySyncStatus = 'declined';
        await tenant.save();
        await invalidateTenantCache(tenant).catch(() => {});
        return res.status(200).json({
          historySyncStatus: 'declined',
          message: syncRes.message || 'History sharing was declined inside WhatsApp Business App.',
          channel: serializeChannel(ch),
        });
      }

      if (syncRes.outcome === 'requested') {
        ch.historySyncRequestedAt = new Date();
        ch.historySyncStatus = 'in_progress';
        await tenant.save();
        await invalidateTenantCache(tenant).catch(() => {});
        return res.status(200).json({
          historySyncStatus: 'in_progress',
          channel: serializeChannel(ch),
        });
      }

      await scheduleCoexHistorySyncJob({
        tenantId: tenant._id,
        channelId: ch.channelId,
        phoneNumberId: ch.phoneNumberId,
        delayMs: 15 * 60 * 1000,
      }).catch(() => {});

      return res.status(202).json({
        historySyncStatus: ch.historySyncStatus || 'pending',
        message: syncRes.message || 'Scheduled durable background retry.',
        channel: serializeChannel(ch),
      });
    } catch (err: any) {
      return res.status(500).json({ error: err?.message || 'Failed to retry Coex history sync.' });
    }
  }
);

// ── 4. PATCH /api/channels/:channelId : Bind Agent / Mode / Default ─────────
const UpdateChannelSchema = z.object({
  label: z.string().min(1).max(80).optional(),
  branchId: z.string().trim().max(60).nullable().optional(),
  assignedAgentId: z.string().nullable().optional(),
  assignedQueues: z.array(z.string()).optional(),
  isDefault: z.boolean().optional(),
  connectionMode: z.enum(['cloud_api', 'coex']).optional(),
  throughputMps: z.number().int().min(1).max(200).optional(),
  marketingMessagesApiEnabled: z.boolean().optional(),
  coexSyncMode: z.enum(['all', 'existing_customers_only']).optional(),
  coexExcludedPhones: z.array(z.string().trim().min(1).max(32)).max(200).optional(),
});

router.patch(
  '/:channelId',
  requireRole('TENANT_ADMIN', 'SUPER_ADMIN'),
  async (req: Request, res: Response) => {
    const parse = UpdateChannelSchema.safeParse(req.body);
    if (!parse.success) {
      return res.status(400).json({ error: 'Invalid channel update payload.' });
    }

    try {
      const tenantId = resolveTenantId(req);
      const tenant = await Tenant.findById(tenantId);
      if (!tenant) return res.status(404).json({ error: 'Tenant not found.' });

      const ch = tenant.channels.find((c) => c.channelId === req.params.channelId);
      if (!ch) return res.status(404).json({ error: 'Channel not found.' });

      if (parse.data.label !== undefined) ch.label = parse.data.label.trim();
      if (parse.data.branchId !== undefined) {
        ch.branchId = parse.data.branchId ? parse.data.branchId.trim() : undefined;
      }
      if (parse.data.assignedQueues !== undefined) ch.assignedQueues = parse.data.assignedQueues;
      if (parse.data.connectionMode !== undefined) {
        ch.connectionMode = parse.data.connectionMode;
        if (parse.data.throughputMps === undefined) {
          ch.throughputMps = parse.data.connectionMode === 'coex' ? 15 : 80;
        }
      }
      if (parse.data.throughputMps !== undefined) ch.throughputMps = parse.data.throughputMps;
      if (parse.data.marketingMessagesApiEnabled !== undefined) {
        ch.marketingMessagesApiEnabled = Boolean(parse.data.marketingMessagesApiEnabled);
      }
      if (parse.data.coexSyncMode !== undefined) {
        ch.coexSyncMode = parse.data.coexSyncMode;
      }
      if (parse.data.coexExcludedPhones !== undefined) {
        ch.coexExcludedPhones = normalizeCoexExcludedPhones(parse.data.coexExcludedPhones);
      }

      if (parse.data.isDefault === true) {
        tenant.channels.forEach((item) => {
          item.isDefault = item.channelId === ch.channelId;
        });
      }

      if (parse.data.assignedAgentId !== undefined) {
        if (parse.data.assignedAgentId && mongoose.Types.ObjectId.isValid(parse.data.assignedAgentId)) {
          const agent = await User.findOne({
            _id: new mongoose.Types.ObjectId(parse.data.assignedAgentId),
            tenantId: tenant._id,
            isActive: true,
          }).select('_id');
          if (!agent) return res.status(404).json({ error: 'Assigned agent not found.' });
          ch.assignedAgentId = agent._id;
          await syncAgentChannelBinding(tenant._id, ch.channelId, agent._id.toString());
        } else {
          ch.assignedAgentId = undefined;
          await syncAgentChannelBinding(tenant._id, ch.channelId, null);
        }
      }

      await tenant.save();
      await invalidateTenantCache(tenant);
      if (tenant.vertical === 'wedding') {
        await syncCoreTenantChannelsToWeddingAgency(tenant).catch(() => null);
      }

      return res.status(200).json({
        channel: serializeChannel(ch),
        channels: tenant.channels.map(serializeChannel),
      });
    } catch (err: any) {
      return res.status(500).json({ error: err.message || 'Failed to update channel.' });
    }
  }
);

// ── 5. DELETE /api/channels/:channelId : Disconnect WhatsApp Channel ─────────
router.delete(
  '/:channelId',
  requireRole('TENANT_ADMIN', 'SUPER_ADMIN'),
  async (req: Request, res: Response) => {
    try {
      const tenantId = resolveTenantId(req);
      const tenant = await Tenant.findById(tenantId);
      if (!tenant) return res.status(404).json({ error: 'Tenant not found.' });

      const idx = tenant.channels.findIndex((c) => c.channelId === req.params.channelId);
      if (idx === -1) return res.status(404).json({ error: 'Channel not found.' });

      const removed = tenant.channels[idx];
      const removedChannelId = removed.channelId;
      const removedPhoneNumberId = removed.phoneNumberId;
      const removedWabaId = removed.wabaId;
      const wasOnlyChannel = tenant.channels.length === 1;
      const wasDefault = Boolean(removed.isDefault);

      tenant.channels.splice(idx, 1);

      if (wasDefault && tenant.channels.length > 0) {
        tenant.channels[0].isDefault = true;
      }
      if (tenant.channels.length <= 1 && tenant.settings) {
        tenant.settings.multiNumberEnabled = false;
      }

      await tenant.save();
      await syncAgentChannelBinding(tenant._id, removedChannelId, null);

      if (removedPhoneNumberId) {
        await Promise.allSettled([
          ScheduledMessage.updateMany(
            {
              tenantId: tenant._id,
              channelPhoneNumberId: removedPhoneNumberId,
              jobType: 'coex_history_sync',
              status: 'pending',
            },
            {
              $set: {
                status: 'cancelled',
                lastError: 'Channel disconnected by admin.',
                executedAt: new Date(),
              },
            }
          ),
          ScheduledMessage.updateMany(
            {
              tenantId: tenant._id,
              channelPhoneNumberId: removedPhoneNumberId,
              jobType: { $ne: 'coex_history_sync' },
              status: 'pending',
            },
            {
              $set: {
                status: 'paused',
                pausedReason: 'CHANNEL_DISCONNECTED',
                pausedAt: new Date(),
              },
            }
          ),
          cacheDel(`wa:portfolio_limit:${removedPhoneNumberId}`),
        ]);
      }

      await invalidateTenantCache(tenant, {
        extraPhoneNumberIds: removedPhoneNumberId ? [removedPhoneNumberId] : [],
      });
      if (tenant.vertical === 'wedding') {
        await syncCoreTenantChannelsToWeddingAgency(tenant).catch(() => null);
      }

      systemLogService.logMajorEvent({
        level: 'INFO',
        category: 'CHANNELS',
        action: 'CHANNEL_DISCONNECTED',
        summary: `Disconnected WhatsApp channel "${removed.label || removedChannelId}" (${removed.displayPhoneNumber || removedPhoneNumberId})${wasOnlyChannel ? ' [last channel]' : ''}.`,
        tenantId: tenant._id,
        tenantSlug: tenant.slug,
        req,
        details: {
          channelId: removedChannelId,
          phoneNumberId: removedPhoneNumberId,
          wabaId: removedWabaId,
          wasOnlyChannel,
          wasDefault,
          remainingCount: tenant.channels.length,
        },
      });

      return res.status(200).json({
        success: true,
        removedChannelId,
        removedPhoneNumberId,
        wasOnlyChannel,
        multiNumberEnabled: Boolean(tenant.settings?.multiNumberEnabled),
        channels: tenant.channels.map(serializeChannel),
      });
    } catch (err: any) {
      return res.status(500).json({ error: err.message || 'Failed to delete channel.' });
    }
  }
);

// ── 6. GET /api/channels/:phoneNumberId/portfolio-limit : Portfolio Messaging Tier ──
router.get('/:phoneNumberId/portfolio-limit', async (req: Request, res: Response) => {
  try {
    const tenantId = resolveTenantId(req);
    const tenant = await Tenant.findById(tenantId);
    if (!tenant) return res.status(404).json({ error: 'Tenant not found.' });

    const ch = findTenantChannelByParam(tenant, req.params.phoneNumberId);
    if (!ch) return res.status(404).json({ error: 'WhatsApp channel not found.' });

    const force = String(req.query?.force || '').trim() === '1' || String(req.query?.force || '').trim() === 'true';
    const result = await fetchAndCachePortfolioMessagingLimit(tenant, ch, {
      force,
      saveTenant: true,
    });

    return res.status(200).json({
      ...result,
      messagingLimitTier: ch.messagingLimitTier || result.portfolioMessagingLimit,
      channel: serializeChannel(ch),
    });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'Failed to inspect portfolio messaging limit.' });
  }
});

// ── 7. PATCH /api/channels/:phoneNumberId/display-name : Submit Cloud API Display Name ──
const UpdateDisplayNameSchema = z.object({
  displayName: z.string().trim().min(2, 'Display name must be at least 2 characters').max(120),
});

router.patch(
  '/:phoneNumberId/display-name',
  requireRole('TENANT_ADMIN', 'SUPER_ADMIN'),
  async (req: Request, res: Response) => {
    const parse = UpdateDisplayNameSchema.safeParse(req.body);
    if (!parse.success) {
      return res.status(400).json({
        error: parse.error.issues[0]?.message || 'Invalid display name.',
      });
    }

    try {
      const tenantId = resolveTenantId(req);
      const tenant = await Tenant.findById(tenantId);
      if (!tenant) return res.status(404).json({ error: 'Tenant not found.' });

      const ch = findTenantChannelByParam(tenant, req.params.phoneNumberId);
      if (!ch) return res.status(404).json({ error: 'WhatsApp channel not found.' });

      if (isCoexConnectionMode(ch.connectionMode)) {
        return res.status(403).json({
          code: 'COEX_DISPLAY_NAME_MANAGED_IN_PHONE_APP',
          error: 'CoEx lines manage their display name inside the WhatsApp Business App on your phone.',
        });
      }

      const requestedName = parse.data.displayName.trim();
      const chToken = resolveChannelAccessToken(ch);
      let submittedToMeta = false;
      if (isLiveMetaToken(chToken) && ch.phoneNumberId) {
        try {
          await axios.post(
            buildMetaGraphUrl(`/${encodeURIComponent(ch.phoneNumberId)}`),
            { new_display_name: requestedName },
            {
              headers: {
                Authorization: `Bearer ${chToken}`,
                'Content-Type': 'application/json',
              },
              timeout: 8000,
            }
          );
          submittedToMeta = true;
        } catch (metaErr: any) {
          const metaMsg =
            metaErr?.response?.data?.error?.message ||
            metaErr?.message ||
            'Meta rejected the display name change request.';
          return res.status(400).json({ error: `Meta Graph API: ${metaMsg}` });
        }
      }

      ch.pendingDisplayName = requestedName;
      ch.newNameStatus = 'PENDING_REVIEW';
      if (!ch.nameStatus) ch.nameStatus = 'PENDING_REVIEW';
      tenant.markModified('channels');
      await tenant.save();
      await invalidateTenantCache(tenant).catch(() => {});

      await broadcastRealtimeEvent(tenant._id.toString(), 'channel:name_updated', {
        channelId: ch.channelId,
        phoneNumberId: ch.phoneNumberId,
        pendingDisplayName: ch.pendingDisplayName,
        newNameStatus: ch.newNameStatus,
      }).catch(() => {});

      return res.status(200).json({
        submittedToMeta,
        channel: serializeChannel(ch),
        channels: tenant.channels.map(serializeChannel),
      });
    } catch (err: any) {
      return res.status(500).json({ error: err?.message || 'Failed to submit display name.' });
    }
  }
);

// ── 8. POST /api/channels/:phoneNumberId/activate-display-name : Register Approved Name ──
const ActivateDisplayNameSchema = z.object({
  pin: z
    .string()
    .trim()
    .regex(/^\d{6}$/, 'Two-step verification PIN must be exactly 6 digits.'),
});

router.post(
  '/:phoneNumberId/activate-display-name',
  requireRole('TENANT_ADMIN', 'SUPER_ADMIN'),
  async (req: Request, res: Response) => {
    const parse = ActivateDisplayNameSchema.safeParse(req.body);
    if (!parse.success) {
      return res.status(400).json({
        error: parse.error.issues[0]?.message || 'A 6-digit PIN is required to activate the approved name.',
      });
    }

    try {
      const tenantId = resolveTenantId(req);
      const tenant = await Tenant.findById(tenantId);
      if (!tenant) return res.status(404).json({ error: 'Tenant not found.' });

      const ch = findTenantChannelByParam(tenant, req.params.phoneNumberId);
      if (!ch) return res.status(404).json({ error: 'WhatsApp channel not found.' });

      if (isCoexConnectionMode(ch.connectionMode)) {
        return res.status(403).json({
          code: 'COEX_REGISTER_BLOCKED',
          error: 'CoEx phone numbers must never call Cloud API /register.',
        });
      }

      const chToken = resolveChannelAccessToken(ch);
      let registeredWithMeta = false;
      if (isLiveMetaToken(chToken) && ch.phoneNumberId) {
        try {
          await axios.post(
            buildMetaGraphUrl(`/${encodeURIComponent(ch.phoneNumberId)}/register`),
            { messaging_product: 'whatsapp', pin: parse.data.pin },
            {
              headers: {
                Authorization: `Bearer ${chToken}`,
                'Content-Type': 'application/json',
              },
              timeout: 10000,
            }
          );
          registeredWithMeta = true;
        } catch (metaErr: any) {
          const metaMsg =
            metaErr?.response?.data?.error?.message ||
            metaErr?.message ||
            'Failed to register approved display name on Meta Cloud API.';
          return res.status(400).json({ error: `Meta Graph API: ${metaMsg}` });
        }
      }

      if (ch.pendingDisplayName) {
        ch.verifiedName = ch.pendingDisplayName;
        ch.pendingDisplayName = undefined;
      }
      ch.nameStatus = 'APPROVED';
      ch.newNameStatus = 'NONE';
      ch.displayNameApprovedAt = new Date();
      tenant.markModified('channels');
      await tenant.save();
      await invalidateTenantCache(tenant).catch(() => {});

      await broadcastRealtimeEvent(tenant._id.toString(), 'channel:name_updated', {
        channelId: ch.channelId,
        phoneNumberId: ch.phoneNumberId,
        verifiedName: ch.verifiedName,
        nameStatus: ch.nameStatus,
        newNameStatus: ch.newNameStatus,
      }).catch(() => {});

      return res.status(200).json({
        registeredWithMeta,
        channel: serializeChannel(ch),
        channels: tenant.channels.map(serializeChannel),
      });
    } catch (err: any) {
      return res.status(500).json({ error: err?.message || 'Failed to activate display name.' });
    }
  }
);

// ── 9. PATCH /api/channels/:phoneNumberId/marketing-messages : Opt-In Marketing Messages API ──
const MarketingMessagesSchema = z.object({
  marketingMessagesApiEnabled: z.boolean(),
});

router.patch(
  '/:phoneNumberId/marketing-messages',
  requireRole('TENANT_ADMIN', 'SUPER_ADMIN'),
  async (req: Request, res: Response) => {
    const parse = MarketingMessagesSchema.safeParse(req.body);
    if (!parse.success) {
      return res.status(400).json({ error: 'marketingMessagesApiEnabled boolean is required.' });
    }

    try {
      const tenantId = resolveTenantId(req);
      const tenant = await Tenant.findById(tenantId);
      if (!tenant) return res.status(404).json({ error: 'Tenant not found.' });

      const ch = findTenantChannelByParam(tenant, req.params.phoneNumberId);
      if (!ch) return res.status(404).json({ error: 'WhatsApp channel not found.' });

      ch.marketingMessagesApiEnabled = parse.data.marketingMessagesApiEnabled;
      tenant.markModified('channels');
      await tenant.save();
      await invalidateTenantCache(tenant).catch(() => {});

      return res.status(200).json({
        channel: serializeChannel(ch),
        channels: tenant.channels.map(serializeChannel),
      });
    } catch (err: any) {
      return res.status(500).json({ error: err?.message || 'Failed to update Marketing Messages API toggle.' });
    }
  }
);

// ── 10. PATCH /api/channels/:phoneNumberId/coex-privacy : CoEx Personal Chat Filter ──
const CoexPrivacySchema = z.object({
  coexSyncMode: z.enum(['all', 'existing_customers_only']).optional(),
  coexExcludedPhones: z.array(z.string().trim().min(1).max(32)).max(200).optional(),
});

router.patch(
  '/:phoneNumberId/coex-privacy',
  async (req: Request, res: Response) => {
    if (req.user?.role === 'VIEWER') {
      return res.status(403).json({ error: 'Read-only viewers cannot modify channel privacy settings.' });
    }
    const parse = CoexPrivacySchema.safeParse(req.body);
    if (!parse.success) {
      return res.status(400).json({ error: 'Invalid CoEx privacy configuration.' });
    }

    try {
      const tenantId = resolveTenantId(req);
      const tenant = await Tenant.findById(tenantId);
      if (!tenant) return res.status(404).json({ error: 'Tenant not found.' });

      const ch = findTenantChannelByParam(tenant, req.params.phoneNumberId);
      if (!ch) return res.status(404).json({ error: 'WhatsApp channel not found.' });

      const isAdminCaller = req.user?.role === 'SUPER_ADMIN' || req.user?.role === 'TENANT_ADMIN';
      const isAssignedOwner = ch.assignedAgentId && String(ch.assignedAgentId) === String(req.user?.userId);
      if (!isAdminCaller && !isAssignedOwner) {
        return res.status(403).json({ error: 'Only workspace admins or the assigned line owner can edit CoEx privacy.' });
      }

      if (parse.data.coexSyncMode !== undefined) {
        ch.coexSyncMode = parse.data.coexSyncMode;
      }
      if (parse.data.coexExcludedPhones !== undefined) {
        ch.coexExcludedPhones = normalizeCoexExcludedPhones(parse.data.coexExcludedPhones);
      }

      tenant.markModified('channels');
      await tenant.save();
      await invalidateTenantCache(tenant).catch(() => {});

      return res.status(200).json({
        channel: serializeChannel(ch),
        channels: tenant.channels.map(serializeChannel),
      });
    } catch (err: any) {
      return res.status(500).json({ error: err?.message || 'Failed to save CoEx privacy settings.' });
    }
  }
);

export default router;
