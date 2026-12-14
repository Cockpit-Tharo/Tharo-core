import Tenant from '../tenant/Tenant';
import User from '../auth/User';
import SystemEventLog from '../logging/SystemEventLog';
import WebhookDeadLetter from '../webhook/WebhookDeadLetter';
import ScheduledMessage from '../queue/ScheduledMessage';
import Message from '../messaging/Message';
import { isBullMqActive } from '../queue/bullmqQueues';

const TIER_LIMIT_MAP: Record<string, number> = {
  TIER_250: 250,
  TIER_1K: 1000,
  TIER_10K: 10000,
  TIER_100K: 100000,
  UNLIMITED: Infinity,
  TIER_UNLIMITED: Infinity,
};

const QUALITY_RANK: Record<string, number> = {
  RED: 0,
  YELLOW: 1,
  UNKNOWN: 2,
  GREEN: 3,
};

export type TenantHealthStatus = 'healthy' | 'degraded' | 'critical';

export interface TenantHealthRow {
  tenantId: string;
  name: string;
  slug: string;
  vertical: string;
  planTier: string;
  billingStatus: string;
  active: boolean;
  supportAccessAllowed: boolean;
  healthStatus: TenantHealthStatus;
  healthReasons: string[];
  // Reliability
  errors24h: number;
  securityEvents24h: number;
  pendingDlqCount: number;
  unresolvableDlqCount: number;
  pendingQueueCount: number;
  failedJobs24h: number;
  circuitBreakerTrips: number;
  // Messaging & Wallets
  channelCount: number;
  worstQualityRating: 'GREEN' | 'YELLOW' | 'RED' | 'UNKNOWN';
  maxTierUtilizationPct: number;
  metaBillingStatus: 'active' | 'payment_issue' | 'unknown';
  walletBalanceInr: number;
  pipoCreditsRemaining: number;
  callingCreditsRemaining: number;
  lowCreditWarning: boolean;
  // Adoption & Churn
  totalSeats: number;
  wauCount: number;
  lastActiveLoginAt: string | null;
  messages7d: number;
  recentConfigMutations7d: number;
  r2StorageMb: number;
}

export interface PlatformHealthReport {
  generatedAt: string;
  infrastructure: {
    bullmqActive: boolean;
    sentryIssuesUrl: string | null;
  };
  summary: {
    totalTenants: number;
    healthyCount: number;
    degradedCount: number;
    criticalCount: number;
    totalErrors24h: number;
    totalPendingDlq: number;
    totalCircuitBreakerTrips: number;
  };
  tenants: TenantHealthRow[];
}

