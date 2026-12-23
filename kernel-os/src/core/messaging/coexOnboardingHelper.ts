import axios from 'axios';
import mongoose from 'mongoose';
import Tenant, {
  ChannelHealthStatus,
  invalidateTenantCache,
  isCoexConnectionMode,
} from '../tenant/Tenant';
import ScheduledMessage, { IScheduledMessage } from '../queue/ScheduledMessage';
import { resolveChannelAccessToken } from '../security/secretCrypto';
import { broadcastRealtimeEvent } from '../events/pusherService';
import { acquireLock, releaseLock } from '../resilience/redisClient';
import { systemLogService } from '../logging';

export const META_GRAPH_VERSION = (process.env.META_GRAPH_API_VERSION || 'v24.0').trim() || 'v24.0';
export const COEX_SUBSCRIBED_FIELDS = [
  'messages',
  'history',
  'smb_app_state_sync',
  'smb_message_echoes',
  'account_update',
  'message_template_status_update',
  'template_category_update',
  'phone_number_quality_update',
  'phone_number_name_update',
  'business_capability_update',
  'user_id_update',
] as const;

export interface MetaPhoneNode {
  id: string;
  display_phone_number?: string;
  quality_rating?: string;
  throughput?: { level?: string };
  platform_type?: string;
  is_on_biz_app?: boolean;
  status?: string;
  code_verification_status?: string;
  verified_name?: string;
}

export interface EmbeddedSignupSessionMeta {
  sessionId?: string;
  wabaId?: string;
  phoneNumberId?: string;
  messagingAccountIds?: string[];
  isOnBizApp?: boolean;
  event?: string;
}

export function normalizeEmbeddedSignupSessionMeta(
  raw?: Record<string, any> | null
): EmbeddedSignupSessionMeta | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const rawAccounts =
    raw.messagingAccountIds ??
    raw.messaging_account_ids ??
    raw.primary_waac_ids ??
    raw.primaryWaacIds;
  const messagingAccountIds = Array.isArray(rawAccounts)
    ? rawAccounts.map((v) => String(v || '').trim()).filter(Boolean)
    : undefined;
  const sessionIdRaw = raw.sessionId ?? raw.session_id;
  const wabaIdRaw = raw.wabaId ?? raw.waba_id;
  const phoneNumberIdRaw = raw.phoneNumberId ?? raw.phone_number_id;
  const isOnBizAppRaw = raw.isOnBizApp ?? raw.is_on_biz_app;
  const eventRaw = raw.event;
  return {
    sessionId: typeof sessionIdRaw === 'string' && sessionIdRaw.trim() ? sessionIdRaw.trim() : undefined,
    wabaId:
      typeof wabaIdRaw === 'string' && wabaIdRaw.trim()
        ? wabaIdRaw.trim()
        : messagingAccountIds?.[0],
    phoneNumberId:
      typeof phoneNumberIdRaw === 'string' && phoneNumberIdRaw.trim()
        ? phoneNumberIdRaw.trim()
        : undefined,
    messagingAccountIds,
    isOnBizApp: typeof isOnBizAppRaw === 'boolean' ? isOnBizAppRaw : undefined,
    event: typeof eventRaw === 'string' && eventRaw.trim() ? eventRaw.trim() : undefined,
  };
}

export interface ExchangedMetaSignupResult {
  accessToken: string;
  targetWabaId: string;
  primaryPhone: MetaPhoneNode;
  detectedMode: 'coex' | 'cloud_api';
  webhookSubscribed: boolean;
  subscribedWithExplicitFields: boolean;
  tokenExpiresAt: number;
  hasManagementScope: boolean;
  hasMessagingScope: boolean;
  cloudApiRegisterSkippedReason?: string;
}

