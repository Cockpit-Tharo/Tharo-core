import { Router, Request, Response } from 'express';
import mongoose from 'mongoose';
import { requireRole } from '../auth/authMiddleware';
import SalonProduct from '../../models/salon/SalonProduct';
import SalonStockMovement, { SalonStockMovementType } from '../../models/salon/SalonStockMovement';
import SalonSupplier from '../../models/salon/SalonSupplier';
import SalonPurchaseOrder from '../../models/salon/SalonPurchaseOrder';
import SalonStockAudit from '../../models/salon/SalonStockAudit';
import SalonService from '../../models/salon/SalonService';
import SalonExpense from '../../models/salon/SalonExpense';
import SalonAppointment from '../../models/salon/SalonAppointment';
import SalonInventoryBatch from '../../models/salon/SalonInventoryBatch';
import {
  buildSalonFilter,
  dispatchSalonWhatsApp,
  extractBranchId,
  generateSalonCode,
  getTenantQueryValue,
  normalizeSalonBranchId,
  resolveMongoTenantId,
} from './salonHelpers';
import { invalidateSalonReportCache } from './salonReportService';
import { requireSalonPlanFeature, requireSalonRoleOrPersona } from './salonTierAndRoleGuards';
import Tenant from '../tenant/Tenant';
import { createSimplePdfBuffer, generateAndStorePdfDocument } from '../../connectors/documents/pdfConnector';
import { getPresignedR2ReadUrl } from '../media/r2StorageService';
import { triggerWorkflowsForEvent } from '../automation/workflowEngine';
import {
  calculateBatchHierarchy,
  calculateLandedCostPerPiece,
  calculateRetailEconomics,
  computePortfolioStatistics,
  computeUpdatedWac,
  convertRecipeQtyToBatchUnits,
  depleteProductBatches,
  ensureOpeningBatchForProduct,
  getResolvedInventorySettings,
  inferNetContentFromVolume,
  refreshServicesProductLoadForProduct,
  round2,
  round4,
  syncProductRollupFromBatches,
} from './salonInventoryAccounting';

const escapeRegex = (val: string) => val.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export function computeWeightedAverageCost(
  prevStock: number,
  prevCost: number,
  receivedQty: number,
  receivedUnitCost: number
): number {
  return computeUpdatedWac({
    prevStock,
    prevCost,
    addedQty: receivedQty,
    unitCost: receivedUnitCost,
  });
}

export async function recordSalonStockMovement(params: {
  tenantId: string;
  branchId?: string;
  product: {
    _id: any;
    name: string;
    sku: string;
    category?: string;
    costPrice?: number;
    branchId?: string;
  };
  type: SalonStockMovementType;
  delta: number;
  previousStock: number;
  newStock: number;
  unitCost?: number;
  reason?: string;
  notes?: string;
  performedBy?: string;
  staffId?: string;
  staffName?: string;
  invoiceId?: string;
  appointmentId?: string;
  purchaseOrderId?: string;
  auditSessionId?: string;
  batchNumber?: string;
  expiryDate?: Date | null;
}) {
  const effectiveUnitCost =
    params.unitCost !== undefined && Number.isFinite(Number(params.unitCost))
      ? Math.max(0, Number(params.unitCost))
      : Math.max(0, Number(params.product.costPrice || 0));
  const totalCostImpact = Math.round(params.delta * effectiveUnitCost * 100) / 100;

  const movement = await SalonStockMovement.create({
    tenantId: params.tenantId,
    branchId: params.branchId || params.product.branchId || 'main',
    productId: String(params.product._id),
    productName: params.product.name,
    sku: params.product.sku,
    category: params.product.category === 'Professional_Supply' ? 'Professional_Supply' : 'Retail',
    type: params.type,
    delta: params.delta,
    previousStock: Math.max(0, params.previousStock),
    newStock: Math.max(0, params.newStock),
    unitCost: effectiveUnitCost,
    totalCostImpact,
    reason: params.reason || '',
    notes: params.notes || '',
    performedBy: params.performedBy || '',
    staffId: params.staffId,
    staffName: params.staffName,
    invoiceId: params.invoiceId,
    appointmentId: params.appointmentId,
    purchaseOrderId: params.purchaseOrderId,
    auditSessionId: params.auditSessionId,
    batchNumber: params.batchNumber,
    expiryDate: params.expiryDate ?? null,
  });

  if (params.delta < 0) {
    const threshold = Number(
      (params.product as any)?.reorderLevel ?? (params.product as any)?.minStockLevel ?? 5
    );
    if (params.newStock <= threshold) {
      const { mongoTenantId } = await resolveMongoTenantId(params.tenantId).catch(() => ({ mongoTenantId: null }));
      if (mongoTenantId && mongoose.Types.ObjectId.isValid(mongoTenantId)) {
        void triggerWorkflowsForEvent(mongoTenantId, 'low_stock', null, {
          vertical: 'salon',
          productId: String(params.product._id),
          itemName: params.product.name,
          sku: params.product.sku,
          currentStock: params.newStock,
          reorderThreshold: threshold,
          branchId: params.branchId || params.product.branchId || 'main',
        }).catch(() => {});
      }
    }
  }

  return movement;
}

export async function validateRetailCheckoutAvailability(params: {
  tenantId: string;
  branchId: string;
  lineItems: any[];
}): Promise<{ ok: true } | { ok: false; error: string; sku?: string }> {
  const tenantScope = await getTenantQueryValue(params.tenantId);
  const requestedByKey = new Map<string, { id?: string; name: string; qty: number }>();

  const productLines = (params.lineItems || []).filter((li) => li?.itemType === 'product');
  if (productLines.length === 0) return { ok: true };

  const allProds = await SalonProduct.find({
    tenantId: tenantScope,
    isActive: true,
  })
    .select('_id name sku category stockLevel')
    .lean();

  const byId = new Map<string, any>();
  const byName = new Map<string, any>();
  allProds.forEach((p: any) => {
    byId.set(String(p._id), p);
    if (p.name) byName.set(String(p.name).trim().toLowerCase(), p);
  });

  for (const li of productLines) {
    const qty = Math.max(1, Number(li.quantity) || 1);
    const idStr = li?.itemId && mongoose.Types.ObjectId.isValid(String(li.itemId)) ? String(li.itemId) : '';
    const nameKey = String(li.name || '').trim().toLowerCase();
    const matched = (idStr ? byId.get(idStr) : undefined) || (nameKey ? byName.get(nameKey) : undefined);
    if (!matched) {
      return { ok: false, error: `"${String(li.name || 'Product')}" is no longer available in active inventory.` };
    }
    const key = String(matched._id);
    const prev = requestedByKey.get(key);
    requestedByKey.set(key, {
      id: key,
      name: matched.name,
      qty: (prev?.qty || 0) + qty,
    });
  }

  for (const [id, reqInfo] of requestedByKey.entries()) {
    const prod = byId.get(id);
    if (!prod) continue;
    if (prod.category !== 'Retail') {
      return {
        ok: false,
        error: `"${prod.name}" (${prod.sku}) is a Backbar supply item and cannot be sold at retail POS.`,
        sku: prod.sku,
      };
    }
    const available = Math.max(0, Number(prod.stockLevel || 0));
    if (available < reqInfo.qty) {
      return {
        ok: false,
        error:
          available === 0
            ? `"${prod.name}" (${prod.sku}) is out of stock.`
            : `Only ${available} unit(s) of "${prod.name}" (${prod.sku}) available (requested ${reqInfo.qty}).`,
        sku: prod.sku,
      };
    }
  }

  return { ok: true };
}

export async function restockRefundedInvoiceItems(params: {
  tenantId: string;
  branchId: string;
  invoice: any;
  performedBy?: string;
}): Promise<number> {
  const { invoice, tenantId, branchId, performedBy } = params;
  if (!invoice || invoice.inventoryRestockedOnRefund) return 0;

  const tenantScope = await getTenantQueryValue(tenantId);
  const effectiveBranch = invoice.branchId || branchId;
  const lineItems = Array.isArray(invoice.lineItems) ? invoice.lineItems : [];
  let restockedUnits = 0;

  for (const item of lineItems) {
    if (item?.itemType !== 'product') continue;
    let prod: any = null;
    if (item?.itemId && mongoose.Types.ObjectId.isValid(String(item.itemId))) {
      prod = await SalonProduct.findOne({ _id: item.itemId, tenantId: tenantScope });
    } else if (item?.name) {
      prod = await SalonProduct.findOne({
        tenantId: tenantScope,
        name: { $regex: `^${escapeRegex(String(item.name).trim())}$`, $options: 'i' },
      });
    }
    if (!prod) continue;

    const returnQty = Math.max(1, Number(item.quantity) || 1);
    const prevStock = Number(prod.stockLevel || 0);
    const historicalUnitCost =
      item.unitCostSnapshot !== undefined && Number(item.unitCostSnapshot) >= 0
        ? Number(item.unitCostSnapshot)
        : Number(prod.costPrice || 0);

    await ensureOpeningBatchForProduct(prod);
    const latestBatch = await SalonInventoryBatch.findOne({
      tenantId,
      branchId: prod.branchId || effectiveBranch,
      productId: String(prod._id),
      status: { $in: ['active', 'depleted'] },
    }).sort({ receivedAt: -1 });

    if (latestBatch) {
      const cPerPc = Number(latestBatch.netContentPerPiece || 1) || 1;
      latestBatch.remainingPieces = round4(Number(latestBatch.remainingPieces || 0) + returnQty);
      latestBatch.remainingContent = round4(latestBatch.remainingPieces * cPerPc);
      latestBatch.remainingValue = round2(latestBatch.remainingPieces * Number(latestBatch.landedCostPerPiece || 0));
      if (latestBatch.status === 'depleted') latestBatch.status = 'active';
      await latestBatch.save();
    } else {
      const inferred = inferNetContentFromVolume(prod.volume, prod.unitOfMeasure);
      const netContent = Number(prod.netContentValue || 0) > 0 ? Number(prod.netContentValue) : inferred.netContentPerPiece;
      const hier = calculateBatchHierarchy({
        explicitTotalPieces: returnQty,
        piecesPerBatch: Number(prod.defaultPiecesPerBatch || 1),
        netContentPerPiece: netContent,
        contentUnit: prod.contentUnit || inferred.contentUnit,
        landedCostPerPiece: historicalUnitCost,
      });
      await SalonInventoryBatch.create({
        tenantId,
        branchId: prod.branchId || effectiveBranch,
        productId: String(prod._id),
        sku: prod.sku,
        batchNumber: `RET-${invoice.invoiceId || 'INV'}`,
        receivedAt: new Date(),
        expiryDate: prod.expiryDate || null,
        batchCount: hier.batchCount,
        piecesPerBatch: hier.piecesPerBatch,
        totalPieces: returnQty,
        remainingPieces: returnQty,
        unitOfMeasure: prod.unitOfMeasure || 'pcs',
        netContentPerPiece: hier.effectiveContentPerPiece,
        contentUnit: hier.contentUnit,
        totalContent: hier.totalContent,
        remainingContent: hier.totalContent,
        purchaseUnitCost: historicalUnitCost,
        landedCostPerPiece: historicalUnitCost,
        costPerContentUnit: hier.costPerContentUnit,
        batchTotalCost: hier.batchTotalCost,
        remainingValue: hier.batchTotalCost,
        status: 'active',
        notes: `POS Refund (${invoice.invoiceId})`,
      });
    }

    const updated = await syncProductRollupFromBatches(String(prod._id), tenantId, prod.branchId || effectiveBranch);
    const nextStock = Number(updated?.stockLevel ?? prevStock + returnQty);
    if (updated) {
      const hist = Array.isArray(updated.stockHistory) ? updated.stockHistory : [];
      updated.stockHistory = [
        ...hist,
        {
          date: new Date(),
          type: 'restock' as const,
          delta: returnQty,
          previousStock: prevStock,
          newStock: nextStock,
          reason: `POS Refund Restock (${invoice.invoiceId})`,
          notes: invoice.clientName ? `Returned by ${invoice.clientName}` : undefined,
        },
      ].slice(-25);
      await updated.save().catch(() => {});
    }

    await recordSalonStockMovement({
      tenantId,
      branchId: effectiveBranch,
      product: updated || prod,
      type: 'pos_return',
      delta: returnQty,
      previousStock: prevStock,
      newStock: nextStock,
      unitCost: historicalUnitCost,
      reason: `POS Refund (${invoice.invoiceId})`,
      notes: invoice.clientName ? `Returned by ${invoice.clientName}` : '',
      performedBy,
      invoiceId: invoice.invoiceId,
    });
    restockedUnits += returnQty;
  }

  if (restockedUnits > 0) {
    invoice.inventoryRestockedOnRefund = true;
    await invoice.save().catch(() => {});
  }

  return restockedUnits;
}

