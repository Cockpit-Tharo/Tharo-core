import mongoose from 'mongoose';
import Tenant, { invalidateTenantCache } from '../tenant/Tenant';
import Customer from '../messaging/Customer';
import SalonAppointment from '../../models/salon/SalonAppointment';
import SalonInvoice from '../../models/salon/SalonInvoice';
import { settleSalonInvoiceSideEffects } from '../salon/salonInvoiceSettlement';
import { generateAndStorePdfDocument } from '../../connectors/documents/pdfConnector';
import { sendWhatsAppSmartMessage } from '../messaging/smartInterceptor';
import { sendMetaCAPIEvent } from '../../connectors/meta-ads/capiConnector';
import { decryptSecret } from '../security/secretCrypto';
import { triggerWorkflowsForEvent } from '../automation/workflowEngine';
import { broadcastRealtimeEvent } from '../events/pusherService';

export interface ZeroGluePaymentConfirmedInput {
  tenantId: string;
  customerId?: string;
  amountInr: number;
  paymentRef: string;
  provider: 'cashfree' | 'razorpay' | 'phonepe' | 'payu' | 'stripe' | 'upi';
  bookingId?: string;
  invoiceId?: string;
  invoiceNumber?: string;
  itemDescription?: string;
  currency?: string;
  skipWhatsAppReceipt?: boolean;
}

export interface ZeroGlueLoopResult {
  success: boolean;
  attributedRevenueInr: number;
  bookingConfirmed: boolean;
  invoiceSettled: boolean;
  pdfUrl?: string;
  capiSent: boolean;
}

/**
 * Zero-Glue WhatsApp Revenue Loop:
 * Triggered upon verified payment confirmation across Cashfree / Razorpay / Stripe / UPI:
 * 1. Marks linked booking or GST invoice settled (when provided)
 * 2. Increments Tenant.metaBillingStats revenue & conversion counters
 * 3. Generates GST PDF receipt & sends WhatsApp confirmation when applicable
 * 4. Fires Meta CAPI Purchase event when customer has CTWA / Leadgen attribution
 * 5. Triggers 'payment_received' workflows
 */