export function detectConnectionModeFromMeta(
  phoneObj?: MetaPhoneNode | null,
  sessionMeta?: EmbeddedSignupSessionMeta | null
): 'coex' | 'cloud_api' {
  if (sessionMeta?.isOnBizApp === true) return 'coex';
  if (
    String(sessionMeta?.event || '')
      .trim()
      .toUpperCase() === 'FINISH_WHATSAPP_BUSINESS_APP_ONBOARDING'
  ) {
    return 'coex';
  }
  const platform = String(phoneObj?.platform_type || '')
    .trim()
    .toUpperCase();
  if (platform === 'SMB' || platform === 'WHATSAPP_BUSINESS_APP') {
    return 'coex';
  }
  if (phoneObj?.is_on_biz_app === true) {
    return 'coex';
  }
  return 'cloud_api';
}

/**
 * Subscribe app webhooks to a WABA, sending explicit `subscribed_fields` for Coex + messaging,
 * and gracefully falling back to `{}` if Meta Graph returns `#100` (fields bound in App Dashboard).
 */
export async function subscribeMetaWabaApps(
  wabaId: string,
  accessToken: string
): Promise<{ subscribed: boolean; usedFallbackEmptyBody: boolean }> {
  const url = `https://graph.facebook.com/${META_GRAPH_VERSION}/${encodeURIComponent(wabaId)}/subscribed_apps`;
  const headers = { Authorization: `Bearer ${accessToken}` };

  try {
    await axios.post(
      url,
      { subscribed_fields: [...COEX_SUBSCRIBED_FIELDS] },
      { headers, timeout: 10000 }
    );
    return { subscribed: true, usedFallbackEmptyBody: false };
  } catch (err: any) {
    const graphErr = err?.response?.data?.error;
    const code = Number(graphErr?.code || 0);
    if (code === 100) {
      console.warn(
        `[Meta SubscribedApps] WABA ${wabaId} returned #100 on subscribed_fields (${graphErr?.message || 'Invalid parameter'}); retrying app-dashboard default subscription fallback.`
      );
      const fallbackRes = await axios.post(url, {}, { headers, timeout: 10000 });
      console.info(
        `[Meta SubscribedApps] WABA ${wabaId} fallback subscribed_apps response:`,
        fallbackRes.data
      );
      return { subscribed: true, usedFallbackEmptyBody: true };
    }
    throw err;
  }
}

/**
 * Exchanges Embedded Signup OAuth code, verifies scopes & token expiry, resolves WABA + Phone,
 * detects Coexistence vs Cloud API automatically, and subscribes WABA webhooks.
 * NEVER calls `POST /{phone_number_id}/register` on Coexistence channels.
 */