export async function getClientHealthTelemetry(): Promise<PlatformHealthReport> {
  const now = Date.now();
  const since24h = new Date(now - 24 * 60 * 60 * 1000);
  const since7d = new Date(now - 7 * 24 * 60 * 60 * 1000);

  const [
    tenants,
    errorAgg,
    dlqAgg,
    queueAgg,
    userAgg,
    msgAgg,
    mutationAgg,
  ] = await Promise.all([
    Tenant.find({})
      .select(
        'name slug vertical planTier billingStatus active settings.supportAccessAllowed wallet.balance pipoCredits callingCredits metaBilling storageUsage ' +
          'channels.qualityRating channels.messagingLimitTier channels.circuitBreakerOpen channels.dailyUniqueContacts24h channels.status'
      )
      .lean(),
    SystemEventLog.aggregate([
      { $match: { timestamp: { $gte: since24h }, tenantId: { $ne: null }, level: { $in: ['ERROR', 'SECURITY'] } } },
      {
        $group: {
          _id: '$tenantId',
          errors24h: { $sum: { $cond: [{ $eq: ['$level', 'ERROR'] }, 1, 0] } },
          securityEvents24h: { $sum: { $cond: [{ $eq: ['$level', 'SECURITY'] }, 1, 0] } },
        },
      },
    ]),
    WebhookDeadLetter.aggregate([
      { $match: { tenantId: { $ne: null }, status: { $in: ['pending_replay', 'unresolvable'] } } },
      {
        $group: {
          _id: '$tenantId',
          pendingDlqCount: { $sum: { $cond: [{ $eq: ['$status', 'pending_replay'] }, 1, 0] } },
          unresolvableDlqCount: { $sum: { $cond: [{ $eq: ['$status', 'unresolvable'] }, 1, 0] } },
        },
      },
    ]),
    ScheduledMessage.aggregate([
      {
        $match: {
          $or: [
            { status: 'pending' },
            { status: 'failed', executedAt: { $gte: since24h } },
          ],
        },
      },
      {
        $group: {
          _id: '$tenantId',
          pendingQueueCount: { $sum: { $cond: [{ $eq: ['$status', 'pending'] }, 1, 0] } },
          failedJobs24h: { $sum: { $cond: [{ $eq: ['$status', 'failed'] }, 1, 0] } },
        },
      },
    ]).option({ controlPlaneBypass: true } as any),
    User.aggregate([
      { $match: { tenantId: { $ne: null }, isActive: true } },
      {
        $group: {
          _id: '$tenantId',
          totalSeats: { $sum: 1 },
          wauCount: {
            $sum: {
              $cond: [{ $gte: ['$lastLogin', since7d] }, 1, 0],
            },
          },
          lastActiveLoginAt: { $max: '$lastLogin' },
        },
      },
    ]),
    Message.aggregate([
      { $match: { createdAt: { $gte: since7d }, isDeleted: { $ne: true } } },
      {
        $group: {
          _id: '$tenantId',
          messages7d: { $sum: 1 },
        },
      },
    ]).option({ controlPlaneBypass: true } as any),
    SystemEventLog.aggregate([
      {
        $match: {
          timestamp: { $gte: since7d },
          tenantId: { $ne: null },
          category: { $in: ['TENANT', 'BILLING', 'CHANNELS', 'AUTH'] },
        },
      },
      {
        $group: {
          _id: '$tenantId',
          recentConfigMutations7d: { $sum: 1 },
        },
      },
    ]),
  ]);

  const toMap = <T extends { _id: any }>(rows: T[]) => {
    const m = new Map<string, T>();
    for (const r of rows) {
      if (r._id) m.set(String(r._id), r);
    }
    return m;
  };

  const errMap = toMap(errorAgg as any[]);
  const dlqMap = toMap(dlqAgg as any[]);
  const queueMap = toMap(queueAgg as any[]);
  const userMap = toMap(userAgg as any[]);
  const msgMap = toMap(msgAgg as any[]);
  const mutMap = toMap(mutationAgg as any[]);

  let healthyCount = 0;
  let degradedCount = 0;
  let criticalCount = 0;
  let totalErrors24h = 0;
  let totalPendingDlq = 0;
  let totalCircuitBreakerTrips = 0;

  const rows: TenantHealthRow[] = tenants.map((t: any) => {
    const tid = String(t._id);
    const err = errMap.get(tid);
    const dlq = dlqMap.get(tid);
    const q = queueMap.get(tid);
    const usr = userMap.get(tid);
    const msg = msgMap.get(tid);
    const mut = mutMap.get(tid);

    const errors24h = Number(err?.errors24h || 0);
    const securityEvents24h = Number(err?.securityEvents24h || 0);
    const pendingDlqCount = Number(dlq?.pendingDlqCount || 0);
    const unresolvableDlqCount = Number(dlq?.unresolvableDlqCount || 0);
    const pendingQueueCount = Number(q?.pendingQueueCount || 0);
    const failedJobs24h = Number(q?.failedJobs24h || 0);

    const channels: any[] = Array.isArray(t.channels) ? t.channels : [];
    let circuitBreakerTrips = 0;
    let worstQualityRating: 'GREEN' | 'YELLOW' | 'RED' | 'UNKNOWN' = channels.length > 0 ? 'GREEN' : 'UNKNOWN';
    let maxTierUtilizationPct = 0;

    for (const ch of channels) {
      if (ch.circuitBreakerOpen) circuitBreakerTrips += 1;
      const qr = (ch.qualityRating || 'UNKNOWN') as 'GREEN' | 'YELLOW' | 'RED' | 'UNKNOWN';
      if ((QUALITY_RANK[qr] ?? 2) < (QUALITY_RANK[worstQualityRating] ?? 2)) {
        worstQualityRating = qr;
      }
      const cap = TIER_LIMIT_MAP[String(ch.messagingLimitTier || 'TIER_1K')] ?? 1000;
      const used = Number(ch.dailyUniqueContacts24h || 0);
      if (Number.isFinite(cap) && cap > 0) {
        const pct = Math.min(100, Number(((used / cap) * 100).toFixed(1)));
        if (pct > maxTierUtilizationPct) maxTierUtilizationPct = pct;
      }
    }

    const metaBillingStatus: 'active' | 'payment_issue' | 'unknown' =
      t.metaBilling?.paymentStatus === 'payment_issue'
        ? 'payment_issue'
        : t.metaBilling?.paymentStatus === 'active'
          ? 'active'
          : 'unknown';

    const walletBalanceInr = Number((t.wallet?.balance || 0).toFixed(2));
    const pipoCreditsRemaining =
      Number(t.pipoCredits?.monthlyRemaining || 0) + Number(t.pipoCredits?.topUpBalance || 0);
    const callingCreditsRemaining =
      Number(t.callingCredits?.monthlyRemaining || 0) + Number(t.callingCredits?.topUpBalance || 0);
    const lowCreditWarning =
      (t.pipoCredits && pipoCreditsRemaining <= 25) ||
      (t.callingCredits?.didActive && callingCreditsRemaining <= 25) ||
      false;

    const healthReasons: string[] = [];
    let healthStatus: TenantHealthStatus = 'healthy';

    if (circuitBreakerTrips > 0) {
      healthStatus = 'critical';
      healthReasons.push(`${circuitBreakerTrips} circuit breaker open`);
    }
    if (worstQualityRating === 'RED') {
      healthStatus = 'critical';
      healthReasons.push('Meta quality RED');
    }
    if (metaBillingStatus === 'payment_issue') {
      healthStatus = 'critical';
      healthReasons.push('Meta billing issue');
    }
    if (errors24h >= 10) {
      healthStatus = 'critical';
      healthReasons.push(`${errors24h} errors (24h)`);
    }

    if (healthStatus !== 'critical') {
      if (errors24h > 0) {
        healthStatus = 'degraded';
        healthReasons.push(`${errors24h} errors (24h)`);
      }
      if (pendingDlqCount > 0 || unresolvableDlqCount > 0) {
        healthStatus = 'degraded';
        healthReasons.push(`${pendingDlqCount + unresolvableDlqCount} DLQ items`);
      }
      if (worstQualityRating === 'YELLOW') {
        healthStatus = 'degraded';
        healthReasons.push('Meta quality YELLOW');
      }
      if (maxTierUtilizationPct >= 85) {
        healthStatus = 'degraded';
        healthReasons.push(`Tier ${maxTierUtilizationPct}%`);
      }
      if (lowCreditWarning) {
        healthStatus = 'degraded';
        healthReasons.push('Low credits');
      }
    }

    if (healthStatus === 'critical') criticalCount += 1;
    else if (healthStatus === 'degraded') degradedCount += 1;
    else healthyCount += 1;

    totalErrors24h += errors24h;
    totalPendingDlq += pendingDlqCount;
    totalCircuitBreakerTrips += circuitBreakerTrips;

    return {
      tenantId: tid,
      name: t.name || 'Workspace',
      slug: t.slug || '',
      vertical: t.vertical || 'general',
      planTier: t.planTier || 'standard_pro',
      billingStatus: t.billingStatus || 'active',
      active: t.active !== false,
      supportAccessAllowed: Boolean(t.settings?.supportAccessAllowed),
      healthStatus,
      healthReasons,
      errors24h,
      securityEvents24h,
      pendingDlqCount,
      unresolvableDlqCount,
      pendingQueueCount,
      failedJobs24h,
      circuitBreakerTrips,
      channelCount: channels.length,
      worstQualityRating,
      maxTierUtilizationPct,
      metaBillingStatus,
      walletBalanceInr,
      pipoCreditsRemaining,
      callingCreditsRemaining,
      lowCreditWarning,
      totalSeats: Number(usr?.totalSeats || 0),
      wauCount: Number(usr?.wauCount || 0),
      lastActiveLoginAt: usr?.lastActiveLoginAt ? new Date(usr.lastActiveLoginAt).toISOString() : null,
      messages7d: Number(msg?.messages7d || 0),
      recentConfigMutations7d: Number(mut?.recentConfigMutations7d || 0),
      r2StorageMb: Number(((t.storageUsage?.r2StorageBytes || 0) / (1024 * 1024)).toFixed(2)),
    };
  });

  const severityOrder: Record<TenantHealthStatus, number> = {
    critical: 0,
    degraded: 1,
    healthy: 2,
  };
  rows.sort((a, b) => {
    const diff = severityOrder[a.healthStatus] - severityOrder[b.healthStatus];
    if (diff !== 0) return diff;
    return b.errors24h - a.errors24h;
  });

  const sentryIssuesUrl = process.env.SENTRY_ISSUES_URL?.trim() || null;

  return {
    generatedAt: new Date(now).toISOString(),
    infrastructure: {
      bullmqActive: isBullMqActive(),
      sentryIssuesUrl,
    },
    summary: {
      totalTenants: rows.length,
      healthyCount,
      degradedCount,
      criticalCount,
      totalErrors24h,
      totalPendingDlq,
      totalCircuitBreakerTrips,
    },
    tenants: rows,
  };
}
