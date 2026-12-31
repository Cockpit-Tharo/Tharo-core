import { load, type CashfreeInstance } from '@cashfreepayments/cashfree-js';
import { apiClient } from '@/lib/api';

export type CashfreeEnv = 'sandbox' | 'production';

const cachedInstances: Partial<Record<CashfreeEnv, Promise<CashfreeInstance | null>>> = {};

/**
 * Loads the official @cashfreepayments/cashfree-js v3 SDK once per mode (singleton).
 */
export async function getCashfreeInstance(mode: CashfreeEnv = 'sandbox'): Promise<CashfreeInstance> {
  if (!cachedInstances[mode]) {
    cachedInstances[mode] = load({ mode });
  }
  const instance = await cachedInstances[mode];
  if (!instance) {
    delete cachedInstances[mode];
    throw new Error('Cashfree Checkout SDK failed to initialize in this browser.');
  }
  return instance;
}

export type CashfreeModalOutcome =
  | { outcome: 'completed'; paymentMessage?: string }
  | { outcome: 'redirect' }
  | { outcome: 'dismissed' }
  | { outcome: 'error'; message: string };

export async function openCashfreeCheckout(params: {
  paymentSessionId: string;
  environment?: CashfreeEnv;
  redirectTarget?: '_self' | '_blank' | '_modal';
}): Promise<CashfreeModalOutcome> {
  const cf = await getCashfreeInstance(params.environment === 'production' ? 'production' : 'sandbox');
  const result = await cf.checkout({
    paymentSessionId: params.paymentSessionId,
    redirectTarget: params.redirectTarget || '_modal',
  });

  if (result?.error) {
    return {
      outcome: 'error',
      message: result.error.message || 'Cashfree payment could not be completed.',
    };
  }
  if (result?.redirect) {
    return { outcome: 'redirect' };
  }
  if (result?.paymentDetails) {
    return {
      outcome: 'completed',
      paymentMessage: result.paymentDetails.paymentMessage,
    };
  }
  return { outcome: 'dismissed' };
}

export interface SaasOrderStatusResponse {
  orderId: string;
  orderType?: string;
  status: 'pending' | 'paid' | 'failed';
  fulfilled?: boolean;
  vertical?: string;
  planTier?: string;
  amountInr?: number;
  workspace?: {
    tenantId: string;
    name: string;
    slug: string;
    vertical: string;
    planTier: string;
    subscriptionStatus?: string;
    hostUrl?: string;
  } | null;
}

export async function pollSaasOrderStatus(
  orderId: string,
  opts?: { maxAttempts?: number; intervalMs?: number }
): Promise<SaasOrderStatusResponse> {
  const maxAttempts = opts?.maxAttempts ?? 12;
  const intervalMs = opts?.intervalMs ?? 1500;
  let last: SaasOrderStatusResponse | null = null;

  for (let i = 0; i < maxAttempts; i++) {
    const res = await apiClient<SaasOrderStatusResponse>(
      `/api/saas/checkout/${encodeURIComponent(orderId)}/status`
    );
    last = res;
    if (res?.status === 'paid' && res?.fulfilled !== false) {
      return res;
    }
    if (res?.status === 'failed') {
      return res;
    }
    if (i < maxAttempts - 1) {
      await new Promise((r) => setTimeout(r, intervalMs));
    }
  }

  return (
    last || {
      orderId,
      status: 'pending',
    }
  );
}

export type AddonOrderType =
  | 'plan_upgrade'
  | 'pipo_credit_pack'
  | 'calling_credit_pack'
  | 'india_did_activation'
  | 'meta_wallet_recharge';

export interface RunAddonCheckoutResult {
  status: 'paid' | 'redirect' | 'cancelled' | 'pending';
  orderId: string;
  simulated?: boolean;
  orderStatus?: SaasOrderStatusResponse;
}

/**
 * Initiates Cashfree PG checkout for SaaS add-ons / plan upgrades and verifies fulfillment.
 * In offline local dev without Cashfree credentials, completes cleanly via /dev-complete.
 */
export async function runCashfreeAddonCheckout(params: {
  orderType: AddonOrderType;
  planTier?: 'basic' | 'pro' | 'ultra' | 'custom';
  packId?: string;
  didCount?: number;
  phoneNumber?: string;
  amountInr?: number;
  couponCode?: string;
  headers?: Record<string, string>;
}): Promise<RunAddonCheckoutResult> {
  const returnUrl =
    typeof window !== 'undefined' ? `${window.location.origin}${window.location.pathname}` : undefined;

  const created = await apiClient<{
    success: boolean;
    freeActivation?: boolean;
    orderId: string;
    paymentSessionId?: string;
    environment?: CashfreeEnv;
    simulated?: boolean;
    error?: string;
  }>('/api/saas/addons/checkout', {
    method: 'POST',
    headers: params.headers,
    body: JSON.stringify({
      orderType: params.orderType,
      planTier: params.planTier,
      packId: params.packId,
      didCount: params.didCount,
      phoneNumber: params.phoneNumber,
      amountInr: params.amountInr,
      ...(params.couponCode ? { couponCode: params.couponCode } : {}),
      returnUrl,
    }),
  });

  if (!created?.orderId) {
    throw new Error(created?.error || 'Could not initiate Cashfree checkout order.');
  }

  if (created.freeActivation) {
    const finalStatus = await pollSaasOrderStatus(created.orderId, { maxAttempts: 3, intervalMs: 400 });
    return {
      status: 'paid',
      orderId: created.orderId,
      orderStatus: finalStatus,
    };
  }

  if (created.simulated) {
    await apiClient(`/api/saas/checkout/${encodeURIComponent(created.orderId)}/dev-complete`, {
      method: 'POST',
    });
    const finalStatus = await pollSaasOrderStatus(created.orderId, { maxAttempts: 3, intervalMs: 500 });
    return {
      status: 'paid',
      orderId: created.orderId,
      simulated: true,
      orderStatus: finalStatus,
    };
  }

  if (!created.paymentSessionId) {
    throw new Error('Cashfree payment session ID missing from server response.');
  }

  const outcome = await openCashfreeCheckout({
    paymentSessionId: created.paymentSessionId,
    environment: created.environment || 'sandbox',
    redirectTarget: '_modal',
  });

  if (outcome.outcome === 'error') {
    throw new Error(outcome.message);
  }
  if (outcome.outcome === 'redirect') {
    return { status: 'redirect', orderId: created.orderId };
  }
  if (outcome.outcome === 'dismissed') {
    const quickCheck = await pollSaasOrderStatus(created.orderId, { maxAttempts: 1, intervalMs: 0 }).catch(
      () => null
    );
    if (quickCheck?.status === 'paid' && quickCheck.fulfilled !== false) {
      return { status: 'paid', orderId: created.orderId, orderStatus: quickCheck };
    }
    return { status: 'cancelled', orderId: created.orderId };
  }

  const verified = await pollSaasOrderStatus(created.orderId, { maxAttempts: 10, intervalMs: 1500 });
  if (verified.status === 'failed') {
    throw new Error('Cashfree reported that this payment did not succeed.');
  }
  if (verified.status !== 'paid') {
    return { status: 'pending', orderId: created.orderId, orderStatus: verified };
  }

  return {
    status: 'paid',
    orderId: created.orderId,
    orderStatus: verified,
  };
}
