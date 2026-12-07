import mongoose, { ClientSession, Types } from 'mongoose';
import Tenant, { ITenant, invalidateTenantCache } from '../tenant/Tenant';
import WalletTransaction, { IWalletTransaction, WalletTransactionCategory } from './WalletTransaction';
import { getMetaBillingSummary } from '../messaging/metaBillingService';

export const PIPO_CREDIT_COSTS = {
  TEXT_PARSE_OR_CMD: 1,
  WHATSAPP_AUTOREPLY: 1,
  STRICT_DB_QA_OR_ADVICE: 1,
  VOICE_CMD_OR_VOICE_QA: 2,
  MANUAL_MIC_DICTATE_SUMMARIZE: 2,
  UPLOADED_RECORDING_PER_MIN: 3
} as const;

export const CALLING_CREDIT_COSTS = {
  WEBRTC_PER_MIN: 12,
  SIM_BRIDGE_PER_MIN: 15,
  DID_MONTHLY_FEE_INR: 279,
  DID_SETUP_FEE_INR: 400,
  DID_INCLUDED_MONTHLY_CREDITS: 840 // 70 minutes * 12 credits/min
} as const;

export const PIPO_HARD_CAPS = {
  MAX_QA_DB_ROWS: 25,
  MAX_DIAGNOSTIC_SNAPSHOT_ROWS: 5,
  MAX_VOICE_CMD_SECONDS: 30,
  MAX_INLINE_MIC_SECONDS: 60,
  MAX_UPLOAD_RECORDING_MINUTES: 60,
  MAX_UPLOAD_BYTES: 25 * 1024 * 1024,
  PLIVO_RING_TIMEOUT_SECONDS: 30
} as const;

export type PipoPlanTierKey = 'starter_2499' | 'growth_4999' | 'scale_9999' | 'custom_19999';

export const PIPO_PLAN_QUOTAS: Record<PipoPlanTierKey, number> = {
  starter_2499: 1000,
  growth_4999: 2500,
  scale_9999: 6000,
  custom_19999: 20000
};

export interface CreditTopUpPack {
  id: string;
  label: string;
  priceInr: number;
  credits: number;
  minutesIncluded?: number;
  effectiveRateLabel: string;
}

export const PIPO_TOPUP_PACKS: CreditTopUpPack[] = [
  { id: 'pipo_499', label: 'Starter Pack', priceInr: 499, credits: 2000, effectiveRateLabel: '₹0.25 / Cr' },
  { id: 'pipo_999', label: 'Growth Pack', priceInr: 999, credits: 4500, effectiveRateLabel: '₹0.22 / Cr' },
  { id: 'pipo_2999', label: 'Scale Pack', priceInr: 2999, credits: 15000, effectiveRateLabel: '₹0.20 / Cr' },
  { id: 'pipo_9999', label: 'Agency Bulk Pack', priceInr: 9999, credits: 60000, effectiveRateLabel: '₹0.167 / Cr' }
];

export const CALLING_TOPUP_PACKS: CreditTopUpPack[] = [
  { id: 'call_499', label: 'Starter Calling', priceInr: 499, credits: 2400, minutesIncluded: 200, effectiveRateLabel: '₹2.50 / min' },
  { id: 'call_999', label: 'Popular Calling', priceInr: 999, credits: 5400, minutesIncluded: 450, effectiveRateLabel: '₹2.22 / min' },
  { id: 'call_2499', label: 'Team Calling', priceInr: 2499, credits: 15000, minutesIncluded: 1250, effectiveRateLabel: '₹2.00 / min' },
  { id: 'call_4999', label: 'Agency Calling', priceInr: 4999, credits: 33000, minutesIncluded: 2750, effectiveRateLabel: '₹1.82 / min' }
];

const CYCLE_DURATION_MS = 30 * 24 * 60 * 60 * 1000;

export class CreditExhaustedError extends Error {
  public code: 'PIPO_CREDITS_EXHAUSTED' | 'CALLING_CREDITS_EXHAUSTED';
  public statusCode = 402;
  public requiredCredits: number;
  public availableCredits: number;

  constructor(
    code: 'PIPO_CREDITS_EXHAUSTED' | 'CALLING_CREDITS_EXHAUSTED',
    requiredCredits: number,
    availableCredits: number,
    message: string
  ) {
    super(message);
    this.name = 'CreditExhaustedError';
    this.code = code;
    this.requiredCredits = requiredCredits;
    this.availableCredits = availableCredits;
  }
}

export interface DebitWalletParams {
  tenantId: string | Types.ObjectId;
  amount: number;
  description: string;
  reference?: string;
  category: 'template_send' | 'campaign_charge' | 'refund' | 'adjustment' | 'telephony_call';
  campaignId?: string | Types.ObjectId;
  messageId?: string | Types.ObjectId;
  performedBy?: string | Types.ObjectId;
}

export interface CreditWalletParams {
  tenantId: string | Types.ObjectId;
  amount: number;
  description: string;
  reference?: string;
  category: 'manual_recharge' | 'auto_recharge' | 'refund' | 'adjustment';
  campaignId?: string | Types.ObjectId;
  messageId?: string | Types.ObjectId;
  performedBy?: string | Types.ObjectId;
}

export interface WalletOperationResult {
  success: boolean;
  balanceBefore: number;
  balanceAfter: number;
  transaction: IWalletTransaction;
}

/**
 * Executes a unit of work within a MongoDB ACID Transaction Session.
 * If running on a standalone single-node Mongo instance (e.g. dev server without replica set),
 * it seamlessly executes with atomic conditional queries without crashing.
 */
export async function withMongoTransaction<T>(
  callback: (session: ClientSession | null) => Promise<T>
): Promise<T> {
  if (mongoose.connection.readyState !== 1) {
    return callback(null);
  }

  let session: ClientSession | null = null;
  try {
    session = await mongoose.startSession();
  } catch (startErr) {
    // If starting a session is not supported on this deployment
    return callback(null);
  }

  try {
    let result: T;
    let transactionCommitted = false;

    try {
      await session.withTransaction(async () => {
        result = await callback(session);
      }, {
        readPreference: 'primary',
        readConcern: { level: 'snapshot' },
        writeConcern: { w: 'majority' }
      });
      transactionCommitted = true;
    } catch (txError: any) {
      // If single-node deployment does not support transactions, fallback to atomic document operations
      const msg = txError?.message || '';
      if (
        msg.includes('replica set member or mongos') ||
        msg.includes('does not support retryable writes') ||
        msg.includes('Transaction numbers are only allowed')
      ) {
        return await callback(null);
      }
      throw txError;
    }

    if (transactionCommitted) {
      return result!;
    }
    return await callback(null);
  } finally {
    await session.endSession();
  }
}

