import crypto from 'node:crypto';
import { Types } from 'mongoose';
import getWeddingAgencyModel, { WeddingModuleKey, WeddingPlanType } from '../models/Agency';
import getWeddingModelDef from '../models/Wedding';
import getWeddingPaymentOrderModel, {
  getNextWeddingInvoiceNumber,
  IWeddingPaymentOrder,
} from '../models/WeddingPaymentOrder';
import getWeddingBillingLedgerModel from '../models/WeddingBillingLedger';
import { assertValidWeddingStorageKey } from '../adapters/storage/PrivateR2WeddingAdapter';
import { getStorageAdapter } from '../adapters';
import { applyInternalEntitlementUpdate } from '../services/entitlementService';
import {
  computeWeddingSkuPricing,
  listPublicBillingCatalog,
  WEDDING_BILLING_CATALOG,
} from './weddingBillingCatalog';
import {
  calculateWeddingGstPaise,
  getIndianGstStateName,
  getSellerGstConfig,
  INDIAN_GST_STATES,
  normalizeStateCode,
  resolveBuyerGstState,
} from './gstCalculator';
import {
  createWeddingCashfreeOrder,
  generateWeddingCashfreeOrderId,
  getWeddingCashfreeConfig,
  getWeddingCashfreeOrder,
  verifyWeddingCashfreeWebhookSignature,
} from './CashfreeWeddingAdapter';
import { generateAndStoreWeddingGstInvoicePdf } from './gstInvoicePdfService';

const PLAN_RANK: Record<WeddingPlanType, number> = {
  free_sandbox: 0,
  custom_plan: 1,
  single_event: 2,
  season_pack: 3,
  pro_agency: 4,
};

function resolveNonDowngradingPlanType(
  current: WeddingPlanType | undefined,
  incoming: WeddingPlanType | undefined
): WeddingPlanType | undefined {
  if (!incoming) return current;
  if (!current) return incoming;
  return (PLAN_RANK[incoming] ?? 0) >= (PLAN_RANK[current] ?? 0) ? incoming : current;
}

function buildSafeWeddingReturnUrl(rawReturnUrl: unknown, orderId: string): string {
  const defaultBase = (
    process.env.PUBLIC_APP_URL ||
    process.env.FRONTEND_URL ||
    'http://localhost:3000'
  ).replace(/\/+$/, '');
  const fallback = `${defaultBase}/weds/planner?tab=billing&wedding_order_id=${encodeURIComponent(orderId)}`;
  if (typeof rawReturnUrl !== 'string' || !rawReturnUrl.trim()) {
    return fallback;
  }
  try {
    const parsed = new URL(rawReturnUrl.trim());
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return fallback;
    }
    parsed.searchParams.set('wedding_order_id', orderId);
    return parsed.toString();
  } catch {
    return fallback;
  }
}

export function serializePaymentOrderForClient(order: IWeddingPaymentOrder | any) {
  if (!order) return null;
  return {
    _id: String(order._id),
    orderId: order.orderId,
    cfOrderId: order.cfOrderId || null,
    agencyId: String(order.agencyId),
    weddingId: order.weddingId ? String(order.weddingId) : null,
    skuCode: order.skuCode,
    skuTitle: order.skuTitle,
    quantity: Number(order.quantity || 1),
    unitPricePaise: Number(order.unitPricePaise || 0),
    subtotalPaise: Number(order.subtotalPaise || 0),
    cgstPaise: Number(order.cgstPaise || 0),
    sgstPaise: Number(order.sgstPaise || 0),
    igstPaise: Number(order.igstPaise || 0),
    totalPaise: Number(order.totalPaise || 0),
    amountInr: Number(((order.totalPaise || 0) / 100).toFixed(2)),
    currency: order.currency || 'INR',
    gstMeta: order.gstMeta,
    status: order.status,
    cashfreeEnv: order.cashfreeEnv,
    orderExpiryTime: order.orderExpiryTime || null,
    invoiceNumber: order.invoiceNumber || null,
    hasInvoicePdf: Boolean(order.invoiceStorageKey || order.status === 'PAID' || order.status === 'REFUNDED'),
    cfPaymentId: order.cfPaymentId || null,
    cfRefundId: order.cfRefundId || null,
    creditsGranted: Number(order.creditsGranted || 0),
    creditsReversed: Number(order.creditsReversed || 0),
    fulfilledAt: order.fulfilledAt || null,
    refundedAt: order.refundedAt || null,
    failureReason: order.failureReason || null,
    createdAt: order.createdAt,
  };
}