export async function onPaymentConfirmed(
  input: ZeroGluePaymentConfirmedInput
): Promise<ZeroGlueLoopResult> {
  const tenantId = String(input.tenantId || '').trim();
  const amountInr = Math.max(0, Number(input.amountInr || 0));
  if (!tenantId || !mongoose.Types.ObjectId.isValid(tenantId)) {
    return {
      success: false,
      attributedRevenueInr: 0,
      bookingConfirmed: false,
      invoiceSettled: false,
      capiSent: false,
    };
  }

  let bookingConfirmed = false;
  if (input.bookingId && mongoose.Types.ObjectId.isValid(input.bookingId)) {
    const appt = await SalonAppointment.findOne({
      _id: input.bookingId,
      tenantId,
    });
    if (appt) {
      if (appt.status === 'pending' || appt.status === 'booked') {
        appt.status = 'confirmed';
        appt.clientConfirmedAt = appt.clientConfirmedAt || new Date();
        appt.clientConfirmedVia = 'online';
        await appt.save();
      }
      bookingConfirmed = true;
    }
  }

  let invoiceSettled = false;
  if (input.invoiceId && mongoose.Types.ObjectId.isValid(input.invoiceId)) {
    const inv = await SalonInvoice.findOne({
      _id: input.invoiceId,
      tenantId,
    });
    if (inv) {
      if (inv.status !== 'paid' && amountInr + 0.01 >= Number(inv.totalAmount || 0)) {
        inv.status = 'paid';
        inv.paidAt = inv.paidAt || new Date();
        inv.paymentMethod = inv.paymentMethod || 'online_link';
        inv.paymentReference = inv.paymentReference || input.paymentRef;
        await inv.save();
        await settleSalonInvoiceSideEffects({
          invoice: inv,
          tenantId,
          branchId: String(inv.branchId || 'main'),
        });
        invoiceSettled = true;
      } else if (inv.status === 'paid') {
        await settleSalonInvoiceSideEffects({
          invoice: inv,
          tenantId,
          branchId: String(inv.branchId || 'main'),
        });
        invoiceSettled = true;
      }
    }
  }

  const updatedTenant = await Tenant.findByIdAndUpdate(
    tenantId,
    {
      $inc: {
        'metaBillingStats.attributedRevenueInr': Number(amountInr.toFixed(2)),
        'metaBillingStats.paymentsCollectedCount': 1,
        'metaBillingStats.bookingsConvertedCount': bookingConfirmed ? 1 : 0,
      },
      $set: {
        'metaBillingStats.updatedAt': new Date(),
      },
    },
    { new: true }
  );
  if (updatedTenant) {
    await invalidateTenantCache(updatedTenant);
  }

  const attributedRevenueInr = Number(
    (updatedTenant as any)?.metaBillingStats?.attributedRevenueInr ?? amountInr
  );

  let pdfUrl: string | undefined;
  let capiSent = false;

  const customer =
    input.customerId && mongoose.Types.ObjectId.isValid(input.customerId)
      ? await Customer.findOne({
          _id: input.customerId,
          tenantId,
          isDeleted: { $ne: true },
        })
      : null;

  if (customer && updatedTenant) {
    if (!input.skipWhatsAppReceipt && amountInr > 0) {
      try {
        const sub = Number((amountInr / 1.18).toFixed(2));
        const gst = Number((amountInr - sub).toFixed(2));
        const refNo = input.invoiceNumber || `INV-${String(input.paymentRef || Date.now()).slice(-8).toUpperCase()}`;
        const doc = await generateAndStorePdfDocument({
          tenantId,
          businessName: updatedTenant.name || 'Tharo Business',
          customerName: customer.name || customer.phone || customer.whatsappUsername || customer.bsuid || 'Customer',
          customerPhone: customer.phone || customer.whatsappUsername || customer.bsuid || '',
          documentTitle: 'TAX INVOICE / RECEIPT',
          referenceNumber: refNo,
          date: new Date(),
          items: [
            {
              name: input.itemDescription || 'WhatsApp Booking / Service Payment',
              quantity: 1,
              rate: sub,
              total: sub,
            },
          ],
          subtotal: sub,
          tax: gst,
          grandTotal: amountInr,
          notes: `Paid via ${input.provider.toUpperCase()} (${input.paymentRef})`,
        });
        pdfUrl = doc.publicUrl;

        await sendWhatsAppSmartMessage({
          tenantId,
          customerId: customer._id.toString(),
          mediaUrl: pdfUrl,
          mediaType: 'document',
          fileName: doc.fileName,
          customText: `Payment confirmed (${input.currency || 'INR'} ${amountInr.toFixed(2)}). Ref: ${refNo}. Thank you!`,
        }).catch(() => {});
      } catch {
        // Receipt generation / WA dispatch should not fail payment reconciliation
      }
    }

    const cfLeadId = customer.customFields?.get?.('metaLeadId');
    const resolvedLeadId =
      customer.metaLeadId || (typeof cfLeadId === 'string' ? cfLeadId : undefined);
    const hasMetaAttribution = Boolean(
      resolvedLeadId ||
        customer.metaAdId ||
        customer.ctwaFreeEntryPointExpiresAt ||
        customer.sourceChannel === 'meta_ads'
    );

    const metaAds = updatedTenant.integrations?.metaAds;
    const pixelId = metaAds?.pixelId || process.env.META_PIXEL_ID || '';
    const rawToken = metaAds?.accessToken
      ? decryptSecret(metaAds.accessToken)
      : process.env.META_SYSTEM_USER_TOKEN || '';

    if (hasMetaAttribution && pixelId && rawToken && amountInr > 0) {
      try {
        const capiRes = await sendMetaCAPIEvent({
          pixelId,
          accessToken: rawToken,
          eventName: 'Purchase',
          userPhone: customer.phone || '',
          userEmail: customer.email,
          leadId: resolvedLeadId,
          value: amountInr,
          currency: input.currency || 'INR',
          eventId: `pay_${input.paymentRef}`,
          customData: {
            provider: input.provider,
            payment_ref: input.paymentRef,
          },
          testEventCode: metaAds?.testEventCode || undefined,
        });
        capiSent = Boolean(capiRes?.success);
      } catch {
        capiSent = false;
      }
    }

    void triggerWorkflowsForEvent(tenantId, 'payment_received', customer, {
      amount: amountInr,
      paymentRef: input.paymentRef,
      provider: input.provider,
    }).catch(() => {});
  }

  await broadcastRealtimeEvent(tenantId, 'billing:roi_updated', {
    attributedRevenueInr,
    amountInr,
    provider: input.provider,
    paymentRef: input.paymentRef,
  }).catch(() => {});

  return {
    success: true,
    attributedRevenueInr,
    bookingConfirmed,
    invoiceSettled,
    ...(pdfUrl ? { pdfUrl } : {}),
    capiSent,
  };
}