/**
 * Atomically debits a tenant's Meta Credits Wallet and writes an immutable ledger entry.
 * Guarantees zero negative balances, race-condition immunity, and ACID rollback on failure.
 */
export async function debitTenantWallet(params: DebitWalletParams): Promise<WalletOperationResult> {
  if (params.amount <= 0) {
    throw new Error('Debit amount must be greater than zero.');
  }

  const roundedAmount = Math.round(params.amount * 100) / 100;

  return withMongoTransaction(async (session) => {
    // 1. Fetch current balance before mutation
    const currentTenant = await Tenant.findById(params.tenantId).session(session);
    if (!currentTenant) {
      throw new Error(`Tenant not found: ${params.tenantId}`);
    }

    const balanceBefore = currentTenant.wallet.balance;
    if (balanceBefore < roundedAmount) {
      throw new Error(
        `Insufficient wallet balance. Required ₹${roundedAmount.toFixed(2)}, available ₹${balanceBefore.toFixed(2)}. Please recharge.`
      );
    }

    // 2. Perform atomic decrement with conditional safety check
    // The condition { 'wallet.balance': { $gte: roundedAmount } } guarantees no double-spending
    const updatedTenant = await Tenant.findOneAndUpdate(
      {
        _id: params.tenantId,
        'wallet.balance': { $gte: roundedAmount }
      },
      {
        $inc: { 'wallet.balance': -roundedAmount }
      },
      {
        new: true,
        session: session
      }
    );

    if (!updatedTenant) {
      throw new Error(
        `Insufficient wallet balance or concurrent debit conflict. Required ₹${roundedAmount.toFixed(2)}.`
      );
    }

    const balanceAfter = updatedTenant.wallet.balance;

    // 3. Record immutable ledger transaction in the same ACID session
    const [transaction] = await WalletTransaction.create(
      [
        {
          tenantId: updatedTenant._id,
          type: 'debit',
          amount: roundedAmount,
          balanceBefore,
          balanceAfter,
          description: params.description,
          reference: params.reference,
          category: params.category,
          campaignId: params.campaignId,
          messageId: params.messageId,
          performedBy: params.performedBy
        }
      ],
      session ? { session } : {}
    );

    return {
      success: true,
      balanceBefore,
      balanceAfter,
      transaction
    };
  });
}

/**
 * Atomically credits a tenant's Meta Credits Wallet and writes an immutable ledger entry.
 * Guarantees consistent balance calculation and ACID rollback on failure.
 */
export async function creditTenantWallet(params: CreditWalletParams): Promise<WalletOperationResult> {
  if (params.amount <= 0) {
    throw new Error('Credit amount must be greater than zero.');
  }

  const roundedAmount = Math.round(params.amount * 100) / 100;

  return withMongoTransaction(async (session) => {
    // 1. Fetch current balance before mutation
    const currentTenant = await Tenant.findById(params.tenantId).session(session);
    if (!currentTenant) {
      throw new Error(`Tenant not found: ${params.tenantId}`);
    }

    const balanceBefore = currentTenant.wallet.balance;

    // 2. Perform atomic increment
    const updatedTenant = await Tenant.findByIdAndUpdate(
      params.tenantId,
      {
        $inc: { 'wallet.balance': roundedAmount }
      },
      {
        new: true,
        session: session
      }
    );

    if (!updatedTenant) {
      throw new Error(`Failed to credit tenant wallet: ${params.tenantId}`);
    }

    const balanceAfter = updatedTenant.wallet.balance;

    // 3. Record immutable ledger transaction in the same ACID session
    const [transaction] = await WalletTransaction.create(
      [
        {
          tenantId: updatedTenant._id,
          type: 'credit',
          amount: roundedAmount,
          balanceBefore,
          balanceAfter,
          description: params.description,
          reference: params.reference,
          category: params.category,
          campaignId: params.campaignId,
          messageId: params.messageId,
          performedBy: params.performedBy
        }
      ],
      session ? { session } : {}
    );

    return {
      success: true,
      balanceBefore,
      balanceAfter,
      transaction
    };
  });
}

/**
 * Retrieve the verified current wallet balance for a tenant.
 */
export async function getTenantWalletBalance(tenantId: string | Types.ObjectId): Promise<number> {
  const tenant = await Tenant.findById(tenantId).select('wallet.balance');
  if (!tenant) throw new Error(`Tenant not found: ${tenantId}`);
  return tenant.wallet.balance;
}

export interface CreditDebitParams {
  tenantId: string | Types.ObjectId;
  branchId?: string;
  credits: number;
  category: WalletTransactionCategory;
  description: string;
  reference?: string;
  minutes?: number;
  performedBy?: string | Types.ObjectId;
}

export interface CreditPackParams {
  tenantId: string | Types.ObjectId;
  credits: number;
  packPriceInr?: number;
  category: 'pipo_credit_pack' | 'calling_credit_pack' | 'refund' | 'adjustment';
  description: string;
  reference?: string;
  performedBy?: string | Types.ObjectId;
}

export interface CreditOperationResult {
  success: boolean;
  walletScope: 'pipo_credits' | 'calling_credits';
  creditsChanged: number;
  balanceBefore: number;
  balanceAfter: number;
  monthlyRemaining: number;
  topUpBalance: number;
  branchId?: string;
  branchBalanceAfter?: number;
  transaction: IWalletTransaction;
}

const LEGACY_BRANCH_ID_MAP: Record<string, string> = {
  branch_calicut: 'branch_sal_calicut',
  branch_kochi: 'branch_sal_kochi',
  branch_bangalore: 'branch_sal_bangalore'
};

export function normalizeWalletBranchId(rawBranchId?: string | null): string {
  const trimmed = String(rawBranchId || '').trim();
  if (!trimmed || trimmed === 'undefined' || trimmed === 'null') return 'main';
  return LEGACY_BRANCH_ID_MAP[trimmed] || trimmed;
}