export async function getWeddingBillingCatalogForAgency(agencyId: string) {
  const Agency = getWeddingAgencyModel();
  const Wedding = getWeddingModelDef();
  const PaymentOrder = getWeddingPaymentOrderModel();
  const BillingLedger = getWeddingBillingLedgerModel();

  const [agency, weddings, orders, ledger] = await Promise.all([
    Agency.findById(agencyId).lean(),
    Wedding.find({ agencyId, isDemo: { $ne: true } })
      .select('_id title coupleNames subdomainSlug status wabaAddonUnlocked guestCapBoost')
      .sort({ createdAt: -1 })
      .lean(),
    PaymentOrder.find({ agencyId }).sort({ createdAt: -1 }).limit(50).lean(),
    BillingLedger.find({ agencyId }).sort({ createdAt: -1 }).limit(50).lean(),
  ]);

  if (!agency) {
    const err: any = new Error('Agency not found.');
    err.status = 404;
    throw err;
  }

  const buyerProfile = {
    legalName: agency.legalName,
    agencyName: agency.name,
    gstin: agency.gstin,
    billingStateCode: agency.billingStateCode,
    billingStateName: agency.billingStateName,
    billingAddress: agency.billingAddress,
  };
  const buyerState = resolveBuyerGstState(buyerProfile);
  const seller = getSellerGstConfig();
  const sampleGst = calculateWeddingGstPaise(10000, buyerProfile);

  const skus = listPublicBillingCatalog().map((sku) => {
    const gst = calculateWeddingGstPaise(sku.unitPricePaise, buyerProfile);
    return {
      ...sku,
      gstPreview: {
        subtotalPaise: gst.subtotalPaise,
        cgstPaise: gst.cgstPaise,
        sgstPaise: gst.sgstPaise,
        igstPaise: gst.igstPaise,
        totalTaxPaise: gst.totalTaxPaise,
        totalPaise: gst.totalPaise,
        taxType: gst.taxType,
        cgstRatePct: gst.gstMeta.cgstRatePct,
        sgstRatePct: gst.gstMeta.sgstRatePct,
        igstRatePct: gst.gstMeta.igstRatePct,
      },
    };
  });

  const cfCfg = getWeddingCashfreeConfig();
  return {
    cashfreeEnv: cfCfg.mode,
    cashfreeConfigured: cfCfg.configured,
    seller,
    indianGstStates: INDIAN_GST_STATES,
    gstProfile: {
      legalName: agency.legalName || agency.name,
      agencyName: agency.name,
      gstin: agency.gstin || '',
      billingStateCode: buyerState.buyerStateCode || '',
      billingStateName:
        buyerState.buyerStateName ||
        (buyerState.buyerStateCode ? getIndianGstStateName(buyerState.buyerStateCode) : '') ||
        '',
      billingAddress: agency.billingAddress || '',
      taxType: sampleGst.taxType,
      cgstRatePct: sampleGst.gstMeta.cgstRatePct,
      sgstRatePct: sampleGst.gstMeta.sgstRatePct,
      igstRatePct: sampleGst.gstMeta.igstRatePct,
      placeOfSupply: sampleGst.gstMeta.placeOfSupply,
    },
    entitlements: agency.entitlements,
    weddings: weddings.map((w: any) => ({
      _id: String(w._id),
      title: w.title,
      coupleNames: w.coupleNames,
      subdomainSlug: w.subdomainSlug,
      status: w.status,
      wabaAddonUnlocked: Boolean(w.wabaAddonUnlocked),
      guestCapBoost: Number(w.guestCapBoost || 0),
    })),
    skus,
    orders: orders.map(serializePaymentOrderForClient),
    ledger: ledger.map((entry: any) => ({
      _id: String(entry._id),
      orderId: entry.orderId,
      weddingId: entry.weddingId ? String(entry.weddingId) : null,
      invoiceNumber: entry.invoiceNumber || null,
      entryType: entry.entryType,
      skuCode: entry.skuCode,
      description: entry.description,
      creditsDelta: Number(entry.creditsDelta || 0),
      amountPaise: Number(entry.amountPaise || 0),
      taxPaise: Number(entry.taxPaise || 0),
      totalPaise: Number(entry.totalPaise || 0),
      cfPaymentId: entry.cfPaymentId || null,
      cfRefundId: entry.cfRefundId || null,
      createdAt: entry.createdAt,
    })),
  };
}