export async function exchangeEmbeddedSignupOAuth(params: {
  code: string;
  appId: string;
  appSecret: string;
  sessionMeta?: EmbeddedSignupSessionMeta | null;
}): Promise<ExchangedMetaSignupResult> {
  const { code, appId, appSecret, sessionMeta } = params;

  const tokenRes = await axios.get(
    `https://graph.facebook.com/${META_GRAPH_VERSION}/oauth/access_token`,
    {
      params: { client_id: appId, client_secret: appSecret, code },
      timeout: 12000,
    }
  );
  const accessToken = String(tokenRes.data?.access_token || '').trim();
  if (!accessToken) {
    throw new Error('Failed to obtain access token from Meta OAuth code.');
  }

  const debugRes = await axios.get(
    `https://graph.facebook.com/${META_GRAPH_VERSION}/debug_token`,
    {
      params: { input_token: accessToken, access_token: `${appId}|${appSecret}` },
      timeout: 10000,
    }
  );

  const debugData = debugRes.data?.data || {};
  const tokenExpiresAt = Number(debugData.expires_at ?? 0);
  if (tokenExpiresAt !== 0) {
    console.warn(
      `[Meta Token Warning] Embedded Signup issued an expiring token (expires_at=${tokenExpiresAt}) rather than a permanent System User token (expires_at=0).`
    );
  }

  const granularScopes = Array.isArray(debugData.granular_scopes)
    ? debugData.granular_scopes
    : [];
  const mgmtScope = granularScopes.find(
    (s: any) => s.scope === 'whatsapp_business_management'
  );
  const msgScope = granularScopes.find(
    (s: any) => s.scope === 'whatsapp_business_messaging'
  );
  const hasManagementScope = Boolean(mgmtScope);
  const hasMessagingScope = Boolean(msgScope);

  if (!hasMessagingScope) {
    console.warn(
      `[Meta Scope Warning] whatsapp_business_messaging not listed in debug_token granular_scopes (sessionId=${sessionMeta?.sessionId || 'none'}).`
    );
  }

  const candidateWabaIds: string[] = Array.from(
    new Set(
      [
        sessionMeta?.wabaId,
        ...(Array.isArray(sessionMeta?.messagingAccountIds)
          ? sessionMeta!.messagingAccountIds!
          : []),
        ...(Array.isArray(mgmtScope?.target_ids) ? mgmtScope.target_ids : []),
        ...(Array.isArray(msgScope?.target_ids) ? msgScope.target_ids : []),
      ]
        .map((v) => (typeof v === 'string' ? v.trim() : ''))
        .filter(Boolean)
    )
  );

  const targetWabaId = candidateWabaIds[0];
  if (!targetWabaId) {
    throw new Error('No WhatsApp Business Account (WABA) permission granted during Embedded Signup.');
  }

  const phoneRes = await axios.get(
    `https://graph.facebook.com/${META_GRAPH_VERSION}/${encodeURIComponent(targetWabaId)}/phone_numbers`,
    {
      params: {
        fields: 'id,display_phone_number,quality_rating,throughput,platform_type,is_on_biz_app,status,code_verification_status,verified_name',
      },
      headers: { Authorization: `Bearer ${accessToken}` },
      timeout: 10000,
    }
  );
  const phones: MetaPhoneNode[] = Array.isArray(phoneRes.data?.data)
    ? phoneRes.data.data
    : [];
  if (phones.length === 0) {
    throw new Error(`No phone numbers found under WABA ${targetWabaId}.`);
  }

  const primaryPhone =
    (sessionMeta?.phoneNumberId
      ? phones.find((p) => p.id === sessionMeta.phoneNumberId)
      : undefined) || phones[0];

  const detectedMode = detectConnectionModeFromMeta(primaryPhone, sessionMeta);
  const subRes = await subscribeMetaWabaApps(targetWabaId, accessToken);

  // For brand-new Cloud API (non-CoEx) numbers still pending registration, best-effort register with Meta PIN.
  // NEVER call /register on WhatsApp Business App Coexistence (coex) numbers.
  const rawPhoneStatus = String(primaryPhone.status || '').trim().toUpperCase();
  let cloudApiRegisterSkippedReason: string | undefined;
  if (detectedMode === 'cloud_api' && rawPhoneStatus && rawPhoneStatus !== 'CONNECTED') {
    const rawPin = (process.env.META_CLOUD_API_PIN || '').trim();
    const isValidPin = /^\d{6}$/.test(rawPin);
    if (!isValidPin && process.env.NODE_ENV === 'production') {
      cloudApiRegisterSkippedReason =
        'META_CLOUD_API_PIN is missing or not a valid 6-digit PIN; skipped automatic Cloud API /register in production.';
      console.error(
        `[Meta Cloud API Register Skipped] Phone ${primaryPhone.id} (${rawPhoneStatus}): ${cloudApiRegisterSkippedReason}`
      );
    } else {
      const cloudApiPin = isValidPin ? rawPin : '123456';
      if (!isValidPin) {
        console.warn(
          `[Meta Cloud API Register Notice] META_CLOUD_API_PIN unset/invalid in ${process.env.NODE_ENV || 'development'}; using non-production fallback PIN.`
        );
      }
      try {
        await axios.post(
          `https://graph.facebook.com/${META_GRAPH_VERSION}/${encodeURIComponent(primaryPhone.id)}/register`,
          { messaging_product: 'whatsapp', pin: cloudApiPin },
          {
            headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
            timeout: 10000,
          }
        );
      } catch (regErr: any) {
        const regMsg = regErr?.response?.data?.error?.message || regErr?.message || 'Registration skipped';
        console.warn(`[Meta Cloud API Register Notice] Phone ${primaryPhone.id} (${rawPhoneStatus}):`, regMsg);
      }
    }
  }

  console.info(
    `[Meta Embedded Signup] session=${sessionMeta?.sessionId || 'n/a'} event=${sessionMeta?.event || 'FINISH'} waba=${targetWabaId} phone=${primaryPhone.id} mode=${detectedMode} mgmt=${hasManagementScope} msg=${hasMessagingScope}`
  );

  return {
    accessToken,
    targetWabaId,
    primaryPhone,
    detectedMode,
    webhookSubscribed: subRes.subscribed,
    subscribedWithExplicitFields: !subRes.usedFallbackEmptyBody,
    tokenExpiresAt,
    hasManagementScope,
    hasMessagingScope,
    ...(cloudApiRegisterSkippedReason ? { cloudApiRegisterSkippedReason } : {}),
  };
}