export function isBranchPipoAllocationActive(tenant: ITenant): boolean {
  return Boolean(
    tenant.pipoCredits?.branchAllocationEnabled ||
      (Array.isArray(tenant.pipoCredits?.branchAllocations) &&
        tenant.pipoCredits!.branchAllocations!.length > 0)
  );
}

export function getAvailablePipoCreditsForScope(
  tenant: ITenant,
  branchId?: string | null
): { available: number; scope: 'branch' | 'org'; branchId?: string } {
  const normBranch = branchId ? normalizeWalletBranchId(branchId) : '';
  if (isBranchPipoAllocationActive(tenant) && normBranch && normBranch !== 'all') {
    const alloc = (tenant.pipoCredits?.branchAllocations || []).find(
      (b) => normalizeWalletBranchId(b.branchId) === normBranch
    );
    return {
      available: Math.max(0, Number(alloc?.balance || 0)),
      scope: 'branch',
      branchId: normBranch
    };
  }
  const poolAvail =
    Math.max(0, Number(tenant.pipoCredits?.monthlyRemaining || 0)) +
    Math.max(0, Number(tenant.pipoCredits?.topUpBalance || 0));
  return { available: poolAvail, scope: 'org' };
}

function resolveDefaultPlanTierKey(tenant: ITenant): PipoPlanTierKey {
  if (tenant.pipoCredits?.planTierKey && tenant.pipoCredits.planTierKey in PIPO_PLAN_QUOTAS) {
    return tenant.pipoCredits.planTierKey;
  }
  const legacyQuota = tenant.pipoUsage?.quota ?? 1000;
  if (legacyQuota >= 20000) return 'custom_19999';
  if (legacyQuota >= 6000) return 'scale_9999';
  if (legacyQuota >= 2500) return 'growth_4999';
  return 'starter_2499';
}

/**
 * Ensures both Wallet 1 (pipoCredits) and Wallet 2 (callingCredits) exist and
 * automatically resets expired 30-day monthly pools while preserving non-expiring topUpBalance.
 */
export async function ensureTenantCreditWalletsInitialized(
  tenantId: string | Types.ObjectId,
  session: ClientSession | null = null
): Promise<ITenant> {
  const tenant = await Tenant.findById(tenantId).session(session);
  if (!tenant) {
    throw new Error(`Tenant not found: ${tenantId}`);
  }

  const now = new Date();
  const nextReset = new Date(Date.now() + CYCLE_DURATION_MS);
  const updateSet: Record<string, any> = {};

  if (
    !tenant.pipoCredits ||
    !tenant.pipoCredits.cycleResetAt ||
    (tenant.pipoCredits.monthlyQuota === 1000 &&
      tenant.pipoCredits.usedThisCycle === 0 &&
      tenant.pipoCredits.lifetimeUsed === 0 &&
      (resolveDefaultPlanTierKey(tenant) !== 'starter_2499' || (tenant.pipoUsage?.quota ?? 0) > 1000))
  ) {
    const tierKey = resolveDefaultPlanTierKey(tenant);
    const monthlyQuota = tenant.pipoUsage?.quota && tenant.pipoUsage.quota > 1000
      ? tenant.pipoUsage.quota
      : PIPO_PLAN_QUOTAS[tierKey];
    const usedLegacy = Math.min(monthlyQuota, Math.max(0, tenant.pipoUsage?.tasksUsed ?? 0));
    updateSet.pipoCredits = {
      planTierKey: tierKey,
      monthlyQuota,
      monthlyRemaining: Math.max(0, monthlyQuota - usedLegacy),
      topUpBalance: 0,
      usedThisCycle: usedLegacy,
      lifetimeUsed: usedLegacy,
      cycleResetAt: nextReset
    };
  } else if (new Date(tenant.pipoCredits.cycleResetAt) <= now) {
    const quota = tenant.pipoCredits.monthlyQuota || PIPO_PLAN_QUOTAS[resolveDefaultPlanTierKey(tenant)];
    updateSet['pipoCredits.monthlyRemaining'] = quota;
    updateSet['pipoCredits.usedThisCycle'] = 0;
    updateSet['pipoCredits.cycleResetAt'] = nextReset;
    updateSet['pipoUsage.tasksUsed'] = 0;
    updateSet['pipoUsage.quota'] = quota;
  }

  if (!tenant.callingCredits || !tenant.callingCredits.cycleResetAt) {
    const didActive = Boolean(tenant.callingCredits?.didActive);
    const didCount = didActive ? Math.max(1, Number(tenant.callingCredits?.didCount || 1)) : 0;
    const monthlyQuota = didActive ? didCount * CALLING_CREDIT_COSTS.DID_INCLUDED_MONTHLY_CREDITS : 0;
    updateSet.callingCredits = {
      didActive,
      didCount,
      monthlyQuota,
      monthlyRemaining: monthlyQuota,
      topUpBalance: Math.max(0, Number(tenant.callingCredits?.topUpBalance || 0)),
      usedThisCycle: 0,
      lifetimeCreditsUsed: Math.max(0, Number(tenant.callingCredits?.lifetimeCreditsUsed || 0)),
      lifetimeMinutesUsed: Math.max(0, Number(tenant.callingCredits?.lifetimeMinutesUsed || 0)),
      cycleResetAt: nextReset
    };
  } else if (new Date(tenant.callingCredits.cycleResetAt) <= now) {
    const didActive = Boolean(tenant.callingCredits.didActive);
    const didCount = didActive ? Math.max(1, Number(tenant.callingCredits.didCount || 1)) : 0;
    const monthlyQuota = didActive ? didCount * CALLING_CREDIT_COSTS.DID_INCLUDED_MONTHLY_CREDITS : 0;
    updateSet['callingCredits.monthlyQuota'] = monthlyQuota;
    updateSet['callingCredits.monthlyRemaining'] = monthlyQuota;
    updateSet['callingCredits.usedThisCycle'] = 0;
    updateSet['callingCredits.cycleResetAt'] = nextReset;
  }

  if (Object.keys(updateSet).length > 0) {
    const refreshed = await Tenant.findByIdAndUpdate(
      tenant._id,
      { $set: updateSet },
      { new: true, session }
    );
    if (refreshed) {
      await invalidateTenantCache(refreshed).catch(() => {});
      return refreshed;
    }
  }

  return tenant;
}

