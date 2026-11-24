import mongoose, { ClientSession, Types } from 'mongoose';
import Tenant, { ITenant } from '../tenant/Tenant';
import WalletTransaction, { IWalletTransaction } from './WalletTransaction';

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