/**
 * Triggers Meta Contacts and Chat History Sync for Coexistence numbers via `POST /{phone_number_id}/smb_app_data`.
 * Must include `messaging_product: "whatsapp"`. Handles error `2593109` (declined in phone app) cleanly.
 */
export async function triggerCoexSmbAppDataSync(
  phoneNumberId: string,
  accessToken: string
): Promise<{
  outcome: 'requested' | 'declined' | 'retryable_error';
  errorCode?: number;
  message?: string;
}> {
  const url = `https://graph.facebook.com/${META_GRAPH_VERSION}/${encodeURIComponent(phoneNumberId)}/smb_app_data`;
  const headers = {
    Authorization: `Bearer ${accessToken}`,
    'Content-Type': 'application/json',
  };

  for (const syncType of ['smb_app_state_sync', 'history'] as const) {
    try {
      await axios.post(
        url,
        { messaging_product: 'whatsapp', sync_type: syncType },
        { headers, timeout: 12000 }
      );
    } catch (err: any) {
      const graphErr = err?.response?.data?.error;
      const code = Number(graphErr?.code || 0);
      const subcode = Number(graphErr?.error_subcode || 0);
      const msg = String(graphErr?.message || err?.message || 'SMB app data sync failed');

      if (code === 2593109 || subcode === 2593109) {
        return { outcome: 'declined', errorCode: 2593109, message: msg };
      }

      return { outcome: 'retryable_error', errorCode: code || undefined, message: msg };
    }
  }

  return { outcome: 'requested' };
}

/**
 * Enqueues a durable Mongo `ScheduledMessage` job that runs `POST /{phone_number_id}/smb_app_data`
 * retrying every 15m up to 20h (safe when BULLMQ_ENABLED=false on free tiers).
 */
export async function scheduleCoexHistorySyncJob(params: {
  tenantId: mongoose.Types.ObjectId | string;
  channelId: string;
  phoneNumberId: string;
  delayMs?: number;
}): Promise<IScheduledMessage> {
  const tenantObjId =
    typeof params.tenantId === 'string'
      ? new mongoose.Types.ObjectId(params.tenantId)
      : params.tenantId;

  await ScheduledMessage.updateMany(
    {
      tenantId: tenantObjId,
      channelPhoneNumberId: params.phoneNumberId,
      jobType: 'coex_history_sync',
      status: 'pending',
    },
    { $set: { status: 'cancelled', executedAt: new Date() } }
  );

  return ScheduledMessage.create({
    tenantId: tenantObjId,
    channelPhoneNumberId: params.phoneNumberId,
    recipientPhone: params.phoneNumberId,
    jobType: 'coex_history_sync',
    priority: 2,
    scheduledAt: new Date(Date.now() + (params.delayMs ?? 3000)),
    status: 'pending',
    attempts: 0,
    maxAttempts: 80, // 80 * 15m = 20h retry ceiling inside Meta's 24h onboarding window
    payload: {
      channelId: params.channelId,
    },
  });
}