/**
 * Shared atomic two-bucket credit drain (drains monthlyRemaining first, then non-expiring topUpBalance).
 */
async function debitBucketedCredits(
  walletScope: 'pipo_credits' | 'calling_credits',
  params: CreditDebitParams
): Promise<CreditOperationResult> {
  const credits = Math.max(1, Math.ceil(Number(params.credits || 0)));
  if (!Number.isFinite(credits) || credits <= 0) {
    throw new Error('Credit deduction must be a positive integer.');
  }

  return withMongoTransaction(async (session) => {
    const tenant = await ensureTenantCreditWalletsInitialized(params.tenantId, session);
    const fieldPrefix = walletScope === 'pipo_credits' ? 'pipoCredits' : 'callingCredits';
    const walletObj = (tenant as any)[fieldPrefix] || { monthlyRemaining: 0, topUpBalance: 0 };

    const monthlyAvail = Math.max(0, Number(walletObj.monthlyRemaining || 0));
    const topUpAvail = Math.max(0, Number(walletObj.topUpBalance || 0));
    const balanceBefore = monthlyAvail + topUpAvail;

    if (balanceBefore < credits) {
      if (walletScope === 'calling_credits') {
        throw new CreditExhaustedError(
          'CALLING_CREDITS_EXHAUSTED',
          credits,
          balanceBefore,
          `Insufficient Calling Credits (Wallet 2). Required ${credits} Calling Cr, available ${balanceBefore} Cr. Normal Pipo AI credits (Wallet 1) remain unaffected.`
        );
      }
      throw new CreditExhaustedError(
        'PIPO_CREDITS_EXHAUSTED',
        credits,
        balanceBefore,
        `Insufficient Pipo AI Credits (Wallet 1). Required ${credits} Cr, available ${balanceBefore} Cr. Please buy a Pipo top-up pack.`
      );
    }

    const fromMonthly = Math.min(monthlyAvail, credits);
    const fromTopUp = credits - fromMonthly;

    const incUpdate: Record<string, number> = {
      [`${fieldPrefix}.monthlyRemaining`]: -fromMonthly,
      [`${fieldPrefix}.topUpBalance`]: -fromTopUp,
      [`${fieldPrefix}.usedThisCycle`]: credits
    };

    if (walletScope === 'pipo_credits') {
      incUpdate[`${fieldPrefix}.lifetimeUsed`] = credits;
      incUpdate['pipoUsage.tasksUsed'] = credits;
    } else {
      incUpdate[`${fieldPrefix}.lifetimeCreditsUsed`] = credits;
      incUpdate[`${fieldPrefix}.lifetimeMinutesUsed`] = Math.max(0, Number(params.minutes || Math.ceil(credits / 12)));
    }

    const updatedTenant = await Tenant.findOneAndUpdate(
      {
        _id: tenant._id,
        [`${fieldPrefix}.monthlyRemaining`]: { $gte: fromMonthly },
        [`${fieldPrefix}.topUpBalance`]: { $gte: fromTopUp }
      },
      { $inc: incUpdate },
      { new: true, session }
    );

    if (!updatedTenant) {
      throw new CreditExhaustedError(
        walletScope === 'calling_credits' ? 'CALLING_CREDITS_EXHAUSTED' : 'PIPO_CREDITS_EXHAUSTED',
        credits,
        balanceBefore,
        `Concurrent credit debit conflict or insufficient ${walletScope} balance.`
      );
    }

    const nextWallet = (updatedTenant as any)[fieldPrefix];
    const monthlyRemaining = Math.max(0, Number(nextWallet.monthlyRemaining || 0));
    const topUpBalance = Math.max(0, Number(nextWallet.topUpBalance || 0));
    const balanceAfter = monthlyRemaining + topUpBalance;

    const [transaction] = await WalletTransaction.create(
      [
        {
          tenantId: updatedTenant._id,
          walletScope,
          type: 'debit',
          amount: credits,
          creditsDelta: -credits,
          balanceBefore,
          balanceAfter,
          description: params.description,
          reference: params.reference,
          category: params.category,
          performedBy: params.performedBy
        }
      ],
      session ? { session } : {}
    );

    await invalidateTenantCache(updatedTenant).catch(() => {});

    return {
      success: true,
      walletScope,
      creditsChanged: -credits,
      balanceBefore,
      balanceAfter,
      monthlyRemaining,
      topUpBalance,
      transaction
    };
  });
}

async function creditBucketedTopUp(
  walletScope: 'pipo_credits' | 'calling_credits',
  params: CreditPackParams
): Promise<CreditOperationResult> {
  const credits = Math.max(1, Math.ceil(Number(params.credits || 0)));
  if (!Number.isFinite(credits) || credits <= 0) {
    throw new Error('Credit pack amount must be positive.');
  }

  return withMongoTransaction(async (session) => {
    const tenant = await ensureTenantCreditWalletsInitialized(params.tenantId, session);
    const fieldPrefix = walletScope === 'pipo_credits' ? 'pipoCredits' : 'callingCredits';
    const walletObj = (tenant as any)[fieldPrefix] || { monthlyRemaining: 0, topUpBalance: 0 };
    const balanceBefore = Math.max(0, Number(walletObj.monthlyRemaining || 0)) + Math.max(0, Number(walletObj.topUpBalance || 0));

    const updatedTenant = await Tenant.findByIdAndUpdate(
      tenant._id,
      { $inc: { [`${fieldPrefix}.topUpBalance`]: credits } },
      { new: true, session }
    );

    if (!updatedTenant) {
      throw new Error(`Failed to credit ${walletScope} for tenant ${params.tenantId}`);
    }

    const nextWallet = (updatedTenant as any)[fieldPrefix];
    const monthlyRemaining = Math.max(0, Number(nextWallet.monthlyRemaining || 0));
    const topUpBalance = Math.max(0, Number(nextWallet.topUpBalance || 0));
    const balanceAfter = monthlyRemaining + topUpBalance;

    const [transaction] = await WalletTransaction.create(
      [
        {
          tenantId: updatedTenant._id,
          walletScope,
          type: 'credit',
          amount: credits,
          creditsDelta: credits,
          packPriceInr: params.packPriceInr,
          balanceBefore,
          balanceAfter,
          description: params.description,
          reference: params.reference,
          category: params.category,
          performedBy: params.performedBy
        }
      ],
      session ? { session } : {}
    );

    await invalidateTenantCache(updatedTenant).catch(() => {});

    return {
      success: true,
      walletScope,
      creditsChanged: credits,
      balanceBefore,
      balanceAfter,
      monthlyRemaining,
      topUpBalance,
      transaction
    };
  });
}