export async function deductServiceRecipeConsumables(params: {
  tenantId: string;
  branchId: string;
  serviceId?: string;
  serviceName: string;
  quantity?: number;
  clientName?: string;
  staffId?: string;
  staffName?: string;
  appointmentId?: string;
  invoiceId?: string;
  performedBy?: string;
}): Promise<{ deductedCount: number; totalBackbarCost: number }> {
  const { tenantId, branchId, serviceId, serviceName, quantity = 1 } = params;
  const tenantScope = await getTenantQueryValue(tenantId);
  let serviceDoc: any = null;
  if (serviceId && mongoose.Types.ObjectId.isValid(String(serviceId))) {
    serviceDoc = await SalonService.findOne({ _id: serviceId, tenantId: tenantScope })
      .select('_id name consumables')
      .lean();
  }
  if (!serviceDoc && serviceName) {
    serviceDoc = await SalonService.findOne(
      await buildSalonFilter(tenantId, {
        branchId,
        extra: { name: { $regex: `^${escapeRegex(String(serviceName).trim())}$`, $options: 'i' } },
      })
    )
      .select('_id name consumables')
      .lean();
  }

  const consumables = Array.isArray(serviceDoc?.consumables) ? serviceDoc.consumables : [];
  if (consumables.length === 0) return { deductedCount: 0, totalBackbarCost: 0 };

  const settings = await getResolvedInventorySettings(tenantId, branchId);
  let deductedCount = 0;
  let totalBackbarCost = 0;

  for (const recipeItem of consumables) {
    if (!recipeItem?.productId || !mongoose.Types.ObjectId.isValid(String(recipeItem.productId))) continue;
    const reqQty = Math.max(0.01, Number(recipeItem.qtyPerService || 0) * Math.max(1, quantity));
    const prod = await SalonProduct.findOne({
      _id: recipeItem.productId,
      tenantId: tenantScope,
      isActive: true,
    });
    if (!prod) continue;

    const prodBranch = prod.branchId || branchId;
    const prevStock = Math.max(0, Number(prod.stockLevel || 0));
    const depleted = await depleteProductBatches({
      tenantId,
      branchId: prodBranch,
      product: prod,
      requestedQty: reqQty,
      qtyKind: 'content',
      recipeUnit: recipeItem.unit,
      valuationMethod: settings.valuationMethod,
      allowExpiredFallback: true,
    });

    if (depleted.actualPiecesDeducted <= 0 && prevStock === 0) {
      await recordSalonStockMovement({
        tenantId,
        branchId: prodBranch,
        product: prod,
        type: 'service_consumption',
        delta: 0,
        previousStock: 0,
        newStock: 0,
        reason: `Service Recipe: ${serviceName}`,
        notes: `Shortfall: needed ${reqQty} ${recipeItem.unit || prod.unitOfMeasure || 'pcs'} (stock was 0)`,
        performedBy: params.performedBy,
        staffId: params.staffId,
        staffName: params.staffName,
        appointmentId: params.appointmentId,
        invoiceId: params.invoiceId,
      });
      continue;
    }

    const deltaPieces = -round4(depleted.actualPiecesDeducted);
    const updatedProd = await SalonProduct.findOne({ _id: prod._id, tenantId: prod.tenantId || tenantId });
    if (updatedProd) {
      const hist = Array.isArray(updatedProd.stockHistory) ? updatedProd.stockHistory : [];
      updatedProd.stockHistory = [
        ...hist,
        {
          date: new Date(),
          type: 'deduct',
          delta: deltaPieces,
          previousStock: depleted.previousStock,
          newStock: depleted.newStock,
          reason: `Service Recipe: ${serviceName}`,
          notes: `${reqQty} ${recipeItem.unit || updatedProd.unitOfMeasure || 'pcs'}${
            params.staffName ? ` · Stylist: ${params.staffName}` : ''
          }`,
        },
      ].slice(-25);
      await updatedProd.save();
    }

    await recordSalonStockMovement({
      tenantId,
      branchId: prodBranch,
      product: updatedProd || prod,
      type: 'service_consumption',
      delta: deltaPieces,
      previousStock: depleted.previousStock,
      newStock: depleted.newStock,
      unitCost: depleted.weightedUnitCost,
      reason: `Service Recipe: ${serviceName}`,
      notes: [
        `${depleted.actualContentDeducted} ${prod.contentUnit || recipeItem.unit || 'pcs'} consumed`,
        params.clientName ? `Client: ${params.clientName}` : '',
      ]
        .filter(Boolean)
        .join(' · '),
      performedBy: params.performedBy,
      staffId: params.staffId,
      staffName: params.staffName,
      appointmentId: params.appointmentId,
      invoiceId: params.invoiceId,
      batchNumber: depleted.batchLabelSummary || undefined,
    });
    deductedCount += 1;
    totalBackbarCost = round2(totalBackbarCost + depleted.totalCostImpact);
  }

  return { deductedCount, totalBackbarCost };
}

export async function deductAppointmentBackbarConsumables(params: {
  tenantId: string;
  branchId: string;
  appointment: any;
  performedBy?: string;
  invoiceId?: string;
}): Promise<number> {
  const { tenantId, branchId, appointment, performedBy, invoiceId } = params;
  if (!appointment || appointment.backbarDeducted) return 0;

  const { deductedCount } = await deductServiceRecipeConsumables({
    tenantId,
    branchId: appointment.branchId || branchId,
    serviceId: appointment.serviceId ? String(appointment.serviceId) : undefined,
    serviceName: String(appointment.serviceName || ''),
    quantity: 1,
    clientName: appointment.clientName,
    staffId: appointment.stylistId ? String(appointment.stylistId) : undefined,
    staffName: appointment.stylistName ? String(appointment.stylistName) : undefined,
    appointmentId: String(appointment._id),
    invoiceId,
    performedBy,
  });

  await SalonAppointment.updateOne(
    { _id: appointment._id, tenantId: appointment.tenantId || tenantId },
    { $set: { backbarDeducted: true } }
  ).catch(() => {});

  return deductedCount;
}