/**
 * Executes a claimed `coex_history_sync` ScheduledMessage job cleanly inside dispatchEngine.
 */
export async function executeCoexHistorySyncJob(
  lockedJob: IScheduledMessage
): Promise<{ outcome: 'sent' | 'deferred' | 'cancelled' | 'failed'; error?: string }> {
  const tenant = await Tenant.findById(lockedJob.tenantId);
  const channel = tenant?.channels?.find(
    (c) => c.phoneNumberId === lockedJob.channelPhoneNumberId
  );

  if (!tenant || !channel || !isCoexConnectionMode(channel.connectionMode)) {
    lockedJob.status = 'cancelled';
    lockedJob.lockedAt = undefined;
    lockedJob.executedAt = new Date();
    await lockedJob.save();
    return { outcome: 'cancelled' };
  }

  if (channel.historySyncStatus === 'completed' || channel.historySyncStatus === 'declined') {
    lockedJob.status = 'sent';
    lockedJob.lockedAt = undefined;
    lockedJob.executedAt = new Date();
    await lockedJob.save();
    return { outcome: 'sent' };
  }

  // Respect Meta's 24h onboarding window for triggering smb_app_data
  const connectedAtMs = channel.connectedAt ? new Date(channel.connectedAt).getTime() : lockedJob.createdAt.getTime();
  if (Date.now() - connectedAtMs > 24 * 60 * 60 * 1000) {
    channel.historySyncStatus = 'failed';
    await tenant.save();
    await invalidateTenantCache(tenant).catch(() => {});
    lockedJob.status = 'failed';
    lockedJob.lockedAt = undefined;
    lockedJob.lastError = '24-hour Meta Coex history sync window elapsed.';
    lockedJob.executedAt = new Date();
    await lockedJob.save();
    return { outcome: 'failed', error: lockedJob.lastError };
  }

  const token = resolveChannelAccessToken(channel);
  if (!token) {
    lockedJob.status = 'failed';
    lockedJob.lockedAt = undefined;
    lockedJob.lastError = 'Channel access token missing or could not be decrypted.';
    lockedJob.executedAt = new Date();
    await lockedJob.save();
    return { outcome: 'failed', error: lockedJob.lastError };
  }

  const syncRes = await triggerCoexSmbAppDataSync(channel.phoneNumberId, token);

  if (syncRes.outcome === 'declined') {
    channel.historySyncRequestedAt = channel.historySyncRequestedAt || new Date();
    channel.historySyncStatus = 'declined';
    await tenant.save();
    await invalidateTenantCache(tenant).catch(() => {});
    await broadcastRealtimeEvent(tenant._id.toString(), 'channel:health_updated', {
      channelId: channel.channelId,
      phoneNumberId: channel.phoneNumberId,
      historySyncStatus: 'declined',
    });

    lockedJob.status = 'cancelled';
    lockedJob.lockedAt = undefined;
    lockedJob.lastError = syncRes.message || 'Meta 2593109: History sharing declined in app';
    lockedJob.executedAt = new Date();
    await lockedJob.save();
    return { outcome: 'cancelled' };
  }

  if (syncRes.outcome === 'requested') {
    channel.historySyncRequestedAt = new Date();
    channel.historySyncStatus = 'in_progress';
    await tenant.save();
    await invalidateTenantCache(tenant).catch(() => {});
    await broadcastRealtimeEvent(tenant._id.toString(), 'channel:health_updated', {
      channelId: channel.channelId,
      phoneNumberId: channel.phoneNumberId,
      historySyncStatus: 'in_progress',
      historySyncRequestedAt: channel.historySyncRequestedAt,
    });

    lockedJob.status = 'sent';
    lockedJob.lockedAt = undefined;
    lockedJob.executedAt = new Date();
    await lockedJob.save();
    return { outcome: 'sent' };
  }

  lockedJob.attempts += 1;
  lockedJob.lockedAt = undefined;
  lockedJob.lastError = syncRes.message || 'Retryable Meta smb_app_data error';

  if (lockedJob.attempts >= lockedJob.maxAttempts) {
    channel.historySyncStatus = 'failed';
    await tenant.save();
    await invalidateTenantCache(tenant).catch(() => {});
    lockedJob.status = 'failed';
    lockedJob.executedAt = new Date();
    await lockedJob.save();
    return { outcome: 'failed', error: lockedJob.lastError };
  }

  lockedJob.status = 'pending';
  lockedJob.scheduledAt = new Date(Date.now() + 15 * 60 * 1000);
  await lockedJob.save();
  return { outcome: 'deferred', error: lockedJob.lastError };
}