export async function debitPipoCredits(params: CreditDebitParams): Promise<CreditOperationResult> {
  const normBranch = params.branchId ? normalizeWalletBranchId(params.branchId) : '';
  if (normBranch && normBranch !== 'all') {
    const credits = Math.max(1, Math.ceil(Number(params.credits || 0)));
    return withMongoTransaction(async (session) => {
      const tenant = await ensureTenantCreditWalletsInitialized(params.tenantId, session);
      if (!isBranchPipoAllocationActive(tenant)) {
        return debitBucketedCredits('pipo_credits', params);
      }

      const existingEntry = (tenant.pipoCredits?.branchAllocations || []).find(
        (b) => normalizeWalletBranchId(b.branchId) === normBranch
      );
      const balanceBefore = Math.max(0, Number(existingEntry?.balance || 0));
      if (!existingEntry || balanceBefore < credits) {
        throw new CreditExhaustedError(
          'PIPO_CREDITS_EXHAUSTED',
          credits,
          balanceBefore,
          `Insufficient Pipo AI Credits for this salon branch (${balanceBefore} Cr left, need ${credits} Cr). Ask your Super Admin to allocate more credits.`
        );
      }

      const updatedTenant = await Tenant.findOneAndUpdate(
        {
          _id: tenant._id,
          'pipoCredits.branchAllocations': {
            $elemMatch: { branchId: existingEntry.branchId, balance: { $gte: credits } }
          }
        },
        {
          $inc: {
            'pipoCredits.branchAllocations.$.balance': -credits,
            'pipoCredits.branchAllocations.$.usedThisCycle': credits,
            'pipoCredits.branchAllocations.$.lifetimeUsed': credits,
            'pipoCredits.usedThisCycle': credits,
            'pipoCredits.lifetimeUsed': credits,
            'pipoUsage.tasksUsed': credits
          },
          $set: {
            'pipoCredits.branchAllocations.$.updatedAt': new Date()
          }
        },
        { new: true, session }
      );

      if (!updatedTenant) {
        throw new CreditExhaustedError(
          'PIPO_CREDITS_EXHAUSTED',
          credits,
          balanceBefore,
          'Concurrent branch credit debit conflict or insufficient branch Pipo credits.'
        );
      }

      const nextEntry = (updatedTenant.pipoCredits?.branchAllocations || []).find(
        (b) => b.branchId === existingEntry.branchId
      );
      const branchBalanceAfter = Math.max(0, Number(nextEntry?.balance || 0));
      const monthlyRemaining = Math.max(0, Number(updatedTenant.pipoCredits?.monthlyRemaining || 0));
      const topUpBalance = Math.max(0, Number(updatedTenant.pipoCredits?.topUpBalance || 0));

      const [transaction] = await WalletTransaction.create(
        [
          {
            tenantId: updatedTenant._id,
            branchId: normBranch,
            walletScope: 'pipo_credits',
            type: 'debit',
            amount: credits,
            creditsDelta: -credits,
            balanceBefore,
            balanceAfter: branchBalanceAfter,
            description: params.description,
            reference: params.reference,
            category: params.category,
            performedBy: params.performedBy
          }
        ],
        session ? { session } : {}
      );

      await invalidateTenantCache(updatedTenant).catch(() => {});

      return {
        success: true,
        walletScope: 'pipo_credits',
        creditsChanged: -credits,
        balanceBefore,
        balanceAfter: branchBalanceAfter,
        monthlyRemaining,
        topUpBalance,
        branchId: normBranch,
        branchBalanceAfter,
        transaction
      };
    });
  }

  return debitBucketedCredits('pipo_credits', params);
}

/**
 * Super Admin moves credits from the Organisation Unallocated Pipo Pool into a specific Salon/Branch sub-wallet.
 * Example: Buy 2,000 Cr once -> allocate 500 to Salon A, 1,200 to Salon B, 300 to Salon C.
 */