export async function createWeddingCheckoutOrder(input: {
  agencyId: string;
  userId?: string;
  userName?: string;
  skuCode: unknown;
  quantity?: unknown;
  weddingId?: unknown;
  returnUrl?: unknown;
}) {
  // Always price strictly from server-side authoritative catalog (never trust client price/GST)
  const pricing = computeWeddingSkuPricing(input.skuCode, input.quantity ?? 1);
  const Agency = getWeddingAgencyModel();
  const Wedding = getWeddingModelDef();
  const PaymentOrder = getWeddingPaymentOrderModel();

  const agency = await Agency.findById(input.agencyId).lean();
  if (!agency || agency.isActive === false) {
    const err: any = new Error('Agency not found or inactive.');
    err.status = 404;
    throw err;
  }

  let targetWedding: any = null;
  if (pricing.scope === 'wedding') {
    const wid = String(input.weddingId || '').trim();
    if (!wid || !Types.ObjectId.isValid(wid)) {
      const err: any = new Error('Please select a wedding workspace for this per-wedding add-on.');
      err.status = 400;
      err.code = 'WEDDING_ID_REQUIRED';
      throw err;
    }
    targetWedding = await Wedding.findOne({ _id: wid, agencyId: agency._id }).lean();
    if (!targetWedding) {
      const err: any = new Error('Selected wedding workspace does not belong to your agency.');
      err.status = 404;
      err.code = 'WEDDING_NOT_FOUND';
      throw err;
    }
    if (targetWedding.isDemo) {
      const err: any = new Error('Paid add-ons cannot be purchased for demo sandbox weddings.');
      err.status = 400;
      err.code = 'DEMO_WEDDING_NOT_BILLABLE';
      throw err;
    }
    if (pricing.skuCode === 'addon_dedicated_waba' && targetWedding.wabaAddonUnlocked) {
      const err: any = new Error(
        'Dedicated Branded WhatsApp Number is already unlocked on this wedding.'
      );
      err.status = 409;
      err.code = 'WABA_ADDON_ALREADY_UNLOCKED';
      throw err;
    }
  }

  const gst = calculateWeddingGstPaise(pricing.subtotalPaise, {
    legalName: agency.legalName,
    agencyName: agency.name,
    gstin: agency.gstin,
    billingStateCode: agency.billingStateCode,
    billingStateName: agency.billingStateName,
    billingAddress: agency.billingAddress,
  });

  const orderId = generateWeddingCashfreeOrderId();
  const idempotencyKey = `wed_idk_${Date.now()}_${crypto.randomBytes(6).toString('hex')}`;
  const orderExpiryTime = new Date(Date.now() + 30 * 60 * 1000);
  const amountInr = Number((gst.totalPaise / 100).toFixed(2));
  const cfCfg = getWeddingCashfreeConfig();

  const backendBase = (
    process.env.PUBLIC_BACKEND_URL ||
    process.env.NEXT_PUBLIC_API_URL ||
    ''
  ).replace(/\/+$/, '');
  const notifyUrl = backendBase ? `${backendBase}/api/wedding/webhooks/cashfree` : undefined;
  const returnUrl = buildSafeWeddingReturnUrl(input.returnUrl, orderId);

  const createdOrder = await PaymentOrder.create({
    orderId,
    agencyId: agency._id,
    ...(targetWedding ? { weddingId: targetWedding._id } : {}),
    skuCode: pricing.skuCode,
    skuTitle: pricing.title,
    quantity: pricing.quantity,
    unitPricePaise: pricing.unitPricePaise,
    subtotalPaise: gst.subtotalPaise,
    cgstPaise: gst.cgstPaise,
    sgstPaise: gst.sgstPaise,
    igstPaise: gst.igstPaise,
    totalPaise: gst.totalPaise,
    currency: 'INR',
    gstMeta: gst.gstMeta,
    status: 'PENDING',
    cashfreeEnv: cfCfg.mode,
    orderExpiryTime,
    idempotencyKey,
    creditsGranted: 0,
    creditsReversed: 0,
    ...(input.userId && Types.ObjectId.isValid(input.userId)
      ? { createdByUserId: new Types.ObjectId(input.userId) }
      : {}),
    ...(input.userName ? { createdByName: input.userName } : {}),
  });

  try {
    const cfOrder = await createWeddingCashfreeOrder({
      orderId,
      amountInr,
      currency: 'INR',
      customerId: String(agency._id),
      customerName: agency.legalName || agency.name || 'Wedding Planner',
      returnUrl,
      notifyUrl,
      orderExpiryTimeIso: orderExpiryTime.toISOString(),
      orderNote: `Tharo Wedding OS: ${pricing.title}`,
      orderTags: {
        vertical: 'wedding_os',
        agencyId: String(agency._id),
        skuCode: pricing.skuCode,
        ...(targetWedding ? { weddingId: String(targetWedding._id) } : {}),
      },
      idempotencyKey,
    });

    createdOrder.cfOrderId = cfOrder.cfOrderId;
    createdOrder.paymentSessionId = cfOrder.paymentSessionId;
    createdOrder.cashfreeEnv = cfOrder.cashfreeEnv;
    await createdOrder.save();

    return {
      orderId: createdOrder.orderId,
      cfOrderId: createdOrder.cfOrderId || null,
      paymentSessionId: cfOrder.paymentSessionId,
      cashfreeEnv: cfOrder.cashfreeEnv,
      amountInr,
      subtotalPaise: gst.subtotalPaise,
      cgstPaise: gst.cgstPaise,
      sgstPaise: gst.sgstPaise,
      igstPaise: gst.igstPaise,
      totalPaise: gst.totalPaise,
      gstBreakdown: gst.gstMeta,
      orderExpiryTime: orderExpiryTime.toISOString(),
      skuCode: pricing.skuCode,
      skuTitle: pricing.title,
      quantity: pricing.quantity,
      weddingId: targetWedding ? String(targetWedding._id) : null,
    };
  } catch (err) {
    await PaymentOrder.deleteOne({ _id: createdOrder._id, status: 'PENDING' }).catch(() => null);
    throw err;
  }
}