/**
 * Updates channel health status (`needs_reauth`, `disconnected`, `active`), invalidates cache,
 * and pushes realtime `channel:health_updated` telemetry.
 */
export async function updateChannelHealthState(
  tenantId: string,
  phoneNumberId: string,
  updates: {
    healthStatus: ChannelHealthStatus;
    coexStatus?: 'active' | 'pending_qr' | 'disconnected';
    lastAppActivityAt?: Date;
  }
): Promise<void> {
  const setFields: Record<string, unknown> = {
    'channels.$.healthStatus': updates.healthStatus,
  };
  if (updates.coexStatus) setFields['channels.$.coexStatus'] = updates.coexStatus;
  if (updates.lastAppActivityAt) setFields['channels.$.lastAppActivityAt'] = updates.lastAppActivityAt;

  const tenant = await Tenant.findOneAndUpdate(
    { _id: tenantId, 'channels.phoneNumberId': phoneNumberId },
    { $set: setFields },
    { new: true }
  );
  if (!tenant) return;

  await invalidateTenantCache(tenant).catch(() => {});
  const ch = tenant.channels.find((c) => c.phoneNumberId === phoneNumberId);
  if (ch) {
    await broadcastRealtimeEvent(tenant._id.toString(), 'channel:health_updated', {
      channelId: ch.channelId,
      phoneNumberId: ch.phoneNumberId,
      healthStatus: ch.healthStatus,
      coexStatus: ch.coexStatus,
      historySyncStatus: ch.historySyncStatus,
      lastAppActivityAt: ch.lastAppActivityAt,
    }).catch(() => {});
  }
}

let lastCoexHealthSweepDate = '';

export interface CoexHealthSweepResult {
  skipped?: boolean;
  scannedTenants: number;
  warningCount: number;
  criticalCount: number;
  needsReauthCount: number;
}

/**
 * Daily Coexistence Health & 14-Day App Activity Sweep (at most once per UTC day unless forced):
 * - Emits warning banner alert at Day 11 (`>= 11 days` since lastAppActivityAt / connectedAt)
 * - Emits critical alert at Day 14 (`>= 14 days`) urging phone app open to avoid Meta Coex unlink
 * - Emits `channel:health_updated` for any channel flagged `needs_reauth` (Meta 190)
 */