export async function allocatePipoCreditsToBranch(params: {
  tenantId: string | Types.ObjectId;
  branchId: string;
  branchName?: string;
  credits: number;
  performedBy?: string | Types.ObjectId;
}): Promise<{
  success: boolean;
  branchId: string;
  branchBalanceAfter: number;
  unallocatedPoolAfter: number;
}> {
  const credits = Math.floor(Number(params.credits || 0));
  if (!Number.isFinite(credits) || credits <= 0) {
    throw new Error('Allocation credits must be a positive integer.');
  }
  const normBranch = normalizeWalletBranchId(params.branchId);
  if (!normBranch || normBranch === 'all') {
    throw new Error('Please select a specific salon branch to allocate credits to.');
  }

  return withMongoTransaction(async (session) => {
    const tenant = await ensureTenantCreditWalletsInitialized(params.tenantId, session);
    const w1 = tenant.pipoCredits!;
    const monthlyAvail = Math.max(0, Number(w1.monthlyRemaining || 0));
    const topUpAvail = Math.max(0, Number(w1.topUpBalance || 0));
    const poolAvail = monthlyAvail + topUpAvail;

    if (poolAvail < credits) {
      throw new Error(
        `Insufficient unallocated pool balance. Available to allocate: ${poolAvail.toLocaleString('en-IN')} Cr, requested: ${credits.toLocaleString('en-IN')} Cr.`
      );
    }

    const fromMonthly = Math.min(monthlyAvail, credits);
    const fromTopUp = credits - fromMonthly;
    const existing = (w1.branchAllocations || []).find(
      (b) => normalizeWalletBranchId(b.branchId) === normBranch
    );

    let updatedTenant: ITenant | null = null;
    if (existing) {
      updatedTenant = await Tenant.findOneAndUpdate(
        {
          _id: tenant._id,
          'pipoCredits.monthlyRemaining': { $gte: fromMonthly },
          'pipoCredits.topUpBalance': { $gte: fromTopUp },
          'pipoCredits.branchAllocations.branchId': existing.branchId
        },
        {
          $inc: {
            'pipoCredits.monthlyRemaining': -fromMonthly,
            'pipoCredits.topUpBalance': -fromTopUp,
            'pipoCredits.branchAllocations.$.balance': credits,
            'pipoCredits.branchAllocations.$.allocatedTotal': credits
          },
          $set: {
            'pipoCredits.branchAllocationEnabled': true,
            ...(params.branchName ? { 'pipoCredits.branchAllocations.$.branchName': params.branchName.trim() } : {}),
            'pipoCredits.branchAllocations.$.updatedAt': new Date()
          }
        },
        { new: true, session }
      );
    } else {
      updatedTenant = await Tenant.findOneAndUpdate(
        {
          _id: tenant._id,
          'pipoCredits.monthlyRemaining': { $gte: fromMonthly },
          'pipoCredits.topUpBalance': { $gte: fromTopUp }
        },
        {
          $inc: {
            'pipoCredits.monthlyRemaining': -fromMonthly,
            'pipoCredits.topUpBalance': -fromTopUp
          },
          $set: {
            'pipoCredits.branchAllocationEnabled': true
          },
          $push: {
            'pipoCredits.branchAllocations': {
              branchId: normBranch,
              branchName: params.branchName?.trim() || normBranch,
              balance: credits,
              allocatedTotal: credits,
              usedThisCycle: 0,
              lifetimeUsed: 0,
              updatedAt: new Date()
            }
          }
        },
        { new: true, session }
      );
    }

    if (!updatedTenant) {
      throw new Error('Concurrent allocation conflict or insufficient unallocated credits.');
    }

    const updatedBranch = (updatedTenant.pipoCredits?.branchAllocations || []).find(
      (b) => normalizeWalletBranchId(b.branchId) === normBranch
    );
    const branchBalanceAfter = Math.max(0, Number(updatedBranch?.balance || 0));
    const unallocatedPoolAfter =
      Math.max(0, Number(updatedTenant.pipoCredits?.monthlyRemaining || 0)) +
      Math.max(0, Number(updatedTenant.pipoCredits?.topUpBalance || 0));

    await WalletTransaction.create(
      [
        {
          tenantId: updatedTenant._id,
          branchId: normBranch,
          walletScope: 'pipo_credits',
          type: 'credit',
          amount: credits,
          creditsDelta: credits,
          balanceBefore: Math.max(0, Number(existing?.balance || 0)),
          balanceAfter: branchBalanceAfter,
          description: `Super Admin allocated ${credits} Pipo Cr to ${params.branchName || normBranch}`,
          category: 'pipo_branch_allocate',
          performedBy: params.performedBy
        }
      ],
      session ? { session } : {}
    );

    await invalidateTenantCache(updatedTenant).catch(() => {});

    return {
      success: true,
      branchId: normBranch,
      branchBalanceAfter,
      unallocatedPoolAfter
    };
  });
}

/**
 * Super Admin reclaims unused Pipo credits from a specific branch sub-wallet back into the Organisation Pool.
 */
export async function reclaimPipoCreditsFromBranch(params: {
  tenantId: string | Types.ObjectId;
  branchId: string;
  credits: number;
  performedBy?: string | Types.ObjectId;
}): Promise<{
  success: boolean;
  branchId: string;
  branchBalanceAfter: number;
  unallocatedPoolAfter: number;
}> {
  const credits = Math.floor(Number(params.credits || 0));
  if (!Number.isFinite(credits) || credits <= 0) {
    throw new Error('Reclaim amount must be a positive integer.');
  }
  const normBranch = normalizeWalletBranchId(params.branchId);

  return withMongoTransaction(async (session) => {
    const tenant = await ensureTenantCreditWalletsInitialized(params.tenantId, session);
    const existing = (tenant.pipoCredits?.branchAllocations || []).find(
      (b) => normalizeWalletBranchId(b.branchId) === normBranch
    );
    const branchBefore = Math.max(0, Number(existing?.balance || 0));
    if (!existing || branchBefore < credits) {
      throw new Error(
        `Branch only has ${branchBefore.toLocaleString('en-IN')} Cr available to reclaim.`
      );
    }

    const updatedTenant = await Tenant.findOneAndUpdate(
      {
        _id: tenant._id,
        'pipoCredits.branchAllocations': {
          $elemMatch: { branchId: existing.branchId, balance: { $gte: credits } }
        }
      },
      {
        $inc: {
          'pipoCredits.branchAllocations.$.balance': -credits,
          'pipoCredits.topUpBalance': credits
        },
        $set: {
          'pipoCredits.branchAllocations.$.updatedAt': new Date()
        }
      },
      { new: true, session }
    );

    if (!updatedTenant) {
      throw new Error('Concurrent reclaim conflict.');
    }

    const nextEntry = (updatedTenant.pipoCredits?.branchAllocations || []).find(
      (b) => b.branchId === existing.branchId
    );
    const branchBalanceAfter = Math.max(0, Number(nextEntry?.balance || 0));
    const unallocatedPoolAfter =
      Math.max(0, Number(updatedTenant.pipoCredits?.monthlyRemaining || 0)) +
      Math.max(0, Number(updatedTenant.pipoCredits?.topUpBalance || 0));

    await WalletTransaction.create(
      [
        {
          tenantId: updatedTenant._id,
          branchId: normBranch,
          walletScope: 'pipo_credits',
          type: 'debit',
          amount: credits,
          creditsDelta: -credits,
          balanceBefore: branchBefore,
          balanceAfter: branchBalanceAfter,
          description: `Super Admin reclaimed ${credits} Pipo Cr from ${existing.branchName || normBranch} back to chain pool`,
          category: 'pipo_branch_reclaim',
          performedBy: params.performedBy
        }
      ],
      session ? { session } : {}
    );

    await invalidateTenantCache(updatedTenant).catch(() => {});

    return {
      success: true,
      branchId: normBranch,
      branchBalanceAfter,
      unallocatedPoolAfter
    };
  });
}

export function creditPipoCredits(params: CreditPackParams): Promise<CreditOperationResult> {
  return creditBucketedTopUp('pipo_credits', params);
}

export function debitCallingCredits(params: CreditDebitParams): Promise<CreditOperationResult> {
  return debitBucketedCredits('calling_credits', params);
}

