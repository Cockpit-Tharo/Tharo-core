import axios from 'axios';
import { Types } from 'mongoose';
import getWeddingModelDef, { IWedding } from '../models/Wedding';
import getCeremonyModel from '../models/Ceremony';
import getHouseholdModel, { IHousehold } from '../models/Household';
import getGuestGroupModel, { IGuestGroupFilterCriteria } from '../models/GuestGroup';
import getMessageJobModel, { MessageJobAutoStage } from '../models/MessageJob';
import getRoomModel from '../models/Room';
import getWeddingAgencyModel from '../models/Agency';
import getInboundReplyModel from '../models/InboundReply';
import getWeddingChatSnippetModel from '../models/WeddingChatSnippet';
import getWeddingTemplateModel, { WeddingTemplateStatus } from '../models/WeddingTemplate';
import getPendingMediaUploadModel from '../models/PendingMediaUpload';
import getWeddingUserModel from '../models/WeddingUser';
import getHostGuestRequestModel from '../models/HostGuestRequest';
import getMediaPostModel from '../models/MediaPost';
import getWeddingBlessingModel from '../models/WeddingBlessing';
import getTravelBatchModel from '../models/TravelBatch';
import { getStorageAdapter, resolveMessagingAdapter } from '../adapters';
import { getWeddingMetaGraphBaseUrl } from '../adapters/messaging/MetaWhatsAppWeddingAdapter';
import { emitWeddingDomainEvent } from '../adapters/events/WeddingEventBus';
import { renderTonePhrase, resolveWeddingToneCopy } from './toneResolverService';
import { resolveEffectiveRsvpConfigForWedding } from '../data/rsvpSuggestionRegistry';
import { CeremonyGateMode, evaluateCeremonyGates } from '../utils/ceremonyGates';
import { CountryCode } from 'libphonenumber-js';
import { generateUrlToken } from '../utils/cryptoUtils';
import { normalizeToE164, resolveCountryIso2 } from '../utils/phoneUtils';
import { cacheGet, cacheSet, redisLeakyBucketAcquire } from '../../core/resilience/redisClient';
import { decryptSecret } from '../../core/security/secretCrypto';
import { handOffHouseholdToHuman } from '../../core/pipo/wedding/weddingGuestConciergeService';

const APP_BASE_DOMAIN = process.env.WEDDING_BASE_DOMAIN || 'tharo.tech';

export function buildGuestPortalUrl(
  wedding: Pick<IWedding, 'subdomainSlug' | 'customDomain'>,
  accessToken: string,
  memberId?: string
): string {
  const cleanMemberId = String(memberId || '').trim();
  const suffix = cleanMemberId ? `?m=${encodeURIComponent(cleanMemberId)}` : '';
  if (wedding.customDomain) {
    return `https://${wedding.customDomain}/g/${accessToken}${suffix}`;
  }
  return `https://weds.${APP_BASE_DOMAIN}/${wedding.subdomainSlug}/g/${accessToken}${suffix}`;
}