export function registerSalonInventorySubRoutes(
  router: Router,
  getTenantId: (req: Request) => string
) {
  const requireSalonInventoryManager = requireSalonRoleOrPersona(
    ['TENANT_ADMIN', 'MANAGER', 'SUPER_ADMIN'],
    ['owner', 'branch_manager', 'accountant']
  );
  const requireSalonInventoryWriter = requireSalonRoleOrPersona(
    ['TENANT_ADMIN', 'MANAGER', 'SUPER_ADMIN'],
    ['owner', 'branch_manager']
  );
  const getActorName = (req: Request): string => {
    const user: any = (req as any).user;
    return String(user?.name || user?.email || 'Salon Manager').trim();
  };

  // ── 0. MULTI-BATCH LOTS CRUD, ECONOMICS & FORECASTING ─────────────────────
  router.get('/inventory/products/:id/batches', requireSalonInventoryManager, async (req: Request, res: Response) => {
    try {
      const tenantId = getTenantId(req);
      const tenantScope = await getTenantQueryValue(tenantId);
      const branchId = extractBranchId(req);
      const { id } = req.params;
      if (!mongoose.Types.ObjectId.isValid(id)) {
        return res.status(404).json({ success: false, error: 'Product not found.' });
      }
      const prod: any = await SalonProduct.findOne(
        await buildSalonFilter(tenantId, { branchId, extra: { _id: id } })
      );
      if (!prod) {
        return res.status(404).json({ success: false, error: 'Product not found.' });
      }

      const prodBranch = prod.branchId || branchId;
      const settings = await getResolvedInventorySettings(tenantId, prodBranch);
      await ensureOpeningBatchForProduct(prod, settings);

      const batches = await SalonInventoryBatch.find({
        tenantId: tenantScope,
        productId: String(prod._id),
      })
        .sort({ expiryDate: 1, receivedAt: -1 })
        .lean();

      const since60 = new Date(Date.now() - Math.max(settings.deadStockThresholdDays, 30) * 86400000);
      const moves = await SalonStockMovement.find({
        tenantId: tenantScope,
        productId: String(prod._id),
        createdAt: { $gte: since60 },
      })
        .select('productId type delta totalCostImpact createdAt')
        .lean();

      const openPOs = await SalonPurchaseOrder.find({
        tenantId: tenantScope,
        status: { $in: ['ordered', 'partially_received'] },
        'items.productId': String(prod._id),
      })
        .select('items')
        .lean();

      let onOrderQty = 0;
      for (const po of openPOs as any[]) {
        for (const it of po.items || []) {
          if (String(it.productId) === String(prod._id)) {
            onOrderQty += Math.max(0, Number(it.orderedQty || 0) - Number(it.receivedQty || 0) - Number(it.damagedQty || 0));
          }
        }
      }

      const statsMap = computePortfolioStatistics({
        products: [prod],
        movements: moves as any[],
        settings,
        onOrderUnitsMap: { [String(prod._id)]: onOrderQty },
      });

      const economics = calculateRetailEconomics({
        category: prod.category,
        mrp: prod.mrp,
        sellingPrice: prod.sellingPrice,
        price: prod.price,
        costPrice: prod.costPrice,
        gstRate: prod.gstRate,
        taxInclusive: prod.taxInclusive,
        commissionRate: prod.commissionRate,
        commissionBasis: settings.commissionBasis,
      });

      const refreshedProd: any = await SalonProduct.findOne({ _id: prod._id, tenantId: prod.tenantId || tenantId }).lean();
      const activeBatches = batches.filter((b: any) => b.status === 'active' || b.status === 'expired');
      const totalRemainingPieces = round4(
        activeBatches.reduce((sum: number, b: any) => sum + Number(b.remainingPieces || 0), 0)
      );
      const totalBatchCost = round2(
        activeBatches.reduce((sum: number, b: any) => sum + Number(b.remainingValue || 0), 0)
      );

      return res.status(200).json({
        success: true,
        product: refreshedProd || prod,
        batches,
        summary: {
          activeBatchCount: activeBatches.length,
          totalRemainingPieces,
          blendedCostPerPiece: refreshedProd?.costPrice ?? prod.costPrice,
          totalInventoryValue: totalBatchCost,
        },
        economics,
        statistics: statsMap[String(prod._id)],
        settings,
      });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: err.message });
    }
  });

  router.post('/inventory/products/:id/batches', requireSalonInventoryManager, async (req: Request, res: Response) => {
    try {
      const tenantId = getTenantId(req);
      const branchId = extractBranchId(req);
      const { id } = req.params;
      if (!mongoose.Types.ObjectId.isValid(id)) {
        return res.status(404).json({ success: false, error: 'Product not found.' });
      }
      const prod: any = await SalonProduct.findOne(
        await buildSalonFilter(tenantId, { branchId, extra: { _id: id, isActive: true } })
      );
      if (!prod) {
        return res.status(404).json({ success: false, error: 'Product not found.' });
      }
      const prodBranch = prod.branchId || branchId;
      const settings = await getResolvedInventorySettings(tenantId, prodBranch);
      await ensureOpeningBatchForProduct(prod, settings);

      const batchCount = Math.max(1, Number(req.body?.batchCount ?? 1));
      const piecesPerBatch = Math.max(
        1,
        Math.round(Number(req.body?.piecesPerBatch ?? prod.defaultPiecesPerBatch ?? 1))
      );
      const explicitTotalPieces =
        req.body?.totalPieces !== undefined && req.body?.totalPieces !== ''
          ? Math.max(0.01, Number(req.body.totalPieces))
          : undefined;
      const inferred = inferNetContentFromVolume(prod.volume, prod.unitOfMeasure);
      const netContentPerPiece =
        Number(req.body?.netContentPerPiece ?? prod.netContentValue ?? 0) > 0
          ? Number(req.body?.netContentPerPiece ?? prod.netContentValue)
          : inferred.netContentPerPiece;
      const contentUnit = (req.body?.contentUnit || prod.contentUnit || inferred.contentUnit) as any;

      const purchaseUnitCost = Math.max(0, Number(req.body?.purchaseUnitCost ?? prod.costPrice ?? 0));
      const discountPerPiece = Math.max(0, Number(req.body?.discountPerPiece || 0));
      const freightPerPiece = Math.max(0, Number(req.body?.freightPerPiece || 0));
      const gstRate =
        req.body?.gstRate !== undefined && Number.isFinite(Number(req.body.gstRate))
          ? Math.max(0, Math.min(100, Number(req.body.gstRate)))
          : Number(prod.gstRate ?? settings.defaultGstRate ?? 18);
      const taxInclusivePurchase = Boolean(req.body?.taxInclusivePurchase);

      const landed = calculateLandedCostPerPiece({
        purchaseUnitCost,
        discountPerPiece,
        freightPerPiece,
        gstRate,
        taxInclusivePurchase,
        gstInputCreditEligible: settings.gstInputCreditEligible,
      });

      const hierarchy = calculateBatchHierarchy({
        batchCount,
        piecesPerBatch,
        explicitTotalPieces,
        netContentPerPiece,
        contentUnit,
        landedCostPerPiece: landed.landedCostPerPiece,
      });

      if (hierarchy.totalPieces <= 0) {
        return res.status(400).json({ success: false, error: 'Total pieces must be greater than 0.' });
      }

      const prevStock = Number(prod.stockLevel || 0);
      const batchNumber = String(req.body?.batchNumber || generateSalonCode('LOT')).trim();
      const parsedExp = req.body?.expiryDate ? new Date(req.body.expiryDate) : null;
      const validExp = parsedExp && !Number.isNaN(parsedExp.getTime()) ? parsedExp : null;

      const batch = await SalonInventoryBatch.create({
        tenantId,
        branchId: prodBranch,
        productId: String(prod._id),
        sku: prod.sku,
        batchNumber,
        supplierId: req.body?.supplierId ? String(req.body.supplierId).trim() : prod.supplierId || undefined,
        supplierName: req.body?.supplierName ? String(req.body.supplierName).trim() : prod.supplierName || '',
        receivedAt: new Date(),
        expiryDate: validExp,
        batchCount: hierarchy.batchCount,
        piecesPerBatch: hierarchy.piecesPerBatch,
        totalPieces: hierarchy.totalPieces,
        remainingPieces: hierarchy.totalPieces,
        unitOfMeasure: prod.unitOfMeasure || 'pcs',
        netContentPerPiece: hierarchy.effectiveContentPerPiece,
        contentUnit: hierarchy.contentUnit,
        totalContent: hierarchy.totalContent,
        remainingContent: hierarchy.totalContent,
        purchaseUnitCost,
        discountPerPiece,
        freightPerPiece,
        gstRate,
        taxInclusivePurchase,
        itcApplied: settings.gstInputCreditEligible,
        landedCostPerPiece: landed.landedCostPerPiece,
        costPerContentUnit: hierarchy.costPerContentUnit,
        batchTotalCost: hierarchy.batchTotalCost,
        remainingValue: hierarchy.batchTotalCost,
        status: validExp && validExp.getTime() < Date.now() ? 'expired' : 'active',
        notes: String(req.body?.notes || '').trim(),
      });

      prod.lastRestockedAt = new Date();
      if (Number(req.body?.piecesPerBatch) > 0) prod.defaultPiecesPerBatch = hierarchy.piecesPerBatch;
      await prod.save();
      const refreshedProd = await syncProductRollupFromBatches(String(prod._id), tenantId, prodBranch);
      const nextStock = Number(refreshedProd?.stockLevel ?? prevStock + hierarchy.totalPieces);

      if (refreshedProd) {
        const hist = Array.isArray(refreshedProd.stockHistory) ? refreshedProd.stockHistory : [];
        refreshedProd.stockHistory = [
          ...hist,
          {
            date: new Date(),
            type: 'restock' as const,
            delta: hierarchy.totalPieces,
            previousStock: prevStock,
            newStock: nextStock,
            reason: `New Batch (${batchNumber})`,
            notes: `${hierarchy.batchCount}batch(es) × ${hierarchy.piecesPerBatch} pcs @ ₹${landed.landedCostPerPiece}/pc`,
          },
        ].slice(-25);
        await refreshedProd.save();
      }

      const movement = await recordSalonStockMovement({
        tenantId,
        branchId: prodBranch,
        product: refreshedProd || prod,
        type: 'manual_add',
        delta: hierarchy.totalPieces,
        previousStock: prevStock,
        newStock: nextStock,
        unitCost: landed.landedCostPerPiece,
        reason: `Batch Added (${batchNumber})`,
        notes: `${hierarchy.batchCount}×${hierarchy.piecesPerBatch} pcs · Batch Cost ₹${hierarchy.batchTotalCost}`,
        performedBy: getActorName(req),
        batchNumber,
        expiryDate: validExp,
      });

      let expense: any = null;
      if (req.body?.recordExpense) {
        const totalInvoiceOutlay = settings.gstInputCreditEligible
          ? round2(hierarchy.totalPieces * (landed.netExTaxUnitCost + landed.gstPerPiece + freightPerPiece))
          : hierarchy.batchTotalCost;
        if (totalInvoiceOutlay > 0) {
          expense = await SalonExpense.create({
            tenantId,
            branchId: prodBranch,
            expenseId: generateSalonCode('EXP-SLN'),
            title: `Batch ${batchNumber}: ${prod.name} (+${hierarchy.totalPieces} ${prod.unitOfMeasure || 'pcs'})`,
            category: 'Salon Supplies & Products',
            amount: totalInvoiceOutlay,
            paymentMethod: ['upi', 'bank_transfer', 'cash', 'card', 'petty_cash'].includes(req.body?.paymentMethod)
              ? req.body.paymentMethod
              : 'bank_transfer',
            paidTo: batch.supplierName || prod.brand || 'Wholesale Vendor',
            invoiceRefNumber: batchNumber,
            expenseDate: new Date(),
            status: 'paid',
            stockMovementId: String(movement._id),
            notes: `Batch addition (${hierarchy.totalPieces} pcs @ ₹${landed.landedCostPerPiece}/pc landed)`,
          });
        }
      }

      await refreshServicesProductLoadForProduct(tenantId, prodBranch, String(prod._id)).catch(() => {});

      return res.status(201).json({
        success: true,
        batch,
        product: refreshedProd || prod,
        movement,
        expense,
      });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: err.message });
    }
  });

  router.patch('/inventory/batches/:batchId', requireSalonInventoryManager, async (req: Request, res: Response) => {
    try {
      const tenantId = getTenantId(req);
      const branchId = extractBranchId(req);
      const { batchId } = req.params;
      if (!mongoose.Types.ObjectId.isValid(batchId)) {
        return res.status(404).json({ success: false, error: 'Batch lot not found.' });
      }
      const batch: any = await SalonInventoryBatch.findOne(
        await buildSalonFilter(tenantId, { branchId, extra: { _id: batchId } })
      );
      if (!batch) {
        return res.status(404).json({ success: false, error: 'Batch lot not found.' });
      }

      if (req.body?.batchNumber !== undefined && String(req.body.batchNumber).trim()) {
        batch.batchNumber = String(req.body.batchNumber).trim();
      }
      if (req.body?.expiryDate !== undefined) {
        const exp = req.body.expiryDate ? new Date(req.body.expiryDate) : null;
        batch.expiryDate = exp && !Number.isNaN(exp.getTime()) ? exp : null;
      }
      if (req.body?.notes !== undefined) {
        batch.notes = String(req.body.notes).trim();
      }
      if (['active', 'quarantined'].includes(req.body?.status)) {
        batch.status =
          req.body.status === 'quarantined'
            ? 'quarantined'
            : batch.remainingPieces <= 0.0001
            ? 'depleted'
            : batch.expiryDate && new Date(batch.expiryDate).getTime() < Date.now()
            ? 'expired'
            : 'active';
      }
      await batch.save();
      const refreshedProd = await syncProductRollupFromBatches(
        String(batch.productId),
        String(batch.tenantId),
        String(batch.branchId || 'main')
      );
      await refreshServicesProductLoadForProduct(
        String(batch.tenantId),
        String(batch.branchId || 'main'),
        String(batch.productId)
      ).catch(() => {});

      return res.status(200).json({ success: true, batch, product: refreshedProd });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: err.message });
    }
  });

  // ── 1. BULK PRODUCT UPDATE / DEACTIVATE ────────────────────────────────────
  router.post('/products/bulk-update', requireSalonInventoryWriter, async (req: Request, res: Response) => {
    try {
      const tenantId = getTenantId(req);
      const branchId = extractBranchId(req);
      const { productIds, lowStockThreshold, parLevel, subCategory, deactivate } = req.body;

      if (!Array.isArray(productIds) || productIds.length === 0) {
        return res.status(400).json({ success: false, error: 'Select at least one product.' });
      }
      const validIds = productIds.filter((id: any) => mongoose.Types.ObjectId.isValid(String(id)));
      if (validIds.length === 0) {
        return res.status(400).json({ success: false, error: 'No valid product IDs supplied.' });
      }

      const updateFields: Record<string, any> = {};
      if (deactivate === true) {
        updateFields.isActive = false;
      } else {
        if (lowStockThreshold !== undefined && lowStockThreshold !== '') {
          const val = Number(lowStockThreshold);
          if (!Number.isFinite(val) || val < 0) {
            return res.status(400).json({ success: false, error: 'Low stock limit must be 0 or higher.' });
          }
          updateFields.lowStockThreshold = Math.round(val);
        }
        if (parLevel !== undefined && parLevel !== '') {
          const val = Number(parLevel);
          if (!Number.isFinite(val) || val < 0) {
            return res.status(400).json({ success: false, error: 'Par level must be 0 or higher.' });
          }
          updateFields.parLevel = Math.round(val);
        }
        if (subCategory !== undefined && String(subCategory).trim()) {
          updateFields.subCategory = String(subCategory).trim();
        }
      }

      if (Object.keys(updateFields).length === 0) {
        return res.status(400).json({ success: false, error: 'Provide at least one field to update.' });
      }

      const filter = await buildSalonFilter(tenantId, {
        branchId,
        extra: { _id: { $in: validIds }, isActive: true },
      });
      const result = await SalonProduct.updateMany(filter, { $set: updateFields });
      return res.status(200).json({
        success: true,
        modifiedCount: result.modifiedCount,
        message: deactivate
          ? `Removed ${result.modifiedCount} product(s).`
          : `Updated ${result.modifiedCount} product(s).`,
      });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: err.message });
    }
  });

  // ── 2. SUPPLIERS / VENDOR DIRECTORY ────────────────────────────────────────
  router.get('/inventory/suppliers', requireSalonInventoryManager, async (req: Request, res: Response) => {
    try {
      const tenantId = getTenantId(req);
      const branchId = extractBranchId(req);
      const search = String(req.query.search || '').trim();
      const searchOr = search
        ? [
            { name: { $regex: escapeRegex(search), $options: 'i' } },
            { contactPerson: { $regex: escapeRegex(search), $options: 'i' } },
            { phone: { $regex: escapeRegex(search), $options: 'i' } },
            { email: { $regex: escapeRegex(search), $options: 'i' } },
          ]
        : undefined;
      const filter = await buildSalonFilter(tenantId, {
        branchId,
        extra: { isActive: true },
        searchOr,
      });
      const suppliers = await SalonSupplier.find(filter).sort({ name: 1 }).lean();
      return res.status(200).json({ success: true, suppliers });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: err.message });
    }
  });

  router.post(
    '/inventory/suppliers',
    requireSalonInventoryWriter,
    requireSalonPlanFeature('fefoPurchaseOrdersAndAudits', 'Supplier management requires Salon Pro or higher.'),
    async (req: Request, res: Response) => {
    try {
      const tenantId = getTenantId(req);
      const branchId = extractBranchId(req);
      const name = String(req.body?.name || '').trim();
      if (!name) {
        return res.status(400).json({ success: false, error: 'Supplier name is required.' });
      }
      const supplier = await SalonSupplier.create({
        tenantId,
        branchId,
        name,
        contactPerson: String(req.body?.contactPerson || '').trim(),
        phone: String(req.body?.phone || '').trim(),
        email: String(req.body?.email || '').trim(),
        gstin: String(req.body?.gstin || '').trim().toUpperCase(),
        address: String(req.body?.address || '').trim(),
        categories: Array.isArray(req.body?.categories)
          ? req.body.categories.map((c: any) => String(c).trim()).filter(Boolean)
          : [],
        paymentTerms: ['immediate', 'net_7', 'net_15', 'net_30'].includes(req.body?.paymentTerms)
          ? req.body.paymentTerms
          : 'net_15',
        leadTimeDays: Math.max(0, Number(req.body?.leadTimeDays ?? 3) || 0),
        notes: String(req.body?.notes || '').trim(),
        isActive: true,
      });
      return res.status(201).json({ success: true, supplier });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: err.message });
    }
  });

  router.put(
    '/inventory/suppliers/:id',
    requireSalonInventoryWriter,
    requireSalonPlanFeature('fefoPurchaseOrdersAndAudits', 'Supplier management requires Salon Pro or higher.'),
    async (req: Request, res: Response) => {
    try {
      const tenantId = getTenantId(req);
      const branchId = extractBranchId(req);
      const { id } = req.params;
      if (!mongoose.Types.ObjectId.isValid(id)) {
        return res.status(404).json({ success: false, error: 'Supplier not found.' });
      }
      const name = req.body?.name !== undefined ? String(req.body.name).trim() : undefined;
      if (name !== undefined && !name) {
        return res.status(400).json({ success: false, error: 'Supplier name cannot be empty.' });
      }
      const update: Record<string, any> = {};
      if (name !== undefined) update.name = name;
      if (req.body?.contactPerson !== undefined) update.contactPerson = String(req.body.contactPerson).trim();
      if (req.body?.phone !== undefined) update.phone = String(req.body.phone).trim();
      if (req.body?.email !== undefined) update.email = String(req.body.email).trim();
      if (req.body?.gstin !== undefined) update.gstin = String(req.body.gstin).trim().toUpperCase();
      if (req.body?.address !== undefined) update.address = String(req.body.address).trim();
      if (Array.isArray(req.body?.categories)) {
        update.categories = req.body.categories.map((c: any) => String(c).trim()).filter(Boolean);
      }
      if (['immediate', 'net_7', 'net_15', 'net_30'].includes(req.body?.paymentTerms)) {
        update.paymentTerms = req.body.paymentTerms;
      }
      if (req.body?.leadTimeDays !== undefined) {
        update.leadTimeDays = Math.max(0, Number(req.body.leadTimeDays) || 0);
      }
      if (req.body?.notes !== undefined) update.notes = String(req.body.notes).trim();

      const supplier = await SalonSupplier.findOneAndUpdate(
        await buildSalonFilter(tenantId, { branchId, extra: { _id: id } }),
        { $set: update },
        { new: true, runValidators: true }
      );
      if (!supplier) {
        return res.status(404).json({ success: false, error: 'Supplier not found.' });
      }
      return res.status(200).json({ success: true, supplier });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: err.message });
    }
  });

  router.delete('/inventory/suppliers/:id', requireRole('TENANT_ADMIN', 'SUPER_ADMIN'), async (req: Request, res: Response) => {
    try {
      const tenantId = getTenantId(req);
      const branchId = extractBranchId(req);
      const { id } = req.params;
      if (!mongoose.Types.ObjectId.isValid(id)) {
        return res.status(404).json({ success: false, error: 'Supplier not found.' });
      }
      const removed = await SalonSupplier.findOneAndUpdate(
        await buildSalonFilter(tenantId, { branchId, extra: { _id: id } }),
        { $set: { isActive: false } },
        { new: true }
      );
      if (!removed) {
        return res.status(404).json({ success: false, error: 'Supplier not found.' });
      }
      return res.status(200).json({ success: true, message: 'Supplier archived.' });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: err.message });
    }
  });

  // ── 3. PURCHASE ORDERS & GRN RECEIVING ─────────────────────────────────────
  router.get(
    '/inventory/purchase-orders',
    requireSalonInventoryManager,
    requireSalonPlanFeature('fefoPurchaseOrdersAndAudits', 'Purchase Orders require Salon Pro or higher.'),
    async (req: Request, res: Response) => {
    try {
      const tenantId = getTenantId(req);
      const branchId = extractBranchId(req);
      const status = String(req.query.status || 'all');
      const search = String(req.query.search || '').trim();
      const extra: Record<string, any> = {};
      if (status && status !== 'all') extra.status = status;
      const searchOr = search
        ? [
            { poNumber: { $regex: escapeRegex(search), $options: 'i' } },
            { supplierName: { $regex: escapeRegex(search), $options: 'i' } },
            { 'items.productName': { $regex: escapeRegex(search), $options: 'i' } },
            { 'items.sku': { $regex: escapeRegex(search), $options: 'i' } },
          ]
        : undefined;
      const filter = await buildSalonFilter(tenantId, { branchId, extra, searchOr });
      const purchaseOrders = await SalonPurchaseOrder.find(filter).sort({ createdAt: -1 }).lean();
      return res.status(200).json({ success: true, purchaseOrders });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: err.message });
    }
  });

  async function buildPoPdfDocument(params: {
    tenantId: string;
    tenantScope: any;
    po: any;
    mode: 'order' | 'completion';
    supplierPhone?: string;
    grnCode?: string;
    grnOutlayTotal?: number;
  }) {
    const { tenantId, tenantScope, po, mode, grnCode, grnOutlayTotal } = params;
    let supplierPhone = params.supplierPhone || '';
    if (!supplierPhone && po.supplierId && mongoose.Types.ObjectId.isValid(String(po.supplierId))) {
      const sup: any = await SalonSupplier.findOne({ _id: po.supplierId, tenantId: tenantScope })
        .select('phone name')
        .lean();
      supplierPhone = sup?.phone || '';
    }
    if (!supplierPhone && po.supplierName) {
      const supByName: any = await SalonSupplier.findOne({ tenantId: tenantScope, name: po.supplierName })
        .select('phone')
        .lean();
      supplierPhone = supByName?.phone || '';
    }

    const { mongoTenantId } = await resolveMongoTenantId(tenantId);
    const tenantDoc: any = mongoTenantId && mongoose.Types.ObjectId.isValid(mongoTenantId)
      ? await Tenant.findById(mongoTenantId).select('businessName name').lean()
      : null;
    const businessName = tenantDoc?.businessName || tenantDoc?.name || 'Tharo Salon Studio';

    const etaStr = po.expectedDeliveryDate
      ? new Date(po.expectedDeliveryDate).toLocaleDateString('en-IN', {
          day: '2-digit',
          month: 'short',
          year: 'numeric',
        })
      : 'ASAP';
    const isOrderOnly = mode === 'order';
    const totalOutlay = Number(grnOutlayTotal ?? po.totalAmount ?? 0);
    const hidePricing = isOrderOnly || totalOutlay <= 0;

    return {
      supplierPhone,
      docRequest: {
        tenantId,
        businessName,
        customerName: po.supplierName || 'Supplier',
        customerPhone: supplierPhone || 'No phone on file',
        partyLabel: 'Supplier',
        metaLine: isOrderOnly
          ? `Expected Delivery: ${etaStr}  |  Status: ${po.status === 'ordered' ? 'Sent' : po.status}`
          : `${grnCode ? `GRN: ${grnCode}  |  ` : ''}Status: Completed${po.vendorInvoiceNumber ? `  |  Inv: ${po.vendorInvoiceNumber}` : ''}`,
        hidePricing,
        documentTitle: isOrderOnly ? 'Purchase Order (Qty Request)' : 'Purchase Order & Stock Receipt',
        referenceNumber: po.poNumber,
        date: new Date(po.orderedAt || po.createdAt || Date.now()),
        items: (Array.isArray(po.items) ? po.items : []).map((it: any) => ({
          name: `${it.productName} (${it.sku})`,
          quantity: isOrderOnly ? Number(it.orderedQty || 0) : Number(it.receivedQty || it.orderedQty || 0),
          unitLabel:
            it.batchCount && it.piecesPerBatch
              ? `${it.batchCount} x ${it.piecesPerBatch} pcs`
              : `${it.orderedQty || 0} pcs`,
          total: Number(it.lineTotal || 0),
        })),
        subtotal: Number(po.subtotal || 0),
        tax: Number(po.taxAmount || 0),
        grandTotal: totalOutlay,
        notes:
          po.notes ||
          (isOrderOnly
            ? 'Please confirm stock availability and dispatch timeline.'
            : 'All received quantities have been verified and added to inventory.'),
      },
    };
  }

  async function dispatchPoPdfToSupplier(params: {
    tenantId: string;
    tenantScope: any;
    po: any;
    mode: 'order' | 'completion';
    grnCode?: string;
    grnOutlayTotal?: number;
    grnGoodUnits?: number;
  }) {
    const { tenantId, tenantScope, po, mode, grnCode, grnOutlayTotal, grnGoodUnits } = params;
    const { supplierPhone, docRequest } = await buildPoPdfDocument({
      tenantId,
      tenantScope,
      po,
      mode,
      grnCode,
      grnOutlayTotal,
    });

    let pdfBuffer: Buffer = createSimplePdfBuffer(docRequest);
    let pdfUrl = `/api/salon/inventory/purchase-orders/${po._id}/pdf`;
    const fileName = `${String(po.poNumber || 'purchase_order').toLowerCase().replace(/[^a-z0-9_-]/g, '_')}.pdf`;

    try {
      const stored = await generateAndStorePdfDocument(docRequest);
      pdfBuffer = stored.pdfBuffer;
      if (/^https:\/\//i.test(stored.publicUrl)) {
        pdfUrl = stored.publicUrl;
      } else if (stored.r2Key) {
        try {
          const signed = await getPresignedR2ReadUrl(stored.r2Key, 3600);
          if (/^https:\/\//i.test(signed)) pdfUrl = signed;
        } catch {
          // Keep route download fallback when R2 signing is disabled in dev
        }
      }
    } catch (storageErr: any) {
      console.warn('[Salon PO PDF] Falling back to inline PDF buffer:', storageErr?.message);
    }

    if (!supplierPhone) {
      return { pdfUrl, fileName, whatsappDispatched: false, supplierPhone: '' };
    }

    const totalUnits = (Array.isArray(po.items) ? po.items : []).reduce(
      (sum: number, it: any) => sum + Number(it.orderedQty || 0),
      0
    );
    const etaStr = po.expectedDeliveryDate
      ? new Date(po.expectedDeliveryDate).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
      : 'earliest availability';

    const messageText =
      mode === 'order'
        ? `Purchase Order ${po.poNumber}\nHi ${po.supplierName}, please find attached our Purchase Order (${po.items?.length || 0} SKU(s), ${totalUnits} total pcs) requested by ${etaStr}.${po.notes ? `\nNote: ${po.notes}` : ''}`
        : `PO Completed · ${po.poNumber}\nHi ${po.supplierName}, we have verified and received stock against ${po.poNumber}${grnCode ? ` (${grnCode}, +${grnGoodUnits ?? totalUnits} pcs)` : ''}. Attached is the completion summary for your records.`;

    const dispatchRes = await dispatchSalonWhatsApp({
      tenantId,
      clientName: po.supplierName,
      clientPhone: supplierPhone,
      text: messageText,
      mediaBuffer: pdfBuffer,
      ...( /^https:\/\//i.test(pdfUrl) ? { mediaUrl: pdfUrl } : {} ),
      mediaType: 'document',
      fileName,
      mimeType: 'application/pdf',
      sourceTag: 'Inventory PO',
    });

    return {
      pdfUrl,
      fileName,
      whatsappDispatched: Boolean(dispatchRes?.dispatched),
      supplierPhone: dispatchRes?.cleanPhone || supplierPhone,
    };
  }

  router.post(
    '/inventory/purchase-orders',
    requireSalonInventoryManager,
    requireSalonPlanFeature('fefoPurchaseOrdersAndAudits', 'Purchase Orders & FEFO supplier workflows require Salon Pro or higher.'),
    async (req: Request, res: Response) => {
    try {
      const tenantId = getTenantId(req);
      const branchId = extractBranchId(req);
      const tenantScope = await getTenantQueryValue(tenantId);
      const {
        supplierId,
        supplierName,
        expectedDeliveryDate,
        items,
        status,
        notes,
      } = req.body;

      if (!Array.isArray(items) || items.length === 0) {
        return res.status(400).json({ success: false, error: 'Add at least one SKU to the purchase order.' });
      }

      let resolvedSupplierName = String(supplierName || '').trim();
      if (supplierId && mongoose.Types.ObjectId.isValid(String(supplierId))) {
        const sup: any = await SalonSupplier.findOne({ _id: supplierId, tenantId: tenantScope }).lean();
        if (sup?.name) resolvedSupplierName = sup.name;
      }
      if (!resolvedSupplierName) {
        resolvedSupplierName = 'Wholesale Distributor';
      }

      const productIds = items
        .map((it: any) => String(it.productId || ''))
        .filter((id: string) => mongoose.Types.ObjectId.isValid(id));
      const prodDocs = await SalonProduct.find({
        _id: { $in: productIds },
        tenantId: tenantScope,
        isActive: true,
      }).lean();
      const prodById = new Map<string, any>();
      prodDocs.forEach((p: any) => prodById.set(String(p._id), p));

      const normalizedItems: any[] = [];
      for (const raw of items) {
        const prod = prodById.get(String(raw.productId || ''));
        if (!prod) continue;
        const piecesPerBatch = Math.max(
          1,
          Math.round(Number(raw.piecesPerBatch ?? prod.defaultPiecesPerBatch ?? 1))
        );
        const batchCount =
          raw.batchCount !== undefined && Number(raw.batchCount) >= 1
            ? Math.max(1, Number(raw.batchCount))
            : undefined;
        const orderedQty =
          raw.orderedQty !== undefined && Number(raw.orderedQty) >= 1
            ? Math.max(1, Math.round(Number(raw.orderedQty)))
            : Math.max(1, Math.round((batchCount || 1) * piecesPerBatch));
        const derivedBatchCount =
          batchCount ?? Math.max(1, round4(orderedQty / piecesPerBatch));

        normalizedItems.push({
          productId: String(prod._id),
          sku: prod.sku,
          productName: prod.name,
          category: prod.category === 'Professional_Supply' ? 'Professional_Supply' : 'Retail',
          batchCount: derivedBatchCount,
          piecesPerBatch,
          orderedQty,
          receivedQty: 0,
          damagedQty: 0,
          unitCost: 0,
          unitCostTaxInclusive: false,
          gstRate: 0,
          lineTotal: 0,
          batchNumber: String(raw.batchNumber || '').trim(),
          expiryDate: raw.expiryDate ? new Date(raw.expiryDate) : null,
        });
      }

      if (normalizedItems.length === 0) {
        return res.status(400).json({ success: false, error: 'No valid active products found in order items.' });
      }

      const normalizedReqStatus = String(status || '').toLowerCase();
      const poStatus = normalizedReqStatus === 'ordered' || normalizedReqStatus === 'sent' ? 'ordered' : 'draft';
      const parsedEta = expectedDeliveryDate ? new Date(expectedDeliveryDate) : null;
      const validEta = parsedEta && !Number.isNaN(parsedEta.getTime()) ? parsedEta : null;

      const po = await SalonPurchaseOrder.create({
        tenantId,
        branchId,
        poNumber: generateSalonCode('PO-SLN'),
        supplierId: supplierId && mongoose.Types.ObjectId.isValid(String(supplierId)) ? String(supplierId) : undefined,
        supplierName: resolvedSupplierName,
        vendorInvoiceNumber: '',
        status: poStatus,
        expectedDeliveryDate: validEta,
        items: normalizedItems,
        subtotal: 0,
        discountType: 'fixed',
        discountValue: 0,
        discountAmount: 0,
        freightCharges: 0,
        taxAmount: 0,
        totalAmount: 0,
        paymentMethod: 'bank_transfer',
        paymentStatus: 'pending',
        notes: String(notes || '').trim(),
        orderedAt: poStatus === 'ordered' ? new Date() : null,
        createdBy: getActorName(req),
      });

      let dispatchMeta: { pdfUrl?: string; whatsappDispatched?: boolean; supplierPhone?: string } = {};
      if (poStatus === 'ordered') {
        dispatchMeta = await dispatchPoPdfToSupplier({
          tenantId,
          tenantScope,
          po,
          mode: 'order',
        });
      }

      return res.status(201).json({
        success: true,
        purchaseOrder: po,
        ...dispatchMeta,
      });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: err.message });
    }
  });

  // Update PO (allows editing supplier, ETA, notes, and items while draft or sent/ordered)
  router.put(
    '/inventory/purchase-orders/:id',
    requireSalonInventoryManager,
    requireSalonPlanFeature('fefoPurchaseOrdersAndAudits', 'Purchase Orders & FEFO supplier workflows require Salon Pro or higher.'),
    async (req: Request, res: Response) => {
    try {
      const tenantId = getTenantId(req);
      const branchId = extractBranchId(req);
      const { id } = req.params;
      if (!mongoose.Types.ObjectId.isValid(id)) {
        return res.status(404).json({ success: false, error: 'Purchase order not found.' });
      }
      const tenantScope = await getTenantQueryValue(tenantId);
      const po: any = await SalonPurchaseOrder.findOne(
        await buildSalonFilter(tenantId, { branchId, extra: { _id: id } })
      );
      if (!po) {
        return res.status(404).json({ success: false, error: 'Purchase order not found.' });
      }
      if (po.status === 'received' || po.status === 'cancelled') {
        return res.status(400).json({ success: false, error: `Cannot edit a ${po.status} purchase order.` });
      }

      const {
        status,
        expectedDeliveryDate,
        notes,
        items,
        supplierId,
        supplierName,
      } = req.body;

      const prevStatus = po.status;

      if ((po.status === 'draft' || po.status === 'ordered') && Array.isArray(items) && items.length > 0) {
        const productIds = items
          .map((it: any) => String(it.productId || ''))
          .filter((pid: string) => mongoose.Types.ObjectId.isValid(pid));
        const prodDocs = await SalonProduct.find({
          _id: { $in: productIds },
          tenantId: tenantScope,
          isActive: true,
        }).lean();
        const prodById = new Map<string, any>();
        prodDocs.forEach((p: any) => prodById.set(String(p._id), p));

        const existingByProd = new Map<string, any>();
        (Array.isArray(po.items) ? po.items : []).forEach((it: any) => {
          existingByProd.set(String(it.productId), it);
        });

        const rebuilt: any[] = [];
        for (const raw of items) {
          const prod = prodById.get(String(raw.productId || ''));
          if (!prod) continue;
          const prevItem = existingByProd.get(String(prod._id));
          const alreadyReceived = Number(prevItem?.receivedQty || 0);
          const alreadyDamaged = Number(prevItem?.damagedQty || 0);
          const minQty = Math.max(1, alreadyReceived + alreadyDamaged);
          const piecesPerBatch = Math.max(
            1,
            Math.round(Number(raw.piecesPerBatch ?? prod.defaultPiecesPerBatch ?? 1))
          );
          const batchCount =
            raw.batchCount !== undefined && Number(raw.batchCount) >= 1
              ? Math.max(1, Number(raw.batchCount))
              : undefined;
          const requestedQty =
            raw.orderedQty !== undefined && Number(raw.orderedQty) >= 1
              ? Math.round(Number(raw.orderedQty))
              : Math.round((batchCount || 1) * piecesPerBatch);
          const orderedQty = Math.max(minQty, requestedQty);
          const derivedBatchCount = batchCount ?? Math.max(1, round4(orderedQty / piecesPerBatch));

          rebuilt.push({
            productId: String(prod._id),
            sku: prod.sku,
            productName: prod.name,
            category: prod.category === 'Professional_Supply' ? 'Professional_Supply' : 'Retail',
            batchCount: derivedBatchCount,
            piecesPerBatch,
            orderedQty,
            receivedQty: alreadyReceived,
            damagedQty: alreadyDamaged,
            unitCost: Number(prevItem?.unitCost || 0),
            unitCostTaxInclusive: Boolean(prevItem?.unitCostTaxInclusive),
            gstRate: Number(prevItem?.gstRate || 0),
            lineTotal: Number(prevItem?.lineTotal || 0),
            batchNumber: String(raw.batchNumber ?? prevItem?.batchNumber ?? '').trim(),
            expiryDate: raw.expiryDate ? new Date(raw.expiryDate) : prevItem?.expiryDate || null,
          });
        }
        if (rebuilt.length > 0) {
          po.items = rebuilt;
        }
      }

      if (supplierId !== undefined) {
        const cleanSupId = supplierId && mongoose.Types.ObjectId.isValid(String(supplierId)) ? String(supplierId) : undefined;
        po.supplierId = cleanSupId;
        if (cleanSupId) {
          const sup: any = await SalonSupplier.findOne({ _id: cleanSupId, tenantId: tenantScope }).select('name').lean();
          if (sup?.name) po.supplierName = sup.name;
        }
      }
      if (supplierName !== undefined && String(supplierName).trim()) {
        po.supplierName = String(supplierName).trim();
      }

      const normalizedNextStatus = String(status || '').toLowerCase();
      if ((normalizedNextStatus === 'ordered' || normalizedNextStatus === 'sent') && po.status === 'draft') {
        po.status = 'ordered';
        po.orderedAt = new Date();
      } else if (normalizedNextStatus === 'cancelled' && (po.status === 'draft' || po.status === 'ordered')) {
        po.status = 'cancelled';
      }
      if (expectedDeliveryDate !== undefined) {
        const d = expectedDeliveryDate ? new Date(expectedDeliveryDate) : null;
        po.expectedDeliveryDate = d && !Number.isNaN(d.getTime()) ? d : null;
      }
      if (notes !== undefined) po.notes = String(notes).trim();

      await po.save();

      let dispatchMeta: { pdfUrl?: string; whatsappDispatched?: boolean; supplierPhone?: string } = {};
      if (prevStatus === 'draft' && po.status === 'ordered') {
        dispatchMeta = await dispatchPoPdfToSupplier({
          tenantId,
          tenantScope,
          po,
          mode: 'order',
        });
      }

      return res.status(200).json({ success: true, purchaseOrder: po, ...dispatchMeta });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: err.message });
    }
  });

  // Stream quantity-only PO PDF or completion GRN PDF directly to browser
  router.get(
    '/inventory/purchase-orders/:id/pdf',
    requireSalonInventoryManager,
    requireSalonPlanFeature('fefoPurchaseOrdersAndAudits', 'Purchase Orders require Salon Pro or higher.'),
    async (req: Request, res: Response) => {
    try {
      const tenantId = getTenantId(req);
      const branchId = extractBranchId(req);
      const { id } = req.params;
      if (!mongoose.Types.ObjectId.isValid(id)) {
        return res.status(404).json({ success: false, error: 'Purchase order not found.' });
      }
      const tenantScope = await getTenantQueryValue(tenantId);
      const po: any = await SalonPurchaseOrder.findOne(
        await buildSalonFilter(tenantId, { branchId, extra: { _id: id } })
      ).lean();
      if (!po) {
        return res.status(404).json({ success: false, error: 'Purchase order not found.' });
      }
      const modeParam = req.query.mode === 'completion'
        ? 'completion'
        : req.query.mode === 'order'
          ? 'order'
          : po.status === 'received' || po.status === 'partially_received'
            ? 'completion'
            : 'order';
      const { docRequest } = await buildPoPdfDocument({
        tenantId,
        tenantScope,
        po,
        mode: modeParam,
      });
      const pdfBuffer = createSimplePdfBuffer(docRequest);
      const safeFile = `${String(po.poNumber || 'purchase_order').replace(/[^a-zA-Z0-9_-]/g, '_')}.pdf`;
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', `inline; filename="${safeFile}"`);
      return res.status(200).send(pdfBuffer);
    } catch (err: any) {
      return res.status(500).json({ success: false, error: err.message });
    }
  });

  // Explicit Send / Resend PO PDF to Supplier on WhatsApp (also advances draft -> ordered)
  router.post(
    '/inventory/purchase-orders/:id/send-whatsapp',
    requireSalonInventoryWriter,
    requireSalonPlanFeature('fefoPurchaseOrdersAndAudits', 'Purchase Orders require Salon Pro or higher.'),
    async (req: Request, res: Response) => {
    try {
      const tenantId = getTenantId(req);
      const branchId = extractBranchId(req);
      const { id } = req.params;
      if (!mongoose.Types.ObjectId.isValid(id)) {
        return res.status(404).json({ success: false, error: 'Purchase order not found.' });
      }
      const tenantScope = await getTenantQueryValue(tenantId);
      const po: any = await SalonPurchaseOrder.findOne(
        await buildSalonFilter(tenantId, { branchId, extra: { _id: id } })
      );
      if (!po) {
        return res.status(404).json({ success: false, error: 'Purchase order not found.' });
      }
      if (po.status === 'cancelled') {
        return res.status(400).json({ success: false, error: 'Cannot send a cancelled purchase order.' });
      }
      if (po.status === 'draft') {
        po.status = 'ordered';
        po.orderedAt = new Date();
        await po.save();
      }
      const mode: 'order' | 'completion' = po.status === 'received' ? 'completion' : 'order';
      const dispatchMeta = await dispatchPoPdfToSupplier({
        tenantId,
        tenantScope,
        po,
        mode,
      });
      return res.status(200).json({
        success: true,
        purchaseOrder: po,
        ...dispatchMeta,
      });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: err.message });
    }
  });

  // Delete draft or cancelled Purchase Order
  router.delete(
    '/inventory/purchase-orders/:id',
    requireRole('TENANT_ADMIN', 'SUPER_ADMIN'),
    requireSalonPlanFeature('fefoPurchaseOrdersAndAudits', 'Purchase Orders require Salon Pro or higher.'),
    async (req: Request, res: Response) => {
    try {
      const tenantId = getTenantId(req);
      const branchId = extractBranchId(req);
      const { id } = req.params;
      if (!mongoose.Types.ObjectId.isValid(id)) {
        return res.status(404).json({ success: false, error: 'Purchase order not found.' });
      }
      const poFilter = await buildSalonFilter(tenantId, { branchId, extra: { _id: id } });
      const po: any = await SalonPurchaseOrder.findOne(poFilter);
      if (!po) {
        return res.status(404).json({ success: false, error: 'Purchase order not found.' });
      }
      if (po.status !== 'draft' && po.status !== 'cancelled') {
        return res.status(400).json({
          success: false,
          error: `Only Draft or Cancelled POs can be deleted (current status: ${po.status}). Cancel the PO first.`,
        });
      }
      await SalonPurchaseOrder.deleteOne(poFilter);
      return res.status(200).json({ success: true, deletedId: id });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: err.message });
    }
  });

  // GRN Stock Receiving: verifies delivered units, creates SalonInventoryBatch lots (landed cost w/ ITC, discount & freight), logs ledger & Expense
  router.post(
    '/inventory/purchase-orders/:id/receive',
    requireSalonInventoryManager,
    requireSalonPlanFeature('fefoPurchaseOrdersAndAudits', 'GRN batch receiving requires Salon Pro or higher.'),
    async (req: Request, res: Response) => {
    try {
      const tenantId = getTenantId(req);
      const branchId = extractBranchId(req);
      const { id } = req.params;
      if (!mongoose.Types.ObjectId.isValid(id)) {
        return res.status(404).json({ success: false, error: 'Purchase order not found.' });
      }
      const tenantScope = await getTenantQueryValue(tenantId);
      const po: any = await SalonPurchaseOrder.findOne(
        await buildSalonFilter(tenantId, { branchId, extra: { _id: id } })
      );
      if (!po) {
        return res.status(404).json({ success: false, error: 'Purchase order not found.' });
      }
      if (po.status === 'received' || po.status === 'cancelled') {
        return res.status(400).json({ success: false, error: `Purchase order is already ${po.status}.` });
      }

      const receivedLines: any[] = Array.isArray(req.body?.items) ? req.body.items : [];
      if (receivedLines.length === 0) {
        return res.status(400).json({ success: false, error: 'Provide received or damaged quantities for at least one line item.' });
      }

      const poBranch = po.branchId || branchId;
      const settings = await getResolvedInventorySettings(tenantId, poBranch);

      // Match inputs cleanly by lineIndex first, falling back to FIFO queue per productId (fixes duplicate SKU overwrite)
      const byIndex = new Map<number, any>();
      const queueByProduct = new Map<string, any[]>();
      receivedLines.forEach((line) => {
        if (line?.lineIndex !== undefined && Number.isInteger(Number(line.lineIndex))) {
          byIndex.set(Number(line.lineIndex), line);
        } else if (line?.productId) {
          const pid = String(line.productId);
          const arr = queueByProduct.get(pid) || [];
          arr.push(line);
          queueByProduct.set(pid, arr);
        }
      });

      const resolvedLineOps: Array<{
        poItem: any;
        receiveNow: number;
        damagedNow: number;
        effectiveUnitCost: number;
        unitCostTaxInclusive: boolean;
        gstRate: number;
        batchCount: number;
        piecesPerBatch: number;
        batchNum: string;
        validExp: Date | null;
        optionalBarcode: string;
      }> = [];

      let grnSubtotalExTax = 0;
      let grnGoodUnits = 0;
      let grnDamagedUnits = 0;

      for (let idx = 0; idx < po.items.length; idx++) {
        const poItem = po.items[idx];
        const pid = String(poItem.productId);
        const input =
          byIndex.get(idx) ??
          (queueByProduct.get(pid)?.length ? queueByProduct.get(pid)!.shift() : undefined);

        const remainingAllowed = Math.max(
          0,
          Number(poItem.orderedQty) - Number(poItem.receivedQty || 0) - Number(poItem.damagedQty || 0)
        );
        const receiveNow = input
          ? Math.max(0, Math.round(Number(input.receiveNow ?? input.receivedQty) || 0))
          : 0;
        const damagedNow = input
          ? Math.max(0, Math.round(Number(input.damagedNow ?? input.damagedQty) || 0))
          : 0;

        if (receiveNow + damagedNow > remainingAllowed) {
          return res.status(400).json({
            success: false,
            error: `Over-receipt blocked for "${poItem.productName}": ${receiveNow} received + ${damagedNow} damaged exceeds remaining ${remainingAllowed} pending unit(s).`,
          });
        }

        const effectiveUnitCost =
          input?.unitCost !== undefined && input.unitCost !== ''
            ? Math.max(0, Number(input.unitCost) || 0)
            : Math.max(0, Number(poItem.unitCost || 0));
        const unitCostTaxInclusive =
          input?.unitCostTaxInclusive !== undefined
            ? Boolean(input.unitCostTaxInclusive)
            : Boolean(poItem.unitCostTaxInclusive);
        const gstRate =
          input?.gstRate !== undefined && input.gstRate !== '' && Number.isFinite(Number(input.gstRate))
            ? Math.max(0, Math.min(100, Number(input.gstRate)))
            : Number(poItem.gstRate || 0);
        const piecesPerBatch = Math.max(
          1,
          Math.round(Number(input?.piecesPerBatch ?? poItem.piecesPerBatch ?? 1))
        );
        const batchCount =
          input?.batchCount !== undefined && Number(input.batchCount) > 0
            ? Number(input.batchCount)
            : round4(Math.max(1, receiveNow) / piecesPerBatch);
        const batchNum =
          input?.batchNumber !== undefined && String(input.batchNumber).trim()
            ? String(input.batchNumber).trim()
            : poItem.batchNumber || generateSalonCode('LOT');
        const expDateRaw = input?.expiryDate !== undefined ? input.expiryDate : poItem.expiryDate;
        const parsedExp = expDateRaw ? new Date(expDateRaw) : null;
        const validExp = parsedExp && !Number.isNaN(parsedExp.getTime()) ? parsedExp : null;
        const optionalBarcode =
          typeof input?.barcode === 'string' ? input.barcode.trim() : '';

        if (receiveNow > 0) {
          const exUnit = unitCostTaxInclusive
            ? round4(effectiveUnitCost / (1 + gstRate / 100))
            : effectiveUnitCost;
          grnSubtotalExTax = round2(grnSubtotalExTax + receiveNow * exUnit);
          grnGoodUnits += receiveNow;
        }
        grnDamagedUnits += damagedNow;

        resolvedLineOps.push({
          poItem,
          receiveNow,
          damagedNow,
          effectiveUnitCost,
          unitCostTaxInclusive,
          gstRate,
          batchCount,
          piecesPerBatch,
          batchNum,
          validExp,
          optionalBarcode,
        });
      }

      if (grnGoodUnits === 0 && grnDamagedUnits === 0) {
        return res.status(400).json({
          success: false,
          error: 'Enter at least 1 received or damaged unit to complete Goods Receipt (GRN).',
        });
      }

      // Optional receipt-level freight & discount override or proportional allocation from PO
      // When po.subtotal === 0 (e.g. simplified PO without pre-filled vendor pricing), prorate by received units vs total PO ordered units
      const totalPoOrderedQty = Math.max(
        1,
        (po.items || []).reduce((sum: number, it: any) => sum + Math.max(0, Number(it.orderedQty || 0)), 0)
      );
      const poSubtotalNum = Number(po.subtotal || 0);
      const poAllocRatio =
        poSubtotalNum > 0
          ? Math.min(1, Math.max(0, grnSubtotalExTax / poSubtotalNum))
          : Math.min(1, Math.max(0, grnGoodUnits / totalPoOrderedQty));
      const grnDiscountAmount =
        req.body?.discountAmount !== undefined && req.body.discountAmount !== ''
          ? Math.max(0, round2(Number(req.body.discountAmount) || 0))
          : round2(Number(po.discountAmount || 0) * poAllocRatio);
      const grnFreightCharges =
        req.body?.freightCharges !== undefined && req.body.freightCharges !== ''
          ? Math.max(0, round2(Number(req.body.freightCharges) || 0))
          : round2(Number(po.freightCharges || 0) * poAllocRatio);

      const grnCode = generateSalonCode('GRN');
      const actor = getActorName(req);
      let grnTaxTotal = 0;

      for (const op of resolvedLineOps) {
        const {
          poItem,
          receiveNow,
          damagedNow,
          effectiveUnitCost,
          unitCostTaxInclusive,
          gstRate,
          batchCount,
          piecesPerBatch,
          batchNum,
          validExp,
          optionalBarcode,
        } = op;

        if (receiveNow > 0) {
          const exUnit = unitCostTaxInclusive
            ? round4(effectiveUnitCost / (1 + gstRate / 100))
            : effectiveUnitCost;
          const lineBaseEx = receiveNow * exUnit;
          const share = grnSubtotalExTax > 0 ? lineBaseEx / grnSubtotalExTax : 0;
          const lineDiscountPerPiece = round4((grnDiscountAmount * share) / receiveNow);
          const lineFreightPerPiece = round4((grnFreightCharges * share) / receiveNow);

          const landed = calculateLandedCostPerPiece({
            purchaseUnitCost: effectiveUnitCost,
            discountPerPiece: lineDiscountPerPiece,
            freightPerPiece: lineFreightPerPiece,
            gstRate,
            taxInclusivePurchase: unitCostTaxInclusive,
            gstInputCreditEligible: settings.gstInputCreditEligible,
          });
          grnTaxTotal = round2(grnTaxTotal + landed.gstPerPiece * receiveNow);

          const prod: any = await SalonProduct.findOne({ _id: poItem.productId, tenantId: tenantScope });
          if (prod) {
            await ensureOpeningBatchForProduct(prod, settings);
            const prevStock = Math.max(0, Number(prod.stockLevel || 0));
            const inferred = inferNetContentFromVolume(prod.volume, prod.unitOfMeasure);
            const netContentPerPiece =
              Number(prod.netContentValue || 0) > 0
                ? Number(prod.netContentValue)
                : inferred.netContentPerPiece;
            const contentUnit = prod.contentUnit || inferred.contentUnit;

            const hierarchy = calculateBatchHierarchy({
              batchCount,
              piecesPerBatch,
              explicitTotalPieces: receiveNow,
              netContentPerPiece,
              contentUnit,
              landedCostPerPiece: landed.landedCostPerPiece,
            });

            await SalonInventoryBatch.create({
              tenantId,
              branchId: prod.branchId || poBranch,
              productId: String(prod._id),
              sku: prod.sku,
              batchNumber: batchNum,
              purchaseOrderId: String(po._id),
              grnReceiptId: grnCode,
              supplierId: po.supplierId || undefined,
              supplierName: po.supplierName || '',
              receivedAt: new Date(),
              expiryDate: validExp,
              batchCount: hierarchy.batchCount,
              piecesPerBatch: hierarchy.piecesPerBatch,
              totalPieces: receiveNow,
              remainingPieces: receiveNow,
              unitOfMeasure: prod.unitOfMeasure || 'pcs',
              netContentPerPiece: hierarchy.effectiveContentPerPiece,
              contentUnit: hierarchy.contentUnit,
              totalContent: hierarchy.totalContent,
              remainingContent: hierarchy.totalContent,
              purchaseUnitCost: effectiveUnitCost,
              discountPerPiece: round2(lineDiscountPerPiece),
              freightPerPiece: round2(lineFreightPerPiece),
              gstRate,
              taxInclusivePurchase: unitCostTaxInclusive,
              itcApplied: settings.gstInputCreditEligible,
              landedCostPerPiece: landed.landedCostPerPiece,
              costPerContentUnit: hierarchy.costPerContentUnit,
              batchTotalCost: hierarchy.batchTotalCost,
              remainingValue: hierarchy.batchTotalCost,
              status: validExp && validExp.getTime() < Date.now() ? 'expired' : 'active',
              notes: `GRN ${grnCode} · PO ${po.poNumber}`,
            });

            prod.lastRestockedAt = new Date();
            if (po.supplierName) prod.supplierName = po.supplierName;
            if (po.supplierId) prod.supplierId = po.supplierId;
            if (piecesPerBatch > 0) prod.defaultPiecesPerBatch = piecesPerBatch;
            if (optionalBarcode) prod.barcode = optionalBarcode;
            await prod.save();

            const refreshed = await syncProductRollupFromBatches(String(prod._id), tenantId, prod.branchId || poBranch);
            const nextStock = Number(refreshed?.stockLevel ?? prevStock + receiveNow);

            if (refreshed) {
              const hist = Array.isArray(refreshed.stockHistory) ? refreshed.stockHistory : [];
              refreshed.stockHistory = [
                ...hist,
                {
                  date: new Date(),
                  type: 'restock' as const,
                  delta: receiveNow,
                  previousStock: prevStock,
                  newStock: nextStock,
                  reason: `GRN ${grnCode} (${po.poNumber})`,
                  notes: `${po.supplierName} @ ₹${landed.landedCostPerPiece}/pc landed (Blended ₹${refreshed.costPrice}/pc)`,
                },
              ].slice(-25);
              await refreshed.save();
            }

            await recordSalonStockMovement({
              tenantId,
              branchId: poBranch,
              product: refreshed || prod,
              type: 'grn_receipt',
              delta: receiveNow,
              previousStock: prevStock,
              newStock: nextStock,
              unitCost: landed.landedCostPerPiece,
              reason: `GRN ${grnCode} (${po.poNumber})`,
              notes: [
                po.supplierName,
                batchNum ? `Batch ${batchNum}` : '',
                `${hierarchy.batchCount}×${piecesPerBatch} pcs`,
                damagedNow > 0 ? `${damagedNow} damaged/rejected` : '',
              ]
                .filter(Boolean)
                .join(' · '),
              performedBy: actor,
              purchaseOrderId: String(po._id),
              batchNumber: batchNum || undefined,
              expiryDate: validExp,
            });
          }

          poItem.receivedQty = Number(poItem.receivedQty || 0) + receiveNow;
          poItem.unitCost = effectiveUnitCost;
          poItem.unitCostTaxInclusive = unitCostTaxInclusive;
          poItem.gstRate = gstRate;
          poItem.piecesPerBatch = piecesPerBatch;
          poItem.batchNumber = batchNum;
          if (validExp) poItem.expiryDate = validExp;
        }

        if (damagedNow > 0) {
          poItem.damagedQty = Number(poItem.damagedQty || 0) + damagedNow;
        }
      }

      // Recalculate PO financial rollup when unitCost changed during receiving
      let rebuiltPoSub = 0;
      let rebuiltPoTax = 0;
      for (const it of po.items) {
        const exU = it.unitCostTaxInclusive
          ? round4(Number(it.unitCost || 0) / (1 + Number(it.gstRate || 0) / 100))
          : Number(it.unitCost || 0);
        const lSub = round2(Number(it.orderedQty || 0) * exU);
        rebuiltPoSub = round2(rebuiltPoSub + lSub);
      }
      const poDisc =
        po.discountType === 'percent'
          ? round2(Math.min(rebuiltPoSub, (rebuiltPoSub * Number(po.discountValue || 0)) / 100))
          : round2(Math.min(rebuiltPoSub, Number(po.discountAmount || 0)));
      for (const it of po.items) {
        const exU = it.unitCostTaxInclusive
          ? round4(Number(it.unitCost || 0) / (1 + Number(it.gstRate || 0) / 100))
          : Number(it.unitCost || 0);
        const lSub = round2(Number(it.orderedQty || 0) * exU);
        const share = rebuiltPoSub > 0 ? lSub / rebuiltPoSub : 0;
        const taxable = Math.max(0, round2(lSub - poDisc * share));
        const lTax = round2((taxable * Number(it.gstRate || 0)) / 100);
        rebuiltPoTax = round2(rebuiltPoTax + lTax);
        it.lineTotal = round2(taxable + lTax);
      }
      po.subtotal = rebuiltPoSub;
      po.discountAmount = poDisc;
      po.taxAmount = rebuiltPoTax;
      po.totalAmount = round2(Math.max(0, rebuiltPoSub - poDisc) + rebuiltPoTax + Number(po.freightCharges || 0));

      const allLinesFulfilled = po.items.every(
        (it: any) => Number(it.receivedQty || 0) + Number(it.damagedQty || 0) >= Number(it.orderedQty || 0)
      );

      const paymentMethod = ['upi', 'bank_transfer', 'cash', 'card', 'petty_cash'].includes(req.body?.paymentMethod)
        ? req.body.paymentMethod
        : po.paymentMethod || 'bank_transfer';
      const paymentStatus =
        req.body?.paymentStatus === 'paid' || req.body?.paymentStatus === 'pending'
          ? req.body.paymentStatus
          : po.paymentStatus || 'paid';
      const vendorInv = req.body?.vendorInvoiceNumber
        ? String(req.body.vendorInvoiceNumber).trim()
        : po.vendorInvoiceNumber || po.poNumber;

      po.paymentMethod = paymentMethod;
      po.paymentStatus = paymentStatus;
      if (vendorInv) po.vendorInvoiceNumber = vendorInv;
      po.status = allLinesFulfilled ? 'received' : 'partially_received';
      po.receivedAt = new Date();

      const grnOutlayTotal = round2(
        Math.max(0, grnSubtotalExTax - grnDiscountAmount) + grnTaxTotal + grnFreightCharges
      );

      let createdExpense: any = null;
      if (grnOutlayTotal > 0 && grnGoodUnits > 0) {
        createdExpense = await SalonExpense.create({
          tenantId,
          branchId: poBranch,
          expenseId: generateSalonCode('EXP-SLN'),
          title: `GRN ${grnCode} (${po.poNumber}) · ${po.supplierName} (${grnGoodUnits} pcs)`,
          category: 'Salon Supplies & Products',
          amount: grnOutlayTotal,
          paymentMethod,
          paidTo: po.supplierName,
          invoiceRefNumber: vendorInv,
          expenseDate: new Date(),
          status: paymentStatus,
          purchaseOrderId: String(po._id),
          supplierId: po.supplierId || undefined,
          notes: `Auto-linked from Inventory GRN ${grnCode} (+${grnGoodUnits} good${grnDamagedUnits > 0 ? `, ${grnDamagedUnits} damaged` : ''}).`,
        });
        po.linkedExpenseId = String(createdExpense._id);
      }

      po.grnReceipts = [
        ...(Array.isArray(po.grnReceipts) ? po.grnReceipts : []),
        {
          grnCode,
          receivedAt: new Date(),
          vendorInvoiceNumber: vendorInv,
          subtotal: grnSubtotalExTax,
          discountAmount: grnDiscountAmount,
          taxAmount: grnTaxTotal,
          freightCharges: grnFreightCharges,
          totalAmount: grnOutlayTotal,
          paymentMethod,
          paymentStatus,
          linkedExpenseId: createdExpense ? String(createdExpense._id) : undefined,
          notes: `${grnGoodUnits} received${grnDamagedUnits > 0 ? ` · ${grnDamagedUnits} damaged` : ''}`,
        },
      ];

      await po.save();

      // Refresh Service Product Load for touched products
      await Promise.all(
        resolvedLineOps
          .filter((op) => op.receiveNow > 0)
          .map((op) => refreshServicesProductLoadForProduct(tenantId, poBranch, String(op.poItem.productId)).catch(() => {}))
      );

      let completionDispatch: { pdfUrl?: string; whatsappDispatched?: boolean; supplierPhone?: string } = {};
      if (po.status === 'received') {
        completionDispatch = await dispatchPoPdfToSupplier({
          tenantId,
          tenantScope,
          po,
          mode: 'completion',
          grnCode,
          grnOutlayTotal,
          grnGoodUnits,
        });
      }

      return res.status(200).json({
        success: true,
        purchaseOrder: po,
        expense: createdExpense,
        receivedUnits: grnGoodUnits,
        damagedUnits: grnDamagedUnits,
        grnCode,
        ...completionDispatch,
        message:
          grnGoodUnits > 0
            ? `GRN ${grnCode} recorded: +${grnGoodUnits} pcs added to batches${grnDamagedUnits > 0 ? ` (${grnDamagedUnits} damaged)` : ''}${createdExpense ? ` & ₹${grnOutlayTotal.toLocaleString('en-IN')} logged` : ''}.`
            : `GRN ${grnCode} recorded ${grnDamagedUnits} damaged unit(s); 0 units added to stock.`,
      });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: err.message });
    }
  });

  // ── 4. UNCAPPED STOCK MOVEMENT LEDGER & MANUAL BACKBAR USAGE / WASTAGE ─────
  router.get('/inventory/movements', requireSalonInventoryManager, async (req: Request, res: Response) => {
    try {
      const tenantId = getTenantId(req);
      const branchId = extractBranchId(req);
      const { productId, type, staffId, search, startDate, endDate, limit } = req.query;

      const extra: Record<string, any> = {};
      if (productId && String(productId) !== 'all') extra.productId = String(productId);
      if (type && String(type) !== 'all') extra.type = String(type);
      if (staffId && String(staffId) !== 'all') extra.staffId = String(staffId);

      if (startDate || endDate) {
        const range: Record<string, any> = {};
        if (startDate) {
          const s = new Date(`${String(startDate).slice(0, 10)}T00:00:00`);
          if (!Number.isNaN(s.getTime())) range.$gte = s;
        }
        if (endDate) {
          const e = new Date(`${String(endDate).slice(0, 10)}T23:59:59.999`);
          if (!Number.isNaN(e.getTime())) range.$lte = e;
        }
        if (Object.keys(range).length > 0) extra.createdAt = range;
      }

      const q = String(search || '').trim();
      const searchOr = q
        ? [
            { productName: { $regex: escapeRegex(q), $options: 'i' } },
            { sku: { $regex: escapeRegex(q), $options: 'i' } },
            { reason: { $regex: escapeRegex(q), $options: 'i' } },
            { staffName: { $regex: escapeRegex(q), $options: 'i' } },
            { invoiceId: { $regex: escapeRegex(q), $options: 'i' } },
          ]
        : undefined;

      const filter = await buildSalonFilter(tenantId, { branchId, extra, searchOr });
      const maxLimit = Math.min(500, Math.max(20, Number(limit) || 200));
      const movements = await SalonStockMovement.find(filter)
        .sort({ createdAt: -1 })
        .limit(maxLimit)
        .lean();

      return res.status(200).json({ success: true, movements });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: err.message });
    }
  });

  router.post('/inventory/usage', requireSalonInventoryWriter, async (req: Request, res: Response) => {
    try {
      const tenantId = getTenantId(req);
      const branchId = extractBranchId(req);
      const tenantScope = await getTenantQueryValue(tenantId);
      const { productId, quantity, unit, type, reason, staffId, staffName, notes } = req.body;

      if (!productId || !mongoose.Types.ObjectId.isValid(String(productId))) {
        return res.status(400).json({ success: false, error: 'Select a valid product.' });
      }
      const rawQty = round4(Number(quantity));
      if (!Number.isFinite(rawQty) || rawQty <= 0) {
        return res.status(400).json({ success: false, error: 'Quantity must be greater than 0.' });
      }

      const prod = await SalonProduct.findOne({ _id: productId, tenantId: tenantScope, isActive: true });
      if (!prod) {
        return res.status(404).json({ success: false, error: 'Product not found.' });
      }

      const prodBranch = prod.branchId || branchId;
      const settings = await getResolvedInventorySettings(tenantId, prodBranch);
      const inferred = inferNetContentFromVolume(prod.volume, prod.unitOfMeasure);
      const netContentPerPiece =
        Number(prod.netContentValue || 0) > 0
          ? Number(prod.netContentValue)
          : inferred.netContentPerPiece;
      const contentUnit = prod.contentUnit || inferred.contentUnit;
      const { piecesRequired } = convertRecipeQtyToBatchUnits({
        qty: rawQty,
        recipeUnit: unit || prod.unitOfMeasure || 'pcs',
        productUnitOfMeasure: prod.unitOfMeasure,
        netContentPerPiece,
        contentUnit,
      });

      const prevStock = Math.max(0, Number(prod.stockLevel || 0));
      if (piecesRequired > prevStock + 0.0005) {
        return res.status(409).json({
          success: false,
          error: `Only ${prevStock} ${prod.unitOfMeasure || 'pcs'} available in stock for "${prod.name}".`,
        });
      }

      const depleted = await depleteProductBatches({
        tenantId,
        branchId: prodBranch,
        product: prod,
        requestedQty: rawQty,
        qtyKind: 'content',
        recipeUnit: unit || prod.unitOfMeasure || 'pcs',
        valuationMethod: settings.valuationMethod,
        allowExpiredFallback: true,
      });

      const actualDelta = -round4(depleted.actualPiecesDeducted);
      const movementType: SalonStockMovementType = type === 'wastage' ? 'wastage' : 'backbar_usage';

      const updatedProd = await SalonProduct.findOne({ _id: prod._id, tenantId: prod.tenantId || tenantId });
      if (updatedProd) {
        const hist = Array.isArray(updatedProd.stockHistory) ? updatedProd.stockHistory : [];
        updatedProd.stockHistory = [
          ...hist,
          {
            date: new Date(),
            type: 'deduct',
            delta: actualDelta,
            previousStock: depleted.previousStock,
            newStock: depleted.newStock,
            reason: String(reason || (movementType === 'wastage' ? 'Wastage / Spillage' : 'Backbar Consumption')).trim(),
            notes: staffName ? `Stylist: ${String(staffName).trim()}` : notes ? String(notes).trim() : undefined,
          },
        ].slice(-25);
        await updatedProd.save();
      }

      const movement = await recordSalonStockMovement({
        tenantId,
        branchId: prodBranch,
        product: updatedProd || prod,
        type: movementType,
        delta: actualDelta,
        previousStock: depleted.previousStock,
        newStock: depleted.newStock,
        unitCost: depleted.weightedUnitCost,
        reason: String(reason || (movementType === 'wastage' ? 'Wastage / Spillage' : 'Backbar Consumption')).trim(),
        notes: [
          unit ? `${rawQty} ${unit} logged` : '',
          String(notes || '').trim(),
        ]
          .filter(Boolean)
          .join(' · '),
        performedBy: getActorName(req),
        staffId: staffId ? String(staffId).trim() : undefined,
        staffName: staffName ? String(staffName).trim() : undefined,
        batchNumber: depleted.batchLabelSummary || undefined,
      });

      return res.status(201).json({ success: true, product: updatedProd || prod, movement });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: err.message });
    }
  });

  // ── 5. SERVICE-TO-BACKBAR RECIPES (MANAGED INSIDE INVENTORY) ───────────────
  router.get('/inventory/recipes', async (req: Request, res: Response) => {
    try {
      const tenantId = getTenantId(req);
      const branchId = extractBranchId(req);
      const filter = await buildSalonFilter(tenantId, { branchId, extra: { isActive: true } });
      const services = await SalonService.find(filter)
        .select('_id name category price costPrice productLoadCost commissionRate durationMinutes consumables')
        .sort({ category: 1, name: 1 })
        .lean();
      return res.status(200).json({ success: true, recipes: services });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: err.message });
    }
  });

  router.put('/inventory/recipes/:serviceId', requireSalonInventoryWriter, async (req: Request, res: Response) => {
    try {
      const tenantId = getTenantId(req);
      const branchId = extractBranchId(req);
      const { serviceId } = req.params;
      if (!mongoose.Types.ObjectId.isValid(serviceId)) {
        return res.status(404).json({ success: false, error: 'Service not found.' });
      }
      const tenantScope = await getTenantQueryValue(tenantId);
      const rawConsumables = Array.isArray(req.body?.consumables) ? req.body.consumables : [];

      const prodIds = rawConsumables
        .map((c: any) => String(c.productId || ''))
        .filter((id: string) => mongoose.Types.ObjectId.isValid(id));
      const prods = await SalonProduct.find(
        await buildSalonFilter(tenantId, { branchId, extra: { _id: { $in: prodIds } } })
      ).lean();
      const prodMap = new Map<string, any>();
      prods.forEach((p: any) => prodMap.set(String(p._id), p));

      let computedProductLoad = 0;
      const cleaned = rawConsumables
        .map((c: any) => {
          const p = prodMap.get(String(c.productId || ''));
          if (!p) return null;
          const qty = round4(Number(c.qtyPerService || 0));
          if (!Number.isFinite(qty) || qty <= 0) return null;
          const unit = String(c.unit || p.unitOfMeasure || 'pcs').trim();
          const inferred = inferNetContentFromVolume(p.volume, p.unitOfMeasure);
          const netContentPerPiece =
            Number(p.netContentValue || 0) > 0 ? Number(p.netContentValue) : inferred.netContentPerPiece;
          const conv = convertRecipeQtyToBatchUnits({
            qty,
            recipeUnit: unit,
            productUnitOfMeasure: p.unitOfMeasure,
            netContentPerPiece,
            contentUnit: p.contentUnit || inferred.contentUnit,
          });
          computedProductLoad = round2(computedProductLoad + conv.piecesRequired * Number(p.costPrice || 0));
          return {
            productId: String(p._id),
            productName: p.name,
            sku: p.sku,
            qtyPerService: qty,
            unit,
          };
        })
        .filter(Boolean);

      const updated = await SalonService.findOneAndUpdate(
        await buildSalonFilter(tenantId, { branchId, extra: { _id: serviceId } }),
        { $set: { consumables: cleaned, productLoadCost: computedProductLoad, costPrice: computedProductLoad } },
        { new: true }
      )
        .select('_id name category price costPrice productLoadCost commissionRate durationMinutes consumables')
        .lean();

      if (!updated) {
        return res.status(404).json({ success: false, error: 'Service not found.' });
      }
      await refreshServicesProductLoadForProduct(tenantId, branchId).catch(() => {});
      return res.status(200).json({ success: true, recipe: updated });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: err.message });
    }
  });

  // ── 6. PHYSICAL STOCK AUDIT / STOCKTAKE SESSIONS ───────────────────────────
  router.get(
    '/inventory/audits',
    requireSalonInventoryManager,
    requireSalonPlanFeature('fefoPurchaseOrdersAndAudits', 'Physical stock audits require Salon Pro or higher.'),
    async (req: Request, res: Response) => {
    try {
      const tenantId = getTenantId(req);
      const branchId = extractBranchId(req);
      const filter = await buildSalonFilter(tenantId, { branchId });
      const audits = await SalonStockAudit.find(filter).sort({ createdAt: -1 }).limit(50).lean();
      return res.status(200).json({ success: true, audits });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: err.message });
    }
  });

  router.post(
    '/inventory/audits',
    requireSalonInventoryManager,
    requireSalonPlanFeature('fefoPurchaseOrdersAndAudits', 'Physical stock audits require Salon Pro or higher.'),
    async (req: Request, res: Response) => {
    try {
      const tenantId = getTenantId(req);
      const branchId = extractBranchId(req);
      const scope = ['all', 'Retail', 'Professional_Supply', 'category'].includes(req.body?.scope)
        ? req.body.scope
        : 'all';
      const scopeCategory = String(req.body?.scopeCategory || '').trim();
      if (scope === 'category' && !scopeCategory) {
        return res.status(400).json({ success: false, error: 'Select a category for category-scoped audits.' });
      }

      const extra: Record<string, any> = { isActive: true };
      if (scope === 'Retail' || scope === 'Professional_Supply') {
        extra.category = scope;
      } else if (scope === 'category' && scopeCategory) {
        extra.subCategory = scopeCategory;
      }

      const filter = await buildSalonFilter(tenantId, { branchId, extra });
      const products = await SalonProduct.find(filter).sort({ name: 1 }).lean();
      if (products.length === 0) {
        return res.status(400).json({ success: false, error: 'No active products match the selected audit scope.' });
      }

      const entries = products.map((p: any) => ({
        productId: String(p._id),
        sku: p.sku,
        productName: p.name,
        category: p.category === 'Professional_Supply' ? 'Professional_Supply' : 'Retail',
        unitCost: Math.max(0, Number(p.costPrice || 0)),
        systemQty: Math.max(0, Number(p.stockLevel || 0)),
        countedQty: Math.max(0, Number(p.stockLevel || 0)),
        varianceQty: 0,
        varianceValue: 0,
        reason: '',
      }));

      const audit = await SalonStockAudit.create({
        tenantId,
        branchId,
        auditCode: generateSalonCode('AUD-SLN'),
        scope,
        scopeCategory: scope === 'category' ? scopeCategory : '',
        status: 'in_progress',
        entries,
        totalSkusCounted: entries.length,
        totalVarianceUnits: 0,
        totalVarianceValue: 0,
        performedBy: getActorName(req),
        notes: String(req.body?.notes || '').trim(),
      });

      return res.status(201).json({ success: true, audit });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: err.message });
    }
  });

  router.patch(
    '/inventory/audits/:id',
    requireSalonInventoryManager,
    requireSalonPlanFeature('fefoPurchaseOrdersAndAudits', 'Physical stock audits require Salon Pro or higher.'),
    async (req: Request, res: Response) => {
    try {
      const tenantId = getTenantId(req);
      const branchId = extractBranchId(req);
      const { id } = req.params;
      if (!mongoose.Types.ObjectId.isValid(id)) {
        return res.status(404).json({ success: false, error: 'Audit session not found.' });
      }
      const audit: any = await SalonStockAudit.findOne(
        await buildSalonFilter(tenantId, { branchId, extra: { _id: id } })
      );
      if (!audit) {
        return res.status(404).json({ success: false, error: 'Audit session not found.' });
      }
      if (audit.status !== 'in_progress') {
        return res.status(400).json({ success: false, error: `Audit is already ${audit.status}.` });
      }

      if (req.body?.status === 'cancelled') {
        audit.status = 'cancelled';
        await audit.save();
        return res.status(200).json({ success: true, audit });
      }

      const incoming = Array.isArray(req.body?.entries) ? req.body.entries : [];
      const incomingMap = new Map<string, any>();
      incoming.forEach((e: any) => {
        if (e?.productId) incomingMap.set(String(e.productId), e);
      });

      let totalVarianceUnits = 0;
      let totalVarianceValue = 0;
      for (const entry of audit.entries) {
        const upd = incomingMap.get(String(entry.productId));
        if (upd) {
          const counted = Math.max(0, round4(Number(upd.countedQty ?? entry.countedQty)));
          entry.countedQty = counted;
          entry.varianceQty = round4(counted - Number(entry.systemQty || 0));
          entry.varianceValue = round2(entry.varianceQty * Number(entry.unitCost || 0));
          if (upd.reason !== undefined) entry.reason = String(upd.reason).trim();
        }
        totalVarianceUnits += entry.varianceQty;
        totalVarianceValue += entry.varianceValue;
      }

      audit.totalVarianceUnits = round4(totalVarianceUnits);
      audit.totalVarianceValue = round2(totalVarianceValue);
      if (req.body?.notes !== undefined) audit.notes = String(req.body.notes).trim();
      await audit.save();

      return res.status(200).json({ success: true, audit });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: err.message });
    }
  });

  router.post(
    '/inventory/audits/:id/finalize',
    requireSalonInventoryManager,
    requireSalonPlanFeature('fefoPurchaseOrdersAndAudits', 'Physical stock audits require Salon Pro or higher.'),
    async (req: Request, res: Response) => {
    try {
      const tenantId = getTenantId(req);
      const tenantScope = await getTenantQueryValue(tenantId);
      const branchId = extractBranchId(req);
      const { id } = req.params;
      if (!mongoose.Types.ObjectId.isValid(id)) {
        return res.status(404).json({ success: false, error: 'Audit session not found.' });
      }
      const audit: any = await SalonStockAudit.findOne(
        await buildSalonFilter(tenantId, { branchId, extra: { _id: id } })
      );
      if (!audit) {
        return res.status(404).json({ success: false, error: 'Audit session not found.' });
      }
      if (audit.status !== 'in_progress') {
        return res.status(400).json({ success: false, error: `Audit is already ${audit.status}.` });
      }

      const incoming = Array.isArray(req.body?.entries) ? req.body.entries : [];
      const incomingMap = new Map<string, any>();
      incoming.forEach((e: any) => {
        if (e?.productId) incomingMap.set(String(e.productId), e);
      });

      const auditBranch = audit.branchId || branchId;
      const settings = await getResolvedInventorySettings(tenantId, auditBranch);
      const actor = getActorName(req);
      const now = new Date();
      let adjustedCount = 0;
      let totalVarianceUnits = 0;
      let totalVarianceValue = 0;

      for (const entry of audit.entries) {
        const upd = incomingMap.get(String(entry.productId));
        if (upd) {
          entry.countedQty = Math.max(0, round4(Number(upd.countedQty ?? entry.countedQty)));
          if (upd.reason !== undefined) entry.reason = String(upd.reason).trim();
        }

        const prod: any = await SalonProduct.findOne({ _id: entry.productId, tenantId: tenantScope });
        if (!prod) continue;

        const prodBranch = prod.branchId || auditBranch;
        await ensureOpeningBatchForProduct(prod, settings);
        const livePrevStock = Math.max(0, Number(prod.stockLevel || 0));
        const liveUnitCost = Math.max(0, Number(prod.costPrice || entry.unitCost || 0));

        // Always reconcile audit entry systemQty against LIVE stock at finalization (prevents mid-audit POS/GRN drift!)
        entry.systemQty = livePrevStock;
        entry.unitCost = liveUnitCost;
        entry.varianceQty = round4(Number(entry.countedQty) - livePrevStock);
        entry.varianceValue = round2(entry.varianceQty * liveUnitCost);
        totalVarianceUnits = round4(totalVarianceUnits + entry.varianceQty);
        totalVarianceValue = round2(totalVarianceValue + entry.varianceValue);

        prod.lastAuditedAt = now;
        const delta = entry.varianceQty;
        if (Math.abs(delta) > 0.0005) {
          let movementUnitCost = liveUnitCost;
          if (delta < 0) {
            const depleted = await depleteProductBatches({
              tenantId,
              branchId: prodBranch,
              product: prod,
              requestedQty: Math.abs(delta),
              qtyKind: 'pieces',
              valuationMethod: settings.valuationMethod,
              allowExpiredFallback: true,
            });
            movementUnitCost = depleted.weightedUnitCost;
          } else {
            // Positive found stock adds into latest batch or creates an audit-found lot WITHOUT corrupting supplier WAC/lastRestockedAt
            const latestBatch = await SalonInventoryBatch.findOne({
              tenantId: tenantScope,
              branchId: prodBranch,
              productId: String(prod._id),
              status: { $in: ['active', 'depleted', 'expired'] },
            }).sort({ receivedAt: -1 });
            if (latestBatch) {
              const cPerPc = Number(latestBatch.netContentPerPiece || 1) || 1;
              latestBatch.remainingPieces = round4(Number(latestBatch.remainingPieces || 0) + delta);
              latestBatch.remainingContent = round4(latestBatch.remainingPieces * cPerPc);
              latestBatch.remainingValue = round2(latestBatch.remainingPieces * Number(latestBatch.landedCostPerPiece || 0));
              if (latestBatch.status === 'depleted') latestBatch.status = 'active';
              await latestBatch.save();
              movementUnitCost = Number(latestBatch.landedCostPerPiece || liveUnitCost);
            } else {
              const inferred = inferNetContentFromVolume(prod.volume, prod.unitOfMeasure);
              const netContent =
                Number(prod.netContentValue || 0) > 0 ? Number(prod.netContentValue) : inferred.netContentPerPiece;
              const hier = calculateBatchHierarchy({
                explicitTotalPieces: delta,
                piecesPerBatch: Number(prod.defaultPiecesPerBatch || 1),
                netContentPerPiece: netContent,
                contentUnit: prod.contentUnit || inferred.contentUnit,
                landedCostPerPiece: liveUnitCost,
              });
              await SalonInventoryBatch.create({
                tenantId,
                branchId: prodBranch,
                productId: String(prod._id),
                sku: prod.sku,
                batchNumber: `AUD-${audit.auditCode}`,
                receivedAt: now,
                expiryDate: prod.expiryDate || null,
                batchCount: hier.batchCount,
                piecesPerBatch: hier.piecesPerBatch,
                totalPieces: delta,
                remainingPieces: delta,
                unitOfMeasure: prod.unitOfMeasure || 'pcs',
                netContentPerPiece: hier.effectiveContentPerPiece,
                contentUnit: hier.contentUnit,
                totalContent: hier.totalContent,
                remainingContent: hier.totalContent,
                purchaseUnitCost: liveUnitCost,
                landedCostPerPiece: liveUnitCost,
                costPerContentUnit: hier.costPerContentUnit,
                batchTotalCost: hier.batchTotalCost,
                remainingValue: hier.batchTotalCost,
                status: 'active',
                notes: `Audit found stock (${audit.auditCode})`,
              });
            }
            await syncProductRollupFromBatches(String(prod._id), tenantId, prodBranch);
          }

          const refreshed = await SalonProduct.findOne({ _id: prod._id, tenantId: prod.tenantId || tenantId });
          const nextStock = Number(refreshed?.stockLevel ?? entry.countedQty);
          if (refreshed) {
            refreshed.lastAuditedAt = now;
            const hist = Array.isArray(refreshed.stockHistory) ? refreshed.stockHistory : [];
            refreshed.stockHistory = [
              ...hist,
              {
                date: now,
                type: 'audit',
                delta,
                previousStock: livePrevStock,
                newStock: nextStock,
                reason: entry.reason || `Physical Audit (${audit.auditCode})`,
                notes: audit.notes || undefined,
              },
            ].slice(-25);
            await refreshed.save();
          }

          await recordSalonStockMovement({
            tenantId,
            branchId: prodBranch,
            product: refreshed || prod,
            type: 'audit_adjustment',
            delta,
            previousStock: livePrevStock,
            newStock: nextStock,
            unitCost: movementUnitCost,
            reason: entry.reason || `Stock Audit (${audit.auditCode})`,
            notes: audit.notes || '',
            performedBy: actor,
            auditSessionId: String(audit._id),
          });
          adjustedCount += 1;
        } else {
          await prod.save();
        }
      }

      audit.totalVarianceUnits = totalVarianceUnits;
      audit.totalVarianceValue = totalVarianceValue;
      audit.status = 'completed';
      audit.completedAt = now;
      await audit.save();

      return res.status(200).json({
        success: true,
        audit,
        adjustedCount,
        message: `Audit ${audit.auditCode} finalized (${adjustedCount} SKU(s) reconciled against live batch stock).`,
      });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: err.message });
    }
  });

  /**
   * POST /api/salon/inventory/transfers
   * Inter-branch FEFO stock transfer preserving source batch landed cost, supplier, and expiry.
   */
  router.post(
    '/inventory/transfers',
    requireRole('TENANT_ADMIN', 'MANAGER', 'SUPER_ADMIN'),
    requireSalonPlanFeature('interBranchStockTransfers', 'Inter-branch FEFO stock transfers require Salon Ultra.'),
    async (req: Request, res: Response) => {
      try {
        const tenantId = getTenantId(req);
        const tenantScope = await getTenantQueryValue(tenantId);
        const { fromBranchId, toBranchId, items, notes } = req.body || {};
        const srcBranch = normalizeSalonBranchId(fromBranchId || extractBranchId(req));
        const destBranch = normalizeSalonBranchId(toBranchId);

        if (!srcBranch || srcBranch === 'all' || !destBranch || destBranch === 'all') {
          return res.status(400).json({
            success: false,
            error: 'Valid specific source (fromBranchId) and destination (toBranchId) branches are required.',
          });
        }
        if (srcBranch === destBranch) {
          return res.status(400).json({
            success: false,
            error: 'Source and destination branches must be different.',
          });
        }
        const assignedBranch = (req as any).assignedBranchId;
        if (assignedBranch && assignedBranch !== srcBranch && assignedBranch !== destBranch) {
          return res.status(403).json({
            success: false,
            code: 'BRANCH_ACCESS_DENIED',
            error: 'Branch-restricted manager cannot transfer stock between external branches.',
          });
        }
        if (!Array.isArray(items) || items.length === 0) {
          return res.status(400).json({
            success: false,
            error: 'At least one transfer item ({ productId, quantity }) is required.',
          });
        }

        const actor = String((req as any).user?.name || (req as any).user?.email || 'Salon Manager');
        const transferCode = generateSalonCode('TRF-SLN');
        const results: Array<{
          productId: string;
          destinationProductId: string;
          productName: string;
          sku: string;
          transferredQty: number;
          sourceRemainingQty: number;
          destinationNewQty: number;
          totalCost: number;
          batchesCreated: number;
        }> = [];

        // Phase 1 (Read-Only Preflight): aggregate duplicate SKUs and validate ALL items & active non-expired batches BEFORE any mutation
        const aggregatedMap = new Map<string, number>();
        for (const item of items) {
          const productId = String(item?.productId || '').trim();
          const qty = Math.max(0, Number(item?.quantity || 0));
          if (!productId || !mongoose.Types.ObjectId.isValid(productId) || qty <= 0) {
            return res.status(400).json({
              success: false,
              error: 'Each transfer item requires a valid productId and positive quantity.',
            });
          }
          aggregatedMap.set(productId, round4((aggregatedMap.get(productId) || 0) + qty));
        }

        const preflightItems: Array<{
          productId: string;
          qty: number;
          srcProd: any;
          batchSnapshots: Array<{
            _id: any;
            remainingPieces: number;
            remainingContent: number;
            remainingValue: number;
            status: string;
          }>;
        }> = [];

        const nowPreflight = new Date();
        for (const [productId, qty] of aggregatedMap.entries()) {
          const srcProd: any = await SalonProduct.findOne({
            _id: productId,
            tenantId: tenantScope,
            branchId: srcBranch,
          });
          if (!srcProd) {
            return res.status(404).json({
              success: false,
              error: `Source product ${productId} not found in branch ${srcBranch}.`,
            });
          }
          if (Number(srcProd.stockLevel || 0) < qty) {
            return res.status(409).json({
              success: false,
              code: 'INSUFFICIENT_STOCK',
              error: `Insufficient stock for "${srcProd.name}" (${srcProd.sku}) in ${srcBranch} (${srcProd.stockLevel} available, ${qty} requested).`,
            });
          }

          const activeBatches: any[] = await SalonInventoryBatch.find({
            tenantId: srcProd.tenantId || tenantScope,
            branchId: srcBranch,
            productId: String(srcProd._id),
            status: 'active',
            remainingPieces: { $gt: 0 },
            $or: [{ expiryDate: { $exists: false } }, { expiryDate: null }, { expiryDate: { $gt: nowPreflight } }],
          })
            .select('_id remainingPieces remainingContent remainingValue status')
            .lean();

          const batchSum = round4(
            activeBatches.reduce((sum: number, b: any) => sum + Math.max(0, Number(b.remainingPieces || 0)), 0)
          );
          if (batchSum < qty) {
            return res.status(409).json({
              success: false,
              code: 'INSUFFICIENT_STOCK',
              error: `Insufficient active FEFO batches for "${srcProd.name}" (${srcProd.sku}) in ${srcBranch} (${batchSum} available across valid batches, ${qty} requested).`,
            });
          }

          preflightItems.push({
            productId,
            qty,
            srcProd,
            batchSnapshots: activeBatches.map((b: any) => ({
              _id: b._id,
              remainingPieces: Number(b.remainingPieces || 0),
              remainingContent: Number(b.remainingContent || 0),
              remainingValue: Number(b.remainingValue || 0),
              status: String(b.status || 'active'),
            })),
          });
        }

        // Phase 2 (Execution with Best-Effort Rollback on Unexpected Error)
        const createdDestBatchIds: any[] = [];
        const createdDestProdIds: any[] = [];
        const createdMovementIds: any[] = [];
        const executedSnapshots: typeof preflightItems = [];
        const touchedDestProds: Array<{ productId: string; branchId: string }> = [];

        const rollbackTransferMutations = async () => {
          for (const snap of executedSnapshots) {
            for (const b of snap.batchSnapshots) {
              await SalonInventoryBatch.updateOne(
                { _id: b._id, tenantId: snap.srcProd.tenantId || tenantScope },
                {
                  $set: {
                    remainingPieces: b.remainingPieces,
                    remainingContent: b.remainingContent,
                    remainingValue: b.remainingValue,
                    status: b.status,
                  },
                }
              ).catch(() => {});
            }
            await syncProductRollupFromBatches(String(snap.srcProd._id), tenantId, srcBranch, {
              valuationMethod: 'fefo',
            }).catch(() => {});
          }
          if (createdDestBatchIds.length > 0) {
            await SalonInventoryBatch.deleteMany({
              _id: { $in: createdDestBatchIds },
              tenantId: tenantScope,
            }).catch(() => {});
          }
          if (createdMovementIds.length > 0) {
            await SalonStockMovement.deleteMany({
              _id: { $in: createdMovementIds },
              tenantId: tenantScope,
            }).catch(() => {});
          }
          for (const destRef of touchedDestProds) {
            await syncProductRollupFromBatches(destRef.productId, tenantId, destRef.branchId, {
              valuationMethod: 'fefo',
            }).catch(() => {});
          }
          if (createdDestProdIds.length > 0) {
            await SalonProduct.deleteMany({
              _id: { $in: createdDestProdIds },
              tenantId: tenantScope,
            }).catch(() => {});
          }
        };

        try {
          for (const entry of preflightItems) {
            const { qty, srcProd } = entry;
            executedSnapshots.push(entry);

            const depletion = await depleteProductBatches({
              tenantId,
              branchId: srcBranch,
              product: srcProd,
              requestedQty: qty,
              qtyKind: 'pieces',
              valuationMethod: 'fefo',
            });

            if (depletion.actualPiecesDeducted <= 0) {
              await rollbackTransferMutations();
              return res.status(409).json({
                success: false,
                code: 'INSUFFICIENT_STOCK',
                error: `No active FEFO batches available for "${srcProd.name}" (${srcProd.sku}) in ${srcBranch}.`,
              });
            }

            // Locate or clone destination product by SKU in destBranch
            let destProd: any = await SalonProduct.findOne({
              tenantId: srcProd.tenantId || tenantId,
              branchId: destBranch,
              sku: srcProd.sku,
            });
            if (!destProd) {
              const { _id: _omitId, createdAt: _omitC, updatedAt: _omitU, stockHistory: _omitH, ...cloneBase } =
                typeof srcProd.toObject === 'function' ? srcProd.toObject() : srcProd;
              destProd = await SalonProduct.create({
                ...cloneBase,
                tenantId: srcProd.tenantId || tenantId,
                branchId: destBranch,
                stockLevel: 0,
                stockValue: 0,
                stockHistory: [],
              });
              createdDestProdIds.push(destProd._id);
            } else {
              touchedDestProds.push({ productId: String(destProd._id), branchId: destBranch });
            }

            const prevDestStock = Number(destProd.stockLevel || 0);
            const slices =
              Array.isArray(depletion.consumedBatches) && depletion.consumedBatches.length > 0
                ? depletion.consumedBatches
                : [
                    {
                      batchNumber: transferCode,
                      landedCostPerPiece: depletion.weightedUnitCost,
                      supplierId: srcProd.preferredSupplierId,
                      supplierName: srcProd.preferredSupplierName || srcProd.brand || 'Transfer',
                      expiryDate: undefined,
                      piecesTaken: depletion.actualPiecesDeducted,
                      contentTaken: depletion.actualContentDeducted,
                      netContentPerPiece: Number(srcProd.netContentValue || 1) || 1,
                      contentUnit: (srcProd.contentUnit as any) || 'pcs',
                      gstRate: Number(srcProd.gstRate ?? 18),
                    },
                  ];

            let batchesCreated = 0;
            for (let bIdx = 0; bIdx < slices.length; bIdx++) {
              const sl = slices[bIdx];
              const pieceQty = Math.max(0.0001, Number(sl.piecesTaken || 0));
              const contentQty = Math.max(0.0001, Number(sl.contentTaken || pieceQty));
              const unitCost = Math.max(0, round2(Number(sl.landedCostPerPiece || 0)));
              const createdBatch = await SalonInventoryBatch.create({
                tenantId: destProd.tenantId || tenantId,
                branchId: destBranch,
                productId: String(destProd._id),
                sku: destProd.sku,
                batchNumber: `${sl.batchNumber || 'LOT'}-TRF-${Date.now().toString().slice(-4)}${bIdx > 0 ? bIdx : ''}`,
                supplierId: sl.supplierId,
                supplierName: sl.supplierName || srcProd.supplierName || 'Inter-Branch Transfer',
                receivedAt: new Date(),
                expiryDate: sl.expiryDate,
                batchCount: 1,
                piecesPerBatch: Math.max(1, pieceQty),
                totalPieces: pieceQty,
                remainingPieces: pieceQty,
                unitOfMeasure: destProd.unitOfMeasure || 'pcs',
                netContentPerPiece: sl.netContentPerPiece || 1,
                contentUnit: sl.contentUnit || 'pcs',
                totalContent: contentQty,
                remainingContent: contentQty,
                purchaseUnitCost: unitCost,
                gstRate: sl.gstRate ?? 18,
                landedCostPerPiece: unitCost,
                costPerContentUnit: contentQty > 0 ? Number(((unitCost * pieceQty) / contentQty).toFixed(4)) : 0,
                batchTotalCost: round2(unitCost * pieceQty),
                remainingValue: round2(unitCost * pieceQty),
                status: 'active',
                notes: `Transferred from ${srcBranch} (${transferCode})${notes ? ` · ${String(notes).trim()}` : ''}`,
              });
              createdDestBatchIds.push(createdBatch._id);
              batchesCreated += 1;
            }

            await syncProductRollupFromBatches(String(srcProd._id), tenantId, srcBranch, {
              valuationMethod: 'fefo',
            });
            const refreshedDest = await syncProductRollupFromBatches(String(destProd._id), tenantId, destBranch, {
              valuationMethod: 'fefo',
            });
            const newDestStock = refreshedDest
              ? Number(refreshedDest.stockLevel || 0)
              : round4(prevDestStock + depletion.actualPiecesDeducted);

            const [mvOut, mvIn] = await Promise.all([
              recordSalonStockMovement({
                tenantId,
                branchId: srcBranch,
                product: srcProd,
                type: 'transfer_out',
                delta: -depletion.actualPiecesDeducted,
                previousStock: depletion.previousStock,
                newStock: depletion.newStock,
                unitCost: depletion.weightedUnitCost,
                reason: `Inter-branch transfer to ${destBranch} (${transferCode})`,
                notes: notes ? String(notes).trim() : '',
                performedBy: actor,
              }),
              recordSalonStockMovement({
                tenantId,
                branchId: destBranch,
                product: refreshedDest || destProd,
                type: 'transfer_in',
                delta: depletion.actualPiecesDeducted,
                previousStock: prevDestStock,
                newStock: newDestStock,
                unitCost: depletion.weightedUnitCost,
                reason: `Inter-branch transfer from ${srcBranch} (${transferCode})`,
                notes: notes ? String(notes).trim() : '',
                performedBy: actor,
              }),
            ]);
            if ((mvOut as any)?._id) createdMovementIds.push((mvOut as any)._id);
            if ((mvIn as any)?._id) createdMovementIds.push((mvIn as any)._id);

            results.push({
              productId: String(srcProd._id),
              destinationProductId: String(destProd._id),
              productName: srcProd.name,
              sku: srcProd.sku,
              transferredQty: depletion.actualPiecesDeducted,
              sourceRemainingQty: depletion.newStock,
              destinationNewQty: newDestStock,
              totalCost: depletion.totalCostImpact,
              batchesCreated,
            });
          }
        } catch (phase2Err: any) {
          await rollbackTransferMutations();
          return res.status(500).json({
            success: false,
            code: 'TRANSFER_ROLLBACK_TRIGGERED',
            error: phase2Err?.message || 'Transfer execution failed; previous branch stock changes rolled back.',
          });
        }

        invalidateSalonReportCache(tenantId);
        return res.status(200).json({
          success: true,
          transferCode,
          fromBranchId: srcBranch,
          toBranchId: destBranch,
          transfers: results,
        });
      } catch (err: any) {
        return res.status(500).json({ success: false, error: err?.message || 'Inter-branch transfer failed.' });
      }
    }
  );
}