export async function fulfillWeddingPaymentOrderAtomic(input: {
  orderId: string;
  cfPaymentId?: string;
  cfOrderId?: string;
}): Promise<{
  found: boolean;
  deduped: boolean;
  order: IWeddingPaymentOrder | null;
}> {
  const PaymentOrder = getWeddingPaymentOrderModel();
  const BillingLedger = getWeddingBillingLedgerModel();
  const Agency = getWeddingAgencyModel();
  const Wedding = getWeddingModelDef();

  const now = new Date();
  const transitioned = await PaymentOrder.findOneAndUpdate(
    {
      orderId: input.orderId,
      status: { $nin: ['PAID', 'REFUNDED'] },
    },
    {
      $set: {
        status: 'PAID',
        ...(input.cfPaymentId ? { cfPaymentId: input.cfPaymentId } : {}),
        ...(input.cfOrderId ? { cfOrderId: input.cfOrderId } : {}),
        fulfilledAt: now,
        failureReason: undefined,
      },
    },
    { new: true }
  );

  if (!transitioned) {
    const existing = await PaymentOrder.findOne({ orderId: input.orderId });
    if (!existing) {
      return { found: false, deduped: false, order: null };
    }
    return { found: true, deduped: true, order: existing };
  }

  const pricing = computeWeddingSkuPricing(transitioned.skuCode, transitioned.quantity);
  const agency = await Agency.findById(transitioned.agencyId).lean();
  const skuDef = WEDDING_BILLING_CATALOG[transitioned.skuCode];
  let creditsGranted = 0;

  if (pricing.scope === 'agency' && agency) {
    const currentEnt = agency.entitlements || ({} as any);
    const nextPlanType = resolveNonDowngradingPlanType(currentEnt.planType, pricing.planType);
    const nextMaxGuests = Math.max(
      Number(currentEnt.maxGuestsPerWedding || 250),
      Number(pricing.maxGuestsPerWedding || 0)
    );
    const curMaxActive = Number(currentEnt.maxActiveWeddings || 0);
    const nextMaxActive =
      pricing.maxActiveWeddings !== undefined
        ? curMaxActive === 0
          ? 0
          : Math.max(curMaxActive, pricing.maxActiveWeddings)
        : undefined;
    const mergedModules = Array.from(
      new Set<WeddingModuleKey>([
        ...((currentEnt.enabledModules || []) as WeddingModuleKey[]),
        ...((pricing.enabledModules || []) as WeddingModuleKey[]),
      ])
    );

    await applyInternalEntitlementUpdate({
      agencyId: String(transitioned.agencyId),
      idempotencyKey: `cf_ord_${transitioned.orderId}`,
      planType: nextPlanType,
      addEventCredits: pricing.creditsToGrant,
      maxGuestsPerWedding: nextMaxGuests,
      ...(nextMaxActive !== undefined ? { maxActiveWeddings: nextMaxActive } : {}),
      ...(mergedModules.length > 0 ? { enabledModules: mergedModules } : {}),
    });
    creditsGranted = pricing.creditsToGrant;
  } else if (transitioned.skuCode === 'addon_dedicated_waba' && transitioned.weddingId) {
    await Wedding.updateOne(
      { _id: transitioned.weddingId, agencyId: transitioned.agencyId },
      { $set: { wabaAddonUnlocked: true } }
    );
  } else if (transitioned.skuCode === 'addon_guest_boost_500' && transitioned.weddingId) {
    await Wedding.updateOne(
      { _id: transitioned.weddingId, agencyId: transitioned.agencyId },
      { $inc: { guestCapBoost: 500 * transitioned.quantity } }
    );
  }

  const invoiceNumber =
    transitioned.invoiceNumber || (await getNextWeddingInvoiceNumber(now));
  transitioned.invoiceNumber = invoiceNumber;
  transitioned.creditsGranted = creditsGranted;

  let weddingTitle: string | undefined;
  if (transitioned.weddingId) {
    const wed = await Wedding.findById(transitioned.weddingId).select('title').lean();
    weddingTitle = wed?.title ? String(wed.title) : undefined;
  }

  const invoiceStorageKey = await generateAndStoreWeddingGstInvoicePdf({
    agencyId: String(transitioned.agencyId),
    order: transitioned,
    weddingTitle,
  });
  transitioned.invoiceStorageKey = invoiceStorageKey;
  await transitioned.save();

  const taxPaise =
    Number(transitioned.cgstPaise || 0) +
    Number(transitioned.sgstPaise || 0) +
    Number(transitioned.igstPaise || 0);
  const entryType =
    pricing.scope === 'agency' ? 'PAYMENT_CREDIT' : 'ADDON_PURCHASE';
  const desc = weddingTitle
    ? `${skuDef?.title || transitioned.skuTitle} (${weddingTitle}) - ${invoiceNumber}`
    : `${transitioned.skuTitle} (+${creditsGranted} credits) - ${invoiceNumber}`;

  await BillingLedger.create({
    agencyId: transitioned.agencyId,
    ...(transitioned.weddingId ? { weddingId: transitioned.weddingId } : {}),
    orderId: transitioned.orderId,
    invoiceNumber,
    entryType,
    skuCode: transitioned.skuCode,
    description: desc,
    creditsDelta: creditsGranted,
    amountPaise: transitioned.subtotalPaise,
    taxPaise,
    totalPaise: transitioned.totalPaise,
    ...(transitioned.cfPaymentId ? { cfPaymentId: transitioned.cfPaymentId } : {}),
  }).catch((err: any) => {
    if (err?.code !== 11000) {
      throw err;
    }
  });

  return { found: true, deduped: false, order: transitioned };
}

