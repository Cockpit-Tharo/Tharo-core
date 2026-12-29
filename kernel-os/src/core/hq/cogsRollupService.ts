import mongoose from 'mongoose';
import Tenant from '../tenant/Tenant';
import AiUsageLog from '../ai/AiUsageLog';
import CallRecord from '../../models/telephony/CallRecord';
import WalletTransaction from '../wallet/WalletTransaction';
import Message from '../messaging/Message';
import TenantDailyCogs from './TenantDailyCogs';
import SaasCheckoutOrder from '../billing/SaasCheckoutOrder';
import { DEFAULT_USD_TO_INR_FX } from '../ai/geminiService';
import { acquireLock, releaseLock } from '../resilience/redisClient';

const PLAN_MONTHLY_REVENUE_INR: Record<string, number> = {
  basic: Number(process.env.PLAN_PRICE_BASIC_INR || 2499),
  pro: Number(process.env.PLAN_PRICE_PRO_INR || 4999),
  ultra: Number(process.env.PLAN_PRICE_ULTRA_INR || 9999),
  custom: Number(process.env.PLAN_PRICE_CUSTOM_INR || 19999),
  standard_pro: Number(process.env.PLAN_PRICE_STANDARD_PRO_INR || 3999),
  enterprise: Number(process.env.PLAN_PRICE_ENTERPRISE_INR || 9999),
};

const TELEPHONY_COST_PER_MIN_INR = Number(process.env.TELEPHONY_COGS_PER_MIN_INR || 1.2);
const R2_STORAGE_USD_PER_GB_MONTH = 0.015;

export function toUtcDateKey(date: Date): string {
  return date.toISOString().slice(0, 10);
}

export interface DailyRollupSummary {
  dateKey: string;
  tenantsProcessed: number;
  totalVariableCogsInr: number;
  totalRevenueInr: number;
}

/**
 * Aggregates per-tenant variable COGS & revenue for a single UTC day (`YYYY-MM-DD`)
 * strictly using MongoDB `$group` aggregations (zero raw doc loading into 512MB RAM).
 */
