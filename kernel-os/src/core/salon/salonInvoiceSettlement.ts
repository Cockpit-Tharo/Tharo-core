import mongoose from 'mongoose';
import SalonInvoice from '../../models/salon/SalonInvoice';
import SalonClient from '../../models/salon/SalonClient';
import SalonAppointment from '../../models/salon/SalonAppointment';
import SalonProduct from '../../models/salon/SalonProduct';
import SalonPackageTemplate from '../../models/salon/SalonPackage';
import SalonGiftCard from '../../models/salon/SalonGiftCard';
import { getIstMonthKey, getTenantQueryValue, normalizeIndianPhone } from './salonHelpers';
import {
  deductAppointmentBackbarConsumables,
  deductServiceRecipeConsumables,
  recordSalonStockMovement,
} from './salonInventoryRoutes';
import { depleteProductBatches, getResolvedInventorySettings, round2 } from './salonInventoryAccounting';
import { reconcileSalonPayrollForMonth } from './salonStaffPayrollEngine';
import { invalidateSalonReportCache } from './salonReportService';
import { syncSalonClientToCustomer, findCustomerByPhoneOrIdForSalon } from './salonCustomerSyncService';
import { triggerWorkflowsForEvent } from '../automation/workflowEngine';
import { getEffectiveSalonPolicy } from './salonPolicy';
import { resolveMongoTenantId } from './salonHelpers';
import { buildSalonWorkflowContext } from './salonMessagingWorkflows';

const escapeRegex = (val: string) => val.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * Execute post-settlement side effects idempotently when an invoice is paid
 * (at POS counter, via Mark Paid, or via online public checkout / payment webhooks):
 * 1. Atomically deduct retail product inventory (active non-expired batches) & walk-in service recipes
 * 2. Atomically claim CRM settlement & update client visits/LTV/loyalty/wallet without double-counting completed appointments
 * 3. Provision purchased package passes onto SalonClient.packages idempotently
 * 4. Complete linked appointment & trigger backbar recipe depletion
 * 5. Reconcile payroll for settlement month and invalidate Salon report caches
 */