export async function processWeddingOrderRefundAtomic(input: {
  orderId: string;
  cfRefundId?: string;
  refundReason?: string;
}): Promise<{
  found: boolean;
  deduped: boolean;
  order: IWeddingPaymentOrder | null;
}> {
  const PaymentOrder = getWeddingPaymentOrderModel();
  const BillingLedger = getWeddingBillingLedgerModel();
  const Agency = getWeddingAgencyModel();
  const Wedding = getWeddingModelDef();

  const now = new Date();
  const transitioned = await PaymentOrder.findOneAndUpdate(
    {
      orderId: input.orderId,
      status: 'PAID',
    },
    {
      $set: {
        status: 'REFUNDED',
        ...(input.cfRefundId ? { cfRefundId: input.cfRefundId } : {}),
        ...(input.refundReason ? { refundReason: input.refundReason } : {}),
        refundedAt: now,
      },
    },
    { new: true }
  );

  if (!transitioned) {
    const existing = await PaymentOrder.findOne({ orderId: input.orderId });
    return {
      found: Boolean(existing),
      deduped: true,
      order: existing,
    };
  }

  let creditsReversed = 0;
  if (transitioned.creditsGranted > 0) {
    const reqReverse = Number(transitioned.creditsGranted || 0);
    // Atomic conditional debit prevents over-debiting under concurrent refunds
    const debitedFull = await Agency.findOneAndUpdate(
      {
        _id: transitioned.agencyId,
        'entitlements.eventCreditsRemaining': { $gte: reqReverse },
      },
      {
        $inc: { 'entitlements.eventCreditsRemaining': -reqReverse },
        $set: { 'entitlements.updatedAt': now },
      },
      { new: true }
    ).lean();
    let updatedAgency = debitedFull;
    if (debitedFull) {
      creditsReversed = reqReverse;
    } else {
      const agency = await Agency.findById(transitioned.agencyId).select('entitlements').lean();
      const avail = Math.max(0, Number(agency?.entitlements?.eventCreditsRemaining || 0));
      creditsReversed = Math.min(reqReverse, avail);
      if (creditsReversed > 0) {
        const partial = await Agency.findOneAndUpdate(
          {
            _id: transitioned.agencyId,
            'entitlements.eventCreditsRemaining': { $gte: creditsReversed },
          },
          {
            $inc: { 'entitlements.eventCreditsRemaining': -creditsReversed },
            $set: { 'entitlements.updatedAt': now },
          },
          { new: true }
        ).lean();
        updatedAgency = partial;
        if (!partial) creditsReversed = 0;
      } else {
        updatedAgency = agency;
      }
    }
    if (updatedAgency) {
      await Agency.updateOne(
        { _id: transitioned.agencyId },
        {
          $push: {
            creditLedger: {
              $each: [
                {
                  entryId: `cl_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
                  type: 'wedding_refunded',
                  deltaCredits: -creditsReversed,
                  balanceAfter: Number(updatedAgency.entitlements?.eventCreditsRemaining || 0),
                  note: `Refund reversal for order ${transitioned.orderId}${
                    transitioned.invoiceNumber ? ` (${transitioned.invoiceNumber})` : ''
                  }`,
                  createdAt: now,
                },
              ],
              $slice: -200,
            },
          },
        }
      ).catch(() => null);
    }
    transitioned.creditsReversed = creditsReversed;
    await transitioned.save();
  } else if (transitioned.skuCode === 'addon_dedicated_waba' && transitioned.weddingId) {
    const otherActive = await PaymentOrder.exists({
      weddingId: transitioned.weddingId,
      skuCode: 'addon_dedicated_waba',
      status: 'PAID',
      orderId: { $ne: transitioned.orderId },
    });
    if (!otherActive) {
      await Wedding.updateOne(
        { _id: transitioned.weddingId, agencyId: transitioned.agencyId },
        { $set: { wabaAddonUnlocked: false } }
      );
    }
  } else if (transitioned.skuCode === 'addon_guest_boost_500' && transitioned.weddingId) {
    const wed = await Wedding.findOne({
      _id: transitioned.weddingId,
      agencyId: transitioned.agencyId,
    })
      .select('guestCapBoost')
      .lean();
    if (wed) {
      const nextBoost = Math.max(
        0,
        Number(wed.guestCapBoost || 0) - 500 * Number(transitioned.quantity || 1)
      );
      await Wedding.updateOne(
        { _id: transitioned.weddingId, agencyId: transitioned.agencyId },
        { $set: { guestCapBoost: nextBoost } }
      );
    }
  }

  const taxPaise =
    Number(transitioned.cgstPaise || 0) +
    Number(transitioned.sgstPaise || 0) +
    Number(transitioned.igstPaise || 0);
  await BillingLedger.create({
    agencyId: transitioned.agencyId,
    ...(transitioned.weddingId ? { weddingId: transitioned.weddingId } : {}),
    orderId: transitioned.orderId,
    invoiceNumber: transitioned.invoiceNumber,
    entryType: 'REFUND_REVERSAL',
    skuCode: transitioned.skuCode,
    description: `Refund processed for ${transitioned.skuTitle} (${transitioned.orderId})`,
    creditsDelta: -creditsReversed,
    amountPaise: -Math.abs(transitioned.subtotalPaise),
    taxPaise: -Math.abs(taxPaise),
    totalPaise: -Math.abs(transitioned.totalPaise),
    ...(transitioned.cfPaymentId ? { cfPaymentId: transitioned.cfPaymentId } : {}),
    ...(transitioned.cfRefundId ? { cfRefundId: transitioned.cfRefundId } : {}),
  }).catch((err: any) => {
    if (err?.code !== 11000) {
      throw err;
    }
  });

  return { found: true, deduped: false, order: transitioned };
}

export async function handleCashfreeWeddingWebhook(input: {
  rawBody: Buffer | string | undefined;
  signature: string;
  timestamp: string;
  payload: any;
}): Promise<{
  statusCode: number;
  body: Record<string, any>;
}> {
  const sigValid = verifyWeddingCashfreeWebhookSignature({
    rawBody: input.rawBody || '',
    signature: input.signature,
    timestamp: input.timestamp,
  });
  if (!sigValid) {
    return {
      statusCode: 401,
      body: {
        code: 'INVALID_CASHFREE_SIGNATURE',
        error: 'Invalid or missing Cashfree webhook signature.',
      },
    };
  }

  const eventType = String(input.payload?.type || '').toUpperCase();
  const orderObj = input.payload?.data?.order || {};
  const paymentObj = input.payload?.data?.payment || {};
  const refundObj = input.payload?.data?.refund || {};

  const orderId = String(orderObj.order_id || refundObj.order_id || '').trim();
  if (!orderId) {
    return { statusCode: 200, body: { received: true, ignored: 'missing_order_id' } };
  }

  const PaymentOrder = getWeddingPaymentOrderModel();
  const existing = await PaymentOrder.findOne({ orderId }).lean();
  if (!existing) {
    return { statusCode: 200, body: { received: true, ignored: 'order_not_found' } };
  }

  if (
    eventType === 'PAYMENT_FAILED_WEBHOOK' ||
    eventType === 'PAYMENT_USER_DROPPED_WEBHOOK' ||
    eventType === 'PAYMENT_FAILED'
  ) {
    await PaymentOrder.updateOne(
      { orderId, status: 'PENDING' },
      {
        $set: {
          status: 'FAILED',
          failureReason: String(
            paymentObj.payment_message ||
              input.payload?.data?.error_details?.error_description ||
              eventType
          ).slice(0, 240),
        },
      }
    );
    return { statusCode: 200, body: { received: true, eventType, status: 'FAILED' } };
  }

  if (eventType === 'REFUND_STATUS_WEBHOOK') {
    const refundStatus = String(refundObj.refund_status || '').toUpperCase();
    if (refundStatus === 'SUCCESS' || refundStatus === 'PROCESSED') {
      const cfRefundId = String(refundObj.cf_refund_id || refundObj.refund_id || '').trim() || undefined;
      const refundReason = String(refundObj.status_description || refundObj.refund_note || 'Cashfree refund processed').slice(0, 240);
      const res = await processWeddingOrderRefundAtomic({
        orderId,
        cfRefundId,
        refundReason,
      });
      return {
        statusCode: 200,
        body: {
          received: true,
          eventType,
          deduped: res.deduped,
          status: res.order?.status || 'REFUNDED',
        },
      };
    }
    return { statusCode: 200, body: { received: true, ignored: `refund_status_${refundStatus}` } };
  }

  if (eventType === 'PAYMENT_SUCCESS_WEBHOOK' || eventType === 'PAYMENT_SUCCESS') {
    const paymentStatus = String(paymentObj.payment_status || 'SUCCESS').toUpperCase();
    if (paymentStatus !== 'SUCCESS') {
      return { statusCode: 200, body: { received: true, ignored: `payment_status_${paymentStatus}` } };
    }
    if (orderObj.order_amount !== undefined) {
      const webhookPaise = Math.round(Number(orderObj.order_amount) * 100);
      if (Math.abs(webhookPaise - Number(existing.totalPaise)) > 1) {
        return {
          statusCode: 400,
          body: {
            code: 'WEBHOOK_AMOUNT_MISMATCH',
            error: 'Webhook order_amount does not match server order total.',
          },
        };
      }
    }
    const cfPaymentId = String(paymentObj.cf_payment_id || `cf_${Date.now()}`).trim();
    const cfOrderId = orderObj.cf_order_id ? String(orderObj.cf_order_id) : undefined;
    const fulfilled = await fulfillWeddingPaymentOrderAtomic({
      orderId,
      cfPaymentId,
      cfOrderId,
    });
    return {
      statusCode: 200,
      body: {
        received: true,
        eventType,
        deduped: fulfilled.deduped,
        status: fulfilled.order?.status || 'PAID',
        invoiceNumber: fulfilled.order?.invoiceNumber || null,
      },
    };
  }

  return { statusCode: 200, body: { received: true, ignored: eventType || 'unknown_event' } };
}

export async function verifyWeddingOrderWithCashfree(input: {
  agencyId: string;
  orderId: string;
}) {
  const PaymentOrder = getWeddingPaymentOrderModel();
  const order = await PaymentOrder.findOne({ orderId: input.orderId });
  if (!order) {
    const err: any = new Error('Order not found.');
    err.status = 404;
    err.code = 'ORDER_NOT_FOUND';
    throw err;
  }
  if (String(order.agencyId) !== String(input.agencyId)) {
    const err: any = new Error('Forbidden: order does not belong to your agency.');
    err.status = 403;
    err.code = 'FORBIDDEN_ORDER_ACCESS';
    throw err;
  }

  if (order.status === 'PAID' || order.status === 'REFUNDED') {
    return serializePaymentOrderForClient(order);
  }

  const cfLookup = await getWeddingCashfreeOrder(order.orderId);
  const remoteStatus = String(cfLookup.orderStatus || '').toUpperCase();

  if (remoteStatus === 'PAID') {
    if (
      cfLookup.orderAmountInr !== undefined &&
      Math.abs(Math.round(cfLookup.orderAmountInr * 100) - Number(order.totalPaise)) > 1
    ) {
      const err: any = new Error('Cashfree order amount mismatch during verification.');
      err.status = 400;
      throw err;
    }
    const fulfilled = await fulfillWeddingPaymentOrderAtomic({
      orderId: order.orderId,
      cfPaymentId: cfLookup.cfPaymentId,
      cfOrderId: cfLookup.cfOrderId,
    });
    return serializePaymentOrderForClient(fulfilled.order || order);
  }

  const isExpiredLocally =
    order.orderExpiryTime && new Date(order.orderExpiryTime).getTime() <= Date.now();
  if (remoteStatus === 'EXPIRED' || (remoteStatus === 'ACTIVE' && isExpiredLocally)) {
    await PaymentOrder.updateOne(
      { _id: order._id, status: 'PENDING' },
      {
        $set: {
          status: 'EXPIRED',
          failureReason: cfLookup.failureReason || 'Order expired past expiry window.',
        },
      }
    );
  } else if (remoteStatus === 'TERMINATED') {
    await PaymentOrder.updateOne(
      { _id: order._id, status: 'PENDING' },
      {
        $set: {
          status: 'FAILED',
          failureReason: cfLookup.failureReason || 'Checkout terminated before completion.',
        },
      }
    );
  }

  const fresh = await PaymentOrder.findById(order._id).lean();
  return serializePaymentOrderForClient(fresh);
}

export async function reconcileExpiredWeddingPaymentOrders(now = new Date()): Promise<{
  scannedCount: number;
  expiredCount: number;
  recoveredPaidCount: number;
}> {
  const PaymentOrder = getWeddingPaymentOrderModel();
  const staleOrders = await PaymentOrder.find({
    status: 'PENDING',
    orderExpiryTime: { $lte: now },
  })
    .limit(50)
    .lean();

  let expiredCount = 0;
  let recoveredPaidCount = 0;

  for (const ord of staleOrders) {
    const cfLookup = await getWeddingCashfreeOrder(ord.orderId).catch(() => null);
    if (cfLookup && String(cfLookup.orderStatus || '').toUpperCase() === 'PAID') {
      const fulfilled = await fulfillWeddingPaymentOrderAtomic({
        orderId: ord.orderId,
        cfPaymentId: cfLookup.cfPaymentId,
        cfOrderId: cfLookup.cfOrderId,
      });
      if (!fulfilled.deduped) recoveredPaidCount += 1;
      continue;
    }

    const res = await PaymentOrder.updateOne(
      { _id: ord._id, status: 'PENDING' },
      {
        $set: {
          status: 'EXPIRED',
          failureReason: 'Checkout session expired without completed payment.',
        },
      }
    );
    if (res.modifiedCount > 0) expiredCount += 1;
  }

  return {
    scannedCount: staleOrders.length,
    expiredCount,
    recoveredPaidCount,
  };
}

export async function getWeddingOrderInvoiceDownloadUrl(input: {
  agencyId: string;
  orderId: string;
}): Promise<{
  downloadUrl: string;
  invoiceNumber: string;
  fileName: string;
  storageKey: string;
}> {
  const PaymentOrder = getWeddingPaymentOrderModel();
  const order = await PaymentOrder.findOne({ orderId: input.orderId });
  if (!order) {
    const err: any = new Error('Order not found.');
    err.status = 404;
    err.code = 'ORDER_NOT_FOUND';
    throw err;
  }
  if (String(order.agencyId) !== String(input.agencyId)) {
    const err: any = new Error('Forbidden: GST invoice belongs to another agency.');
    err.status = 403;
    err.code = 'FORBIDDEN_INVOICE_ACCESS';
    throw err;
  }
  if (order.status !== 'PAID' && order.status !== 'REFUNDED') {
    const err: any = new Error('GST Tax Invoice is available only after payment is completed.');
    err.status = 400;
    err.code = 'INVOICE_NOT_AVAILABLE';
    throw err;
  }

  if (!order.invoiceNumber) {
    order.invoiceNumber = await getNextWeddingInvoiceNumber(order.fulfilledAt || order.createdAt);
    await order.save();
  }

  const storage = getStorageAdapter();
  let storageKey = order.invoiceStorageKey;
  let needsGenerate = !storageKey;
  if (storageKey) {
    assertValidWeddingStorageKey(storageKey, { agencyId: String(order.agencyId) });
    const existingStream = await storage.getObjectStream(storageKey).catch(() => null);
    if (!existingStream) {
      needsGenerate = true;
    } else {
      existingStream.destroy?.();
    }
  }

  if (needsGenerate) {
    let weddingTitle: string | undefined;
    if (order.weddingId) {
      const wed = await getWeddingModelDef()
        .findById(order.weddingId)
        .select('title')
        .lean();
      weddingTitle = wed?.title ? String(wed.title) : undefined;
    }
    storageKey = await generateAndStoreWeddingGstInvoicePdf({
      agencyId: String(order.agencyId),
      order,
      weddingTitle,
    });
    order.invoiceStorageKey = storageKey;
    await order.save();
  }

  const validKey = assertValidWeddingStorageKey(storageKey!, {
    agencyId: String(order.agencyId),
  });
  const fileName = `${order.invoiceNumber}.pdf`;
  const downloadUrl = await storage.createPresignedDownloadUrl(validKey, 600, fileName);
  return {
    downloadUrl,
    invoiceNumber: order.invoiceNumber,
    fileName,
    storageKey: validKey,
  };
}