export function creditCallingCredits(params: CreditPackParams): Promise<CreditOperationResult> {
  return creditBucketedTopUp('calling_credits', params);
}

/**
 * Activates or renews a dedicated Plivo India +91 DID (₹279/mo + ₹400 one-time setup),
 * granting flat 840 Calling Credits (70 mins) / month in Wallet 2 cleanly isolated from Wallet 1.
 */
export async function activateOrRenewCallingDid(params: {
  tenantId: string | Types.ObjectId;
  phoneNumber?: string;
  didCount?: number;
  kycStatus?: 'unverified' | 'pending' | 'verified';
  performedBy?: string | Types.ObjectId;
}): Promise<CreditOperationResult> {
  return withMongoTransaction(async (session) => {
    const tenant = await ensureTenantCreditWalletsInitialized(params.tenantId, session);
    const didCount = Math.max(1, Math.floor(Number(params.didCount || tenant.callingCredits?.didCount || 1)));
    const monthlyGrant = didCount * CALLING_CREDIT_COSTS.DID_INCLUDED_MONTHLY_CREDITS;
    const prevMonthly = Math.max(0, Number(tenant.callingCredits?.monthlyRemaining || 0));
    const topUpBalance = Math.max(0, Number(tenant.callingCredits?.topUpBalance || 0));
    const balanceBefore = prevMonthly + topUpBalance;
    const nextReset = new Date(Date.now() + CYCLE_DURATION_MS);

    const updatedTenant = await Tenant.findByIdAndUpdate(
      tenant._id,
      {
        $set: {
          'callingCredits.didActive': true,
          'callingCredits.didCount': didCount,
          'callingCredits.monthlyQuota': monthlyGrant,
          'callingCredits.monthlyRemaining': monthlyGrant,
          'callingCredits.usedThisCycle': 0,
          'callingCredits.cycleResetAt': nextReset,
          'integrations.telephony.enabled': true,
          'integrations.telephony.provider': 'plivo',
          'integrations.telephony.didMonthlyFeeInr': CALLING_CREDIT_COSTS.DID_MONTHLY_FEE_INR,
          'integrations.telephony.didSetupFeeInr': CALLING_CREDIT_COSTS.DID_SETUP_FEE_INR,
          'integrations.telephony.didSetupPaid': true,
          'integrations.telephony.kycStatus': params.kycStatus || tenant.integrations?.telephony?.kycStatus || 'pending',
          ...(params.phoneNumber ? { 'integrations.telephony.plivoPhoneNumber': params.phoneNumber.trim() } : {})
        }
      },
      { new: true, session }
    );

    if (!updatedTenant) {
      throw new Error(`Failed to activate calling DID for tenant ${params.tenantId}`);
    }

    const balanceAfter = monthlyGrant + topUpBalance;
    const [transaction] = await WalletTransaction.create(
      [
        {
          tenantId: updatedTenant._id,
          walletScope: 'calling_credits',
          type: 'credit',
          amount: monthlyGrant,
          creditsDelta: monthlyGrant,
          packPriceInr: CALLING_CREDIT_COSTS.DID_MONTHLY_FEE_INR * didCount,
          balanceBefore,
          balanceAfter,
          description: `Activated ${didCount} India +91 Plivo DID (${monthlyGrant} Calling Credits / ${monthlyGrant / 12} mins monthly)`,
          category: 'calling_did_rental',
          performedBy: params.performedBy
        }
      ],
      session ? { session } : {}
    );

    await invalidateTenantCache(updatedTenant).catch(() => {});

    return {
      success: true,
      walletScope: 'calling_credits',
      creditsChanged: monthlyGrant,
      balanceBefore,
      balanceAfter,
      monthlyRemaining: monthlyGrant,
      topUpBalance,
      transaction
    };
  });
}

/**
 * Returns complete Wallet 1 (Normal Pipo AI), Wallet 2 (India Calling), INR Wallet,
 * hard caps, and top-up pack catalogs for UI & quota endpoints.
 * Strictly hides organisation-wide quota, unallocated pool, and other branches when `isSuperAdmin === false`.
 */