export function getCurrentUtcMonthKey(now = new Date()): string {
  const y = now.getUTCFullYear();
  const m = String(now.getUTCMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}

export function normalizeWeddingPortfolioLimit(rawLimit: unknown, fallback = 'TIER_250'): string {
  if (typeof rawLimit === 'number' && Number.isFinite(rawLimit)) {
    if (rawLimit >= 1000000 || rawLimit < 0) return 'TIER_UNLIMITED';
    if (rawLimit >= 100000) return 'TIER_100K';
    if (rawLimit >= 10000) return 'TIER_10K';
    if (rawLimit >= 2000) return 'TIER_2K';
    if (rawLimit >= 1000) return 'TIER_1K';
    return 'TIER_250';
  }
  if (typeof rawLimit === 'string' && rawLimit.trim()) {
    return rawLimit.trim().toUpperCase();
  }
  if (rawLimit && typeof rawLimit === 'object') {
    const obj = rawLimit as Record<string, unknown>;
    const candidate = obj.tier ?? obj.current_limit ?? obj.limit ?? obj.value;
    if (candidate !== undefined) return normalizeWeddingPortfolioLimit(candidate, fallback);
  }
  return fallback;
}

export function parsePortfolioTierNumericLimit(tier?: string | null): number {
  const t = String(tier || 'TIER_250').toUpperCase();
  if (t.includes('UNLIMITED')) return 1_000_000;
  if (t.includes('100K')) return 100_000;
  if (t.includes('10K')) return 10_000;
  if (t.includes('2K')) return 2_000;
  if (t.includes('1K')) return 1_000;
  return 250;
}

export function computeCoexHeartbeat(
  lastActivityAt?: Date | string | null,
  fallbackConnectedAt?: Date | string | null,
  now = new Date()
): {
  coexDaysSinceActivity: number | null;
  coexHeartbeatLevel: 'ok' | 'warning' | 'urgent';
} {
  const ref = lastActivityAt || fallbackConnectedAt;
  if (!ref) return { coexDaysSinceActivity: 0, coexHeartbeatLevel: 'ok' };
  const refMs = new Date(ref).getTime();
  if (!Number.isFinite(refMs)) return { coexDaysSinceActivity: 0, coexHeartbeatLevel: 'ok' };
  const days = Math.max(0, Math.floor((now.getTime() - refMs) / (24 * 60 * 60 * 1000)));
  const level: 'ok' | 'warning' | 'urgent' = days >= 13 ? 'urgent' : days >= 11 ? 'warning' : 'ok';
  return { coexDaysSinceActivity: days, coexHeartbeatLevel: level };
}

function isLiveMetaWeddingToken(token?: string): boolean {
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

export async function incrementWeddingMonthlyServiceReplyCount(input: {
  agencyId: string;
  weddingId?: string;
  phoneNumberId: string;
  now?: Date;
}): Promise<{ monthKey: string; count: number; freeLimit: number }> {
  const now = input.now || new Date();
  const monthKey = getCurrentUtcMonthKey(now);
  const Wedding = getWeddingModelDef();
  const Agency = getWeddingAgencyModel();
  const freeLimit = 1000;

  if (input.weddingId && Types.ObjectId.isValid(input.weddingId)) {
    const wedMatch = {
      _id: input.weddingId,
      agencyId: input.agencyId,
      'wabaOverride.useAgencyDefault': false,
      'wabaOverride.phoneNumberId': input.phoneNumberId,
    };
    const incRes = await Wedding.findOneAndUpdate(
      { ...wedMatch, 'wabaOverride.monthlyServiceReplyMonth': monthKey },
      { $inc: { 'wabaOverride.monthlyServiceReplyCount': 1 } },
      { new: true }
    ).lean();
    if (incRes?.wabaOverride) {
      return {
        monthKey,
        count: Number(incRes.wabaOverride.monthlyServiceReplyCount || 0),
        freeLimit,
      };
    }
    const resetRes = await Wedding.findOneAndUpdate(
      { ...wedMatch, 'wabaOverride.monthlyServiceReplyMonth': { $ne: monthKey } },
      {
        $set: {
          'wabaOverride.monthlyServiceReplyMonth': monthKey,
          'wabaOverride.monthlyServiceReplyCount': 1,
        },
      },
      { new: true }
    ).lean();
    if (resetRes?.wabaOverride) {
      return {
        monthKey,
        count: Number(resetRes.wabaOverride.monthlyServiceReplyCount || 1),
        freeLimit,
      };
    }
  }

  // Atomic increment/reset on Agency.wabaPool entry
  const poolInc = await Agency.findOneAndUpdate(
    {
      _id: input.agencyId,
      wabaPool: {
        $elemMatch: { phoneNumberId: input.phoneNumberId, monthlyServiceReplyMonth: monthKey },
      },
    },
    { $inc: { 'wabaPool.$.monthlyServiceReplyCount': 1 } },
    { new: true }
  ).lean();
  if (poolInc) {
    const entry = (poolInc.wabaPool || []).find((p) => p.phoneNumberId === input.phoneNumberId);
    return { monthKey, count: Number(entry?.monthlyServiceReplyCount || 0), freeLimit };
  }
  const poolReset = await Agency.findOneAndUpdate(
    {
      _id: input.agencyId,
      wabaPool: {
        $elemMatch: {
          phoneNumberId: input.phoneNumberId,
          monthlyServiceReplyMonth: { $ne: monthKey },
        },
      },
    },
    {
      $set: {
        'wabaPool.$.monthlyServiceReplyMonth': monthKey,
        'wabaPool.$.monthlyServiceReplyCount': 1,
      },
    },
    { new: true }
  ).lean();
  if (poolReset) {
    const entry = (poolReset.wabaPool || []).find((p) => p.phoneNumberId === input.phoneNumberId);
    return { monthKey, count: Number(entry?.monthlyServiceReplyCount || 1), freeLimit };
  }

  // Atomic increment/reset on Agency.wabaConfig
  const cfgInc = await Agency.findOneAndUpdate(
    {
      _id: input.agencyId,
      'wabaConfig.phoneNumberId': input.phoneNumberId,
      'wabaConfig.monthlyServiceReplyMonth': monthKey,
    },
    { $inc: { 'wabaConfig.monthlyServiceReplyCount': 1 } },
    { new: true }
  ).lean();
  if (cfgInc?.wabaConfig) {
    return { monthKey, count: Number(cfgInc.wabaConfig.monthlyServiceReplyCount || 0), freeLimit };
  }
  const cfgReset = await Agency.findOneAndUpdate(
    {
      _id: input.agencyId,
      'wabaConfig.phoneNumberId': input.phoneNumberId,
      'wabaConfig.monthlyServiceReplyMonth': { $ne: monthKey },
    },
    {
      $set: {
        'wabaConfig.monthlyServiceReplyMonth': monthKey,
        'wabaConfig.monthlyServiceReplyCount': 1,
      },
    },
    { new: true }
  ).lean();
  if (cfgReset?.wabaConfig) {
    return { monthKey, count: Number(cfgReset.wabaConfig.monthlyServiceReplyCount || 1), freeLimit };
  }

  return { monthKey, count: 0, freeLimit };
}

export async function fetchWeddingPortfolioMessagingLimit(input: {
  agencyId: string;
  weddingId?: string;
  phoneNumberId: string;
  accessToken?: string;
  force?: boolean;
}): Promise<{
  portfolioMessagingLimit: string;
  verifiedName?: string;
  nameStatus?: string;
  newNameStatus?: string;
  cached: boolean;
}> {
  const pid = String(input.phoneNumberId || '').trim();
  const fallback = 'TIER_250';
  if (!pid || pid === 'wedding_shared_channel') {
    return { portfolioMessagingLimit: fallback, cached: false };
  }

  const cacheKey = `wed:waba:limit:${pid}`;
  if (!input.force) {
    const cachedHit = await cacheGet<{
      portfolioMessagingLimit: string;
      verifiedName?: string;
      nameStatus?: string;
      newNameStatus?: string;
    }>(cacheKey).catch(() => null);
    if (cachedHit?.portfolioMessagingLimit) {
      return { ...cachedHit, cached: true };
    }
  }

  const resolvedToken = decryptSecret(input.accessToken || '') || String(input.accessToken || '').trim();
  if (!isLiveMetaWeddingToken(resolvedToken)) {
    return { portfolioMessagingLimit: fallback, cached: false };
  }

  try {
    const resp = await axios.get(`${getWeddingMetaGraphBaseUrl()}/${encodeURIComponent(pid)}`, {
      params: {
        fields: 'whatsapp_business_manager_messaging_limit,verified_name,name_status,new_name_status',
      },
      headers: { Authorization: `Bearer ${resolvedToken}` },
      timeout: 5000,
    });
    const portfolioMessagingLimit = normalizeWeddingPortfolioLimit(
      resp.data?.whatsapp_business_manager_messaging_limit,
      fallback
    );
    const verifiedName = resp.data?.verified_name ? String(resp.data.verified_name).trim() : undefined;
    const nameStatus = resp.data?.name_status ? String(resp.data.name_status).trim() : undefined;
    const newNameStatus = resp.data?.new_name_status ? String(resp.data.new_name_status).trim() : undefined;

    const now = new Date();
    await cacheSet(
      cacheKey,
      { portfolioMessagingLimit, verifiedName, nameStatus, newNameStatus },
      600
    ).catch(() => null);

    const Wedding = getWeddingModelDef();
    const Agency = getWeddingAgencyModel();
    await Promise.all([
      Wedding.updateMany(
        { agencyId: input.agencyId, 'wabaOverride.phoneNumberId': pid },
        {
          $set: {
            'wabaOverride.portfolioMessagingLimit': portfolioMessagingLimit,
            'wabaOverride.portfolioMessagingLimitUpdatedAt': now,
            ...(verifiedName ? { 'wabaOverride.verifiedName': verifiedName } : {}),
            ...(nameStatus ? { 'wabaOverride.nameStatus': nameStatus } : {}),
            ...(newNameStatus ? { 'wabaOverride.newNameStatus': newNameStatus } : {}),
          },
        }
      ).catch(() => null),
      Agency.updateOne(
        { _id: input.agencyId, 'wabaConfig.phoneNumberId': pid },
        {
          $set: {
            'wabaConfig.portfolioMessagingLimit': portfolioMessagingLimit,
            'wabaConfig.portfolioMessagingLimitUpdatedAt': now,
            ...(verifiedName ? { 'wabaConfig.verifiedName': verifiedName } : {}),
            ...(nameStatus ? { 'wabaConfig.nameStatus': nameStatus } : {}),
            ...(newNameStatus ? { 'wabaConfig.newNameStatus': newNameStatus } : {}),
          },
        }
      ).catch(() => null),
      Agency.updateOne(
        { _id: input.agencyId, 'wabaPool.phoneNumberId': pid },
        {
          $set: {
            'wabaPool.$.portfolioMessagingLimit': portfolioMessagingLimit,
            'wabaPool.$.portfolioMessagingLimitUpdatedAt': now,
            ...(verifiedName ? { 'wabaPool.$.verifiedName': verifiedName } : {}),
            ...(nameStatus ? { 'wabaPool.$.nameStatus': nameStatus } : {}),
            ...(newNameStatus ? { 'wabaPool.$.newNameStatus': newNameStatus } : {}),
          },
        }
      ).catch(() => null),
    ]);

    return {
      portfolioMessagingLimit,
      verifiedName,
      nameStatus,
      newNameStatus,
      cached: false,
    };
  } catch {
    return { portfolioMessagingLimit: fallback, cached: false };
  }
}

export function resolveEffectiveWabaForWedding(agency: any, wedding?: any): {
  mode: 'platform_shared' | 'agency_waba' | 'wedding_override';
  senderMode: 'agency_default' | 'dedicated_cloud_api' | 'host_coex';
  label: string;
  wabaId: string;
  phoneNumberId: string;
  displayPhoneNumber: string;
  accessToken: string;
  coExEnabled: boolean;
  connectionStatus: 'connected' | 'offboarded_reconnecting' | 'disconnected';
  offboardedAt?: Date | null;
  lastCoexActivityAt?: Date | null;
  coexDaysSinceActivity: number | null;
  coexHeartbeatLevel: 'ok' | 'warning' | 'urgent';
  portfolioMessagingLimit: string;
  portfolioNumericLimit: number;
  portfolioMessagingLimitUpdatedAt?: Date | null;
  verifiedName?: string | null;
  pendingDisplayName?: string | null;
  nameStatus?: string | null;
  newNameStatus?: string | null;
  displayNameApprovedAt?: Date | null;
  businessProfile?: any;
  monthlyServiceReplyMonth: string;
  monthlyServiceReplyCount: number;
  monthlyFreeServiceLimit: number;
} {
  const currentMonth = getCurrentUtcMonthKey();
  const resolveMonthlyCount = (m?: string, c?: number) => (m === currentMonth ? Number(c || 0) : 0);
  const override = wedding?.wabaOverride;
  if (override && override.useAgencyDefault === false) {
    const poolMatch =
      override.wabaEntryId && Array.isArray(agency?.wabaPool)
        ? agency.wabaPool.find((p: any) => p.entryId === override.wabaEntryId)
        : null;
    if (poolMatch?.phoneNumberId || override.phoneNumberId) {
      const src = poolMatch?.phoneNumberId ? poolMatch : override;
      const inferredSenderMode: 'agency_default' | 'dedicated_cloud_api' | 'host_coex' =
        override.senderMode && override.senderMode !== 'agency_default'
          ? override.senderMode
          : src.senderMode && src.senderMode !== 'agency_default'
          ? src.senderMode
          : (override.coExEnabled ?? src.coExEnabled) === false
          ? 'dedicated_cloud_api'
          : 'host_coex';
      const coexActive = inferredSenderMode === 'host_coex' || Boolean(override.coExEnabled ?? src.coExEnabled);
      const lastAct = override.lastCoexActivityAt || poolMatch?.lastCoexActivityAt || poolMatch?.connectedAt || null;
      const hb = inferredSenderMode === 'host_coex'
        ? computeCoexHeartbeat(lastAct, poolMatch?.connectedAt || wedding?.updatedAt)
        : { coexDaysSinceActivity: null, coexHeartbeatLevel: 'ok' as const };
      const limitStr =
        override.portfolioMessagingLimit ||
        poolMatch?.portfolioMessagingLimit ||
        agency?.wabaConfig?.portfolioMessagingLimit ||
        'TIER_250';
      return {
        mode: 'wedding_override',
        senderMode: inferredSenderMode,
        label: override.label || src.label || src.brandName || wedding?.title || 'Wedding Number',
        wabaId: override.wabaId || src.wabaId || '',
        phoneNumberId: override.phoneNumberId || src.phoneNumberId,
        displayPhoneNumber: override.displayPhoneNumber || src.displayPhoneNumber || '',
        accessToken: decryptSecret(override.accessToken || src.accessToken) || '',
        coExEnabled: coexActive,
        connectionStatus: override.connectionStatus || src.connectionStatus || 'connected',
        offboardedAt: override.offboardedAt || src.offboardedAt || null,
        lastCoexActivityAt: lastAct,
        coexDaysSinceActivity: hb.coexDaysSinceActivity,
        coexHeartbeatLevel: hb.coexHeartbeatLevel,
        portfolioMessagingLimit: limitStr,
        portfolioNumericLimit: parsePortfolioTierNumericLimit(limitStr),
        portfolioMessagingLimitUpdatedAt:
          override.portfolioMessagingLimitUpdatedAt || poolMatch?.portfolioMessagingLimitUpdatedAt || null,
        verifiedName: override.verifiedName || poolMatch?.verifiedName || null,
        pendingDisplayName: override.pendingDisplayName || poolMatch?.pendingDisplayName || null,
        nameStatus: override.nameStatus || poolMatch?.nameStatus || null,
        newNameStatus: override.newNameStatus || poolMatch?.newNameStatus || null,
        displayNameApprovedAt: override.displayNameApprovedAt || poolMatch?.displayNameApprovedAt || null,
        businessProfile: override.businessProfile || poolMatch?.businessProfile || null,
        monthlyServiceReplyMonth: currentMonth,
        monthlyServiceReplyCount: resolveMonthlyCount(
          override.monthlyServiceReplyMonth || poolMatch?.monthlyServiceReplyMonth,
          override.monthlyServiceReplyMonth === currentMonth
            ? override.monthlyServiceReplyCount
            : poolMatch?.monthlyServiceReplyCount
        ),
        monthlyFreeServiceLimit: 1000,
      };
    }
  }

  if (agency?.wabaConfig?.mode === 'agency_waba' && agency.wabaConfig.phoneNumberId) {
    const wc = agency.wabaConfig;
    const isCoex = wc.coExEnabled !== false;
    const hb = isCoex
      ? computeCoexHeartbeat(wc.lastCoexActivityAt, agency?.updatedAt)
      : { coexDaysSinceActivity: null, coexHeartbeatLevel: 'ok' as const };
    const limitStr = wc.portfolioMessagingLimit || 'TIER_250';
    return {
      mode: 'agency_waba',
      senderMode: 'agency_default',
      label: wc.brandName || agency.name || 'Agency WABA',
      wabaId: wc.wabaId || '',
      phoneNumberId: wc.phoneNumberId,
      displayPhoneNumber: wc.displayPhoneNumber || '',
      accessToken: decryptSecret(wc.accessToken) || '',
      coExEnabled: isCoex,
      connectionStatus: wc.connectionStatus || 'connected',
      offboardedAt: wc.offboardedAt || null,
      lastCoexActivityAt: wc.lastCoexActivityAt || null,
      coexDaysSinceActivity: hb.coexDaysSinceActivity,
      coexHeartbeatLevel: hb.coexHeartbeatLevel,
      portfolioMessagingLimit: limitStr,
      portfolioNumericLimit: parsePortfolioTierNumericLimit(limitStr),
      portfolioMessagingLimitUpdatedAt: wc.portfolioMessagingLimitUpdatedAt || null,
      verifiedName: wc.verifiedName || null,
      pendingDisplayName: null,
      nameStatus: wc.nameStatus || null,
      newNameStatus: wc.newNameStatus || null,
      displayNameApprovedAt: null,
      businessProfile: null,
      monthlyServiceReplyMonth: currentMonth,
      monthlyServiceReplyCount: resolveMonthlyCount(wc.monthlyServiceReplyMonth, wc.monthlyServiceReplyCount),
      monthlyFreeServiceLimit: 1000,
    };
  }

  if (Array.isArray(agency?.wabaPool) && agency.wabaPool.length > 0) {
    const defPool = agency.wabaPool.find((p: any) => p.isDefault) || agency.wabaPool[0];
    if (defPool?.phoneNumberId) {
      const isCoex = defPool.coExEnabled !== false;
      const hb = isCoex
        ? computeCoexHeartbeat(defPool.lastCoexActivityAt, defPool.connectedAt)
        : { coexDaysSinceActivity: null, coexHeartbeatLevel: 'ok' as const };
      const limitStr = defPool.portfolioMessagingLimit || 'TIER_250';
      return {
        mode: 'agency_waba',
        senderMode: 'agency_default',
        label: defPool.label || defPool.brandName || agency.name || 'Agency WABA',
        wabaId: defPool.wabaId || '',
        phoneNumberId: defPool.phoneNumberId,
        displayPhoneNumber: defPool.displayPhoneNumber || '',
        accessToken: decryptSecret(defPool.accessToken) || '',
        coExEnabled: isCoex,
        connectionStatus: defPool.connectionStatus || 'connected',
        offboardedAt: defPool.offboardedAt || null,
        lastCoexActivityAt: defPool.lastCoexActivityAt || null,
        coexDaysSinceActivity: hb.coexDaysSinceActivity,
        coexHeartbeatLevel: hb.coexHeartbeatLevel,
        portfolioMessagingLimit: limitStr,
        portfolioNumericLimit: parsePortfolioTierNumericLimit(limitStr),
        portfolioMessagingLimitUpdatedAt: defPool.portfolioMessagingLimitUpdatedAt || null,
        verifiedName: defPool.verifiedName || null,
        pendingDisplayName: defPool.pendingDisplayName || null,
        nameStatus: defPool.nameStatus || null,
        newNameStatus: defPool.newNameStatus || null,
        displayNameApprovedAt: defPool.displayNameApprovedAt || null,
        businessProfile: defPool.businessProfile || null,
        monthlyServiceReplyMonth: currentMonth,
        monthlyServiceReplyCount: resolveMonthlyCount(
          defPool.monthlyServiceReplyMonth,
          defPool.monthlyServiceReplyCount
        ),
        monthlyFreeServiceLimit: 1000,
      };
    }
  }

  return {
    mode: 'platform_shared',
    senderMode: 'agency_default',
    label: 'Wedding Invite (Shared)',
    wabaId: '',
    phoneNumberId: process.env.WEDDING_SHARED_PHONE_NUMBER_ID || 'wedding_shared_channel',
    displayPhoneNumber: process.env.WEDDING_SHARED_DISPLAY_PHONE || '',
    accessToken:
      process.env.WEDDING_SHARED_WABA_TOKEN ||
      process.env.META_TEST_ACCESS_TOKEN ||
      '',
    coExEnabled: true,
    connectionStatus: 'connected',
    offboardedAt: null,
    lastCoexActivityAt: null,
    coexDaysSinceActivity: null,
    coexHeartbeatLevel: 'ok',
    portfolioMessagingLimit: 'TIER_2K',
    portfolioNumericLimit: 2000,
    portfolioMessagingLimitUpdatedAt: null,
    verifiedName: 'Wedding Invite',
    pendingDisplayName: null,
    nameStatus: 'APPROVED',
    newNameStatus: null,
    displayNameApprovedAt: null,
    businessProfile: null,
    monthlyServiceReplyMonth: currentMonth,
    monthlyServiceReplyCount: 0,
    monthlyFreeServiceLimit: 1000,
  };
}

export interface ResolvedHouseholdWhatsAppRecipient {
  phoneE164: string;
  memberId?: string;
  recipientName: string;
  salutation: string;
  isPrimary: boolean;
}

/**
 * Resolves deduplicated billable WhatsApp recipient phones for a Household (max 8 per family).
 * Always uses individual 1:1 Cloud API messages (never Meta WhatsApp Groups).
 */
export function resolveHouseholdWhatsAppRecipients(
  hh: Pick<IHousehold, 'householdName' | 'salutation' | 'primaryPhoneE164' | 'notifyAllMemberPhones' | 'members'>,
  opts?: { maxRecipients?: number; defaultCountry?: CountryCode }
): ResolvedHouseholdWhatsAppRecipient[] {
  const maxRecipients = Math.max(1, Math.min(8, Number(opts?.maxRecipients) || 8));
  const countryCode: CountryCode = opts?.defaultCountry || 'IN';
  const byPhone = new Map<string, ResolvedHouseholdWhatsAppRecipient>();
  const members = Array.isArray(hh.members) ? hh.members : [];
  const primaryMember = members.find((m) => m.isPrimary) || members[0];

  const primaryPhone =
    normalizeToE164(hh.primaryPhoneE164, countryCode) || String(hh.primaryPhoneE164 || '').trim();
  if (primaryPhone) {
    byPhone.set(primaryPhone, {
      phoneE164: primaryPhone,
      memberId: primaryMember?._id ? String(primaryMember._id) : undefined,
      recipientName: hh.householdName || primaryMember?.fullName || primaryPhone,
      salutation: hh.salutation || primaryMember?.salutation || 'Dear',
      isPrimary: true,
    });
  }

  const notifyAll = Boolean(hh.notifyAllMemberPhones);
  for (const m of members) {
    if (byPhone.size >= maxRecipients) break;
    if (!notifyAll && !m.whatsappRecipient) continue;
    const rawPhone = String(m.phoneE164 || '').trim();
    if (!rawPhone) continue;
    const normalized = normalizeToE164(rawPhone, countryCode) || rawPhone;
    if (!normalized || byPhone.has(normalized)) continue;
    byPhone.set(normalized, {
      phoneE164: normalized,
      memberId: m._id ? String(m._id) : undefined,
      recipientName: m.fullName || hh.householdName || normalized,
      salutation: m.salutation || hh.salutation || 'Dear',
      isPrimary: false,
    });
  }

  return Array.from(byPhone.values()).slice(0, maxRecipients);
}

/**
 * 3-Gate Eligibility Filter for Automated & Live Event Alerts (delegating to pure evaluateCeremonyGates).
 */
export function isHouseholdEligibleForCeremonyJob(params: {
  role?: string;
  household: Pick<IHousehold, 'members' | 'rsvpStatus'> & { whatsappOptOut?: boolean };
  ceremonyId: string;
  ceremonyStartTime: Date;
  ceremonyEndTime?: Date | null;
  delayMinutes?: number;
  isPrivate?: boolean;
  strictStartTime?: boolean;
  stage: MessageJobAutoStage | 'portal_access';
  memberId?: string;
  includePending?: boolean;
  gateMode?: CeremonyGateMode;
  prepReminderEnabled?: boolean;
  gate3TravelFilterEnabled?: boolean;
  transitBufferMinutes?: number;
  minAttendanceWindowMinutes?: number;
  isPhysicallyCheckedIn?: boolean;
}): { eligible: boolean; reason?: string; gateStage?: string } {
  return evaluateCeremonyGates({
    role: params.role,
    household: params.household,
    ceremony: {
      _id: params.ceremonyId as any,
      startTime: params.ceremonyStartTime,
      endTime: params.ceremonyEndTime ?? undefined,
      delayMinutes: params.delayMinutes,
      isPrivate: params.isPrivate,
      strictStartTime: params.strictStartTime,
    },
    stage: params.stage,
    memberId: params.memberId,
    includePending: params.includePending,
    gateMode: params.gateMode,
    prepReminderEnabled: params.prepReminderEnabled,
    gate3TravelFilterEnabled: params.gate3TravelFilterEnabled,
    transitBufferMinutes: params.transitBufferMinutes,
    minAttendanceWindowMinutes: params.minAttendanceWindowMinutes,
    isPhysicallyCheckedIn: params.isPhysicallyCheckedIn,
  });
}

/**
 * Matches dynamic smart filter criteria or static group membership cleanly.
 */
export async function resolveGroupHouseholds(params: {
  weddingId: string;
  groupId?: string;
  adHocFilter?: IGuestGroupFilterCriteria;
  householdIds?: string[];
}): Promise<IHousehold[]> {
  const Household = getHouseholdModel();

  if (params.householdIds && params.householdIds.length > 0) {
    return Household.find({
      weddingId: params.weddingId,
      _id: { $in: params.householdIds.map((id) => new Types.ObjectId(id)) },
    });
  }

  let filter: IGuestGroupFilterCriteria | undefined = params.adHocFilter;
  if (params.groupId) {
    const group = await getGuestGroupModel().findOne({
      _id: params.groupId,
      weddingId: params.weddingId,
    }).lean();
    if (!group) throw new Error('Guest group not found.');
    if (group.kind === 'static') {
      return Household.find({
        weddingId: params.weddingId,
        _id: { $in: group.householdIds || [] },
      });
    }
    filter = group.filterCriteria;
  }

  const query: any = { weddingId: params.weddingId };
  if (filter) {
    if (filter.side) query.side = filter.side;
    if (filter.rsvpStatus) query.rsvpStatus = filter.rsvpStatus;
    if (filter.ceremonyId) query['members.invitedCeremonyIds'] = new Types.ObjectId(filter.ceremonyId);
    if (filter.replyChannel) query.replyChannels = filter.replyChannel;
    if (typeof filter.hasUnreviewedReply === 'boolean') query.hasUnreviewedReply = filter.hasUnreviewedReply;
    if (Array.isArray(filter.customTags) && filter.customTags.length > 0) {
      query.customTags = { $in: filter.customTags.map((t) => String(t).trim()).filter(Boolean) };
    } else if (filter.customTag) {
      query.customTags = filter.customTag;
    }
    if (filter.within24hWindow) {
      query.lastInboundAt = { $gte: new Date(Date.now() - 24 * 60 * 60 * 1000) };
    }
    const fgId = String(filter.functionGroupId || filter.inviteTierId || '').trim();
    if (fgId === '__unassigned__') {
      query.$and = [
        ...(Array.isArray(query.$and) ? query.$and : []),
        {
          $and: [
            { $or: [{ functionGroupId: { $exists: false } }, { functionGroupId: null }, { functionGroupId: '' }] },
            { $or: [{ inviteTierId: { $exists: false } }, { inviteTierId: null }, { inviteTierId: '' }] },
          ],
        },
      ];
    } else if (fgId) {
      query.$and = [
        ...(Array.isArray(query.$and) ? query.$and : []),
        {
          $or: [
            { functionGroupId: fgId },
            { functionGroupId: { $in: [null, ''] }, inviteTierId: fgId },
            { functionGroupId: { $exists: false }, inviteTierId: fgId },
          ],
        },
      ];
    }
  }

  return Household.find(query);
}

interface CustomComposeTarget {
  householdId: string;
  memberId?: string;
  recipientName: string;
  salutation: string;
  phoneE164: string;
  isWithin24hWindow: boolean;
  renderedMessage: string;
  portalLink: string;
  waMeLink: string;
  warnings: string[];
}

/**
 * Dry-run & target builder for Manual Custom Group Composer.
 * Supports 1 per Household vs 1 per Individual Member + merge fields + 24h vs Utility cost preview.
 */
export async function previewCustomGroupDispatch(input: {
  agencyId: string;
  weddingId: string;
  audienceMode: 'household' | 'individual_member';
  messageTemplate: string;
  groupId?: string;
  adHocFilter?: IGuestGroupFilterCriteria;
  householdIds?: string[];
  ceremonyId?: string;
  ceremonyGateMode?: CeremonyGateMode;
}) {
  const wedding = await getWeddingModelDef().findOne({
    _id: input.weddingId,
    agencyId: input.agencyId,
  }).lean();
  if (!wedding) throw new Error('Wedding not found.');

  const [households, ceremonies, rooms] = await Promise.all([
    resolveGroupHouseholds({
      weddingId: input.weddingId,
      groupId: input.groupId,
      adHocFilter: input.adHocFilter,
      householdIds: input.householdIds,
    }),
    getCeremonyModel().find({ weddingId: input.weddingId }).lean(),
    getRoomModel().find({ weddingId: input.weddingId, assignedHouseholdId: { $ne: null } }).lean(),
  ]);

  const effectiveRsvp = resolveEffectiveRsvpConfigForWedding(wedding);
  const ceremonyFilter = input.ceremonyId
    ? ceremonies.find((c) => String(c._id) === String(input.ceremonyId))
    : undefined;
  if (input.ceremonyId && !ceremonyFilter) {
    throw new Error('Selected ceremony not found for this wedding.');
  }
  const gateMode: CeremonyGateMode = input.ceremonyGateMode || 'full_3_gate';

  const ceremonyNameById = new Map(ceremonies.map((c) => [String(c._id), c.title]));
  const publishedRoomByHh = new Map<string, string>();
  const checkedInHouseholdSet = new Set<string>();
  for (const r of rooms) {
    if (r.visibility === 'published' || r.visibility === 'checked_in') {
      publishedRoomByHh.set(String(r.assignedHouseholdId), `${r.hotelName} #${r.roomNumber}`);
    }
    if (r.visibility === 'checked_in' && r.assignedHouseholdId) {
      checkedInHouseholdSet.add(String(r.assignedHouseholdId));
    }
  }

  const targets: CustomComposeTarget[] = [];
  const matchedHouseholdIds = new Set<string>();
  const seenPhones = new Set<string>();
  const defaultCountry = resolveCountryIso2((wedding as any).venueCountry);
  const cutoff24h = Date.now() - 24 * 60 * 60 * 1000;
  const skippedCounts = { gate0: 0, gate1: 0, gate2: 0, gate3: 0, total: 0 };
  const skippedSamples: Array<{ name: string; reason: string; gateStage: string }> = [];

  const recordSkip = (name: string, gateRes: { reason?: string; gateStage?: string }) => {
    skippedCounts.total += 1;
    if (gateRes.gateStage === 'gate0') skippedCounts.gate0 += 1;
    else if (gateRes.gateStage === 'gate1') skippedCounts.gate1 += 1;
    else if (gateRes.gateStage === 'gate2') skippedCounts.gate2 += 1;
    else if (gateRes.gateStage === 'gate3') skippedCounts.gate3 += 1;
    if (skippedSamples.length < 10) {
      skippedSamples.push({
        name,
        reason: gateRes.reason || 'FILTERED',
        gateStage: gateRes.gateStage || 'gate1',
      });
    }
  };

  for (const hh of households) {
    if (hh.whatsappOptOut) {
      recordSkip(hh.householdName, { reason: 'WHATSAPP_OPT_OUT', gateStage: 'gate0' });
      continue;
    }
    const is24h = Boolean(hh.lastInboundAt && new Date(hh.lastInboundAt).getTime() >= cutoff24h);
    const portalLink = buildGuestPortalUrl(wedding, hh.accessToken);
    const roomNumber = publishedRoomByHh.get(String(hh._id)) || '';
    const isHhCheckedIn = checkedInHouseholdSet.has(String(hh._id));
    const toneBlock = resolveWeddingToneCopy(wedding, hh.preferredLocale || wedding.defaultLocale, {
      salutation: hh.salutation,
      householdName: hh.householdName,
    });

    const firstArrival = hh.members
      .flatMap((m) => m.travelLegs || [])
      .find((l) => l.direction === 'arrival' && l.arrivalTime);
    const pickupTime = firstArrival?.arrivalTime
      ? new Date(firstArrival.arrivalTime).toLocaleString('en-IN', {
          hour: '2-digit',
          minute: '2-digit',
          hour12: true,
          timeZone: (wedding as any)?.venueTimezone || 'Asia/Kolkata',
        })
      : '';

    const invitedNames = Array.from(
      new Set(
        hh.members.flatMap((m) => (m.invitedCeremonyIds || []).map((id) => ceremonyNameById.get(String(id)) || ''))
      )
    )
      .filter(Boolean)
      .join(', ');

    if (input.audienceMode === 'individual_member') {
      for (const m of hh.members) {
        if (!m.phoneE164) continue;
        const normalizedMemberPhone =
          normalizeToE164(m.phoneE164, defaultCountry) || String(m.phoneE164).trim();
        if (!normalizedMemberPhone || seenPhones.has(normalizedMemberPhone)) continue;
        if (ceremonyFilter) {
          const gate = evaluateCeremonyGates({
            household: hh,
            ceremony: ceremonyFilter,
            stage: 'custom_group',
            memberId: String(m._id),
            gateMode,
            gate3TravelFilterEnabled: effectiveRsvp.gate3TravelFilterEnabled,
            transitBufferMinutes: effectiveRsvp.transitBufferMinutes,
            minAttendanceWindowMinutes: effectiveRsvp.minAttendanceWindowMinutes,
            isPhysicallyCheckedIn: isHhCheckedIn,
          });
          if (!gate.eligible) {
            recordSkip(`${m.fullName} (${hh.householdName})`, gate);
            continue;
          }
        }
        seenPhones.add(normalizedMemberPhone);
        const memberPortalLink = buildGuestPortalUrl(wedding, hh.accessToken, String(m._id));
        const vars = {
          salutation: m.salutation || hh.salutation,
          member_name: m.fullName,
          household_name: hh.householdName,
          room_number: roomNumber,
          pickup_time: pickupTime,
          invited_ceremonies: invitedNames,
          portal_link: memberPortalLink,
          greeting: toneBlock.greeting,
        };
        const rendered = renderTonePhrase(
          input.messageTemplate.replace(/\{\{(\w+)\}\}/g, '{$1}'),
          vars
        );
        const warnings: string[] = [];
        if (input.messageTemplate.includes('{{room_number}}') && !roomNumber) {
          warnings.push('room_number not yet published');
        }
        targets.push({
          householdId: String(hh._id),
          memberId: String(m._id),
          recipientName: m.fullName,
          salutation: vars.salutation,
          phoneE164: normalizedMemberPhone,
          isWithin24hWindow: is24h,
          renderedMessage: rendered,
          portalLink: memberPortalLink,
          waMeLink: `https://wa.me/${normalizedMemberPhone.replace('+', '')}?text=${encodeURIComponent(rendered)}`,
          warnings,
        });
      }
    } else {
      if (ceremonyFilter) {
        const gate = evaluateCeremonyGates({
          household: hh,
          ceremony: ceremonyFilter,
          stage: 'custom_group',
          gateMode,
          gate3TravelFilterEnabled: effectiveRsvp.gate3TravelFilterEnabled,
          transitBufferMinutes: effectiveRsvp.transitBufferMinutes,
          minAttendanceWindowMinutes: effectiveRsvp.minAttendanceWindowMinutes,
          isPhysicallyCheckedIn: isHhCheckedIn,
        });
        if (!gate.eligible) {
          recordSkip(hh.householdName, gate);
          continue;
        }
      }
      const recipients = resolveHouseholdWhatsAppRecipients(hh, { defaultCountry });
      for (const rec of recipients) {
        if (seenPhones.has(rec.phoneE164)) continue;
        seenPhones.add(rec.phoneE164);
        const recPortalLink =
          recipients.length > 1 || (!rec.isPrimary && rec.memberId)
            ? buildGuestPortalUrl(wedding, hh.accessToken, rec.memberId)
            : portalLink;
        const vars = {
          salutation: rec.salutation || hh.salutation,
          member_name: rec.isPrimary ? (hh.members[0]?.fullName || hh.householdName) : rec.recipientName,
          household_name: hh.householdName,
          room_number: roomNumber,
          pickup_time: pickupTime,
          invited_ceremonies: invitedNames,
          portal_link: recPortalLink,
          greeting: toneBlock.greeting,
        };
        const rendered = renderTonePhrase(
          input.messageTemplate.replace(/\{\{(\w+)\}\}/g, '{$1}'),
          vars
        );
        const warnings: string[] = [];
        if (input.messageTemplate.includes('{{room_number}}') && !roomNumber) {
          warnings.push('room_number not yet published');
        }
        matchedHouseholdIds.add(String(hh._id));
        targets.push({
          householdId: String(hh._id),
          ...(rec.memberId && !rec.isPrimary ? { memberId: rec.memberId } : {}),
          recipientName: rec.isPrimary ? hh.householdName : `${rec.recipientName} (${hh.householdName})`,
          salutation: vars.salutation,
          phoneE164: rec.phoneE164,
          isWithin24hWindow: is24h,
          renderedMessage: rendered,
          portalLink: recPortalLink,
          waMeLink: `https://wa.me/${rec.phoneE164.replace('+', '')}?text=${encodeURIComponent(rendered)}`,
          warnings,
        });
      }
    }
  }

  for (const t of targets) {
    matchedHouseholdIds.add(String(t.householdId));
  }

  const free24hCount = targets.filter((t) => t.isWithin24hWindow).length;
  const utilityTemplateCount = targets.length - free24hCount;

  return {
    totalRecipients: targets.length,
    billablePhoneCount: targets.length,
    householdCount: matchedHouseholdIds.size,
    free24hCount,
    utilityTemplateCount,
    warningCount: targets.filter((t) => t.warnings.length > 0).length,
    skippedCounts,
    skippedSamples,
    samplePreviews: targets.slice(0, 3),
    targets,
  };
}

/**
 * Enqueues a custom group campaign cleanly into `MessageJob` with unique `idempotencyKey`.
 */
export async function queueCustomGroupDispatch(input: {
  agencyId: string;
  weddingId: string;
  campaignId: string;
  campaignTitle?: string;
  pricingCategory?: 'UTILITY' | 'MARKETING' | 'SERVICE';
  audienceMode: 'household' | 'individual_member';
  messageTemplate: string;
  groupId?: string;
  adHocFilter?: IGuestGroupFilterCriteria;
  householdIds?: string[];
  ceremonyId?: string;
  ceremonyGateMode?: CeremonyGateMode;
  scheduledFor?: Date;
  autoStage?: MessageJobAutoStage;
}) {
  const wedding = await getWeddingModelDef().findOne({
    _id: input.weddingId,
    agencyId: input.agencyId,
  }).lean();
  if (!wedding) throw new Error('Wedding not found.');

  const preview = await previewCustomGroupDispatch(input);
  const MessageJob = getMessageJobModel();

  let queuedCount = 0;
  let dedupedCount = 0;
  const scheduledFor = input.scheduledFor || new Date();
  const cleanTitle = input.campaignTitle ? String(input.campaignTitle).trim().slice(0, 120) : undefined;
  const validPricing =
    input.pricingCategory === 'MARKETING' ||
    input.pricingCategory === 'SERVICE' ||
    input.pricingCategory === 'UTILITY'
      ? input.pricingCategory
      : undefined;

  if (preview.targets.length > 0) {
    const docsToInsert = preview.targets.map((t) => ({
      agencyId: input.agencyId,
      weddingId: input.weddingId,
      campaignId: input.campaignId,
      ...(cleanTitle ? { campaignTitle: cleanTitle } : {}),
      ...(validPricing ? { pricingCategory: validPricing } : {}),
      householdId: t.householdId,
      memberId: t.memberId,
      ceremonyId: input.ceremonyId ? new Types.ObjectId(input.ceremonyId) : undefined,
      recipientPhoneE164: t.phoneE164,
      recipientName: t.recipientName,
      idempotencyKey: `${input.weddingId}:${t.householdId}:${t.memberId || t.phoneE164}:${input.campaignId}`,
      triggerType: 'manual_custom',
      autoStage: input.autoStage || 'custom_group',
      templateCategory: t.isWithin24hWindow ? 'service_24h' : 'utility_template',
      templateName: t.isWithin24hWindow ? undefined : 'tharo_wedding_custom_utility_v1',
      resolvedBody: t.renderedMessage,
      templateVariables: [wedding.title, t.renderedMessage, t.portalLink],
      portalLink: t.portalLink,
      scheduledFor,
      priority: 3,
      status: 'queued',
      isDemoSimulated: wedding.isDemo,
    }));

    try {
      const inserted = await MessageJob.insertMany(docsToInsert, { ordered: false });
      queuedCount = inserted.length;
    } catch (err: any) {
      if (err?.code === 11000 || Array.isArray(err?.writeErrors)) {
        const writeErrors = Array.isArray(err?.writeErrors) ? err.writeErrors : [];
        const nonDup = writeErrors.find((we: any) => (we?.code ?? we?.err?.code) !== 11000);
        if (nonDup) throw err;
        dedupedCount = writeErrors.length;
        queuedCount = Number(
          err?.result?.insertedCount ?? Math.max(0, docsToInsert.length - writeErrors.length)
        );
      } else {
        throw err;
      }
    }
  }

  return {
    queuedCount,
    dedupedCount,
    free24hCount: preview.free24hCount,
    utilityTemplateCount: preview.utilityTemplateCount,
    skippedCounts: preview.skippedCounts,
  };
}

/**
 * Enqueues Automated Wedding Invites + Day-5 RSVP Nudge (auto-cancelled if guest confirms).
 */
export async function queueWeddingInviteCampaign(input: {
  agencyId: string;
  weddingId: string;
  householdIds?: string[];
}) {
  const wedding = await getWeddingModelDef().findOne({
    _id: input.weddingId,
    agencyId: input.agencyId,
  }).lean();
  if (!wedding) throw new Error('Wedding not found.');

  const Household = getHouseholdModel();
  const households = await Household.find({
    weddingId: input.weddingId,
    whatsappOptOut: { $ne: true },
    ...(input.householdIds && input.householdIds.length > 0
      ? { _id: { $in: input.householdIds.map((id) => new Types.ObjectId(id)) } }
      : {}),
  });

  const MessageJob = getMessageJobModel();
  let invitesQueued = 0;
  let nudgesQueued = 0;
  const now = new Date();
  const fiveDaysLater = new Date(now.getTime() + 5 * 24 * 60 * 60 * 1000);

  const defaultCountry = resolveCountryIso2((wedding as any).venueCountry);
  for (const hh of households) {
    const portalLink = buildGuestPortalUrl(wedding, hh.accessToken);
    const tone = resolveWeddingToneCopy(wedding, hh.preferredLocale || wedding.defaultLocale, {
      salutation: hh.salutation,
      householdName: hh.householdName,
    });
    const recipients = resolveHouseholdWhatsAppRecipients(hh, { defaultCountry });
    let sentInviteForHh = false;

    for (const rec of recipients) {
      const recPortalLink =
        recipients.length > 1 || (!rec.isPrimary && rec.memberId)
          ? buildGuestPortalUrl(wedding, hh.accessToken, rec.memberId)
          : portalLink;
      const idempKey = rec.isPrimary
        ? `${input.weddingId}:${String(hh._id)}:invite_v1`
        : `${input.weddingId}:${String(hh._id)}:invite_v1:${rec.phoneE164}`;
      try {
        await MessageJob.create({
          agencyId: input.agencyId,
          weddingId: input.weddingId,
          householdId: hh._id,
          ...(rec.memberId && !rec.isPrimary ? { memberId: rec.memberId } : {}),
          recipientPhoneE164: rec.phoneE164,
          recipientName: rec.isPrimary ? hh.householdName : `${rec.recipientName} (${hh.householdName})`,
          idempotencyKey: idempKey,
          triggerType: 'auto',
          autoStage: 'invite',
          templateCategory: 'utility_template',
          templateName: 'tharo_wedding_invite_v1',
          resolvedBody: `${tone.greeting} ${tone.welcomeLine} ${recPortalLink}`,
          templateVariables: [tone.greeting, tone.welcomeLine, recPortalLink],
          portalLink: recPortalLink,
          scheduledFor: now,
          priority: 2,
          status: 'queued',
          isDemoSimulated: wedding.isDemo,
        });
        invitesQueued += 1;
        sentInviteForHh = true;
      } catch (err: any) {
        if (err?.code !== 11000) throw err;
      }
    }

    if (sentInviteForHh) {
      hh.inviteStatus = 'sent';
      hh.inviteSentAt = now;
      await hh.save();
    }

    if (hh.rsvpStatus === 'pending') {
      for (const rec of recipients) {
        const recPortalLink =
          recipients.length > 1 || (!rec.isPrimary && rec.memberId)
            ? buildGuestPortalUrl(wedding, hh.accessToken, rec.memberId)
            : portalLink;
        const nudgeKey = rec.isPrimary
          ? `${input.weddingId}:${String(hh._id)}:rsvp_nudge_d5`
          : `${input.weddingId}:${String(hh._id)}:rsvp_nudge_d5:${rec.phoneE164}`;
        try {
          await MessageJob.create({
            agencyId: input.agencyId,
            weddingId: input.weddingId,
            householdId: hh._id,
            ...(rec.memberId && !rec.isPrimary ? { memberId: rec.memberId } : {}),
            recipientPhoneE164: rec.phoneE164,
            recipientName: rec.isPrimary ? hh.householdName : `${rec.recipientName} (${hh.householdName})`,
            idempotencyKey: nudgeKey,
            triggerType: 'auto',
            autoStage: 'rsvp_nudge',
            templateCategory: 'utility_template',
            templateName: 'tharo_wedding_rsvp_nudge_v1',
            resolvedBody: `${tone.greeting} Reminder: ${tone.rsvpPrompt} ${recPortalLink}`,
            templateVariables: [tone.greeting, tone.rsvpPrompt, recPortalLink],
            portalLink: recPortalLink,
            scheduledFor: fiveDaysLater,
            priority: 4,
            status: 'queued',
            isDemoSimulated: wedding.isDemo,
          });
          nudgesQueued += 1;
        } catch (err: any) {
          if (err?.code !== 11000) throw err;
        }
      }
    }
  }

  return { invitesQueued, nudgesQueued };
}

export async function acquireWeddingMetaPace(
  phoneNumberId: string,
  maxInlineSleepMs = 5000,
  opts?: { isCoex?: boolean }
): Promise<{ delayMs: number; deferred: boolean; rateCapMps: number }> {
  const rateCapMps = opts?.isCoex ? 15 : 68;
  const pace = await redisLeakyBucketAcquire(`wed:${phoneNumberId}`, rateCapMps, rateCapMps).catch(
    () => null
  );
  const delayMs = Number(pace?.delayMs || 0);
  if (delayMs <= 0) return { delayMs: 0, deferred: false, rateCapMps };
  if (delayMs <= maxInlineSleepMs) {
    await new Promise((resolve) => setTimeout(resolve, delayMs));
    return { delayMs, deferred: false, rateCapMps };
  }
  return { delayMs, deferred: true, rateCapMps };
}

/**
 * Atomic ticker processor for due Wedding `MessageJob`s.
 * Respects `isDemo: true` -> `MockMessagingAdapter` (zero external charges) and Redis leaky bucket pacing.
 */
export async function dispatchDueWeddingMessageJobs(limit = 50, scopedWeddingId?: string) {
  const MessageJob = getMessageJobModel();
  const Wedding = getWeddingModelDef();
  const Agency = getWeddingAgencyModel();
  const Household = getHouseholdModel();
  const Ceremony = getCeremonyModel();

  const weddingScopeFilter =
    scopedWeddingId && Types.ObjectId.isValid(scopedWeddingId)
      ? { weddingId: new Types.ObjectId(scopedWeddingId) }
      : {};

  const now = new Date();
  const staleCutoff = new Date(now.getTime() - 5 * 60 * 1000);
  await MessageJob.updateMany(
    { ...weddingScopeFilter, status: 'processing', lockedAt: { $lt: staleCutoff } },
    { $set: { status: 'queued' }, $unset: { lockedAt: 1 } }
  );

  let sentCount = 0;
  let simulatedCount = 0;
  let cancelledCount = 0;
  let failedCount = 0;

  // Claim each due job atomically (status: 'queued' -> 'processing') so overlapping Render cron hits
  // never double-claim or double-send the same WhatsApp message.
  for (let claimed = 0; claimed < limit; claimed++) {
    const locked = await MessageJob.findOneAndUpdate(
      { ...weddingScopeFilter, status: 'queued', scheduledFor: { $lte: now } },
      { $set: { status: 'processing', lockedAt: new Date() } },
      { sort: { priority: 1, scheduledFor: 1 }, new: true }
    );
    if (!locked) break;

    try {
      const [wedding, agency] = await Promise.all([
        Wedding.findOne({ _id: locked.weddingId, agencyId: locked.agencyId }).lean(),
        Agency.findById(locked.agencyId).lean(),
      ]);
      if (!wedding || !agency) {
        locked.status = 'cancelled';
        locked.lastError = 'Missing wedding or agency';
        await locked.save();
        cancelledCount += 1;
        continue;
      }

      // Re-validate Gate-0 WhatsApp Opt-Out & RSVP nudge eligibility right before dispatch
      if (locked.householdId && !locked.ceremonyId) {
        const hh = await Household.findOne({
          _id: locked.householdId,
          agencyId: locked.agencyId,
          weddingId: locked.weddingId,
        })
          .select('rsvpStatus whatsappOptOut')
          .lean();
        if (hh?.whatsappOptOut) {
          locked.status = 'cancelled';
          locked.lastError = 'WHATSAPP_OPT_OUT';
          await locked.save();
          cancelledCount += 1;
          continue;
        }
        if (locked.autoStage === 'rsvp_nudge' && hh && hh.rsvpStatus !== 'pending') {
          locked.status = 'cancelled';
          locked.lastError = 'ALREADY_RSVPED';
          await locked.save();
          cancelledCount += 1;
          continue;
        }
      }

      // Re-validate 3-Gate eligibility right before dispatch if tied to ceremony
      if (locked.householdId && locked.ceremonyId) {
        const Room = getRoomModel();
        const [hh, ceremony, checkedInRoom] = await Promise.all([
          Household.findOne({
            _id: locked.householdId,
            agencyId: locked.agencyId,
            weddingId: locked.weddingId,
          }).lean(),
          Ceremony.findOne({
            _id: locked.ceremonyId,
            agencyId: locked.agencyId,
            weddingId: locked.weddingId,
          }).lean(),
          Room.exists({
            agencyId: locked.agencyId,
            weddingId: wedding._id,
            assignedHouseholdId: locked.householdId,
            visibility: 'checked_in',
          }),
        ]);
        if (hh && ceremony) {
          const effectiveRsvp = resolveEffectiveRsvpConfigForWedding(wedding);
          const gate = isHouseholdEligibleForCeremonyJob({
            household: hh,
            ceremonyId: String(ceremony._id),
            ceremonyStartTime: ceremony.startTime,
            ceremonyEndTime: ceremony.endTime,
            delayMinutes: ceremony.delayMinutes,
            isPrivate: ceremony.isPrivate,
            strictStartTime: ceremony.strictStartTime,
            stage: locked.autoStage,
            memberId: locked.memberId ? String(locked.memberId) : undefined,
            ...(locked.autoStage === 'live_chained_update'
              ? { gateMode: 'gate1_invited' as const, includePending: true }
              : {}),
            prepReminderEnabled: effectiveRsvp.prepReminderEnabled,
            gate3TravelFilterEnabled: effectiveRsvp.gate3TravelFilterEnabled,
            transitBufferMinutes: effectiveRsvp.transitBufferMinutes,
            minAttendanceWindowMinutes: effectiveRsvp.minAttendanceWindowMinutes,
            isPhysicallyCheckedIn: Boolean(checkedInRoom),
          });
          if (!gate.eligible) {
            locked.status = 'cancelled';
            locked.lastError = gate.reason;
            await locked.save();
            cancelledCount += 1;
            continue;
          }
        }
      }

      // Pacing check via shared Redis leaky bucket (CoEx <= 15 mps ceiling vs Cloud API 68 mps)
      const effectiveWaba = resolveEffectiveWabaForWedding(agency, wedding);
      if (effectiveWaba.connectionStatus === 'offboarded_reconnecting') {
        locked.status = 'paused_sender_offboarded';
        locked.pausedReason = 'ACCOUNT_OFFBOARDED';
        locked.pausedAt = new Date();
        locked.lockedAt = undefined;
        await locked.save();
        continue;
      }

      const isCoexSender =
        effectiveWaba.senderMode === 'host_coex' ||
        (effectiveWaba.senderMode !== 'dedicated_cloud_api' &&
          effectiveWaba.mode === 'wedding_override' &&
          effectiveWaba.coExEnabled);
      const phoneNumberId = effectiveWaba.phoneNumberId;
      const pace = await acquireWeddingMetaPace(phoneNumberId, 5000, { isCoex: isCoexSender });
      if (pace.deferred) {
        locked.status = 'queued';
        locked.scheduledFor = new Date(Date.now() + pace.delayMs);
        locked.lockedAt = undefined;
        await locked.save();
        continue;
      }

      const accessToken = effectiveWaba.accessToken;
      const adapter = resolveMessagingAdapter(Boolean(wedding.isDemo), Boolean(accessToken));

      const sendResult =
        locked.templateCategory === 'service_24h'
          ? await adapter.sendFreeForm({
              phoneNumberId,
              accessToken,
              toPhoneE164: locked.recipientPhoneE164,
              text: locked.resolvedBody,
            })
          : await adapter.sendTemplate({
              phoneNumberId,
              accessToken,
              toPhoneE164: locked.recipientPhoneE164,
              templateName: locked.templateName || 'tharo_wedding_utility_v1',
              languageCode: (locked as any).templateLanguage || 'en',
              bodyParams: locked.templateVariables,
            });

      if (sendResult.success) {
        locked.wamid = sendResult.wamid;
        locked.isDemoSimulated = sendResult.simulated;
        locked.status = sendResult.simulated ? 'simulated' : 'sent';
        locked.deliveryStatus = sendResult.simulated ? 'simulated' : 'sent';
        locked.sentAt = new Date();
        await locked.save();
        if (sendResult.simulated) {
          simulatedCount += 1;
        } else {
          sentCount += 1;
          if (locked.templateCategory === 'service_24h') {
            await incrementWeddingMonthlyServiceReplyCount({
              agencyId: String(locked.agencyId),
              weddingId: String(locked.weddingId),
              phoneNumberId,
            }).catch(() => null);
          }
        }
        await emitWeddingDomainEvent({
          agencyId: String(locked.agencyId),
          weddingId: String(locked.weddingId),
          eventName: 'chat.message_updated',
          audience: 'planner',
          data: {
            jobId: String(locked._id),
            wamid: locked.wamid,
            status: locked.status,
            deliveryStatus: locked.deliveryStatus,
            resolvedBody: locked.resolvedBody,
            householdId: locked.householdId ? String(locked.householdId) : null,
            autoStage: locked.autoStage,
          },
        }).catch(() => null);
      } else if (sendResult.retryable === false) {
        // Permanent Meta error (e.g. 131042 billing/eligibility, 131026 undeliverable, 132000 template mismatch) -> dead-letter immediately
        locked.attempts += 1;
        locked.status = 'failed';
        locked.deliveryStatus = 'failed';
        locked.lastError = sendResult.error || 'Permanent Meta dispatch failure';
        locked.lockedAt = undefined;
        await locked.save();
        failedCount += 1;
      } else {
        const err: any = new Error(sendResult.error || 'Dispatch error');
        err.retryAfterMs = sendResult.retryAfterMs;
        throw err;
      }
    } catch (err: any) {
      locked.attempts += 1;
      locked.lastError = err.message;
      if (locked.attempts >= 3) {
        locked.status = 'failed';
        locked.deliveryStatus = 'failed';
        locked.lockedAt = undefined;
        failedCount += 1;
      } else {
        // Honor Meta Retry-After or jittered exponential backoff (60s, 120s)
        const backoffMs =
          typeof err?.retryAfterMs === 'number' && err.retryAfterMs > 0
            ? err.retryAfterMs
            : locked.attempts * 60 * 1000 + Math.floor(Math.random() * 5000);
        locked.status = 'queued';
        locked.scheduledFor = new Date(Date.now() + backoffMs);
        locked.lockedAt = undefined;
      }
      await locked.save();
    }
  }

  return { sentCount, simulatedCount, cancelledCount, failedCount };
}

/**
 * Keeps automated `T-2h` ceremony prep reminders in sync for one household:
 * - Creates queued `prep_t2h` jobs for future ceremonies where household passes Gate 1 + 2 + 3.
 * - Cancels queued `prep_t2h` jobs for any ceremony no longer marked `attending`.
 */
export async function syncHouseholdPrepReminders(input: {
  wedding: Pick<
    IWedding,
    '_id' | 'agencyId' | 'subdomainSlug' | 'customDomain' | 'isDemo' | 'toneCopy' | 'defaultLocale' | 'enabledLocales'
  > & Partial<Pick<IWedding, 'rsvpConfig' | 'tonePackKey' | 'venueCountry'>>;
  ceremonies: Array<any>;
  household: IHousehold;
  isPhysicallyCheckedIn?: boolean;
}) {
  const MessageJob = getMessageJobModel();
  const effectiveRsvp = resolveEffectiveRsvpConfigForWedding(input.wedding);
  const hhCheckedIn =
    input.isPhysicallyCheckedIn !== undefined
      ? input.isPhysicallyCheckedIn
      : Boolean(
          await getRoomModel().exists({
            weddingId: input.wedding._id,
            assignedHouseholdId: input.household._id,
            visibility: 'checked_in',
          })
        );
  const defaultCountry = resolveCountryIso2(input.wedding.venueCountry);
  const recipients = resolveHouseholdWhatsAppRecipients(input.household, { defaultCountry });
  const now = new Date();
  let scheduled = 0;
  let cancelled = 0;
  let reactivated = 0;

  const cancelOps: Array<{
    updateMany: {
      filter: Record<string, any>;
      update: Record<string, any>;
    };
  }> = [];
  const candidateJobs: Array<{
    idempotencyKey: string;
    rec: ResolvedHouseholdWhatsAppRecipient;
    ceremony: any;
    body: string;
    startLabel: string;
    effectiveVenue: string;
    portalLink: string;
    targetScheduledFor: Date;
  }> = [];

  for (const ceremony of input.ceremonies || []) {
    const ceremonyId = String(ceremony._id);
    const gate = isHouseholdEligibleForCeremonyJob({
      household: input.household,
      ceremonyId,
      ceremonyStartTime: ceremony.startTime,
      ceremonyEndTime: ceremony.endTime,
      delayMinutes: ceremony.delayMinutes,
      isPrivate: ceremony.isPrivate,
      strictStartTime: ceremony.strictStartTime,
      stage: 'prep_t2h',
      prepReminderEnabled: effectiveRsvp.prepReminderEnabled,
      gate3TravelFilterEnabled: effectiveRsvp.gate3TravelFilterEnabled,
      transitBufferMinutes: effectiveRsvp.transitBufferMinutes,
      minAttendanceWindowMinutes: effectiveRsvp.minAttendanceWindowMinutes,
      isPhysicallyCheckedIn: hhCheckedIn,
    });

    if (!gate.eligible) {
      cancelOps.push({
        updateMany: {
          filter: {
            weddingId: input.wedding._id,
            householdId: input.household._id,
            ceremonyId: ceremony._id,
            autoStage: 'prep_t2h',
            status: 'queued',
          },
          update: { $set: { status: 'cancelled', lastError: gate.reason || 'NOT_ATTENDING' } },
        },
      });
      continue;
    }

    const delayMs = (ceremony.delayMinutes || 0) * 60 * 1000;
    const leadMinutes =
      ceremony.customPrepLeadMinutes ?? effectiveRsvp.prepReminderLeadMinutes ?? 120;
    const leadMs = Math.max(15, Math.min(360, Number(leadMinutes))) * 60 * 1000;
    const effectiveStart = new Date(new Date(ceremony.startTime).getTime() + delayMs);
    const scheduledFor = new Date(effectiveStart.getTime() - leadMs);
    // Skip ceremonies that have already started (or start in < 5 mins so late RSVPs don't fire stale prep blasts)
    if (effectiveStart.getTime() <= now.getTime() + 5 * 60 * 1000) {
      continue;
    }
    // Rolling 7-day lookahead for prep_t2h so distant ceremonies don't pile up stale queued jobs weeks early
    const sevenDaysAheadMs = now.getTime() + 7 * 24 * 60 * 60 * 1000;
    if (scheduledFor.getTime() > sevenDaysAheadMs) {
      continue;
    }

    const effectiveVenue =
      ceremony.usingBackupVenue && ceremony.backupVenueName
        ? ceremony.backupVenueName
        : ceremony.venueName;
    const startLabel = effectiveStart.toLocaleTimeString('en-IN', {
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
      timeZone: (input.wedding as any)?.venueTimezone || 'Asia/Kolkata',
    });
    const basePortalLink = buildGuestPortalUrl(input.wedding as any, input.household.accessToken);

    const targetScheduledFor = scheduledFor.getTime() < now.getTime() ? now : scheduledFor;
    for (const rec of recipients) {
      const portalLink =
        recipients.length > 1 || (!rec.isPrimary && rec.memberId)
          ? buildGuestPortalUrl(input.wedding as any, input.household.accessToken, rec.memberId)
          : basePortalLink;
      const body = `Reminder: ${ceremony.title} starts at ${startLabel} · Venue: ${effectiveVenue} · Dress: ${
        ceremony.dressCode || 'Festive Traditional'
      }. View map & schedule: ${portalLink}`;
      const idempotencyKey = rec.isPrimary
        ? `${String(input.wedding._id)}:${String(input.household._id)}:prep:${ceremonyId}`
        : `${String(input.wedding._id)}:${String(input.household._id)}:prep:${ceremonyId}:${rec.phoneE164}`;
      candidateJobs.push({
        idempotencyKey,
        rec,
        ceremony,
        body,
        startLabel,
        effectiveVenue,
        portalLink,
        targetScheduledFor,
      });
    }
  }

  if (cancelOps.length > 0) {
    const cancelRes = await MessageJob.bulkWrite(cancelOps, { ordered: false });
    cancelled += cancelRes.modifiedCount || 0;
  }

  if (candidateJobs.length > 0) {
    const existingJobs = await MessageJob.find({
      weddingId: input.wedding._id,
      householdId: input.household._id,
      autoStage: 'prep_t2h',
      idempotencyKey: { $in: candidateJobs.map((c) => c.idempotencyKey) },
    })
      .select('idempotencyKey status')
      .lean();
    const existingByKey = new Map(existingJobs.map((j: any) => [j.idempotencyKey, j.status]));

    const toInsert: any[] = [];
    const reactivateOps: any[] = [];
    const refreshOps: any[] = [];

    for (const item of candidateJobs) {
      const existingStatus = existingByKey.get(item.idempotencyKey);
      if (!existingStatus) {
        toInsert.push({
          agencyId: input.wedding.agencyId,
          weddingId: input.wedding._id,
          householdId: input.household._id,
          ...(item.rec.memberId && !item.rec.isPrimary ? { memberId: item.rec.memberId } : {}),
          recipientPhoneE164: item.rec.phoneE164,
          recipientName: item.rec.isPrimary
            ? input.household.householdName
            : `${item.rec.recipientName} (${input.household.householdName})`,
          idempotencyKey: item.idempotencyKey,
          triggerType: 'auto',
          autoStage: 'prep_t2h',
          ceremonyId: item.ceremony._id,
          templateCategory: 'utility_template',
          templateName: 'tharo_wedding_prep_t2h_v1',
          resolvedBody: item.body,
          templateVariables: [item.ceremony.title, item.startLabel, item.effectiveVenue, item.portalLink],
          portalLink: item.portalLink,
          scheduledFor: item.targetScheduledFor,
          priority: 2,
          status: 'queued',
          isDemoSimulated: Boolean(input.wedding.isDemo),
        });
      } else if (existingStatus === 'cancelled') {
        reactivateOps.push({
          updateOne: {
            filter: { idempotencyKey: item.idempotencyKey, status: 'cancelled' },
            update: {
              $set: {
                status: 'queued',
                resolvedBody: item.body,
                templateVariables: [item.ceremony.title, item.startLabel, item.effectiveVenue, item.portalLink],
                scheduledFor: item.targetScheduledFor,
              },
              $unset: { lastError: 1 },
            },
          },
        });
      } else if (existingStatus === 'queued') {
        refreshOps.push({
          updateOne: {
            filter: { idempotencyKey: item.idempotencyKey, status: 'queued' },
            update: {
              $set: {
                resolvedBody: item.body,
                templateVariables: [item.ceremony.title, item.startLabel, item.effectiveVenue, item.portalLink],
                scheduledFor: item.targetScheduledFor,
              },
            },
          },
        });
      }
    }

    if (toInsert.length > 0) {
      try {
        const inserted = await MessageJob.insertMany(toInsert, { ordered: false });
        scheduled += inserted.length;
      } catch (err: any) {
        if (err?.code === 11000 || Array.isArray(err?.writeErrors)) {
          const writeErrors = Array.isArray(err?.writeErrors) ? err.writeErrors : [];
          const nonDup = writeErrors.find((we: any) => (we?.code ?? we?.err?.code) !== 11000);
          if (nonDup) throw err;
          scheduled += Number(
            err?.result?.insertedCount ?? Math.max(0, toInsert.length - writeErrors.length)
          );
        } else {
          throw err;
        }
      }
    }
    if (reactivateOps.length > 0) {
      const reactRes = await MessageJob.bulkWrite(reactivateOps, { ordered: false });
      reactivated += reactRes.modifiedCount || 0;
    }
    if (refreshOps.length > 0) {
      await MessageJob.bulkWrite(refreshOps, { ordered: false });
    }
  }

  return { scheduled, cancelled, reactivated };
}

/**
 * Syncs BOTH confirmed upcoming ceremony reminders (`prep_t2h`) AND pending guest RSVP nudges (`rsvp_nudge`)
 * cleanly for a wedding without cross-mixing Demo & Real weddings.
 */
export async function syncWeddingAutomatedReminders(input: {
  agencyId: string;
  weddingId: string;
}) {
  const Wedding = getWeddingModelDef();
  const Ceremony = getCeremonyModel();
  const Household = getHouseholdModel();
  const MessageJob = getMessageJobModel();

  const wedding = await Wedding.findOne({ _id: input.weddingId, agencyId: input.agencyId });
  if (!wedding) throw new Error('Wedding not found.');

  const [ceremonies, households, checkedInRooms] = await Promise.all([
    Ceremony.find({ weddingId: wedding._id }).sort({ sortOrder: 1 }).lean(),
    Household.find({ weddingId: wedding._id }),
    getRoomModel()
      .find({ weddingId: wedding._id, visibility: 'checked_in', assignedHouseholdId: { $ne: null } })
      .select('assignedHouseholdId')
      .lean(),
  ]);
  const checkedInSet = new Set(checkedInRooms.map((r) => String(r.assignedHouseholdId)));
  const defaultCountry = resolveCountryIso2((wedding as any).venueCountry);

  let prepScheduled = 0;
  let prepCancelled = 0;
  let prepReactivated = 0;
  let nudgesScheduled = 0;
  const now = new Date();
  const startMs = new Date(wedding.startDate).getTime();
  const nudgeDocs: any[] = [];

  const effectiveRsvp = resolveEffectiveRsvpConfigForWedding(wedding);
  const nudgeEnabled = effectiveRsvp.autoRsvpNudgeEnabled !== false;
  if (!nudgeEnabled) {
    await MessageJob.updateMany(
      { weddingId: wedding._id, triggerType: 'auto', autoStage: 'rsvp_nudge', status: 'queued' },
      { $set: { status: 'cancelled', lastError: 'AUTO_RSVP_PAUSED' } }
    );
  }

  for (const hh of households) {
    const prepOut = await syncHouseholdPrepReminders({
      wedding,
      ceremonies,
      household: hh,
      isPhysicallyCheckedIn: checkedInSet.has(String(hh._id)),
    });
    prepScheduled += prepOut.scheduled;
    prepCancelled += prepOut.cancelled;
    prepReactivated += prepOut.reactivated || 0;

    if (nudgeEnabled && hh.rsvpStatus === 'pending' && !hh.whatsappOptOut) {
      const tone = resolveWeddingToneCopy(wedding, hh.preferredLocale || wedding.defaultLocale, {
        salutation: hh.salutation,
        householdName: hh.householdName,
      });
      const portalLink = buildGuestPortalUrl(wedding, hh.accessToken);
      const nudgeCandidates = [
        {
          suffix: 'rsvp_nudge_d7',
          at: new Date(Math.max(now.getTime() + 60 * 60 * 1000, startMs - 7 * 24 * 3600 * 1000)),
          label: '7-day',
        },
        {
          suffix: 'rsvp_nudge_d2',
          at: new Date(Math.max(now.getTime() + 2 * 60 * 60 * 1000, startMs - 2 * 24 * 3600 * 1000)),
          label: '48-hour',
        },
      ];

      const recipients = resolveHouseholdWhatsAppRecipients(hh, { defaultCountry });
      for (const n of nudgeCandidates) {
        if (startMs > now.getTime() && n.at.getTime() > startMs) continue;
        for (const rec of recipients) {
          const recPortalLink =
            recipients.length > 1 || (!rec.isPrimary && rec.memberId)
              ? buildGuestPortalUrl(wedding, hh.accessToken, rec.memberId)
              : portalLink;
          const key = rec.isPrimary
            ? `${String(wedding._id)}:${String(hh._id)}:${n.suffix}`
            : `${String(wedding._id)}:${String(hh._id)}:${n.suffix}:${rec.phoneE164}`;
          nudgeDocs.push({
            agencyId: wedding.agencyId,
            weddingId: wedding._id,
            householdId: hh._id,
            ...(rec.memberId && !rec.isPrimary ? { memberId: rec.memberId } : {}),
            recipientPhoneE164: rec.phoneE164,
            recipientName: rec.isPrimary ? hh.householdName : `${rec.recipientName} (${hh.householdName})`,
            idempotencyKey: key,
            triggerType: 'auto',
            autoStage: 'rsvp_nudge',
            templateCategory: 'utility_template',
            templateName: 'tharo_wedding_rsvp_nudge_v1',
            resolvedBody: `${tone.greeting} (${n.label} reminder) ${tone.rsvpPrompt} ${recPortalLink}`,
            templateVariables: [tone.greeting, tone.rsvpPrompt, recPortalLink],
            portalLink: recPortalLink,
            scheduledFor: n.at,
            priority: 4,
            status: 'queued',
            isDemoSimulated: Boolean(wedding.isDemo),
          });
        }
      }
    }
  }

  if (nudgeDocs.length > 0) {
    try {
      const inserted = await MessageJob.insertMany(nudgeDocs, { ordered: false });
      nudgesScheduled = inserted.length;
    } catch (err: any) {
      if (err?.code === 11000 || Array.isArray(err?.writeErrors)) {
        const writeErrors = Array.isArray(err?.writeErrors) ? err.writeErrors : [];
        const nonDup = writeErrors.find((we: any) => (we?.code ?? we?.err?.code) !== 11000);
        if (nonDup) throw err;
        nudgesScheduled = Number(
          err?.result?.insertedCount ?? Math.max(0, nudgeDocs.length - writeErrors.length)
        );
      } else {
        throw err;
      }
    }
  }

  return { prepScheduled, prepCancelled, prepReactivated, nudgesScheduled };
}

/**
 * Queues immediate priority-1 WhatsApp alerts strictly to Gate 1 + Gate 2 attending households
 * when a Planner or Host changes ceremony timing, venue, or contingency live.
 */
export async function queueCeremonyLiveAlert(input: {
  agencyId: string;
  wedding: Pick<IWedding, '_id' | 'subdomainSlug' | 'customDomain' | 'isDemo'> &
    Partial<Pick<IWedding, 'rsvpConfig' | 'tonePackKey'>>;
  ceremony: any;
  autoStage: 'delay_alert' | 'venue_swap';
  includePending?: boolean;
  reasonLabel?: string;
  customWhatsappMessage?: string;
}) {
  const Household = getHouseholdModel();
  const MessageJob = getMessageJobModel();
  const Room = getRoomModel();
  const effectiveRsvp = resolveEffectiveRsvpConfigForWedding(input.wedding);
  const allowPending = Boolean(input.includePending && input.autoStage === 'venue_swap');

  const [allHouseholds, checkedInRooms] = await Promise.all([
    Household.find({ weddingId: input.wedding._id }).lean(),
    Room.find({ weddingId: input.wedding._id, visibility: 'checked_in', assignedHouseholdId: { $ne: null } })
      .select('assignedHouseholdId')
      .lean(),
  ]);
  const checkedInSet = new Set(checkedInRooms.map((r) => String(r.assignedHouseholdId)));

  const households = allHouseholds.filter(
    (hh) =>
      evaluateCeremonyGates({
        household: hh,
        ceremony: input.ceremony,
        stage: input.autoStage,
        includePending: allowPending,
        gate3TravelFilterEnabled: effectiveRsvp.gate3TravelFilterEnabled,
        transitBufferMinutes: effectiveRsvp.transitBufferMinutes,
        minAttendanceWindowMinutes: effectiveRsvp.minAttendanceWindowMinutes,
        isPhysicallyCheckedIn: checkedInSet.has(String(hh._id)),
      }).eligible
  );

  const now = new Date();
  const delayMs = (input.ceremony.delayMinutes || 0) * 60 * 1000;
  const effectiveStart = new Date(new Date(input.ceremony.startTime).getTime() + delayMs);
  const effectiveVenue =
    input.ceremony.usingBackupVenue && input.ceremony.backupVenueName
      ? input.ceremony.backupVenueName
      : input.ceremony.venueName;
  const startLabel = effectiveStart.toLocaleTimeString('en-IN', {
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
    timeZone: (input.wedding as any)?.venueTimezone || 'Asia/Kolkata',
  });

  let queuedAlerts = 0;
  const seq = Number(input.ceremony.icsSequence || 1);

  for (const hh of households) {
    const basePortalLink = buildGuestPortalUrl(input.wedding as any, hh.accessToken);

    const recipients = resolveHouseholdWhatsAppRecipients(hh, {
      defaultCountry: resolveCountryIso2((input.wedding as any).venueCountry),
    });
    for (const rec of recipients) {
      const portalLink =
        recipients.length > 1 || (!rec.isPrimary && rec.memberId)
          ? buildGuestPortalUrl(input.wedding as any, hh.accessToken, rec.memberId)
          : basePortalLink;
      const defaultMsg = input.reasonLabel
        ? `Update for ${input.ceremony.title} (${input.reasonLabel}): now at ${startLabel}, Venue: ${effectiveVenue}. Details: ${portalLink}`
        : `Schedule update for ${input.ceremony.title}: ${startLabel} at ${effectiveVenue}. Details: ${portalLink}`;

      const resolvedBody = (input.customWhatsappMessage || defaultMsg)
        .replaceAll('{{ceremony_title}}', input.ceremony.title)
        .replaceAll('{{venue}}', effectiveVenue)
        .replaceAll('{{start_time}}', startLabel)
        .replaceAll('{{portal_link}}', portalLink);

      const alertKey = rec.isPrimary
        ? `${String(input.wedding._id)}:live:${String(input.ceremony._id)}:seq${seq}:${String(hh._id)}`
        : `${String(input.wedding._id)}:live:${String(input.ceremony._id)}:seq${seq}:${String(hh._id)}:${rec.phoneE164}`;
      try {
        await MessageJob.create({
          agencyId: input.agencyId,
          weddingId: input.wedding._id,
          householdId: hh._id,
          ...(rec.memberId && !rec.isPrimary ? { memberId: rec.memberId } : {}),
          recipientPhoneE164: rec.phoneE164,
          recipientName: rec.isPrimary ? hh.householdName : `${rec.recipientName} (${hh.householdName})`,
          idempotencyKey: alertKey,
          triggerType: 'auto',
          autoStage: input.autoStage,
          ceremonyId: input.ceremony._id,
          templateCategory: 'utility_template',
          templateName: 'tharo_wedding_live_update_v1',
          resolvedBody,
          templateVariables: [input.ceremony.title, startLabel, effectiveVenue, portalLink],
          portalLink,
          scheduledFor: now,
          priority: 1,
          status: 'queued',
          isDemoSimulated: Boolean(input.wedding.isDemo),
        });
        queuedAlerts += 1;
      } catch (err: any) {
        if (err?.code !== 11000) throw err;
      }
    }
  }

  if (queuedAlerts > 0) {
    await emitWeddingDomainEvent({
      agencyId: String(input.agencyId),
      weddingId: String(input.wedding._id),
      eventName: 'chat.message_updated',
      audience: 'planner',
      data: { autoStage: input.autoStage, queuedAlerts },
    }).catch(() => null);
  }

  return { queuedAlerts, targetHouseholds: households.length };
}

/**
 * Unified cross-device WhatsApp chat history & CRM metadata for a wedding.
 * Combines all outbound MessageJobs (invites, nudges, prep reminders, live alerts, 1-to-1 replies),
 * all chronological InboundReplies (text, audio metadata, reactions), and Household internal notes/tags.
 */
export async function getWeddingChatTimeline(input: {
  agencyId: string;
  weddingId: string;
  householdId?: string;
}) {
  const MessageJob = getMessageJobModel();
  const InboundReply = getInboundReplyModel();
  const Household = getHouseholdModel();

  const scopedHouseholdId =
    input.householdId && Types.ObjectId.isValid(input.householdId)
      ? new Types.ObjectId(input.householdId)
      : null;

  const [jobs, replies, householdDocs] = await Promise.all([
    MessageJob.find({
      weddingId: input.weddingId,
      agencyId: input.agencyId,
      hiddenInCrm: { $ne: true },
      ...(scopedHouseholdId ? { householdId: scopedHouseholdId } : {}),
      $or: [
        { status: { $in: ['sent', 'simulated'] } },
        { triggerType: 'manual_custom', status: { $in: ['queued', 'failed'] } },
      ],
    })
      .sort({ createdAt: -1 })
      .limit(scopedHouseholdId ? 200 : 450)
      .select(
        '_id householdId memberId recipientPhoneE164 recipientName triggerType autoStage ceremonyId templateCategory templateName templateLanguage clientMessageId pricingCategory resolvedBody scheduledFor status deliveryStatus lastError wamid replyToWamid quotedText quotedSender plannerReaction guestReaction sentAt deliveredAt readAt isDemoSimulated createdAt'
      )
      .lean(),
    InboundReply.find({
      agencyId: input.agencyId,
      hiddenInCrm: { $ne: true },
      replyType: { $ne: 'reaction' },
      ...(scopedHouseholdId
        ? { weddingId: input.weddingId, householdId: scopedHouseholdId }
        : { $or: [{ weddingId: input.weddingId }, { householdId: null, weddingId: null }] }),
    })
      .sort({ receivedAt: -1 })
      .limit(scopedHouseholdId ? 150 : 300)
      .lean(),
    Household.find({
      weddingId: input.weddingId,
      agencyId: input.agencyId,
      ...(scopedHouseholdId ? { _id: scopedHouseholdId } : {}),
    })
      .select('_id primaryPhoneE164 chatDeskTag chatResolved chatPinned chatSnoozedUntil internalChatNotes internalNotes pipoChatMode pipoHandedOffReason pipoHandedOffAt')
      .lean(),
  ]);

  const threadMeta: Record<
    string,
    {
      deskTag?: string;
      resolved?: boolean;
      chatPinned?: boolean;
      chatSnoozedUntil?: string | null;
      notes?: string;
      pipoChatMode?: 'pipo' | 'human';
      pipoHandedOffReason?: string;
      pipoHandedOffAt?: string;
      internalChatNotes: Array<{ id: string; text: string; authorName?: string; createdAt: string }>;
    }
  > = {};

  for (const h of householdDocs) {
    threadMeta[String(h._id)] = {
      deskTag: h.chatDeskTag || undefined,
      resolved: Boolean(h.chatResolved),
      chatPinned: Boolean((h as any).chatPinned),
      chatSnoozedUntil: (h as any).chatSnoozedUntil
        ? new Date((h as any).chatSnoozedUntil).toISOString()
        : null,
      notes: h.internalNotes || '',
      pipoChatMode: h.pipoChatMode === 'human' ? 'human' : 'pipo',
      pipoHandedOffReason: h.pipoHandedOffReason || undefined,
      pipoHandedOffAt: h.pipoHandedOffAt ? new Date(h.pipoHandedOffAt).toISOString() : undefined,
      internalChatNotes: (h.internalChatNotes || []).map((n: any) => ({
        id: String(n._id),
        text: n.text,
        authorName: n.authorName,
        createdAt: n.createdAt ? new Date(n.createdAt).toISOString() : new Date().toISOString(),
      })),
    };
  }

  return {
    outboundMessages: [...jobs].reverse(),
    inboundMessages: [...replies].reverse(),
    threadMeta,
  };
}

/**
 * Multi-Wedding Unified & Segmented WhatsApp Inbox for Agency Overview & Wedding Scoped views.
 */
export async function getMultiWeddingChatsOverview(input: {
  agencyId: string;
  accessibleWeddings: Array<any>;
  weddingId?: string;
  page?: number;
  limit?: number;
}) {
  const agency = await getWeddingAgencyModel().findById(input.agencyId).lean();
  const MessageJob = getMessageJobModel();
  const InboundReply = getInboundReplyModel();
  const Household = getHouseholdModel();

  const targetWeddings = input.weddingId
    ? input.accessibleWeddings.filter((w) => String(w._id) === String(input.weddingId))
    : input.accessibleWeddings;
  const weddingIds = targetWeddings.map((w) => w._id);
  const weddingMap = new Map<string, any>(
    input.accessibleWeddings.map((w) => [String(w._id), w])
  );

  const weddingSegments = input.accessibleWeddings.map((w) => {
    const waba = resolveEffectiveWabaForWedding(agency, w);
    return {
      weddingId: String(w._id),
      title: w.title,
      subdomainSlug: w.subdomainSlug,
      isDemo: Boolean(w.isDemo),
      wabaLabel: waba.label,
      wabaPhone: waba.displayPhoneNumber || (waba.mode === 'platform_shared' ? 'Shared Channel' : waba.phoneNumberId),
      wabaMode: waba.mode,
    };
  });

  if (weddingIds.length === 0) {
    return {
      weddings: weddingSegments,
      threads: [],
      pagination: { page: 1, limit: 25, total: 0, totalPages: 1 },
    };
  }

  const [households, recentJobs, recentReplies] = await Promise.all([
    Household.find({ agencyId: input.agencyId, weddingId: { $in: weddingIds } })
      .select(
        '_id weddingId householdName salutation primaryPhoneE164 rsvpStatus side hasUnreviewedReply lastInboundAt chatResolved chatDeskTag internalNotes pipoChatMode pipoHandedOffReason pipoHandedOffAt'
      )
      .lean(),
    MessageJob.find({
      agencyId: input.agencyId,
      weddingId: { $in: weddingIds },
      $or: [
        { status: { $in: ['sent', 'simulated'] } },
        { triggerType: 'manual_custom', status: 'queued' },
      ],
    })
      .sort({ createdAt: -1 })
      .limit(500)
      .select('_id weddingId householdId recipientPhoneE164 recipientName resolvedBody status sentAt createdAt autoStage')
      .lean(),
    InboundReply.find({ agencyId: input.agencyId, weddingId: { $in: weddingIds } })
      .sort({ receivedAt: -1 })
      .limit(400)
      .select('_id weddingId householdId fromPhoneE164 senderProfileName textBody replyType ocrSummary reviewStatus receivedAt channelPhoneNumberId')
      .lean(),
  ]);

  const latestByHousehold = new Map<
    string,
    { lastText: string; lastAt: string; direction: 'inbound' | 'outbound'; unread: boolean; channelPhoneNumberId?: string }
  >();

  for (const r of recentReplies) {
    if (!r.householdId) continue;
    const key = String(r.householdId);
    if (latestByHousehold.has(key)) continue;
    latestByHousehold.set(key, {
      lastText: r.textBody || (r.replyType === 'audio' ? '[Voice note]' : `[${r.replyType}]`),
      lastAt: r.receivedAt ? new Date(r.receivedAt).toISOString() : new Date().toISOString(),
      direction: 'inbound',
      unread: r.reviewStatus === 'unreviewed',
      channelPhoneNumberId: r.channelPhoneNumberId,
    });
  }

  for (const j of recentJobs) {
    if (!j.householdId) continue;
    const key = String(j.householdId);
    const existing = latestByHousehold.get(key);
    const jobAt = j.sentAt || j.createdAt;
    if (!existing || (jobAt && new Date(jobAt).getTime() > new Date(existing.lastAt).getTime())) {
      latestByHousehold.set(key, {
        lastText: j.resolvedBody || '',
        lastAt: jobAt ? new Date(jobAt).toISOString() : new Date().toISOString(),
        direction: 'outbound',
        unread: Boolean(existing?.unread),
        channelPhoneNumberId: existing?.channelPhoneNumberId,
      });
    }
  }

  const allThreads = households
    .map((h: any) => {
      const wed = weddingMap.get(String(h.weddingId));
      const waba = resolveEffectiveWabaForWedding(agency, wed);
      const latest = latestByHousehold.get(String(h._id));
      const lastAt =
        latest?.lastAt ||
        (h.lastInboundAt ? new Date(h.lastInboundAt).toISOString() : undefined);
      return {
        threadId: `${String(h.weddingId)}:${String(h._id)}`,
        weddingId: String(h.weddingId),
        weddingTitle: wed?.title || 'Wedding',
        weddingSlug: wed?.subdomainSlug || '',
        wabaLabel: waba.label,
        wabaPhone: waba.displayPhoneNumber || (waba.mode === 'platform_shared' ? 'Shared Channel' : waba.phoneNumberId),
        householdId: String(h._id),
        householdName: `${h.salutation ? `${h.salutation} ` : ''}${h.householdName}`.trim(),
        phoneE164: h.primaryPhoneE164 || '',
        side: h.side || 'both',
        rsvpStatus: h.rsvpStatus || 'pending',
        unread: Boolean(h.hasUnreviewedReply || latest?.unread),
        resolved: Boolean(h.chatResolved),
        deskTag: h.chatDeskTag || null,
        pipoChatMode: h.pipoChatMode === 'human' ? ('human' as const) : ('pipo' as const),
        pipoHandedOffReason: h.pipoHandedOffReason || null,
        pipoHandedOffAt: h.pipoHandedOffAt ? new Date(h.pipoHandedOffAt).toISOString() : null,
        lastMessageText: latest?.lastText || 'No WhatsApp messages dispatched yet',
        lastDirection: latest?.direction || 'outbound',
        lastMessageAt: lastAt || null,
      };
    })
    .filter((t) => t.lastMessageAt !== null || t.unread || Boolean(input.weddingId))
    .sort((a, b) => {
      if (a.unread !== b.unread) return a.unread ? -1 : 1;
      const ta = a.lastMessageAt ? new Date(a.lastMessageAt).getTime() : 0;
      const tb = b.lastMessageAt ? new Date(b.lastMessageAt).getTime() : 0;
      return tb - ta;
    });

  const limit = Math.min(50, Math.max(5, Number(input.limit || 20)));
  const total = allThreads.length;
  const totalPages = Math.max(1, Math.ceil(total / limit));
  const page = Math.min(totalPages, Math.max(1, Number(input.page || 1)));
  const start = (page - 1) * limit;

  return {
    weddings: weddingSegments,
    threads: allThreads.slice(start, start + limit),
    pagination: { page, limit, total, totalPages },
  };
}

/**
 * Sends a 1-to-1 WhatsApp message (or stores an internal planner note) from built-in WhatsApp Chats
 * directly to MongoDB + WhatsApp Cloud Adapter so EVERY connected device sees the synced thread live.
 */
export async function sendWeddingDirectChatMessage(input: {
  agencyId: string;
  weddingId: string;
  householdId?: string;
  toPhoneE164?: string;
  text: string;
  clientMessageId?: string;
  senderName?: string;
  isInternalNote?: boolean;
  scheduledFor?: Date;
  templateName?: string;
  templateVariables?: string[];
  replyToWamid?: string;
  quotedText?: string;
  quotedSender?: string;
}) {
  const wedding = await getWeddingModelDef()
    .findOne({ _id: input.weddingId, agencyId: input.agencyId })
    .lean();
  if (!wedding) throw new Error('Wedding not found.');

  const trimmed = String(input.text || '').trim();
  if (!trimmed) throw new Error('Message text is required.');

  const Household = getHouseholdModel();
  const household = input.householdId
    ? await Household.findOne({ _id: input.householdId, weddingId: wedding._id })
    : null;

  if (input.isInternalNote) {
    if (!household) throw new Error('Select a linked household to save an internal coordinator note.');
    const noteId = new Types.ObjectId();
    const createdAt = new Date();
    household.internalChatNotes = [
      ...(household.internalChatNotes || []),
      {
        _id: noteId,
        text: trimmed,
        authorName: input.senderName || 'Planner Desk',
        createdAt,
      },
    ];
    await household.save();

    await emitWeddingDomainEvent({
      agencyId: input.agencyId,
      weddingId: String(wedding._id),
      eventName: 'chat.message_updated',
      audience: 'planner',
      data: {
        householdId: String(household._id),
        direction: 'internal',
        clientMessageId: input.clientMessageId || undefined,
      },
    }).catch(() => null);

    return {
      mode: 'internal_note',
      entry: { id: String(noteId), text: trimmed, authorName: input.senderName || 'Planner Desk', createdAt },
    };
  }

  const recipientPhoneE164 = String(input.toPhoneE164 || household?.primaryPhoneE164 || '').trim();
  if (!recipientPhoneE164) throw new Error('Recipient WhatsApp number is missing.');

  const recipientName = household
    ? `${household.salutation ? `${household.salutation} ` : ''}${household.householdName}`.trim()
    : recipientPhoneE164;

  const portalLink = household ? buildGuestPortalUrl(wedding, household.accessToken) : '';
  const needsCeremonyLookup =
    trimmed.includes('{{ceremony_name}}') ||
    trimmed.includes('{{ceremony_time}}') ||
    Boolean(input.templateName);
  const firstCeremony = needsCeremonyLookup
    ? await getCeremonyModel()
        .findOne({ weddingId: wedding._id, isPrivate: { $ne: true } })
        .sort({ sortOrder: 1, startTime: 1 })
        .select('title startTime')
        .lean()
    : null;
  const ceremonyTimeFormatted = firstCeremony?.startTime
    ? new Date(firstCeremony.startTime).toLocaleString('en-IN', {
        timeZone: (wedding as any).venueTimezone || 'Asia/Kolkata',
        day: 'numeric',
        month: 'short',
        hour: 'numeric',
        minute: '2-digit',
        hour12: true,
      })
    : '';

  const renderedBody = trimmed
    .replaceAll('{{salutation}}', household?.salutation || 'Dear')
    .replaceAll('{{household_name}}', household?.householdName || recipientName)
    .replaceAll('{{member_name}}', household?.members?.[0]?.fullName || recipientName)
    .replaceAll('{{portal_link}}', portalLink)
    .replaceAll('{{wedding_title}}', wedding.title || 'Wedding Celebration')
    .replaceAll('{{invite_code}}', household?.familyInviteCode || '')
    .replaceAll('{{venue_city}}', (wedding as any).venueCity || '')
    .replaceAll('{{ceremony_name}}', firstCeremony?.title || 'Wedding Ceremony')
    .replaceAll('{{ceremony_time}}', ceremonyTimeFormatted);

  const cutoff24h = Date.now() - 24 * 60 * 60 * 1000;
  let is24h = Boolean(household?.lastInboundAt && new Date(household.lastInboundAt).getTime() >= cutoff24h);
  if (!is24h && !household && recipientPhoneE164) {
    const last10 = recipientPhoneE164.replace(/\D/g, '').slice(-10);
    const recentUnlinkedInbound = await getInboundReplyModel().exists({
      agencyId: input.agencyId,
      receivedAt: { $gte: new Date(cutoff24h) },
      ...(last10
        ? {
            $or: [
              { fromPhoneE164: recipientPhoneE164 },
              { fromPhoneE164: { $regex: `${last10}$` } },
            ],
          }
        : { fromPhoneE164: recipientPhoneE164 }),
    });
    is24h = Boolean(recentUnlinkedInbound);
  }

  const agency = await getWeddingAgencyModel().findById(input.agencyId).lean();
  const effectiveWaba = resolveEffectiveWabaForWedding(agency, wedding);
  const phoneNumberId = effectiveWaba.phoneNumberId;
  const accessToken = effectiveWaba.accessToken;

  const adapter = resolveMessagingAdapter(Boolean(wedding.isDemo), Boolean(accessToken));
  await acquireWeddingMetaPace(phoneNumberId, 2500);

  const requestedTemplateName = String(input.templateName || '').trim() || undefined;
  const effectiveTemplateName = requestedTemplateName || 'tharo_wedding_custom_utility_v1';
  const useTemplateDispatch = !is24h || Boolean(requestedTemplateName);

  const templateDoc = useTemplateDispatch
    ? await getWeddingTemplateModel()
        .findOne({ agencyId: wedding.agencyId, name: effectiveTemplateName.toLowerCase() })
        .select('language body category')
        .lean()
    : null;
  const templateLanguage = String(templateDoc?.language || 'en').trim() || 'en';
  const templateMatches = templateDoc?.body ? Array.from(String(templateDoc.body).matchAll(/\{\{(\d+)\}\}/g)) : [];
  const declaredParamCount = templateMatches.reduce((max, m) => Math.max(max, Number(m[1] || 0)), 0);

  const rawDefaultVars = [
    wedding.title || 'Wedding Celebration',
    renderedBody,
    portalLink || recipientName,
    household?.householdName || recipientName,
    household?.familyInviteCode || '',
    (wedding as any).venueCity || '',
    firstCeremony?.title || '',
    ceremonyTimeFormatted,
    recipientName,
  ];
  const baseVars =
    Array.isArray(input.templateVariables) && input.templateVariables.length > 0
      ? input.templateVariables.map((v) => String(v || ''))
      : rawDefaultVars;
  const templateVars =
    declaredParamCount > 0
      ? Array.from({ length: declaredParamCount }, (_, idx) => String(baseVars[idx] ?? rawDefaultVars[idx] ?? ''))
      : Array.isArray(input.templateVariables) && input.templateVariables.length > 0
      ? baseVars
      : baseVars.slice(0, 3);

  const scheduledFuture =
    input.scheduledFor &&
    !Number.isNaN(input.scheduledFor.getTime()) &&
    input.scheduledFor.getTime() > Date.now() + 5000;

  if (scheduledFuture) {
    const queuedJob = await getMessageJobModel().create({
      agencyId: wedding.agencyId,
      weddingId: wedding._id,
      householdId: household?._id,
      recipientPhoneE164,
      recipientName,
      idempotencyKey: `chat_sched:${String(wedding._id)}:${household ? String(household._id) : recipientPhoneE164}:${Date.now()}:${generateUrlToken(4)}`,
      clientMessageId: input.clientMessageId || undefined,
      triggerType: 'manual_custom',
      autoStage: 'custom_group',
      templateCategory: useTemplateDispatch ? 'utility_template' : 'service_24h',
      templateName: useTemplateDispatch ? effectiveTemplateName : undefined,
      templateLanguage: useTemplateDispatch ? templateLanguage : undefined,
      resolvedBody: renderedBody,
      templateVariables: templateVars,
      portalLink: portalLink || undefined,
      scheduledFor: input.scheduledFor,
      priority: 1,
      attempts: 0,
      status: 'queued',
      isDemoSimulated: Boolean(wedding.isDemo),
    });

    await emitWeddingDomainEvent({
      agencyId: input.agencyId,
      weddingId: String(wedding._id),
      eventName: 'chat.message_updated',
      audience: 'planner',
      data: {
        jobId: String(queuedJob._id),
        clientMessageId: input.clientMessageId || undefined,
        householdId: household ? String(household._id) : null,
        recipientPhoneE164,
        direction: 'outbound',
        status: queuedJob.status,
        resolvedBody: queuedJob.resolvedBody,
        scheduledFor: queuedJob.scheduledFor,
        createdAt: queuedJob.createdAt,
        scheduled: true,
      },
    }).catch(() => null);

    if (!input.isInternalNote && household) {
      await handOffHouseholdToHuman({
        agencyId: input.agencyId,
        weddingId: String(wedding._id),
        householdId: String(household._id),
        reason: 'Planner manual reply in Chats',
        actorRole: 'planner',
        actorName: input.senderName || 'Planner Desk',
      }).catch(() => null);
    }

    return {
      mode: 'scheduled',
      success: true,
      job: queuedJob,
    };
  }

  const sendResult = !useTemplateDispatch
    ? await adapter.sendFreeForm({
        phoneNumberId,
        accessToken,
        toPhoneE164: recipientPhoneE164,
        text: renderedBody,
        replyToWamid: input.replyToWamid || undefined,
      })
    : await adapter.sendTemplate({
        phoneNumberId,
        accessToken,
        toPhoneE164: recipientPhoneE164,
        templateName: effectiveTemplateName,
        languageCode: templateLanguage,
        bodyParams: templateVars,
      });

  const job = await getMessageJobModel().create({
    agencyId: wedding.agencyId,
    weddingId: wedding._id,
    householdId: household?._id,
    recipientPhoneE164,
    recipientName,
    idempotencyKey: `chat:${String(wedding._id)}:${household ? String(household._id) : recipientPhoneE164}:${Date.now()}:${generateUrlToken(4)}`,
    clientMessageId: input.clientMessageId || undefined,
    triggerType: 'manual_custom',
    autoStage: 'custom_group',
    templateCategory: useTemplateDispatch ? 'utility_template' : 'service_24h',
    templateName: useTemplateDispatch ? effectiveTemplateName : undefined,
    templateLanguage: useTemplateDispatch ? templateLanguage : undefined,
    resolvedBody: renderedBody,
    templateVariables: templateVars,
    portalLink: portalLink || undefined,
    replyToWamid: input.replyToWamid || undefined,
    quotedText: input.quotedText ? String(input.quotedText).slice(0, 240) : undefined,
    quotedSender: input.quotedSender ? String(input.quotedSender).slice(0, 80) : undefined,
    scheduledFor: new Date(),
    priority: 1,
    attempts: 1,
    status: sendResult.success ? (sendResult.simulated ? 'simulated' : 'sent') : 'failed',
    deliveryStatus: sendResult.success ? (sendResult.simulated ? 'simulated' : 'sent') : 'failed',
    wamid: sendResult.wamid,
    lastError: sendResult.success ? undefined : sendResult.error,
    sentAt: sendResult.success ? new Date() : undefined,
    isDemoSimulated: sendResult.simulated,
  });

  if (sendResult.success && !sendResult.simulated && !useTemplateDispatch) {
    await incrementWeddingMonthlyServiceReplyCount({
      agencyId: String(wedding.agencyId),
      weddingId: String(wedding._id),
      phoneNumberId,
    }).catch(() => null);
  }

  await emitWeddingDomainEvent({
    agencyId: input.agencyId,
    weddingId: String(wedding._id),
    eventName: 'chat.message_updated',
    audience: 'planner',
    data: {
      jobId: String(job._id),
      clientMessageId: input.clientMessageId || undefined,
      wamid: job.wamid,
      householdId: household ? String(household._id) : null,
      recipientPhoneE164,
      direction: 'outbound',
      status: job.status,
      deliveryStatus: job.deliveryStatus,
      resolvedBody: job.resolvedBody,
      createdAt: job.createdAt,
      simulated: sendResult.simulated,
    },
  }).catch(() => null);

  if (!input.isInternalNote && household) {
    await handOffHouseholdToHuman({
      agencyId: input.agencyId,
      weddingId: String(wedding._id),
      householdId: String(household._id),
      reason: 'Planner manual reply in Chats',
      actorRole: 'planner',
      actorName: input.senderName || 'Planner Desk',
    }).catch(() => null);
  }

  return {
    mode: sendResult.simulated ? 'simulated' : 'whatsapp',
    success: sendResult.success,
    error: sendResult.error,
    job,
  };
}

/**
 * Updates cross-device WhatsApp Inbox CRM metadata (Desk assignment, Resolved state, Dossier notes)
 * on a Household in MongoDB and notifies connected devices via SSE.
 */
export async function updateWeddingChatMeta(input: {
  agencyId: string;
  weddingId: string;
  householdId: string;
  deskTag?: string | null;
  resolved?: boolean;
  chatPinned?: boolean;
  chatSnoozedUntil?: Date | string | null;
  notes?: string;
}) {
  const Household = getHouseholdModel();
  const hh = await Household.findOne({
    _id: input.householdId,
    weddingId: input.weddingId,
    agencyId: input.agencyId,
  });
  if (!hh) throw new Error('Household not found.');

  if (input.deskTag !== undefined) hh.chatDeskTag = input.deskTag || undefined;
  if (input.resolved !== undefined) {
    hh.chatResolved = Boolean(input.resolved);
    if (hh.chatResolved) hh.hasUnreviewedReply = false;
  }
  if (input.chatPinned !== undefined) {
    (hh as any).chatPinned = Boolean(input.chatPinned);
  }
  if (input.chatSnoozedUntil !== undefined) {
    if (!input.chatSnoozedUntil) {
      (hh as any).chatSnoozedUntil = null;
    } else {
      const parsed = new Date(input.chatSnoozedUntil);
      if (Number.isNaN(parsed.getTime())) throw new Error('Invalid snooze timestamp.');
      (hh as any).chatSnoozedUntil = parsed;
    }
  }
  if (input.notes !== undefined) hh.internalNotes = input.notes;
  await hh.save();

  await emitWeddingDomainEvent({
    agencyId: input.agencyId,
    weddingId: input.weddingId,
    eventName: 'chat.message_updated',
    audience: 'planner',
    data: { householdId: String(hh._id), metaUpdated: true },
  }).catch(() => null);

  return {
    householdId: String(hh._id),
    deskTag: hh.chatDeskTag || undefined,
    resolved: Boolean(hh.chatResolved),
    chatPinned: Boolean((hh as any).chatPinned),
    chatSnoozedUntil: (hh as any).chatSnoozedUntil
      ? new Date((hh as any).chatSnoozedUntil).toISOString()
      : null,
    notes: hh.internalNotes || '',
  };
}

/**
 * Server-persisted Wedding Broadcast campaign summary aggregated directly from MongoDB MessageJob.
 */
export async function listWeddingCampaigns(input: { agencyId: string; weddingId: string }) {
  const { computeCanonicalCampaignStatus } = await import('../utils/weddingStatusCanonical');
  const MessageJob = getMessageJobModel();
  const rows = await MessageJob.aggregate([
    {
      $match: {
        weddingId: new Types.ObjectId(input.weddingId),
        agencyId: new Types.ObjectId(input.agencyId),
        autoStage: {
          $in: [
            'invite',
            'custom_group',
            'delay_alert',
            'venue_swap',
            'rsvp_nudge',
            'travel_nudge',
            'prep_t2h',
            'pickup_t3h',
            'room_published',
            'automation_rule',
            'vendor_snapshot',
          ],
        },
      },
    },
    {
      $group: {
        _id: { $ifNull: ['$campaignId', '$autoStage'] },
        campaignTitle: { $first: '$campaignTitle' },
        pricingCategory: { $first: '$pricingCategory' },
        autoStage: { $first: '$autoStage' },
        triggerType: { $first: '$triggerType' },
        sampleBody: { $first: '$resolvedBody' },
        createdAt: { $max: '$createdAt' },
        recipientCount: { $sum: 1 },
        sentCount: { $sum: { $cond: [{ $eq: ['$status', 'sent'] }, 1, 0] } },
        simulatedCount: { $sum: { $cond: [{ $eq: ['$status', 'simulated'] }, 1, 0] } },
        queuedCount: { $sum: { $cond: [{ $eq: ['$status', 'queued'] }, 1, 0] } },
        processingCount: { $sum: { $cond: [{ $eq: ['$status', 'processing'] }, 1, 0] } },
        pausedCount: { $sum: { $cond: [{ $eq: ['$status', 'paused_sender_offboarded'] }, 1, 0] } },
        cancelledCount: { $sum: { $cond: [{ $eq: ['$status', 'cancelled'] }, 1, 0] } },
        failedCount: { $sum: { $cond: [{ $eq: ['$status', 'failed'] }, 1, 0] } },
      },
    },
    { $sort: { createdAt: -1 } },
    { $limit: 40 },
  ]);

  const stageTitleMap: Record<string, string> = {
    invite: 'Official Wedding Invitations',
    custom_group: 'Custom Broadcast',
    delay_alert: 'Live Delay Alert',
    venue_swap: 'Live Venue / Contingency Switch',
    rsvp_nudge: 'RSVP Follow-Up',
    travel_nudge: 'Travel Details Nudge',
    prep_t2h: 'T-2h Ceremony Reminder',
    pickup_t3h: 'T-3h Pickup Reminder',
    room_published: 'Room Assignment Reveal',
    automation_rule: 'Automation Rule Send',
    vendor_snapshot: 'Vendor Snapshot',
  };

  return rows.map((r: any) => ({
    id: String(r._id),
    name:
      r.campaignTitle ||
      stageTitleMap[r.autoStage] ||
      (String(r._id).startsWith('cmp_') ? 'Grouped Broadcast' : String(r._id)),
    pricingCategory:
      r.pricingCategory || (r.autoStage === 'invite' ? 'MARKETING' : 'UTILITY'),
    autoStage: r.autoStage,
    triggerType: r.triggerType,
    recipientCount: r.recipientCount,
    sentCount: r.sentCount + (r.simulatedCount || 0),
    queuedCount: r.queuedCount,
    processingCount: r.processingCount || 0,
    pausedCount: r.pausedCount || 0,
    cancelledCount: r.cancelledCount || 0,
    failedCount: r.failedCount,
    simulatedCount: r.simulatedCount || 0,
    status: computeCanonicalCampaignStatus({
      failedCount: r.failedCount,
      pausedCount: r.pausedCount,
      queuedCount: r.queuedCount,
      processingCount: r.processingCount,
      sentCount: r.sentCount,
      cancelledCount: r.cancelledCount,
      simulatedCount: r.simulatedCount,
    }),
    messagePreview: String(r.sampleBody || ''),
    createdAt: r.createdAt,
  }));
}

/**
 * Per-campaign delivery funnel & recipient audit trail for Wedding Broadcast Inspector.
 */
export async function getWeddingCampaignDetail(input: {
  agencyId: string;
  weddingId: string;
  campaignId: string;
}) {
  const MessageJob = getMessageJobModel();
  const isStageOnly = ['invite', 'custom_group', 'delay_alert', 'venue_swap'].includes(input.campaignId);
  const query: any = {
    agencyId: new Types.ObjectId(input.agencyId),
    weddingId: new Types.ObjectId(input.weddingId),
    ...(isStageOnly
      ? { autoStage: input.campaignId, $or: [{ campaignId: null }, { campaignId: { $exists: false } }] }
      : { campaignId: input.campaignId }),
  };

  const jobs = await MessageJob.find(query)
    .sort({ createdAt: -1 })
    .limit(250)
    .select('householdId recipientName recipientPhoneE164 autoStage status deliveryStatus lastError resolvedBody scheduledFor sentAt deliveredAt readAt isDemoSimulated templateCategory')
    .lean();

  const targeted = jobs.length;
  const queued = jobs.filter((j: any) => j.status === 'queued').length;
  const sent = jobs.filter((j: any) => j.status === 'sent').length;
  const simulated = jobs.filter((j: any) => j.status === 'simulated').length;
  const delivered = jobs.filter(
    (j: any) => j.deliveryStatus === 'delivered' || j.deliveryStatus === 'read'
  ).length;
  const read = jobs.filter((j: any) => j.deliveryStatus === 'read').length;
  const failed = jobs.filter((j: any) => j.status === 'failed').length;
  const cancelled = jobs.filter((j: any) => j.status === 'cancelled').length;
  const paused = jobs.filter((j: any) => j.status === 'paused_sender_offboarded').length;

  return {
    campaignId: input.campaignId,
    funnel: { targeted, queued, sent, simulated, delivered, read, failed, cancelled, paused },
    jobs: jobs.map((j: any) => ({
      id: String(j._id),
      householdId: j.householdId ? String(j.householdId) : null,
      recipientName: j.recipientName,
      recipientPhoneE164: j.recipientPhoneE164,
      autoStage: j.autoStage,
      status: j.status,
      deliveryStatus: j.deliveryStatus || j.status,
      lastError: j.lastError || null,
      resolvedBody: j.resolvedBody,
      scheduledFor: j.scheduledFor,
      sentAt: j.sentAt || null,
      isDemoSimulated: Boolean(j.isDemoSimulated),
    })),
  };
}

const DEFAULT_WEDDING_SYSTEM_TEMPLATES = [
  {
    name: 'tharo_wedding_invite_v1',
    title: 'Official Invitation Dispatch',
    category: 'MARKETING' as const,
    status: 'APPROVED' as const,
    body: 'Warmest greetings {{salutation}} {{household_name}}! You are cordially invited to {{wedding_title}}. Access your personalized itinerary & RSVP here: {{portal_link}}',
  },
  {
    name: 'tharo_wedding_prep_t2h_v1',
    title: 'T-2h Ceremony Prep Reminder',
    category: 'UTILITY' as const,
    status: 'APPROVED' as const,
    body: 'Reminder: {{ceremony_title}} starts at {{start_time}} · Venue: {{venue}} · Dress: {{dress_code}}. View map & schedule: {{portal_link}}',
  },
  {
    name: 'tharo_wedding_rsvp_nudge_v1',
    title: 'Gentle RSVP Follow-Up',
    category: 'UTILITY' as const,
    status: 'APPROVED' as const,
    body: 'Namaste {{salutation}} {{household_name}}! Kindly share your ceremony attendance & Veg/Jain preferences so our hospitality desk can finalize arrangements: {{portal_link}}',
  },
  {
    name: 'tharo_wedding_live_update_v1',
    title: 'Live Contingency / Venue Switch',
    category: 'UTILITY' as const,
    status: 'APPROVED' as const,
    body: 'Update for {{ceremony_title}}: now at {{start_time}}, Venue: {{venue}}. View live details & calendar update: {{portal_link}}',
  },
  {
    name: 'tharo_wedding_custom_utility_v1',
    title: 'Chauffeur / Room Ready Utility',
    category: 'UTILITY' as const,
    status: 'APPROVED' as const,
    body: 'Padharo sa {{household_name}}! Your hospitality updates & portal are ready here: {{portal_link}}',
  },
  {
    name: 'tharo_wedding_utility_v1',
    title: 'Wedding Hospitality Update',
    category: 'UTILITY' as const,
    status: 'APPROVED' as const,
    body: 'Namaste {{salutation}} {{household_name}}! Here is your latest update for {{wedding_title}}: {{portal_link}}',
  },
];

async function serializeWeddingTemplate(t: any) {
  let headerMediaUrl = '';
  if (t.headerType === 'IMAGE' && t.headerMediaKey) {
    try {
      headerMediaUrl = await getStorageAdapter().createPresignedDownloadUrl(String(t.headerMediaKey), 3600);
    } catch {
      headerMediaUrl = '';
    }
  }
  return {
    id: String(t._id),
    name: t.name,
    title: t.title,
    category: t.category,
    status: t.status || 'DRAFT',
    language: t.language || 'en',
    headerType: t.headerType || 'NONE',
    headerText: t.headerText || '',
    headerMediaKey: t.headerMediaKey || '',
    headerMediaUrl,
    attachPortalLink: t.attachPortalLink !== false,
    metaTemplateId: t.metaTemplateId || '',
    body: t.body,
    footerText: t.footerText || '',
    buttons: Array.isArray(t.buttons) ? t.buttons : [],
    isCustom: !t.isSystemPreset,
    createdAt: t.createdAt,
  };
}

export async function listWeddingTemplates(agencyId: string) {
  const Model = getWeddingTemplateModel();
  let existing = await Model.find({ agencyId }).sort({ isSystemPreset: -1, createdAt: -1 }).lean();
  if (existing.length === 0) {
    for (const tpl of DEFAULT_WEDDING_SYSTEM_TEMPLATES) {
      await Model.updateOne(
        { agencyId, name: tpl.name },
        { $setOnInsert: { agencyId, ...tpl, attachPortalLink: true, isSystemPreset: true } },
        { upsert: true }
      );
    }
    existing = await Model.find({ agencyId }).sort({ isSystemPreset: -1, createdAt: -1 }).lean();
  }
  return Promise.all(existing.map((t: any) => serializeWeddingTemplate(t)));
}

export async function upsertWeddingTemplate(input: {
  agencyId: string;
  id?: string;
  name: string;
  title: string;
  category: 'UTILITY' | 'MARKETING' | 'AUTHENTICATION';
  status?: WeddingTemplateStatus;
  submitToMeta?: boolean;
  language?: string;
  headerType?: 'NONE' | 'TEXT' | 'IMAGE';
  headerText?: string;
  headerMediaKey?: string;
  attachPortalLink?: boolean;
  metaTemplateId?: string;
  body: string;
  footerText?: string;
  buttons?: Array<{ type: 'QUICK_REPLY' | 'URL' | 'PHONE_NUMBER'; text: string; url?: string; phoneNumber?: string }>;
}) {
  const Model = getWeddingTemplateModel();
  const cleanName =
    String(input.name || input.title || 'custom_tpl')
      .toLowerCase()
      .replace(/[^a-z0-9_]+/g, '_')
      .slice(0, 60) || `custom_${Date.now()}`;
  const validCategory: 'UTILITY' | 'MARKETING' | 'AUTHENTICATION' =
    input.category === 'MARKETING' || input.category === 'AUTHENTICATION'
      ? input.category
      : 'UTILITY';
  const validHeaderType: 'NONE' | 'TEXT' | 'IMAGE' =
    input.headerType === 'IMAGE'
      ? 'IMAGE'
      : input.headerType === 'TEXT'
      ? 'TEXT'
      : 'NONE';
  const validStatus: WeddingTemplateStatus =
    input.submitToMeta
      ? 'PENDING_META'
      : input.status && ['DRAFT', 'PENDING_META', 'APPROVED', 'REJECTED'].includes(input.status)
      ? input.status
      : 'DRAFT';
  const cleanButtons = Array.isArray(input.buttons)
    ? input.buttons.slice(0, 3).map((b) => ({
        type:
          b.type === 'URL' || b.type === 'PHONE_NUMBER' ? b.type : ('QUICK_REPLY' as const),
        text: String(b.text || '').trim().slice(0, 25),
        ...(b.url ? { url: String(b.url).trim() } : {}),
        ...(b.phoneNumber ? { phoneNumber: String(b.phoneNumber).trim() } : {}),
      })).filter((b) => Boolean(b.text))
    : [];

  const filter =
    input.id && Types.ObjectId.isValid(input.id)
      ? { _id: input.id, agencyId: input.agencyId, isSystemPreset: false }
      : { agencyId: input.agencyId, name: cleanName };

  const headerMediaKey = validHeaderType === 'IMAGE' ? String(input.headerMediaKey || '').trim() : '';

  const doc = await Model.findOneAndUpdate(
    filter,
    {
      $set: {
        ...(input.id ? { name: cleanName } : {}),
        title: String(input.title || cleanName).trim(),
        category: validCategory,
        status: validStatus,
        language: String(input.language || 'en').trim() || 'en',
        headerType: validHeaderType,
        headerText: validHeaderType === 'TEXT' ? String(input.headerText || '').trim().slice(0, 60) : '',
        headerMediaKey,
        attachPortalLink: input.attachPortalLink !== false,
        ...(input.metaTemplateId ? { metaTemplateId: String(input.metaTemplateId).trim() } : {}),
        body: String(input.body || '').trim(),
        footerText: String(input.footerText || '').trim().slice(0, 60),
        buttons: cleanButtons,
      },
      $setOnInsert: { agencyId: input.agencyId, isSystemPreset: false },
    },
    { upsert: true, new: true }
  ).lean();

  if (headerMediaKey) {
    await getPendingMediaUploadModel()
      .updateOne(
        { storageKey: headerMediaKey, agencyId: input.agencyId },
        { $set: { status: 'attached', attachedAt: new Date() } }
      )
      .catch(() => null);
  }

  return serializeWeddingTemplate(doc!);
}

export async function sendWeddingChatReaction(input: {
  agencyId: string;
  weddingId: string;
  targetType: 'inbound' | 'outbound';
  targetId: string;
  emoji: string;
}) {
  const wedding = await getWeddingModelDef()
    .findOne({ _id: input.weddingId, agencyId: input.agencyId })
    .lean();
  if (!wedding) throw new Error('Wedding not found.');
  if (!Types.ObjectId.isValid(input.targetId)) throw new Error('Invalid message ID.');

  const cleanEmoji = String(input.emoji || '').trim().slice(0, 8);
  const agency = await getWeddingAgencyModel().findById(input.agencyId).lean();
  const effectiveWaba = resolveEffectiveWabaForWedding(agency, wedding);
  const adapter = resolveMessagingAdapter(Boolean(wedding.isDemo), Boolean(effectiveWaba.accessToken));

  let toPhoneE164 = '';
  let targetWamid = '';
  let householdId: string | null = null;

  if (input.targetType === 'inbound') {
    const doc = await getInboundReplyModel().findOneAndUpdate(
      { _id: input.targetId, agencyId: input.agencyId, weddingId: input.weddingId },
      { $set: { plannerReaction: cleanEmoji } },
      { new: true }
    );
    if (!doc) throw new Error('Inbound message not found.');
    toPhoneE164 = doc.fromPhoneE164 || '';
    targetWamid = doc.wamid || '';
    householdId = doc.householdId ? String(doc.householdId) : null;
  } else {
    const doc = await getMessageJobModel().findOneAndUpdate(
      { _id: input.targetId, agencyId: input.agencyId, weddingId: input.weddingId },
      { $set: { plannerReaction: cleanEmoji } },
      { new: true }
    );
    if (!doc) throw new Error('Outbound message not found.');
    toPhoneE164 = doc.recipientPhoneE164 || '';
    targetWamid = doc.wamid || '';
    householdId = doc.householdId ? String(doc.householdId) : null;
  }

  let delivered = false;
  if (toPhoneE164 && targetWamid && adapter.sendReaction) {
    const res = await adapter.sendReaction({
      phoneNumberId: effectiveWaba.phoneNumberId,
      accessToken: effectiveWaba.accessToken,
      toPhoneE164,
      targetWamid,
      emoji: cleanEmoji,
    });
    delivered = Boolean(res.success);
  }

  await emitWeddingDomainEvent({
    agencyId: input.agencyId,
    weddingId: String(wedding._id),
    eventName: 'chat.message_updated',
    audience: 'planner',
    data: { householdId, reaction: cleanEmoji, targetId: input.targetId },
  }).catch(() => null);

  return { success: true, delivered, reaction: cleanEmoji };
}

export async function markWeddingHouseholdRepliesRead(input: {
  agencyId: string;
  weddingId: string;
  householdId: string;
}) {
  if (!Types.ObjectId.isValid(input.householdId)) throw new Error('Invalid household ID.');
  await Promise.all([
    getInboundReplyModel().updateMany(
      {
        agencyId: input.agencyId,
        weddingId: input.weddingId,
        householdId: input.householdId,
        reviewStatus: { $in: ['unreviewed', 'new', 'needs_follow_up'] },
      },
      { $set: { reviewStatus: 'dismissed' } }
    ),
    getHouseholdModel().updateOne(
      { _id: input.householdId, agencyId: input.agencyId, weddingId: input.weddingId },
      { $set: { hasUnreviewedReply: false } }
    ),
  ]);
  await emitWeddingDomainEvent({
    agencyId: input.agencyId,
    weddingId: input.weddingId,
    eventName: 'chat.message_updated',
    audience: 'planner',
    data: { householdId: input.householdId, markedRead: true },
  }).catch(() => null);
  return { markedRead: true };
}

export async function deleteWeddingTemplate(agencyId: string, templateId: string) {
  const Model = getWeddingTemplateModel();
  await Model.deleteOne({ _id: templateId, agencyId, isSystemPreset: false });
  return { deleted: true };
}

export async function syncWeddingTemplatesWithMeta(agencyId: string) {
  const Model = getWeddingTemplateModel();
  const [agency, localTemplates] = await Promise.all([
    getWeddingAgencyModel().findById(agencyId).lean(),
    Model.find({ agencyId }).sort({ isSystemPreset: -1, createdAt: -1 }),
  ]);

  const wc: any = agency?.wabaConfig || {};
  const wabaId = String(wc.wabaId || '').trim();
  const token = decryptSecret(typeof wc.accessToken === 'string' ? wc.accessToken : '') || '';
  let updatedCount = 0;
  let mode: 'meta_graph' | 'local_cache' = 'local_cache';

  if (wabaId && token) {
    try {
      const resp = await fetch(
        `${getWeddingMetaGraphBaseUrl()}/${encodeURIComponent(wabaId)}/message_templates?fields=id,name,status,language,category&limit=100`,
        { headers: { Authorization: `Bearer ${token}` } }
      );
      if (resp.ok) {
        const json: any = await resp.json().catch(() => null);
        const rows = Array.isArray(json?.data) ? json.data : [];
        const byName = new Map<string, any>();
        for (const r of rows) {
          if (r?.name) byName.set(String(r.name).toLowerCase(), r);
        }
        mode = 'meta_graph';
        const statusMap: Record<string, WeddingTemplateStatus> = {
          APPROVED: 'APPROVED',
          REJECTED: 'REJECTED',
          PENDING: 'PENDING_META',
          IN_APPEAL: 'PENDING_META',
          PAUSED: 'REJECTED',
          DISABLED: 'REJECTED',
        };
        for (const doc of localTemplates) {
          const remote = byName.get(String(doc.name).toLowerCase());
          if (!remote) continue;
          const mapped = statusMap[String(remote.status || '').toUpperCase()];
          if (mapped && doc.status !== mapped) {
            doc.status = mapped;
            if (remote.id) doc.metaTemplateId = String(remote.id);
            await doc.save();
            updatedCount += 1;
          }
        }
      }
    } catch {
      // Preserve local cache statuses cleanly when Meta Graph is unreachable
    }
  }

  const templates = await listWeddingTemplates(agencyId);
  return {
    syncedCount: templates.length,
    updatedCount,
    mode,
    templates,
  };
}

/**
 * Lightweight, wedding-scoped WhatsApp automation & reminder telemetry for Planner / Host views.
 */
export async function getWeddingReminderSummary(weddingId: string) {
  const MessageJob = getMessageJobModel();
  const [
    queuedPrep,
    queuedNudge,
    queuedLive,
    completedCount,
    gate1Skipped,
    gate2Skipped,
    gate3Suppressed,
    cancelledNudges,
    prepDisabledCancelled,
    recentJobs,
  ] = await Promise.all([
    MessageJob.countDocuments({ weddingId, autoStage: 'prep_t2h', status: 'queued' }),
    MessageJob.countDocuments({ weddingId, autoStage: 'rsvp_nudge', status: 'queued' }),
    MessageJob.countDocuments({
      weddingId,
      autoStage: { $in: ['delay_alert', 'venue_swap'] },
      status: 'queued',
    }),
    MessageJob.countDocuments({ weddingId, status: { $in: ['sent', 'simulated'] } }),
    MessageJob.countDocuments({ weddingId, status: 'cancelled', lastError: 'GATE1_NOT_INVITED' }),
    MessageJob.countDocuments({ weddingId, status: 'cancelled', lastError: 'GATE2_NOT_CONFIRMED' }),
    MessageJob.countDocuments({ weddingId, status: 'cancelled', lastError: 'GATE3_ARRIVES_AFTER_CEREMONY' }),
    MessageJob.countDocuments({ weddingId, autoStage: 'rsvp_nudge', status: 'cancelled' }),
    MessageJob.countDocuments({ weddingId, status: 'cancelled', lastError: 'PREP_REMINDERS_DISABLED' }),
    MessageJob.find({
      weddingId,
      autoStage: { $in: ['prep_t2h', 'rsvp_nudge', 'delay_alert', 'venue_swap', 'invite', 'custom_group'] },
    })
      .sort({ createdAt: -1 })
      .limit(12)
      .select('recipientName recipientPhoneE164 autoStage status lastError resolvedBody scheduledFor sentAt isDemoSimulated')
      .lean(),
  ]);

  return {
    queuedPrep,
    queuedNudge,
    queuedLive,
    completedCount,
    gateDiagnostics: {
      gate1Skipped,
      gate2Skipped,
      gate3Suppressed,
      cancelledNudges,
      prepDisabledCancelled,
    },
    recentJobs,
  };
}

function getLocalDateAndTimeInZone(now: Date, timeZone: string): { dateKey: string; hhmm: string } {
  const safeTz = timeZone || 'Asia/Kolkata';
  try {
    const dateKey = new Intl.DateTimeFormat('en-CA', {
      timeZone: safeTz,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(now);
    const hhmm = new Intl.DateTimeFormat('en-GB', {
      timeZone: safeTz,
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).format(now);
    return { dateKey, hhmm };
  } catch {
    return {
      dateKey: now.toISOString().slice(0, 10),
      hhmm: now.toISOString().slice(11, 16),
    };
  }
}

/**
 * Deduplicated Daily 8 PM Host WhatsApp Digest:
 * - Respects `dailyHostDigestTime` in `wedding.venueTimezone`
 * - Respects `wedding.hostSideIsolation` (`bride`, `groom`, `both`)
 * - Skips queueing when ALL metric deltas are zero
 */
export async function runDailyHostDigestSweep(
  now = new Date(),
  opts?: { weddingId?: string; force?: boolean }
): Promise<{ scannedWeddings: number; digestsQueued: number; skippedZeroDelta: number }> {
  const Wedding = getWeddingModelDef();
  const WeddingUser = getWeddingUserModel();
  const Household = getHouseholdModel();
  const HostGuestRequest = getHostGuestRequestModel();
  const MediaPost = getMediaPostModel();
  const WeddingBlessing = getWeddingBlessingModel();
  const MessageJob = getMessageJobModel();

  const query: Record<string, any> =
    opts?.weddingId && Types.ObjectId.isValid(opts.weddingId)
      ? { _id: opts.weddingId }
      : {
          dailyHostDigestEnabled: true,
          isDemo: { $ne: true },
          status: { $in: ['active', 'live'] },
        };

  const weddings = await Wedding.find(query);
  let digestsQueued = 0;
  let skippedZeroDelta = 0;

  for (const wedding of weddings) {
    const { dateKey, hhmm } = getLocalDateAndTimeInZone(now, wedding.venueTimezone || 'Asia/Kolkata');
    const configuredHm = /^\d{2}:\d{2}$/.test(String(wedding.dailyHostDigestTime || ''))
      ? String(wedding.dailyHostDigestTime)
      : '20:00';

    if (!opts?.force) {
      if (wedding.dailyHostDigestLastSentDateKey === dateKey) continue;
      if (hhmm < configuredHm) continue;
    }

    const hosts = await WeddingUser.find({
      agencyId: wedding.agencyId,
      role: 'host',
      isActive: { $ne: false },
      allowedWeddingIds: wedding._id,
    }).lean();
    if (hosts.length === 0) continue;

    const [households, pendingRequests, pendingMedia, pendingBlessings] = await Promise.all([
      Household.find({ weddingId: wedding._id }).select('_id side rsvpStatus').lean(),
      HostGuestRequest.find({ weddingId: wedding._id, status: 'pending_review' })
        .select('_id side')
        .lean(),
      MediaPost.find({
        weddingId: wedding._id,
        authorType: 'guest',
        moderationStatus: 'pending_review',
      })
        .select('_id authorHouseholdId')
        .lean(),
      WeddingBlessing.find({ weddingId: wedding._id, status: 'pending_review' })
        .select('_id householdId')
        .lean(),
    ]);

    const hhSideMap = new Map<string, string>();
    for (const hh of households) {
      hhSideMap.set(String(hh._id), String(hh.side || 'both'));
    }

    const computeMetricsForSide = (side: 'bride' | 'groom' | 'both') => {
      const sideMatches = (itemSide?: string) => {
        if (!wedding.hostSideIsolation || side === 'both') return true;
        return itemSide === side || itemSide === 'both';
      };
      const rsvpYes = households.filter(
        (h) => sideMatches(h.side) && (h.rsvpStatus === 'confirmed' || h.rsvpStatus === 'partial')
      ).length;
      const rsvpDeclined = households.filter(
        (h) => sideMatches(h.side) && h.rsvpStatus === 'declined'
      ).length;
      const reqCount = pendingRequests.filter((r: any) => sideMatches(r.side)).length;
      const photoCount =
        pendingMedia.filter((m: any) => {
          if (!m.authorHouseholdId) return true;
          return sideMatches(hhSideMap.get(String(m.authorHouseholdId)) || 'both');
        }).length +
        pendingBlessings.filter((b: any) => {
          if (!b.householdId) return true;
          return sideMatches(hhSideMap.get(String(b.householdId)) || 'both');
        }).length;
      return {
        rsvpYes,
        rsvpDeclined,
        pendingRequests: reqCount,
        pendingPhotos: photoCount,
      };
    };

    const prevMetricsMap = (wedding.dailyHostDigestLastMetrics || {}) as Record<
      string,
      { rsvpYes: number; rsvpDeclined: number; pendingRequests: number; pendingPhotos: number }
    >;
    const nextMetricsMap: Record<
      string,
      { rsvpYes: number; rsvpDeclined: number; pendingRequests: number; pendingPhotos: number }
    > = { ...prevMetricsMap };

    let sentAnySide = false;
    const sidesSeen = new Set<'bride' | 'groom' | 'both'>();

    for (const host of hosts) {
      const sideKey: 'bride' | 'groom' | 'both' = wedding.hostSideIsolation
        ? host.hostSide === 'bride' || host.hostSide === 'groom'
          ? host.hostSide
          : 'both'
        : 'both';
      const current = computeMetricsForSide(sideKey);
      nextMetricsMap[sideKey] = current;
      const prev = prevMetricsMap[sideKey];
      const deltaZero = prev
        ? current.rsvpYes === prev.rsvpYes &&
          current.rsvpDeclined === prev.rsvpDeclined &&
          current.pendingRequests === prev.pendingRequests &&
          current.pendingPhotos === prev.pendingPhotos
        : current.rsvpYes === 0 &&
          current.rsvpDeclined === 0 &&
          current.pendingRequests === 0 &&
          current.pendingPhotos === 0;

      if (deltaZero) {
        if (!sidesSeen.has(sideKey)) {
          sidesSeen.add(sideKey);
          skippedZeroDelta += 1;
        }
        continue;
      }

      if (!host.phoneE164) continue;
      const phoneE164 =
        normalizeToE164(host.phoneE164, resolveCountryIso2(wedding.venueCountry)) || host.phoneE164;
      const hostPortalUrl = wedding.customDomain
        ? `https://${wedding.customDomain}/host`
        : `https://weds.${APP_BASE_DOMAIN}/${wedding.subdomainSlug}/host`;

      const bodyText = `Daily Host Update (${wedding.title}): Confirmed Families: ${current.rsvpYes} | Regrets: ${current.rsvpDeclined} | Pending Guest Requests: ${current.pendingRequests} | Photos & Blessings Awaiting Review: ${current.pendingPhotos}. Open Host Lounge: ${hostPortalUrl}`;
      const idempotencyKey = `host_digest:${String(wedding._id)}:${String(host._id)}:${dateKey}`;

      try {
        await MessageJob.create({
          agencyId: wedding.agencyId,
          weddingId: wedding._id,
          recipientPhoneE164: phoneE164,
          recipientName: host.name || 'Wedding Host',
          idempotencyKey,
          triggerType: 'auto',
          autoStage: 'host_daily_digest',
          templateCategory: 'utility_template',
          templateName: 'tharo_wedding_utility_v1',
          resolvedBody: bodyText,
          templateVariables: [bodyText],
          portalLink: hostPortalUrl,
          scheduledFor: now,
          priority: 3,
          status: 'queued',
          isDemoSimulated: Boolean(wedding.isDemo),
        });
        digestsQueued += 1;
        sentAnySide = true;
      } catch (err: any) {
        if (err?.code !== 11000) throw err;
      }
    }

    if (sentAnySide || Object.keys(nextMetricsMap).length > 0) {
      wedding.dailyHostDigestLastSentDateKey = dateKey;
      wedding.dailyHostDigestLastMetrics = nextMetricsMap;
      wedding.markModified('dailyHostDigestLastMetrics');
      await wedding.save();
    }
  }

  return { scannedWeddings: weddings.length, digestsQueued, skippedZeroDelta };
}

/**
 * Optional Vendor Snapshots (T-24h / T-6h Caterer & T-24h Hotel Front-Desk).
 * Strictly zero guest PII — shares aggregate counts + read-only vendor link only.
 */
export async function triggerVendorSnapshotDispatch(input: {
  agencyId: string;
  weddingId: string;
  target: 'caterer_t24' | 'caterer_t6' | 'hotel_desk_t24';
  phoneE164?: string;
  hotelName?: string;
}) {
  const Wedding = getWeddingModelDef();
  const MessageJob = getMessageJobModel();
  const Room = getRoomModel();
  const wedding = await Wedding.findOne({ _id: input.weddingId, agencyId: input.agencyId });
  if (!wedding) throw new Error('Wedding not found.');

  const country = resolveCountryIso2(wedding.venueCountry);
  const rawPhone = String(
    input.phoneE164 || wedding.vendorSnapshots?.catererPhoneE164 || ''
  ).trim();
  const targetPhone = normalizeToE164(rawPhone, country) || rawPhone;
  if (!targetPhone) {
    throw new Error('Recipient WhatsApp phone number is required for vendor snapshot.');
  }

  let bodyText = '';
  let linkUrl = '';
  const windowHours = input.target === 'caterer_t6' ? 'T-6h' : 'T-24h';

  if (input.target === 'caterer_t24' || input.target === 'caterer_t6') {
    const { computeWeddingCateringSummary } = await import('./householdImportExportService');
    const summary = await computeWeddingCateringSummary(String(wedding._id));
    const catererToken = wedding.catererLinkToken || generateUrlToken(12);
    if (!wedding.catererLinkToken) {
      wedding.catererLinkToken = catererToken;
      wedding.catererLinkEnabled = true;
    }
    linkUrl = wedding.customDomain
      ? `https://${wedding.customDomain}/caterer?t=${encodeURIComponent(catererToken)}`
      : `https://weds.${APP_BASE_DOMAIN}/${wedding.subdomainSlug}/caterer?t=${encodeURIComponent(catererToken)}`;
    bodyText = `[${windowHours} Caterer Headcount — ${wedding.title}] Attending: ${summary.totalAttendingPax} (Maybe: ${summary.totalMaybePax}) | Pure Veg: ${summary.vegCount} | Jain: ${summary.jainCount} | Chauvihar: ${summary.chauviharCount} | Non-Veg: ${summary.nonVegCount} | Kids: ${summary.kidsCount}. Live sheet: ${linkUrl}`;
    if (input.target === 'caterer_t24') {
      wedding.vendorSnapshots = {
        ...(wedding.vendorSnapshots || {}),
        lastCatererT24SentKey: new Date().toISOString().slice(0, 13),
      };
    } else {
      wedding.vendorSnapshots = {
        ...(wedding.vendorSnapshots || {}),
        lastCatererT6SentKey: new Date().toISOString().slice(0, 13),
      };
    }
  } else {
    const links = Array.isArray(wedding.hotelDeskLinks) ? wedding.hotelDeskLinks : [];
    const matchedLink = input.hotelName
      ? links.find((l) => l.hotelName.toLowerCase() === input.hotelName!.trim().toLowerCase()) || links[0]
      : links[0];
    const targetHotel = matchedLink?.hotelName || input.hotelName || 'Host Hotel';
    const rooms = await Room.find({ weddingId: wedding._id, hotelName: targetHotel }).lean();
    const assignedRooms = rooms.filter((r: any) => r.assignedHouseholdId).length;
    const earlyCheckins = rooms.filter((r: any) => r.earlyArrivalReserved).length;
    linkUrl = matchedLink?.token
      ? wedding.customDomain
        ? `https://${wedding.customDomain}/hotel?t=${encodeURIComponent(matchedLink.token)}`
        : `https://weds.${APP_BASE_DOMAIN}/${wedding.subdomainSlug}/hotel?t=${encodeURIComponent(matchedLink.token)}`
      : buildGuestPortalUrl(wedding, 'hotel');
    bodyText = `[T-24h Hotel Desk — ${wedding.title} (${targetHotel})] Total Rooms: ${rooms.length} | Assigned Families: ${assignedRooms} | Early Check-Ins: ${earlyCheckins}. Desk sheet: ${linkUrl}`;
    wedding.vendorSnapshots = {
      ...(wedding.vendorSnapshots || {}),
      lastHotelT24SentKey: new Date().toISOString().slice(0, 13),
    };
  }

  wedding.markModified('vendorSnapshots');
  await wedding.save();

  const job = await MessageJob.create({
    agencyId: wedding.agencyId,
    weddingId: wedding._id,
    recipientPhoneE164: targetPhone,
    recipientName: input.target === 'hotel_desk_t24' ? 'Hotel Front Desk' : 'Wedding Caterer',
    idempotencyKey: `vendor_snap:${String(wedding._id)}:${input.target}:${Date.now()}:${generateUrlToken(4)}`,
    triggerType: 'manual_custom',
    autoStage: 'vendor_snapshot',
    templateCategory: 'utility_template',
    templateName: 'tharo_wedding_utility_v1',
    resolvedBody: bodyText,
    templateVariables: [bodyText],
    portalLink: linkUrl,
    scheduledFor: new Date(),
    priority: 2,
    status: 'queued',
    isDemoSimulated: Boolean(wedding.isDemo),
  });

  await dispatchDueWeddingMessageJobs(5, String(wedding._id)).catch(() => null);
  return { jobId: String(job._id), target: input.target, preview: bodyText, linkUrl };
}

export async function markWeddingHouseholdUnread(input: {
  agencyId: string;
  weddingId: string;
  householdId: string;
}) {
  if (!Types.ObjectId.isValid(input.householdId)) throw new Error('Invalid household ID.');
  const InboundReply = getInboundReplyModel();
  const latestInbound = await InboundReply.findOne({
    agencyId: input.agencyId,
    weddingId: input.weddingId,
    householdId: input.householdId,
    hiddenInCrm: { $ne: true },
    replyType: { $ne: 'reaction' },
  })
    .sort({ receivedAt: -1 })
    .select('_id')
    .lean();

  await Promise.all([
    getHouseholdModel().updateOne(
      { _id: input.householdId, agencyId: input.agencyId, weddingId: input.weddingId },
      { $set: { hasUnreviewedReply: true, chatResolved: false } }
    ),
    latestInbound?._id
      ? InboundReply.updateOne(
          { _id: latestInbound._id },
          { $set: { reviewStatus: 'unreviewed' } }
        )
      : Promise.resolve(null),
  ]);

  await emitWeddingDomainEvent({
    agencyId: input.agencyId,
    weddingId: input.weddingId,
    eventName: 'chat.message_updated',
    audience: 'planner',
    data: { householdId: input.householdId, markedUnread: true },
  }).catch(() => null);

  return { markedUnread: true };
}

export async function listScheduledWeddingMessages(input: {
  agencyId: string;
  weddingId: string;
  householdId?: string;
}) {
  const filter: Record<string, any> = {
    agencyId: input.agencyId,
    weddingId: input.weddingId,
    status: 'queued',
    hiddenInCrm: { $ne: true },
  };
  if (input.householdId && Types.ObjectId.isValid(input.householdId)) {
    filter.householdId = new Types.ObjectId(input.householdId);
  }
  const jobs = await getMessageJobModel()
    .find(filter)
    .sort({ scheduledFor: 1 })
    .limit(100)
    .select(
      '_id householdId recipientPhoneE164 recipientName templateName resolvedBody scheduledFor triggerType autoStage createdAt'
    )
    .lean();
  return { scheduledMessages: jobs };
}

export async function cancelScheduledWeddingMessage(input: {
  agencyId: string;
  weddingId: string;
  jobId: string;
}) {
  if (!Types.ObjectId.isValid(input.jobId)) {
    const err: any = new Error('Invalid scheduled message ID.');
    err.status = 400;
    throw err;
  }
  const cancelled = await getMessageJobModel()
    .findOneAndUpdate(
      {
        _id: input.jobId,
        agencyId: input.agencyId,
        weddingId: input.weddingId,
        status: 'queued',
      },
      { $set: { status: 'cancelled' } },
      { new: true }
    )
    .lean();

  if (!cancelled) {
    const err: any = new Error('Scheduled message was already sent or cancelled.');
    err.status = 409;
    throw err;
  }

  await emitWeddingDomainEvent({
    agencyId: input.agencyId,
    weddingId: input.weddingId,
    eventName: 'chat.message_updated',
    audience: 'planner',
    data: {
      jobId: String(cancelled._id),
      householdId: cancelled.householdId ? String(cancelled.householdId) : null,
      cancelledScheduled: true,
    },
  }).catch(() => null);

  return { cancelled: true, jobId: String(cancelled._id) };
}

export async function removeWeddingChatItem(input: {
  agencyId: string;
  weddingId: string;
  itemType: 'internal_note' | 'outbound' | 'inbound';
  itemId: string;
  householdId?: string;
}) {
  if (!Types.ObjectId.isValid(input.itemId)) {
    const err: any = new Error('Invalid message ID.');
    err.status = 400;
    throw err;
  }

  if (input.itemType === 'internal_note') {
    if (!input.householdId || !Types.ObjectId.isValid(input.householdId)) {
      const err: any = new Error('Household ID is required to delete an internal note.');
      err.status = 400;
      throw err;
    }
    const res = await getHouseholdModel().updateOne(
      { _id: input.householdId, agencyId: input.agencyId, weddingId: input.weddingId },
      { $pull: { internalChatNotes: { _id: new Types.ObjectId(input.itemId) } } }
    );
    if (!res.modifiedCount) {
      const err: any = new Error('Internal note not found.');
      err.status = 404;
      throw err;
    }
    await emitWeddingDomainEvent({
      agencyId: input.agencyId,
      weddingId: input.weddingId,
      eventName: 'chat.message_updated',
      audience: 'planner',
      data: { householdId: input.householdId, removedItemId: input.itemId, mode: 'deleted' },
    }).catch(() => null);
    return { mode: 'deleted' as const, itemId: input.itemId };
  }

  if (input.itemType === 'outbound') {
    const MessageJob = getMessageJobModel();
    const doc = await MessageJob.findOne({
      _id: input.itemId,
      agencyId: input.agencyId,
      weddingId: input.weddingId,
    }).lean();
    if (!doc) {
      const err: any = new Error('Message not found.');
      err.status = 404;
      throw err;
    }
    if (doc.status === 'queued') {
      const cancelled = await MessageJob.findOneAndUpdate(
        { _id: doc._id, status: 'queued' },
        { $set: { status: 'cancelled' } },
        { new: true }
      );
      if (!cancelled) {
        const err: any = new Error('Scheduled message was already dispatched.');
        err.status = 409;
        throw err;
      }
      await emitWeddingDomainEvent({
        agencyId: input.agencyId,
        weddingId: input.weddingId,
        eventName: 'chat.message_updated',
        audience: 'planner',
        data: {
          jobId: String(doc._id),
          householdId: doc.householdId ? String(doc.householdId) : null,
          removedItemId: String(doc._id),
          mode: 'deleted',
        },
      }).catch(() => null);
      return { mode: 'deleted' as const, itemId: String(doc._id) };
    }
    if (doc.status === 'failed') {
      await MessageJob.deleteOne({ _id: doc._id, status: 'failed' });
      await emitWeddingDomainEvent({
        agencyId: input.agencyId,
        weddingId: input.weddingId,
        eventName: 'chat.message_updated',
        audience: 'planner',
        data: {
          jobId: String(doc._id),
          householdId: doc.householdId ? String(doc.householdId) : null,
          removedItemId: String(doc._id),
          mode: 'deleted',
        },
      }).catch(() => null);
      return { mode: 'deleted' as const, itemId: String(doc._id) };
    }

    await MessageJob.updateOne({ _id: doc._id }, { $set: { hiddenInCrm: true } });
    await emitWeddingDomainEvent({
      agencyId: input.agencyId,
      weddingId: input.weddingId,
      eventName: 'chat.message_updated',
      audience: 'planner',
      data: {
        jobId: String(doc._id),
        householdId: doc.householdId ? String(doc.householdId) : null,
        removedItemId: String(doc._id),
        mode: 'hidden_in_crm',
      },
    }).catch(() => null);
    return { mode: 'hidden_in_crm' as const, itemId: String(doc._id) };
  }

  const inbound = await getInboundReplyModel().findOneAndUpdate(
    { _id: input.itemId, agencyId: input.agencyId },
    { $set: { hiddenInCrm: true } },
    { new: true }
  );
  if (!inbound) {
    const err: any = new Error('Inbound message not found.');
    err.status = 404;
    throw err;
  }
  await emitWeddingDomainEvent({
    agencyId: input.agencyId,
    weddingId: input.weddingId,
    eventName: 'chat.message_updated',
    audience: 'planner',
    data: {
      householdId: inbound.householdId ? String(inbound.householdId) : null,
      removedItemId: String(inbound._id),
      mode: 'hidden_in_crm',
    },
  }).catch(() => null);
  return { mode: 'hidden_in_crm' as const, itemId: String(inbound._id) };
}

export async function forwardWeddingChatMessage(input: {
  agencyId: string;
  weddingId: string;
  sourceText: string;
  targetHouseholdId?: string;
  targetPhoneE164?: string;
  senderName?: string;
}) {
  const cleanText = String(input.sourceText || '').trim();
  if (!cleanText) {
    const err: any = new Error('Forwarded message text is required.');
    err.status = 400;
    throw err;
  }

  const cutoff24h = Date.now() - 24 * 60 * 60 * 1000;
  let targetHousehold: any = null;
  if (input.targetHouseholdId) {
    targetHousehold = await getHouseholdModel()
      .findOne({ _id: input.targetHouseholdId, weddingId: input.weddingId, agencyId: input.agencyId })
      .select('_id primaryPhoneE164 lastInboundAt')
      .lean();
    if (!targetHousehold) {
      const err: any = new Error('Target family not found.');
      err.status = 404;
      throw err;
    }
  }

  const targetPhone = String(input.targetPhoneE164 || targetHousehold?.primaryPhoneE164 || '').trim();
  if (!targetPhone) {
    const err: any = new Error('Target family WhatsApp number is missing.');
    err.status = 400;
    throw err;
  }

  let is24hOpen = Boolean(
    targetHousehold?.lastInboundAt && new Date(targetHousehold.lastInboundAt).getTime() >= cutoff24h
  );
  if (!is24hOpen && !targetHousehold) {
    const last10 = targetPhone.replace(/\D/g, '').slice(-10);
    const recentUnlinked = await getInboundReplyModel().exists({
      agencyId: input.agencyId,
      receivedAt: { $gte: new Date(cutoff24h) },
      ...(last10
        ? { $or: [{ fromPhoneE164: targetPhone }, { fromPhoneE164: { $regex: `${last10}$` } }] }
        : { fromPhoneE164: targetPhone }),
    });
    is24hOpen = Boolean(recentUnlinked);
  }

  if (!is24hOpen) {
    const err: any = new Error(
      '24-hour WhatsApp window is closed for this family. Send an approved template instead.'
    );
    err.status = 400;
    throw err;
  }

  return sendWeddingDirectChatMessage({
    agencyId: input.agencyId,
    weddingId: input.weddingId,
    householdId: targetHousehold ? String(targetHousehold._id) : undefined,
    toPhoneE164: targetPhone,
    text: cleanText,
    senderName: input.senderName,
  });
}

export async function listWeddingChatSnippets(input: { agencyId: string; weddingId?: string }) {
  const rows = await getWeddingChatSnippetModel()
    .find({
      agencyId: input.agencyId,
      ...(input.weddingId
        ? { $or: [{ weddingId: null }, { weddingId: input.weddingId }] }
        : {}),
    })
    .sort({ title: 1 })
    .limit(100)
    .lean();
  return { snippets: rows };
}

export async function createWeddingChatSnippet(input: {
  agencyId: string;
  weddingId?: string;
  title: string;
  shortcut: string;
  body: string;
  category?: string;
  createdByUserId?: string;
}) {
  const cleanTitle = String(input.title || '').trim();
  const cleanShortcut = String(input.shortcut || '')
    .trim()
    .replace(/^\/+/, '')
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, '');
  const cleanBody = String(input.body || '').trim();
  if (!cleanTitle || !cleanShortcut || !cleanBody) {
    throw new Error('Title, slash shortcut (letters/numbers), and message body are required.');
  }

  const doc = await getWeddingChatSnippetModel().findOneAndUpdate(
    { agencyId: input.agencyId, shortcut: cleanShortcut },
    {
      $set: {
        weddingId: input.weddingId ? new Types.ObjectId(input.weddingId) : null,
        title: cleanTitle.slice(0, 80),
        shortcut: cleanShortcut.slice(0, 32),
        body: cleanBody.slice(0, 2000),
        category: String(input.category || 'general').trim().slice(0, 40) || 'general',
        createdByUserId: input.createdByUserId ? new Types.ObjectId(input.createdByUserId) : undefined,
      },
    },
    { upsert: true, new: true }
  );
  return { snippet: doc };
}

export async function deleteWeddingChatSnippet(input: { agencyId: string; snippetId: string }) {
  if (!Types.ObjectId.isValid(input.snippetId)) throw new Error('Invalid snippet ID.');
  await getWeddingChatSnippetModel().deleteOne({
    _id: input.snippetId,
    agencyId: input.agencyId,
  });
  return { deleted: true, snippetId: input.snippetId };
}

/**
 * Unified Wedding OS WABA Reminder & Driver Dispatch Preview / Send (`Pickups & Vehicles`).
 * Dispatches strictly through the planner's configured Wedding OS WABA number with
 * 24h free-window optimization, opt-out exclusion, declined exclusion, and honest fallback metadata.
 */
export async function previewOrDispatchPickupWaba(input: {
  agencyId: string;
  weddingId: string;
  mode: 'travel_reminder' | 'driver_card';
  direction?: 'arrival' | 'departure';
  batchId?: string;
  householdIds?: string[];
  customMessage?: string;
  send: boolean;
}) {
  const [Wedding, Agency, Household, TravelBatch] = [
    getWeddingModelDef(),
    getWeddingAgencyModel(),
    getHouseholdModel(),
    getTravelBatchModel(),
  ];
  const [wedding, agency] = await Promise.all([
    Wedding.findOne({ _id: input.weddingId, agencyId: input.agencyId }).lean(),
    Agency.findById(input.agencyId).lean(),
  ]);
  if (!wedding) {
    const err: any = new Error('Wedding not found.');
    err.status = 404;
    throw err;
  }

  const effectiveWaba = resolveEffectiveWabaForWedding(agency, wedding);
  const wabaConnected = Boolean(
    effectiveWaba.connectionStatus === 'connected' &&
      effectiveWaba.phoneNumberId &&
      (effectiveWaba.accessToken || wedding.isDemo)
  );
  const venueTz = (wedding as any).venueTimezone || 'Asia/Kolkata';
  const dirLabel = input.direction === 'departure' ? 'return airport/station drop-off' : 'airport/station pickup';

  let targetHouseholdIds: string[] = [];
  let messageTemplate = String(input.customMessage || '').trim();
  let campaignTitle = 'Travel Details Reminder';
  let autoStage: MessageJobAutoStage = 'travel_nudge';

  if (input.mode === 'driver_card') {
    if (!input.batchId || !Types.ObjectId.isValid(input.batchId)) {
      const err: any = new Error('Valid vehicle ID is required.');
      err.status = 400;
      throw err;
    }
    const batch = await TravelBatch.findOne({
      _id: input.batchId,
      agencyId: input.agencyId,
      weddingId: input.weddingId,
    }).lean();
    if (!batch) {
      const err: any = new Error('Vehicle not found.');
      err.status = 404;
      throw err;
    }
    const rawIds: string[] = Array.from(
      new Set((batch.memberStops || []).map((s: any) => String(s.householdId)).filter(Boolean))
    );
    targetHouseholdIds =
      Array.isArray(input.householdIds) && input.householdIds.length > 0
        ? rawIds.filter((id) => input.householdIds!.map(String).includes(id))
        : rawIds;

    if (!messageTemplate) {
      const driverStr =
        batch.driverName && !/^unassigned/i.test(batch.driverName)
          ? `${batch.driverName}${batch.driverPhoneE164 ? ` (${batch.driverPhoneE164})` : ''}`
          : 'Chauffeur (to be confirmed)';
      const vehicleDesc = [batch.vehicleLabel || batch.batchLabel, batch.vehiclePlate]
        .filter(Boolean)
        .join(' · ');
      let timeText = '';
      if (batch.windowStart) {
        try {
          timeText = new Intl.DateTimeFormat('en-IN', {
            timeZone: venueTz,
            day: '2-digit',
            month: 'short',
            hour: 'numeric',
            minute: '2-digit',
            hour12: true,
          }).format(new Date(batch.windowStart));
        } catch {
          timeText = '';
        }
      }
      messageTemplate = [
        `{{greeting}} Here are your ${batch.direction === 'departure' ? 'drop-off' : 'pickup'} vehicle details:`,
        `Vehicle: ${vehicleDesc}`,
        `Driver: ${driverStr}`,
        `Pickup Point: ${batch.pickupGate || 'Main Arrival Gate'}`,
        timeText ? `Scheduled Time: ${timeText} (${venueTz})` : '',
        `View stay & itinerary anytime: {{portal_link}}`,
      ]
        .filter(Boolean)
        .join('\n');
    }
    campaignTitle = `Driver Card · ${batch.vehicleLabel || batch.batchLabel}`;
    autoStage = 'custom_group';
  } else {
    const queryFilter: Record<string, any> = {
      weddingId: wedding._id,
      agencyId: input.agencyId,
    };
    if (Array.isArray(input.householdIds) && input.householdIds.length > 0) {
      queryFilter._id = {
        $in: input.householdIds.filter((id) => Types.ObjectId.isValid(id)).map((id) => new Types.ObjectId(id)),
      };
    }
    const candidates = await Household.find(queryFilter)
      .select('_id rsvpStatus needsPickup whatsappOptOut members.travelLegs')
      .lean();
    const { normalizeNeedsPickup, normalizeRsvpStatus } = await import('../utils/weddingStatusCanonical');
    const explicitSelection = Array.isArray(input.householdIds) && input.householdIds.length > 0;
    const dirTarget = input.direction === 'departure' ? 'departure' : 'arrival';
    targetHouseholdIds = candidates
      .filter((hh: any) => {
        if (normalizeRsvpStatus(hh.rsvpStatus) === 'declined') return false;
        const np = normalizeNeedsPickup(hh.needsPickup);
        if (!explicitSelection && (np === 'self_arranged' || np === 'not_needed')) return false;
        if (explicitSelection) return true;
        const hasDirLeg = (hh.members || []).some((m: any) =>
          (m.travelLegs || []).some(
            (l: any) => (l.direction || 'arrival') === dirTarget && Boolean(l.arrivalTime || l.departureTime)
          )
        );
        return !hasDirLeg && np === 'yes';
      })
      .map((hh: any) => String(hh._id));

    if (!messageTemplate) {
      messageTemplate =
        `{{greeting}} We are finalizing your ${dirLabel}. ` +
        `Please share your flight or train timing (or simply reply here with your ticket PDF/photo): {{portal_link}}`;
    }
  }

  if (targetHouseholdIds.length === 0) {
    return {
      wabaConnected,
      isDemo: Boolean(wedding.isDemo),
      senderLabel: effectiveWaba.label,
      senderPhoneDisplay: effectiveWaba.displayPhoneNumber || '',
      senderMode: effectiveWaba.senderMode,
      totalRecipients: 0,
      householdCount: 0,
      free24hCount: 0,
      utilityTemplateCount: 0,
      skippedOptOutCount: 0,
      queuedCount: 0,
      dedupedCount: 0,
      dispatched: false,
      messagePreview: messageTemplate,
      samplePreviews: [],
      targets: [],
    };
  }

  const preview = await previewCustomGroupDispatch({
    agencyId: input.agencyId,
    weddingId: input.weddingId,
    audienceMode: 'household',
    messageTemplate,
    householdIds: targetHouseholdIds,
  });

  if (!input.send) {
    return {
      wabaConnected,
      isDemo: Boolean(wedding.isDemo),
      senderLabel: effectiveWaba.label,
      senderPhoneDisplay: effectiveWaba.displayPhoneNumber || '',
      senderMode: effectiveWaba.senderMode,
      totalRecipients: preview.totalRecipients,
      householdCount: preview.householdCount,
      free24hCount: preview.free24hCount,
      utilityTemplateCount: preview.utilityTemplateCount,
      skippedOptOutCount: preview.skippedCounts.gate0,
      queuedCount: 0,
      dedupedCount: 0,
      dispatched: false,
      messagePreview: messageTemplate,
      samplePreviews: preview.samplePreviews,
      targets: preview.targets,
    };
  }

  if (!wabaConnected) {
    const err: any = new Error(
      'Wedding OS WhatsApp Business number is not connected. Connect WABA under Connectors or use Quick Copy / Personal WhatsApp fallback.'
    );
    err.status = 409;
    err.code = 'WABA_NOT_CONNECTED';
    throw err;
  }

  const campaignId = `pickup_${input.mode}_${Date.now().toString(36)}_${generateUrlToken(3)}`;
  const queueRes = await queueCustomGroupDispatch({
    agencyId: input.agencyId,
    weddingId: input.weddingId,
    campaignId,
    campaignTitle,
    pricingCategory: 'UTILITY',
    audienceMode: 'household',
    messageTemplate,
    householdIds: targetHouseholdIds,
    autoStage,
  });

  await dispatchDueWeddingMessageJobs(50, String(wedding._id)).catch(() => null);

  return {
    wabaConnected: true,
    isDemo: Boolean(wedding.isDemo),
    senderLabel: effectiveWaba.label,
    senderPhoneDisplay: effectiveWaba.displayPhoneNumber || '',
    senderMode: effectiveWaba.senderMode,
    campaignId,
    totalRecipients: preview.totalRecipients,
    householdCount: preview.householdCount,
    free24hCount: preview.free24hCount,
    utilityTemplateCount: preview.utilityTemplateCount,
    skippedOptOutCount: preview.skippedCounts.gate0,
    queuedCount: queueRes.queuedCount,
    dedupedCount: queueRes.dedupedCount,
    dispatched: true,
    messagePreview: messageTemplate,
    samplePreviews: preview.samplePreviews,
    targets: preview.targets,
  };
}