export async function runDailyCogsRollup(targetDateKey?: string): Promise<DailyRollupSummary> {
  const effectiveKey =
    targetDateKey && /^\d{4}-\d{2}-\d{2}$/.test(targetDateKey)
      ? targetDateKey
      : toUtcDateKey(new Date(Date.now() - 24 * 60 * 60 * 1000));

  const dayStart = new Date(`${effectiveKey}T00:00:00.000Z`);
  const dayEnd = new Date(dayStart.getTime() + 24 * 60 * 60 * 1000);
  const fx =
    Number.isFinite(DEFAULT_USD_TO_INR_FX) && DEFAULT_USD_TO_INR_FX > 0
      ? DEFAULT_USD_TO_INR_FX
      : 85;

  const [tenants, aiAgg, callAgg, walletAgg, saasSubAgg, msgAgg] = await Promise.all([
    Tenant.find({})
      .select('_id vertical planTier billingStatus active storageUsage')
      .lean(),
    AiUsageLog.aggregate([
      { $match: { createdAt: { $gte: dayStart, $lt: dayEnd } } },
      {
        $group: {
          _id: {
            tenantId: '$tenantId',
            op: { $ifNull: ['$operationType', 'llm'] },
          },
          requests: { $sum: 1 },
          totalTokens: { $sum: { $ifNull: ['$totalTokens', 0] } },
          audioSeconds: { $sum: { $ifNull: ['$audioDurationSeconds', 0] } },
          costUsd: { $sum: { $ifNull: ['$estimatedCostUsd', 0] } },
          costInr: { $sum: { $ifNull: ['$estimatedCostInr', 0] } },
        },
      },
    ]),
    CallRecord.aggregate([
      { $match: { createdAt: { $gte: dayStart, $lt: dayEnd } } },
      {
        $group: {
          _id: '$tenantId',
          calls: { $sum: 1 },
          durationSeconds: { $sum: { $ifNull: ['$durationSeconds', 0] } },
          billedMinutes: { $sum: { $ifNull: ['$billedMinutes', 0] } },
          recordedCost: { $sum: { $ifNull: ['$cost', 0] } },
        },
      },
    ]).option({ controlPlaneBypass: true } as any),
    // BUG FIX: Credit packs store credit units in `amount` (e.g. 2000 Cr) and INR price in `packPriceInr` (e.g. ₹499).
    // Only INR wallet recharges (`manual_recharge`, `auto_recharge`) store rupees in `amount`.
    WalletTransaction.aggregate([
      {
        $match: {
          createdAt: { $gte: dayStart, $lt: dayEnd },
          type: 'credit',
          category: {
            $in: [
              'manual_recharge',
              'auto_recharge',
              'pipo_credit_pack',
              'calling_credit_pack',
              'calling_did_rental',
            ],
          },
        },
      },
      {
        $group: {
          _id: '$tenantId',
          topupInr: {
            $sum: {
              $cond: [
                {
                  $in: [
                    '$category',
                    ['pipo_credit_pack', 'calling_credit_pack', 'calling_did_rental'],
                  ],
                },
                { $ifNull: ['$packPriceInr', 0] },
                { $ifNull: ['$amount', 0] },
              ],
            },
          },
        },
      },
    ]),
    // Real settled Cashfree subscription & plan upgrade cashflow (no double-count with WalletTransaction packs)
    SaasCheckoutOrder.aggregate([
      {
        $match: {
          status: 'paid',
          orderType: { $in: ['new_workspace', 'plan_upgrade'] },
          paidAt: { $gte: dayStart, $lt: dayEnd },
        },
      },
      {
        $group: {
          _id: { $ifNull: ['$targetTenantId', '$tenantId'] },
          subscriptionInr: { $sum: { $ifNull: ['$amountInr', 0] } },
        },
      },
    ]),
    Message.aggregate([
      {
        $match: {
          createdAt: { $gte: dayStart, $lt: dayEnd },
          direction: 'outbound',
          isInternalNote: { $ne: true },
        },
      },
      {
        $group: {
          _id: '$tenantId',
          outboundMessages: { $sum: 1 },
        },
      },
    ]).option({ controlPlaneBypass: true } as any),
  ]);

  const aiLlmByTenant = new Map<string, any>();
  const aiSttByTenant = new Map<string, any>();
  for (const row of aiAgg as any[]) {
    const tid = row._id?.tenantId ? String(row._id.tenantId) : '';
    if (!tid) continue;
    if (row._id.op === 'stt') aiSttByTenant.set(tid, row);
    else aiLlmByTenant.set(tid, row);
  }

  const callsByTenant = new Map<string, any>();
  for (const row of callAgg as any[]) {
    if (row._id) callsByTenant.set(String(row._id), row);
  }

  const walletByTenant = new Map<string, number>();
  for (const row of walletAgg as any[]) {
    if (row._id) walletByTenant.set(String(row._id), Number(row.topupInr || 0));
  }

  const saasSubByTenant = new Map<string, number>();
  for (const row of saasSubAgg as any[]) {
    if (row._id) saasSubByTenant.set(String(row._id), Number(row.subscriptionInr || 0));
  }

  const msgsByTenant = new Map<string, number>();
  for (const row of msgAgg as any[]) {
    if (row._id) msgsByTenant.set(String(row._id), Number(row.outboundMessages || 0));
  }

  let totalVariableCogsInr = 0;
  let totalRevenueInr = 0;

  const bulkOps: any[] = [];
  const computedAt = new Date();

  for (const t of tenants as any[]) {
    const tid = String(t._id);
    const llm = aiLlmByTenant.get(tid);
    const stt = aiSttByTenant.get(tid);
    const call = callsByTenant.get(tid);

    const aiLlmCostUsd = Number((llm?.costUsd || 0).toFixed(6));
    const aiLlmCostInr = Number((llm?.costInr || aiLlmCostUsd * fx).toFixed(4));
    const aiLlmRequests = Number(llm?.requests || 0);
    const aiTotalTokens = Number(llm?.totalTokens || 0);

    const sttCostUsd = Number((stt?.costUsd || 0).toFixed(6));
    const sttCostInr = Number((stt?.costInr || sttCostUsd * fx).toFixed(4));
    const sttMinutes = Number(((stt?.audioSeconds || 0) / 60).toFixed(2));

    const telephonyCalls = Number(call?.calls || 0);
    const telephonyMinutes = Number(
      (call?.billedMinutes || (call?.durationSeconds || 0) / 60).toFixed(2)
    );
    const telephonyCostInr = Number(
      (
        call?.recordedCost > 0
          ? call.recordedCost
          : telephonyMinutes * TELEPHONY_COST_PER_MIN_INR
      ).toFixed(4)
    );

    const whatsappMessages = msgsByTenant.get(tid) || 0;
    const whatsappCostInr = 0; // Direct-to-Meta billing in Tharo OS; tracked separately in metaBilling

    const r2StorageBytesSnapshot = Math.max(0, Number(t.storageUsage?.r2StorageBytes || 0));
    const r2Gb = r2StorageBytesSnapshot / (1024 * 1024 * 1024);
    const r2CostInr = Number(((r2Gb * R2_STORAGE_USD_PER_GB_MONTH * fx) / 30).toFixed(4));

    const tenantVariableCogs = Number(
      (aiLlmCostInr + sttCostInr + telephonyCostInr + whatsappCostInr + r2CostInr).toFixed(4)
    );

    const settledSubInr = saasSubByTenant.get(tid);
    const monthlySubInr =
      t.active !== false && t.billingStatus === 'active'
        ? PLAN_MONTHLY_REVENUE_INR[String(t.planTier || 'standard_pro')] || 3999
        : 0;
    const revenueSubscriptionInr = Number(
      (settledSubInr !== undefined ? settledSubInr : monthlySubInr / 30).toFixed(2)
    );
    const revenueWalletTopupInr = Number((walletByTenant.get(tid) || 0).toFixed(2));
    const tenantRevenue = Number((revenueSubscriptionInr + revenueWalletTopupInr).toFixed(2));

    const grossMarginInr = Number((tenantRevenue - tenantVariableCogs).toFixed(2));
    const grossMarginPct =
      tenantRevenue > 0
        ? Number(((grossMarginInr / tenantRevenue) * 100).toFixed(2))
        : tenantVariableCogs > 0
        ? -100
        : 0;

    totalVariableCogsInr += tenantVariableCogs;
    totalRevenueInr += tenantRevenue;

    bulkOps.push({
      updateOne: {
        filter: { tenantId: new mongoose.Types.ObjectId(tid), dateKey: effectiveKey },
        update: {
          $set: {
            vertical: t.vertical || 'general',
            aiLlmCostUsd,
            aiLlmCostInr,
            aiLlmRequests,
            aiTotalTokens,
            sttCostUsd,
            sttCostInr,
            sttMinutes,
            telephonyCostInr,
            telephonyMinutes,
            telephonyCalls,
            whatsappCostInr,
            whatsappMessages,
            r2StorageBytesSnapshot,
            r2CostInr,
            totalVariableCogsInr: tenantVariableCogs,
            revenueSubscriptionInr,
            revenueWalletTopupInr,
            totalRevenueInr: tenantRevenue,
            grossMarginInr,
            grossMarginPct,
            fxRateSnapshot: fx,
            computedAt,
          },
        },
        upsert: true,
      },
    });
  }

  if (bulkOps.length > 0) {
    await TenantDailyCogs.bulkWrite(bulkOps, { ordered: false });
  }

  return {
    dateKey: effectiveKey,
    tenantsProcessed: bulkOps.length,
    totalVariableCogsInr: Number(totalVariableCogsInr.toFixed(2)),
    totalRevenueInr: Number(totalRevenueInr.toFixed(2)),
  };
}

/**
 * Runs yesterday's COGS rollup at most once per UTC day during cron dispatch.
 */
export async function runNightlyCogsRollupIfDue(now: Date = new Date()): Promise<DailyRollupSummary | null> {
  const yesterdayKey = toUtcDateKey(new Date(now.getTime() - 24 * 60 * 60 * 1000));
  const exists = await TenantDailyCogs.exists({ dateKey: yesterdayKey });
  if (exists) return null;

  const lockKey = `cron:cogs_rollup:${yesterdayKey}`;
  const token = await acquireLock(lockKey, 120);
  if (!token) return null;
  try {
    const doubleCheck = await TenantDailyCogs.exists({ dateKey: yesterdayKey });
    if (doubleCheck) return null;
    return await runDailyCogsRollup(yesterdayKey);
  } finally {
    await releaseLock(lockKey, token).catch(() => {});
  }
}