export async function sweepCoexChannelHealthAndActivity(
  now: Date = new Date(),
  opts: { force?: boolean } = {}
): Promise<CoexHealthSweepResult> {
  const utcDayKey = now.toISOString().slice(0, 10);
  if (!opts.force && lastCoexHealthSweepDate === utcDayKey) {
    return { skipped: true, scannedTenants: 0, warningCount: 0, criticalCount: 0, needsReauthCount: 0 };
  }

  let lockToken: string | null = null;
  if (!opts.force) {
    lockToken = await acquireLock(`lock:coex_health_sweep:${utcDayKey}`, 20 * 3600).catch(() => null);
    if (!lockToken) {
      return { skipped: true, scannedTenants: 0, warningCount: 0, criticalCount: 0, needsReauthCount: 0 };
    }
  }

  const DAY_MS = 24 * 60 * 60 * 1000;
  let scannedTenants = 0;
  let warningCount = 0;
  let criticalCount = 0;
  let needsReauthCount = 0;

  try {
    const tenants = await Tenant.find({
      active: { $ne: false },
      channels: {
        $elemMatch: {
          $or: [
            { connectionMode: { $in: ['coex', 'coexistence'] } },
            { healthStatus: 'needs_reauth' },
          ],
        },
      },
    })
      .select('_id slug name channels')
      .lean();

    for (const t of tenants as any[]) {
      scannedTenants += 1;
      for (const ch of t.channels || []) {
        if (ch.healthStatus === 'needs_reauth') {
          needsReauthCount += 1;
          await broadcastRealtimeEvent(String(t._id), 'channel:health_updated', {
            channelId: ch.channelId,
            phoneNumberId: ch.phoneNumberId,
            label: ch.label,
            displayPhoneNumber: ch.displayPhoneNumber,
            healthStatus: 'needs_reauth',
            coexStatus: ch.coexStatus || 'active',
            severity: 'critical',
            message: `Re-authenticate ${ch.label || ch.displayPhoneNumber} in Settings > Integrations (Meta OAuth 190).`,
          }).catch(() => {});
        }

        if (!isCoexConnectionMode(ch.connectionMode) || ch.healthStatus === 'disconnected') {
          continue;
        }

        const activityRef = ch.lastAppActivityAt || ch.connectedAt;
        if (!activityRef) continue;
        const elapsedMs = now.getTime() - new Date(activityRef).getTime();
        const daysInactive = Math.floor(elapsedMs / DAY_MS);

        if (daysInactive >= 14) {
          criticalCount += 1;
          await broadcastRealtimeEvent(String(t._id), 'channel:coex_health_warning', {
            severity: 'critical',
            channelId: ch.channelId,
            phoneNumberId: ch.phoneNumberId,
            label: ch.label,
            displayPhoneNumber: ch.displayPhoneNumber,
            daysInactive,
            lastAppActivityAt: ch.lastAppActivityAt || ch.connectedAt,
            message: `Open WhatsApp Business App on ${ch.displayPhoneNumber} today (${daysInactive}d inactive; Meta disconnects Coexistence after 14 days).`,
          }).catch(() => {});
          systemLogService.logMajorEvent({
            level: 'WARN',
            category: 'CHANNELS',
            action: 'COEX_14D_ACTIVITY_CRITICAL',
            summary: `CoEx line ${ch.displayPhoneNumber} has had no phone app activity for ${daysInactive} days (>=14d threshold).`,
            tenantId: t._id,
            tenantSlug: t.slug,
            details: { channelId: ch.channelId, phoneNumberId: ch.phoneNumberId, daysInactive },
          });
        } else if (daysInactive >= 11) {
          warningCount += 1;
          await broadcastRealtimeEvent(String(t._id), 'channel:coex_health_warning', {
            severity: 'warning',
            channelId: ch.channelId,
            phoneNumberId: ch.phoneNumberId,
            label: ch.label,
            displayPhoneNumber: ch.displayPhoneNumber,
            daysInactive,
            lastAppActivityAt: ch.lastAppActivityAt || ch.connectedAt,
            message: `Open WhatsApp Business App on ${ch.displayPhoneNumber} within ${Math.max(1, 14 - daysInactive)} day(s) to keep Coexistence active (${daysInactive}d inactive).`,
          }).catch(() => {});
          systemLogService.logInfo(
            'CHANNELS',
            'COEX_11D_ACTIVITY_WARNING',
            `CoEx line ${ch.displayPhoneNumber} inactive in mobile app for ${daysInactive} days (Day 11 early warning).`,
            {
              tenantId: t._id,
              tenantSlug: t.slug,
              details: { channelId: ch.channelId, phoneNumberId: ch.phoneNumberId, daysInactive },
            }
          );
        }
      }
    }

    lastCoexHealthSweepDate = utcDayKey;
    return { scannedTenants, warningCount, criticalCount, needsReauthCount };
  } finally {
    if (lockToken && opts.force) {
      await releaseLock(`lock:coex_health_sweep:${utcDayKey}`, lockToken).catch(() => {});
    }
  }
}