export async function getDualWalletSummary(
  tenantId: string | Types.ObjectId,
  options?: { branchId?: string; isSuperAdmin?: boolean }
) {
  const tenant = await ensureTenantCreditWalletsInitialized(tenantId);
  const w1 = tenant.pipoCredits!;
  const w2 = tenant.callingCredits!;

  const w1Monthly = Math.max(0, Number(w1.monthlyRemaining || 0));
  const w1TopUp = Math.max(0, Number(w1.topUpBalance || 0));
  const unallocatedPool = w1Monthly + w1TopUp;
  const branchAllocationEnabled = isBranchPipoAllocationActive(tenant);
  const rawBranchAllocations = (w1.branchAllocations || []).map((b) => ({
    branchId: normalizeWalletBranchId(b.branchId),
    branchName: b.branchName || b.branchId,
    balance: Math.max(0, Number(b.balance || 0)),
    allocatedTotal: Math.max(0, Number(b.allocatedTotal || 0)),
    usedThisCycle: Math.max(0, Number(b.usedThisCycle || 0)),
    lifetimeUsed: Math.max(0, Number(b.lifetimeUsed || 0)),
    updatedAt: b.updatedAt
  }));
  const totalAllocatedAcrossBranches = rawBranchAllocations.reduce((s, b) => s + b.balance, 0);
  const chainTotalAvailable = unallocatedPool + totalAllocatedAcrossBranches;

  const normBranch = options?.branchId ? normalizeWalletBranchId(options.branchId) : '';
  const activeBranchEntry =
    normBranch && normBranch !== 'all'
      ? rawBranchAllocations.find((b) => b.branchId === normBranch) || {
          branchId: normBranch,
          branchName: normBranch,
          balance: 0,
          allocatedTotal: 0,
          usedThisCycle: 0,
          lifetimeUsed: 0
        }
      : null;

  const canViewOrgQuota = options?.isSuperAdmin !== false;

  const w2Monthly = Math.max(0, Number(w2.monthlyRemaining || 0));
  const w2TopUp = Math.max(0, Number(w2.topUpBalance || 0));
  const w2Total = w2Monthly + w2TopUp;
  const perMinCost = tenant.integrations?.telephony?.simForwardingEnabled
    ? CALLING_CREDIT_COSTS.SIM_BRIDGE_PER_MIN
    : CALLING_CREDIT_COSTS.WEBRTC_PER_MIN;

  // Non-Super-Admin view: strictly scoped to active salon branch balance ONLY (zero chain total quota leakage!)
  if (!canViewOrgQuota) {
    const branchBalance = branchAllocationEnabled
      ? Math.max(0, Number(activeBranchEntry?.balance || 0))
      : 0;
    const branchUsed = branchAllocationEnabled
      ? Math.max(0, Number(activeBranchEntry?.usedThisCycle || 0))
      : 0;

    return {
      tenantId: tenant._id.toString(),
      canViewOrgQuota: false,
      canManageAllocations: false,
      pipoCredits: {
        scope: 'branch' as const,
        canViewOrgQuota: false,
        canManageAllocations: false,
        branchAllocationEnabled,
        branchId: normBranch || 'main',
        branchName: activeBranchEntry?.branchName || normBranch || 'Current Salon',
        totalAvailable: branchBalance,
        monthlyQuota: 0,
        monthlyRemaining: 0,
        topUpBalance: 0,
        usedThisCycle: branchUsed,
        lifetimeUsed: activeBranchEntry?.lifetimeUsed || 0,
        activeBranch: activeBranchEntry
          ? {
              branchId: activeBranchEntry.branchId,
              branchName: activeBranchEntry.branchName,
              balance: activeBranchEntry.balance,
              allocatedTotal: activeBranchEntry.allocatedTotal,
              usedThisCycle: activeBranchEntry.usedThisCycle
            }
          : null
      },
      callingCredits: {
        didActive: Boolean(w2.didActive),
        didCount: 0,
        didNumber: tenant.integrations?.telephony?.plivoPhoneNumber || null,
        didMonthlyFeeInr: 0,
        didSetupFeeInr: 0,
        didSetupPaid: Boolean(tenant.integrations?.telephony?.didSetupPaid),
        kycStatus: tenant.integrations?.telephony?.kycStatus || 'unverified',
        monthlyQuota: 0,
        monthlyRemaining: 0,
        topUpBalance: 0,
        totalAvailable: 0,
        estimatedMinutesRemaining: 0,
        creditsPerMinute: perMinCost,
        usedThisCycle: 0,
        lifetimeCreditsUsed: 0,
        lifetimeMinutesUsed: 0,
        cycleResetAt: w2.cycleResetAt
      },
      rates: {
        pipo: PIPO_CREDIT_COSTS,
        calling: CALLING_CREDIT_COSTS
      },
      caps: PIPO_HARD_CAPS,
      metaBilling: {
        mode: 'direct_to_meta' as const,
        paymentStatus: 'unknown' as const,
        cycleStartAt: new Date(),
        cycleBillableCount: 0,
        cycleFreeTierCount: 0,
        cycleCategoryCounts: { marketing: 0, utility: 0, authentication: 0, service: 0 },
        estimatedSpendInr: 0,
        syncedSpendAmount: undefined,
        syncedCurrency: 'INR',
        syncedVolume: undefined,
        syncedCategoryBreakdown: [],
        lastSyncedAt: undefined,
        lastWebhookAt: undefined,
        lastPaymentIssueCode: undefined,
        lastPaymentIssueMessage: undefined,
        lastPaymentIssueAt: undefined,
        billingHubUrl: ''
      }
    };
  }

  return {
    tenantId: tenant._id.toString(),
    planTier: tenant.planTier,
    canViewOrgQuota: true,
    canManageAllocations: true,
    inrWallet: {
      balance: tenant.wallet?.balance ?? 0,
      currency: tenant.wallet?.currency || 'INR'
    },
    pipoCredits: {
      scope: branchAllocationEnabled && activeBranchEntry ? ('branch' as const) : ('org' as const),
      canViewOrgQuota: true,
      canManageAllocations: true,
      planTierKey: w1.planTierKey || 'starter_2499',
      monthlyQuota: w1.monthlyQuota || 1000,
      monthlyRemaining: w1Monthly,
      topUpBalance: w1TopUp,
      unallocatedPool,
      totalAllocatedAcrossBranches,
      chainTotalAvailable,
      totalAvailable:
        branchAllocationEnabled && activeBranchEntry
          ? activeBranchEntry.balance
          : unallocatedPool,
      usedThisCycle: w1.usedThisCycle || 0,
      lifetimeUsed: w1.lifetimeUsed || 0,
      cycleResetAt: w1.cycleResetAt,
      branchAllocationEnabled,
      branchAllocations: rawBranchAllocations,
      activeBranch: activeBranchEntry
    },
    callingCredits: {
      didActive: Boolean(w2.didActive),
      didCount: w2.didCount || 0,
      didNumber: tenant.integrations?.telephony?.plivoPhoneNumber || null,
      didMonthlyFeeInr: tenant.integrations?.telephony?.didMonthlyFeeInr ?? CALLING_CREDIT_COSTS.DID_MONTHLY_FEE_INR,
      didSetupFeeInr: tenant.integrations?.telephony?.didSetupFeeInr ?? CALLING_CREDIT_COSTS.DID_SETUP_FEE_INR,
      didSetupPaid: Boolean(tenant.integrations?.telephony?.didSetupPaid),
      kycStatus: tenant.integrations?.telephony?.kycStatus || 'unverified',
      monthlyQuota: w2.monthlyQuota || 0,
      monthlyRemaining: w2Monthly,
      topUpBalance: w2TopUp,
      totalAvailable: w2Total,
      estimatedMinutesRemaining: Math.floor(w2Total / perMinCost),
      creditsPerMinute: perMinCost,
      usedThisCycle: w2.usedThisCycle || 0,
      lifetimeCreditsUsed: w2.lifetimeCreditsUsed || 0,
      lifetimeMinutesUsed: w2.lifetimeMinutesUsed || 0,
      cycleResetAt: w2.cycleResetAt
    },
    rates: {
      pipo: PIPO_CREDIT_COSTS,
      calling: CALLING_CREDIT_COSTS
    },
    caps: PIPO_HARD_CAPS,
    packs: {
      pipoTopUps: PIPO_TOPUP_PACKS,
      callingTopUps: CALLING_TOPUP_PACKS
    },
    metaBilling: getMetaBillingSummary(tenant)
  };
}