export async function settleSalonInvoiceSideEffects(params: {
  invoice: any;
  tenantId: string;
  branchId: string;
  walletDeduction?: number;
}): Promise<{ updatedAppointment: any; enrolledPackages: any[] }> {
  const { invoice, tenantId, branchId, walletDeduction = 0 } = params;
  const tenantScope = await getTenantQueryValue(tenantId);
  const lineItems = Array.isArray(invoice.lineItems) ? invoice.lineItems : [];
  const invoiceId = invoice.invoiceId;
  const effectiveBranch = invoice.branchId || branchId;
  const normalizedPhone = normalizeIndianPhone(String(invoice.clientPhone || '')) || String(invoice.clientPhone || '').trim();
  const enrolledPackages: any[] = [];
  let dirtyInvoice = false;

  // 0. Idempotently settle Gift Card balance if attached and not yet redeemed for this invoice
  const gcAmt = Math.max(0, round2(Number(invoice.giftCardAmount || 0)));
  if (invoice.giftCardCode && gcAmt > 0) {
    const gcNow = new Date();
    const gcCodeUpper = String(invoice.giftCardCode).trim().toUpperCase();
    const gcClaimed = await SalonGiftCard.findOneAndUpdate(
      {
        tenantId: tenantScope,
        code: gcCodeUpper,
        status: 'active',
        remainingBalance: { $gte: gcAmt },
        'redemptions.invoiceId': { $ne: invoiceId },
        $or: [{ expiresAt: { $exists: false } }, { expiresAt: null }, { expiresAt: { $gt: gcNow } }],
      },
      {
        $inc: { remainingBalance: -gcAmt },
        $push: {
          redemptions: {
            invoiceId,
            amount: gcAmt,
            redeemedAt: gcNow,
            clientId: invoice.clientId ? String(invoice.clientId) : undefined,
            clientPhone: normalizedPhone,
          },
        },
      },
      { new: true }
    );
    if (gcClaimed) {
      const nextRem = round2(Math.max(0, Number(gcClaimed.remainingBalance || 0)));
      gcClaimed.remainingBalance = nextRem;
      if (nextRem <= 0) {
        gcClaimed.remainingBalance = 0;
        gcClaimed.status = 'redeemed';
      }
      await gcClaimed.save().catch(() => {});
    }
  }

  // 1. Atomically claim inventory deduction & deplete FEFO/FIFO/WAC batches
  const settings = await getResolvedInventorySettings(tenantId, effectiveBranch);
  const needsStockOrRecipeDeduction = lineItems.some(
    (li: any) => li?.itemType === 'product' || li?.itemType === 'service'
  );
  if (!invoice.inventoryDeducted && needsStockOrRecipeDeduction) {
    const claimed = await SalonInvoice.findOneAndUpdate(
      { _id: invoice._id, tenantId: invoice.tenantId || tenantScope, inventoryDeducted: { $ne: true } },
      { $set: { inventoryDeducted: true } },
      { new: true }
    );
    if (claimed) {
      invoice.inventoryDeducted = true;
      for (const item of lineItems) {
        if (item.itemType === 'product') {
          let prod: any = null;
          if (item.itemId && mongoose.Types.ObjectId.isValid(String(item.itemId))) {
            prod = await SalonProduct.findOne({ _id: item.itemId, tenantId: tenantScope });
          } else if (item.name) {
            prod = await SalonProduct.findOne({
              tenantId: tenantScope,
              isActive: true,
              name: { $regex: `^${escapeRegex(String(item.name).trim())}$`, $options: 'i' },
            });
          }
          if (!prod) continue;

          const deductQty = Math.max(1, Number(item.quantity) || 1);
          const depleted = await depleteProductBatches({
            tenantId,
            branchId: prod.branchId || effectiveBranch,
            product: prod,
            requestedQty: deductQty,
            qtyKind: 'pieces',
            valuationMethod: settings.valuationMethod,
            allowExpiredFallback: false,
          });

          item.unitCostSnapshot = depleted.weightedUnitCost;
          item.cogsAmount = depleted.totalCostImpact;
          dirtyInvoice = true;

          const updatedProd = await SalonProduct.findOne({ _id: prod._id, tenantId: tenantScope });
          if (updatedProd) {
            const hist = Array.isArray(updatedProd.stockHistory) ? updatedProd.stockHistory : [];
            updatedProd.stockHistory = [
              ...hist,
              {
                date: new Date(),
                type: 'pos_sale',
                delta: -depleted.actualPiecesDeducted,
                previousStock: depleted.previousStock,
                newStock: depleted.newStock,
                reason: `POS Checkout (${invoiceId})`,
                notes: invoice.clientName ? `Client: ${invoice.clientName}` : undefined,
              },
            ].slice(-25);
            await updatedProd.save().catch(() => {});
          }
          await recordSalonStockMovement({
            tenantId,
            branchId: prod.branchId || effectiveBranch,
            product: updatedProd || prod,
            type: 'pos_sale',
            delta: -depleted.actualPiecesDeducted,
            previousStock: depleted.previousStock,
            newStock: depleted.newStock,
            unitCost: depleted.weightedUnitCost,
            reason: `POS Checkout (${invoiceId})`,
            notes: invoice.clientName ? `Client: ${invoice.clientName}` : '',
            staffId: item.staffId ? String(item.staffId) : undefined,
            staffName: item.staffName ? String(item.staffName) : undefined,
            invoiceId,
            batchNumber: depleted.batchLabelSummary || undefined,
          }).catch(() => {});
        } else if (item.itemType === 'service' && !invoice.appointmentId) {
          const { totalBackbarCost } = await deductServiceRecipeConsumables({
            tenantId,
            branchId: effectiveBranch,
            serviceId: item.itemId ? String(item.itemId) : undefined,
            serviceName: String(item.name || ''),
            quantity: Math.max(1, Number(item.quantity) || 1),
            clientName: invoice.clientName,
            staffId: item.staffId ? String(item.staffId) : undefined,
            staffName: item.staffName ? String(item.staffName) : undefined,
            invoiceId,
          }).catch(() => ({ deductedCount: 0, totalBackbarCost: 0 }));
          if (totalBackbarCost > 0) {
            item.cogsAmount = totalBackbarCost;
            dirtyInvoice = true;
          }
        }
      }
      if (dirtyInvoice) {
        invoice.markModified('lineItems');
      }
    }
  }

  // Check linked appointment before client CRM sync to prevent appointment-completion + POS double-counting
  let linkedApptBefore: any = null;
  if (invoice.appointmentId && mongoose.Types.ObjectId.isValid(String(invoice.appointmentId))) {
    linkedApptBefore = await SalonAppointment.findOne({
      _id: invoice.appointmentId,
      tenantId: tenantScope,
    })
      .select('price serviceName crmRecordedByAppointment crmRecordedByInvoice backbarDeducted')
      .lean()
      .catch(() => null);
  }

  // 2. Atomically claim CRM settlement & update client CRM visits, LTV, wallet, loyalty, history & Packages
  const crmClaimed = await SalonInvoice.findOneAndUpdate(
    { _id: invoice._id, tenantId: invoice.tenantId || tenantScope, crmSettled: { $ne: true } },
    { $set: { crmSettled: true } },
    { new: true }
  );

  if (crmClaimed) {
    invoice.crmSettled = true;
    try {
      const effectivePolicy = await getEffectiveSalonPolicy(tenantId, effectiveBranch);
      const pointsPer100 = Math.max(0, Number(effectivePolicy.pointsEarnPer100Inr ?? 1));
      const totalInvoiceAmt = Number(invoice.totalAmount || 0);
      const earnedPoints = Math.floor((totalInvoiceAmt / 100) * pointsPer100);
      const hasPackages = lineItems.some((li: any) => li.itemType === 'package');

      const clientQuery =
        invoice.clientId && mongoose.Types.ObjectId.isValid(String(invoice.clientId))
          ? { _id: invoice.clientId, tenantId: tenantScope }
          : { tenantId: tenantScope, phone: { $in: [normalizedPhone, invoice.clientPhone] } };

      let client = await SalonClient.findOne(clientQuery);

      if (!client && hasPackages && normalizedPhone) {
        client = await SalonClient.create({
          tenantId,
          branchId,
          name: String(invoice.clientName || 'Salon Client').trim(),
          phone: normalizedPhone,
          email: invoice.clientEmail ? String(invoice.clientEmail).trim() : undefined,
          segment: 'New',
          membershipTier: 'Silver',
          loyaltyPoints: 0,
          walletBalance: 0,
          totalVisits: 0,
          totalSpent: 0,
          tags: ['Package Member'],
          packages: [],
          treatmentHistory: [],
        });
        if (client?._id) {
          invoice.clientId = client._id.toString();
          dirtyInvoice = true;
        }
      }

      if (client) {
        const apptAlreadyCounted = Boolean(linkedApptBefore?.crmRecordedByAppointment);
        if (apptAlreadyCounted) {
          const prevApptPrice = Number(linkedApptBefore?.price || 0);
          const prevApptPts = Math.floor((prevApptPrice / 100) * pointsPer100);
          const spentDelta = round2(totalInvoiceAmt - prevApptPrice);
          const ptsDelta = earnedPoints - prevApptPts;
          client.totalSpent = Math.max(0, round2((client.totalSpent || 0) + spentDelta));
          client.loyaltyPoints = Math.max(0, (client.loyaltyPoints || 0) + ptsDelta);
        } else {
          client.totalVisits = (client.totalVisits || 0) + 1;
          client.totalSpent = round2((client.totalSpent || 0) + totalInvoiceAmt);
          client.loyaltyPoints = (client.loyaltyPoints || 0) + earnedPoints;
        }
        client.lastVisit = new Date();
        if (walletDeduction > 0) {
          client.walletBalance = Math.max(0, round2((client.walletBalance || 0) - walletDeduction));
        }

        // Auto-upgrade membership tier strictly upward using policy thresholds
        const tierOrder: Record<string, number> = { None: 0, Silver: 1, Gold: 2, Platinum: 3 };
        const t = effectivePolicy.tierThresholds || { silver: 5000, gold: 15000, platinum: 35000 };
        const curSpent = Number(client.totalSpent || 0);
        const earnedTier =
          curSpent >= Number(t.platinum)
            ? 'Platinum'
            : curSpent >= Number(t.gold)
            ? 'Gold'
            : curSpent >= Number(t.silver)
            ? 'Silver'
            : 'None';
        if ((tierOrder[earnedTier] || 0) > (tierOrder[String(client.membershipTier || 'None')] || 0)) {
          client.membershipTier = earnedTier as any;
        }

        const apptSvcLower = String(linkedApptBefore?.serviceName || '').trim().toLowerCase();
        let skippedMatchingApptService = false;
        for (const item of lineItems) {
          if (item.itemType === 'service') {
            if (
              apptAlreadyCounted &&
              !skippedMatchingApptService &&
              apptSvcLower &&
              String(item.name || '').trim().toLowerCase() === apptSvcLower
            ) {
              skippedMatchingApptService = true;
              continue;
            }
            client.treatmentHistory = client.treatmentHistory || [];
            client.treatmentHistory.unshift({
              date: new Date(),
              serviceName: item.name,
              stylistName: item.staffName || 'Stylist',
              price: item.totalPrice,
              notes: `POS Bill #${invoiceId}`,
            });
          }
        }

        if (hasPackages && !invoice.packagesProvisioned) {
          client.packages = client.packages || [];
          const alreadyLinked = client.packages.some((p: any) => p.invoiceId === invoiceId);
          if (!alreadyLinked) {
            for (const item of lineItems) {
              if (item.itemType === 'package') {
                const qty = Math.max(1, Number(item.quantity) || 1);
                let baseSessions = Math.max(1, Number(item.sessionsCount) || 0);
                let validityDays = Math.max(1, Number(item.validityDays) || 0);

                if ((!baseSessions || !validityDays) && item.itemId && mongoose.Types.ObjectId.isValid(String(item.itemId))) {
                  const tpl: any = await SalonPackageTemplate.findOne({ _id: item.itemId, tenantId: tenantScope })
                    .lean()
                    .catch(() => null);
                  if (tpl) {
                    if (!baseSessions) baseSessions = Math.max(1, Number(tpl.sessionsCount) || 3);
                    if (!validityDays) validityDays = Math.max(1, Number(tpl.validityDays) || 90);
                  }
                }
                if (!baseSessions) baseSessions = 3;
                if (!validityDays) validityDays = 90;

                const totalSessions = baseSessions * qty;
                const expiryDate = new Date();
                expiryDate.setDate(expiryDate.getDate() + validityDays);

                const newPkg: any = {
                  name: item.name,
                  totalSessions,
                  remainingSessions: totalSessions,
                  purchasedAt: new Date(),
                  expiryDate,
                  invoiceId,
                  templateId: item.itemId ? String(item.itemId) : undefined,
                  isActive: true,
                };
                client.packages.push(newPkg);
                enrolledPackages.push(newPkg);
              }
            }
            if (!Array.isArray(client.tags)) client.tags = [];
            if (!client.tags.includes('Package Member')) client.tags.push('Package Member');
          }
          invoice.packagesProvisioned = true;
          dirtyInvoice = true;
        }

        await client.save();
        await syncSalonClientToCustomer(client, { branchId: effectiveBranch }).catch(() => null);
      }

      const { mongoTenantId } = await resolveMongoTenantId(tenantId);
      if (mongoTenantId) {
        const custForWf = await findCustomerByPhoneOrIdForSalon(mongoTenantId, {
          salonClientId: client?._id ? String(client._id) : undefined,
          phone: normalizedPhone,
        });
        if (custForWf) {
          const payCtx = await buildSalonWorkflowContext({
            tenantId,
            branchId: effectiveBranch,
            amount: totalInvoiceAmt,
            invoiceId,
            invoiceNumber: invoice.invoiceNumber || invoiceId,
            serviceName:
              Array.isArray(invoice.items) && invoice.items.length > 0
                ? String((invoice.items[0] as any)?.name || 'Salon Service')
                : 'Salon Service',
          }).catch(() => ({
            vertical: 'salon',
            invoiceId,
            invoiceNumber: invoice.invoiceNumber || invoiceId,
            paymentAmount: totalInvoiceAmt,
            amount: totalInvoiceAmt.toLocaleString('en-IN'),
            branchId: effectiveBranch,
          }));
          await triggerWorkflowsForEvent(mongoTenantId, 'payment_received', custForWf, payCtx).catch(() => {});
        }
      }
    } catch (clientErr) {
      console.warn('[SalonSettlement] Could not update client CRM/packages after settlement:', clientErr);
    }
  }

  // 3. Complete linked appointment & trigger backbar recipe depletion
  let updatedAppointment: any = null;
  if (invoice.appointmentId && mongoose.Types.ObjectId.isValid(String(invoice.appointmentId))) {
    try {
      updatedAppointment = await SalonAppointment.findOneAndUpdate(
        { _id: invoice.appointmentId, tenantId: tenantScope },
        {
          $set: {
            status: 'completed',
            completedAt: new Date(),
            crmRecordedByInvoice: true,
          },
        },
        { new: true }
      );
      if (updatedAppointment && !updatedAppointment.backbarDeducted) {
        await deductAppointmentBackbarConsumables({
          tenantId,
          branchId: effectiveBranch,
          appointment: updatedAppointment,
          invoiceId,
        }).catch(() => {});
      }
    } catch (apptErr) {
      console.warn('[SalonSettlement] Linked appointment completion update warning:', apptErr);
    }
  }

  if (dirtyInvoice) {
    await invoice.save().catch(() => {});
  }

  // 4. Reconcile payroll for settlement month & invalidate reports cache
  try {
    const settleDate = invoice.paidAt || invoice.createdAt || new Date();
    const targetMonth = getIstMonthKey(settleDate);
    await reconcileSalonPayrollForMonth({ tenantId, branchId: effectiveBranch, month: targetMonth });
  } catch (payErr) {
    console.warn('[SalonSettlement] Auto payroll reconciliation warning:', payErr);
  }

  invalidateSalonReportCache(tenantId);
  return { updatedAppointment, enrolledPackages };
}
