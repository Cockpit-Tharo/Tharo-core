import { Router, Request, Response } from 'express';
import mongoose from 'mongoose';
import SalonProduct from '../../models/salon/SalonProduct';
import SalonStockMovement, { SalonStockMovementType } from '../../models/salon/SalonStockMovement';
import SalonSupplier from '../../models/salon/SalonSupplier';
import SalonPurchaseOrder from '../../models/salon/SalonPurchaseOrder';
import SalonStockAudit from '../../models/salon/SalonStockAudit';
import SalonService from '../../models/salon/SalonService';
import SalonExpense from '../../models/salon/SalonExpense';
import SalonAppointment from '../../models/salon/SalonAppointment';
import {
  buildSalonFilter,
  extractBranchId,
  generateSalonCode,
  getTenantQueryValue,
} from './salonHelpers';

const escapeRegex = (val: string) => val.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export function computeWeightedAverageCost(
  prevStock: number,
  prevCost: number,
  receivedQty: number,
  receivedUnitCost: number
): number {
  const safePrevStock = Math.max(0, Number(prevStock) || 0);
  const safePrevCost = Math.max(0, Number(prevCost) || 0);
  const safeQty = Math.max(0, Number(receivedQty) || 0);
  const safeUnitCost = Math.max(0, Number(receivedUnitCost) || 0);

  if (safeQty <= 0) return safePrevCost;
  if (safePrevStock <= 0 || safePrevCost <= 0) return Math.round(safeUnitCost * 100) / 100;
  const totalUnits = safePrevStock + safeQty;
  const blended = (safePrevStock * safePrevCost + safeQty * safeUnitCost) / totalUnits;
  return Math.round(blended * 100) / 100;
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

  return SalonStockMovement.create({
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
}

export async function validateRetailCheckoutAvailability(params: {
  tenantId: string;
  branchId: string;
  lineItems: any[];
}): Promise<{ ok: true } | { ok: false; error: string; sku?: string }> {
  const tenantScope = await getTenantQueryValue(params.tenantId);
  const requestedByProduct = new Map<string, { qty: number; name: string }>();

  for (const li of params.lineItems || []) {
    if (li?.itemType !== 'product' || !li?.itemId || !mongoose.Types.ObjectId.isValid(String(li.itemId))) {
      continue;
    }
    const id = String(li.itemId);
    const qty = Math.max(1, Number(li.quantity) || 1);
    const prev = requestedByProduct.get(id);
    requestedByProduct.set(id, {
      qty: (prev?.qty || 0) + qty,
      name: String(li.name || prev?.name || 'Product'),
    });
  }

  if (requestedByProduct.size === 0) return { ok: true };

  const ids = Array.from(requestedByProduct.keys());
  const products = await SalonProduct.find({
    _id: { $in: ids },
    tenantId: tenantScope,
    isActive: true,
  })
    .select('_id name sku category stockLevel')
    .lean();

  const byId = new Map<string, any>();
  products.forEach((p: any) => byId.set(String(p._id), p));

  for (const [id, reqInfo] of requestedByProduct.entries()) {
    const prod = byId.get(id);
    if (!prod) {
      return { ok: false, error: `"${reqInfo.name}" is no longer available in active inventory.` };
    }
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
  const lineItems = Array.isArray(invoice.lineItems) ? invoice.lineItems : [];
  let restockedUnits = 0;

  for (const item of lineItems) {
    if (item?.itemType !== 'product' || !item?.itemId || !mongoose.Types.ObjectId.isValid(String(item.itemId))) {
      continue;
    }
    const returnQty = Math.max(1, Number(item.quantity) || 1);
    const updated = await SalonProduct.findOneAndUpdate(
      { _id: item.itemId, tenantId: tenantScope },
      {
        $inc: { stockLevel: returnQty },
      },
      { new: true }
    );
    if (updated) {
      const nextStock = Number(updated.stockLevel || 0);
      const prevStock = Math.max(0, nextStock - returnQty);
      const hist = Array.isArray(updated.stockHistory) ? updated.stockHistory : [];
      updated.stockHistory = [
        ...hist,
        {
          date: new Date(),
          type: 'restock',
          delta: returnQty,
          previousStock: prevStock,
          newStock: nextStock,
          reason: `POS Refund Restock (${invoice.invoiceId})`,
          notes: invoice.clientName ? `Returned by ${invoice.clientName}` : undefined,
        },
      ].slice(-25);
      await updated.save().catch(() => {});

      await recordSalonStockMovement({
        tenantId,
        branchId: invoice.branchId || branchId,
        product: updated,
        type: 'pos_return',
        delta: returnQty,
        previousStock: prevStock,
        newStock: nextStock,
        reason: `POS Refund (${invoice.invoiceId})`,
        notes: invoice.clientName ? `Returned by ${invoice.clientName}` : '',
        performedBy,
        invoiceId: invoice.invoiceId,
      });
      restockedUnits += returnQty;
    }
  }

  if (restockedUnits > 0) {
    invoice.inventoryRestockedOnRefund = true;
    await invoice.save().catch(() => {});
  }

  return restockedUnits;
}

export async function deductAppointmentBackbarConsumables(params: {
  tenantId: string;
  branchId: string;
  appointment: any;
  performedBy?: string;
}): Promise<number> {
  const { tenantId, branchId, appointment, performedBy } = params;
  if (!appointment || appointment.backbarDeducted) return 0;

  const tenantScope = await getTenantQueryValue(tenantId);
  let serviceDoc: any = null;
  if (appointment.serviceId && mongoose.Types.ObjectId.isValid(String(appointment.serviceId))) {
    serviceDoc = await SalonService.findOne({ _id: appointment.serviceId, tenantId: tenantScope })
      .select('_id name consumables')
      .lean();
  }
  if (!serviceDoc && appointment.serviceName) {
    serviceDoc = await SalonService.findOne(
      await buildSalonFilter(tenantId, {
        branchId,
        extra: { name: { $regex: `^${escapeRegex(String(appointment.serviceName).trim())}$`, $options: 'i' } },
      })
    )
      .select('_id name consumables')
      .lean();
  }

  const consumables = Array.isArray(serviceDoc?.consumables) ? serviceDoc.consumables : [];
  if (consumables.length === 0) return 0;

  let deductedCount = 0;
  for (const recipeItem of consumables) {
    if (!recipeItem?.productId || !mongoose.Types.ObjectId.isValid(String(recipeItem.productId))) continue;
    const reqQty = Math.max(0.01, Number(recipeItem.qtyPerService || 0));
    const prod = await SalonProduct.findOne({
      _id: recipeItem.productId,
      tenantId: tenantScope,
      isActive: true,
    });
    if (!prod) continue;

    const prevStock = Math.max(0, Number(prod.stockLevel || 0));
    const nextStock = Math.max(0, Math.round((prevStock - reqQty) * 100) / 100);
    const actualDelta = Math.round((nextStock - prevStock) * 100) / 100;
    if (actualDelta === 0 && prevStock === 0) {
      await recordSalonStockMovement({
        tenantId,
        branchId: appointment.branchId || branchId,
        product: prod,
        type: 'service_consumption',
        delta: 0,
        previousStock: 0,
        newStock: 0,
        reason: `Service Recipe: ${appointment.serviceName}`,
        notes: `Shortfall: needed ${reqQty} ${recipeItem.unit || prod.unitOfMeasure || 'pcs'} (stock was 0)`,
        performedBy,
        staffId: appointment.stylistId,
        staffName: appointment.stylistName,
        appointmentId: String(appointment._id),
      });
      continue;
    }

    prod.stockLevel = nextStock;
    const hist = Array.isArray(prod.stockHistory) ? prod.stockHistory : [];
    prod.stockHistory = [
      ...hist,
      {
        date: new Date(),
        type: 'deduct',
        delta: actualDelta,
        previousStock: prevStock,
        newStock: nextStock,
        reason: `Service Recipe: ${appointment.serviceName}`,
        notes: appointment.stylistName ? `Stylist: ${appointment.stylistName}` : undefined,
      },
    ].slice(-25);
    await prod.save();

    await recordSalonStockMovement({
      tenantId,
      branchId: appointment.branchId || branchId,
      product: prod,
      type: 'service_consumption',
      delta: actualDelta,
      previousStock: prevStock,
      newStock: nextStock,
      reason: `Service Recipe: ${appointment.serviceName}`,
      notes: appointment.clientName ? `Client: ${appointment.clientName}` : '',
      performedBy,
      staffId: appointment.stylistId,
      staffName: appointment.stylistName,
      appointmentId: String(appointment._id),
    });
    deductedCount += 1;
  }

  await SalonAppointment.updateOne(
    { _id: appointment._id },
    { $set: { backbarDeducted: true } }
  ).catch(() => {});

  return deductedCount;
}

export function registerSalonInventorySubRoutes(
  router: Router,
  getTenantId: (req: Request) => string
) {
  const getActorName = (req: Request): string => {
    const user: any = (req as any).user;
    return String(user?.name || user?.email || 'Salon Manager').trim();
  };

  // ── 1. BULK PRODUCT UPDATE / DEACTIVATE ────────────────────────────────────
  router.post('/products/bulk-update', async (req: Request, res: Response) => {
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
  router.get('/inventory/suppliers', async (req: Request, res: Response) => {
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

  router.post('/inventory/suppliers', async (req: Request, res: Response) => {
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

  router.put('/inventory/suppliers/:id', async (req: Request, res: Response) => {
    try {
      const tenantId = getTenantId(req);
      const { id } = req.params;
      if (!mongoose.Types.ObjectId.isValid(id)) {
        return res.status(404).json({ success: false, error: 'Supplier not found.' });
      }
      const tenantScope = await getTenantQueryValue(tenantId);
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
        { _id: id, tenantId: tenantScope },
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

  router.delete('/inventory/suppliers/:id', async (req: Request, res: Response) => {
    try {
      const tenantId = getTenantId(req);
      const { id } = req.params;
      if (!mongoose.Types.ObjectId.isValid(id)) {
        return res.status(404).json({ success: false, error: 'Supplier not found.' });
      }
      const tenantScope = await getTenantQueryValue(tenantId);
      const removed = await SalonSupplier.findOneAndUpdate(
        { _id: id, tenantId: tenantScope },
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
  router.get('/inventory/purchase-orders', async (req: Request, res: Response) => {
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

  router.post('/inventory/purchase-orders', async (req: Request, res: Response) => {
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
        paymentMethod,
        paymentStatus,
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
      const prodDocs = await SalonProduct.find({ _id: { $in: productIds }, tenantId: tenantScope }).lean();
      const prodById = new Map<string, any>();
      prodDocs.forEach((p: any) => prodById.set(String(p._id), p));

      const normalizedItems: any[] = [];
      let subtotal = 0;
      let taxAmount = 0;

      for (const raw of items) {
        const prod = prodById.get(String(raw.productId || ''));
        if (!prod) continue;
        const orderedQty = Math.max(1, Math.round(Number(raw.orderedQty) || 1));
        const unitCost =
          raw.unitCost !== undefined && raw.unitCost !== ''
            ? Math.max(0, Number(raw.unitCost) || 0)
            : Math.max(0, Number(prod.costPrice || 0));
        const gstRate = [0, 5, 12, 18, 28].includes(Number(raw.gstRate))
          ? Number(raw.gstRate)
          : Number(prod.gstRate ?? 18);
        const lineSubtotal = Math.round(orderedQty * unitCost * 100) / 100;
        const lineTax = Math.round(((lineSubtotal * gstRate) / 100) * 100) / 100;
        subtotal += lineSubtotal;
        taxAmount += lineTax;

        normalizedItems.push({
          productId: String(prod._id),
          sku: prod.sku,
          productName: prod.name,
          category: prod.category === 'Professional_Supply' ? 'Professional_Supply' : 'Retail',
          orderedQty,
          receivedQty: 0,
          damagedQty: 0,
          unitCost,
          gstRate,
          lineTotal: Math.round((lineSubtotal + lineTax) * 100) / 100,
          batchNumber: String(raw.batchNumber || '').trim(),
          expiryDate: raw.expiryDate ? new Date(raw.expiryDate) : null,
        });
      }

      if (normalizedItems.length === 0) {
        return res.status(400).json({ success: false, error: 'No valid products found in order items.' });
      }

      const poStatus = status === 'ordered' ? 'ordered' : 'draft';
      const parsedEta = expectedDeliveryDate ? new Date(expectedDeliveryDate) : null;
      const validEta = parsedEta && !Number.isNaN(parsedEta.getTime()) ? parsedEta : null;

      const po = await SalonPurchaseOrder.create({
        tenantId,
        branchId,
        poNumber: generateSalonCode('PO-SLN'),
        supplierId: supplierId && mongoose.Types.ObjectId.isValid(String(supplierId)) ? String(supplierId) : undefined,
        supplierName: resolvedSupplierName,
        status: poStatus,
        expectedDeliveryDate: validEta,
        items: normalizedItems,
        subtotal: Math.round(subtotal * 100) / 100,
        taxAmount: Math.round(taxAmount * 100) / 100,
        totalAmount: Math.round((subtotal + taxAmount) * 100) / 100,
        paymentMethod: ['upi', 'bank_transfer', 'cash', 'card', 'petty_cash'].includes(paymentMethod)
          ? paymentMethod
          : 'bank_transfer',
        paymentStatus: paymentStatus === 'pending' ? 'pending' : 'paid',
        notes: String(notes || '').trim(),
        orderedAt: poStatus === 'ordered' ? new Date() : null,
        createdBy: getActorName(req),
      });

      return res.status(201).json({ success: true, purchaseOrder: po });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: err.message });
    }
  });

  // Update PO status (e.g. draft -> ordered or cancel) or ETA/notes
  router.put('/inventory/purchase-orders/:id', async (req: Request, res: Response) => {
    try {
      const tenantId = getTenantId(req);
      const { id } = req.params;
      if (!mongoose.Types.ObjectId.isValid(id)) {
        return res.status(404).json({ success: false, error: 'Purchase order not found.' });
      }
      const tenantScope = await getTenantQueryValue(tenantId);
      const po: any = await SalonPurchaseOrder.findOne({ _id: id, tenantId: tenantScope });
      if (!po) {
        return res.status(404).json({ success: false, error: 'Purchase order not found.' });
      }
      if (po.status === 'received' || po.status === 'cancelled') {
        return res.status(400).json({ success: false, error: `Cannot edit a ${po.status} purchase order.` });
      }

      const { status, expectedDeliveryDate, notes, paymentMethod, paymentStatus } = req.body;
      if (status === 'ordered' && po.status === 'draft') {
        po.status = 'ordered';
        po.orderedAt = new Date();
      } else if (status === 'cancelled' && (po.status === 'draft' || po.status === 'ordered')) {
        po.status = 'cancelled';
      }
      if (expectedDeliveryDate !== undefined) {
        const d = expectedDeliveryDate ? new Date(expectedDeliveryDate) : null;
        po.expectedDeliveryDate = d && !Number.isNaN(d.getTime()) ? d : null;
      }
      if (notes !== undefined) po.notes = String(notes).trim();
      if (['upi', 'bank_transfer', 'cash', 'card', 'petty_cash'].includes(paymentMethod)) {
        po.paymentMethod = paymentMethod;
      }
      if (paymentStatus === 'paid' || paymentStatus === 'pending') {
        po.paymentStatus = paymentStatus;
      }
      await po.save();
      return res.status(200).json({ success: true, purchaseOrder: po });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: err.message });
    }
  });

  // GRN Stock Receiving: physically verifies delivered units, computes WAC, updates stock, logs ledger & creates linked SalonExpense
  router.post('/inventory/purchase-orders/:id/receive', async (req: Request, res: Response) => {
    try {
      const tenantId = getTenantId(req);
      const branchId = extractBranchId(req);
      const { id } = req.params;
      if (!mongoose.Types.ObjectId.isValid(id)) {
        return res.status(404).json({ success: false, error: 'Purchase order not found.' });
      }
      const tenantScope = await getTenantQueryValue(tenantId);
      const po: any = await SalonPurchaseOrder.findOne({ _id: id, tenantId: tenantScope });
      if (!po) {
        return res.status(404).json({ success: false, error: 'Purchase order not found.' });
      }
      if (po.status === 'received' || po.status === 'cancelled') {
        return res.status(400).json({ success: false, error: `Purchase order is already ${po.status}.` });
      }

      const receivedLines: any[] = Array.isArray(req.body?.items) ? req.body.items : [];
      if (receivedLines.length === 0) {
        return res.status(400).json({ success: false, error: 'Provide received quantities for at least one line item.' });
      }

      const receivedByProduct = new Map<string, any>();
      receivedLines.forEach((line) => {
        if (line?.productId) receivedByProduct.set(String(line.productId), line);
      });

      let batchTotalCost = 0;
      let batchTotalUnits = 0;
      let allLinesFulfilled = true;
      const actor = getActorName(req);

      for (const poItem of po.items) {
        const input = receivedByProduct.get(String(poItem.productId));
        const remainingAllowed = Math.max(0, Number(poItem.orderedQty) - Number(poItem.receivedQty || 0));
        const receiveNow = input
          ? Math.max(0, Math.round(Number(input.receiveNow ?? input.receivedQty) || 0))
          : 0;
        const damagedNow = input
          ? Math.max(0, Math.round(Number(input.damagedNow ?? input.damagedQty) || 0))
          : 0;
        const effectiveUnitCost =
          input?.unitCost !== undefined && input.unitCost !== ''
            ? Math.max(0, Number(input.unitCost) || 0)
            : Math.max(0, Number(poItem.unitCost || 0));
        const batchNum = input?.batchNumber !== undefined ? String(input.batchNumber).trim() : poItem.batchNumber || '';
        const expDateRaw = input?.expiryDate !== undefined ? input.expiryDate : poItem.expiryDate;
        const parsedExp = expDateRaw ? new Date(expDateRaw) : null;
        const validExp = parsedExp && !Number.isNaN(parsedExp.getTime()) ? parsedExp : null;

        if (receiveNow > 0) {
          const prod = await SalonProduct.findOne({
            _id: poItem.productId,
            tenantId: tenantScope,
          });
          if (prod) {
            const prevStock = Math.max(0, Number(prod.stockLevel || 0));
            const prevCost = Math.max(0, Number(prod.costPrice || 0));
            const nextCost = computeWeightedAverageCost(prevStock, prevCost, receiveNow, effectiveUnitCost);
            const nextStock = prevStock + receiveNow;

            prod.stockLevel = nextStock;
            prod.costPrice = nextCost;
            prod.lastRestockedAt = new Date();
            if (batchNum) prod.batchNumber = batchNum;
            if (validExp) prod.expiryDate = validExp;
            if (po.supplierName) prod.supplierName = po.supplierName;
            if (po.supplierId) prod.supplierId = po.supplierId;

            const hist = Array.isArray(prod.stockHistory) ? prod.stockHistory : [];
            prod.stockHistory = [
              ...hist,
              {
                date: new Date(),
                type: 'restock',
                delta: receiveNow,
                previousStock: prevStock,
                newStock: nextStock,
                reason: `GRN Received (${po.poNumber})`,
                notes: `${po.supplierName} @ ₹${effectiveUnitCost}/unit (WAC ₹${nextCost})`,
              },
            ].slice(-25);
            await prod.save();

            await recordSalonStockMovement({
              tenantId,
              branchId: po.branchId || branchId,
              product: prod,
              type: 'grn_receipt',
              delta: receiveNow,
              previousStock: prevStock,
              newStock: nextStock,
              unitCost: effectiveUnitCost,
              reason: `GRN Received (${po.poNumber})`,
              notes: [
                po.supplierName,
                batchNum ? `Batch ${batchNum}` : '',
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
          if (batchNum) poItem.batchNumber = batchNum;
          if (validExp) poItem.expiryDate = validExp;

          const lineBase = receiveNow * effectiveUnitCost;
          const lineGst = (lineBase * Number(poItem.gstRate || 0)) / 100;
          batchTotalCost += lineBase + lineGst;
          batchTotalUnits += receiveNow;
        }

        if (damagedNow > 0) {
          poItem.damagedQty = Number(poItem.damagedQty || 0) + damagedNow;
        }

        if (Number(poItem.receivedQty || 0) < Number(poItem.orderedQty || 0)) {
          allLinesFulfilled = false;
        }
        if (receiveNow > remainingAllowed) {
          // Over-delivery still marks line fulfilled
          allLinesFulfilled = allLinesFulfilled && true;
        }
      }

      if (batchTotalUnits === 0) {
        return res.status(400).json({
          success: false,
          error: 'Enter at least 1 received unit to complete Goods Receipt (GRN).',
        });
      }

      const paymentMethod = ['upi', 'bank_transfer', 'cash', 'card', 'petty_cash'].includes(req.body?.paymentMethod)
        ? req.body.paymentMethod
        : po.paymentMethod || 'bank_transfer';
      const paymentStatus = req.body?.paymentStatus === 'pending' ? 'pending' : po.paymentStatus || 'paid';

      po.paymentMethod = paymentMethod;
      po.paymentStatus = paymentStatus;
      po.status = allLinesFulfilled ? 'received' : 'partially_received';
      po.receivedAt = new Date();

      // Auto-create linked SalonExpense for received shipment cost
      let createdExpense: any = null;
      const roundedExpense = Math.round(batchTotalCost * 100) / 100;
      if (roundedExpense > 0) {
        createdExpense = await SalonExpense.create({
          tenantId,
          branchId: po.branchId || branchId,
          expenseId: generateSalonCode('EXP-SLN'),
          title: `GRN ${po.poNumber} · ${po.supplierName} (${batchTotalUnits} units)`,
          category: 'Salon Supplies & Products',
          amount: roundedExpense,
          paymentMethod,
          paidTo: po.supplierName,
          invoiceRefNumber: req.body?.vendorInvoiceNumber
            ? String(req.body.vendorInvoiceNumber).trim()
            : po.poNumber,
          expenseDate: new Date(),
          status: paymentStatus,
          purchaseOrderId: String(po._id),
          supplierId: po.supplierId || undefined,
          notes: `Auto-linked from Inventory GRN receipt (${batchTotalUnits} units received across ${po.items.length} SKU(s)).`,
        });
        po.linkedExpenseId = String(createdExpense._id);
      }

      await po.save();

      return res.status(200).json({
        success: true,
        purchaseOrder: po,
        expense: createdExpense,
        receivedUnits: batchTotalUnits,
        message: `GRN recorded: +${batchTotalUnits} units added to stock${createdExpense ? ` & ₹${roundedExpense.toLocaleString('en-IN')} logged to Expenses` : ''}.`,
      });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: err.message });
    }
  });

  // ── 4. UNCAPPED STOCK MOVEMENT LEDGER & MANUAL BACKBAR USAGE / WASTAGE ─────
  router.get('/inventory/movements', async (req: Request, res: Response) => {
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

  router.post('/inventory/usage', async (req: Request, res: Response) => {
    try {
      const tenantId = getTenantId(req);
      const branchId = extractBranchId(req);
      const tenantScope = await getTenantQueryValue(tenantId);
      const { productId, quantity, type, reason, staffId, staffName, notes } = req.body;

      if (!productId || !mongoose.Types.ObjectId.isValid(String(productId))) {
        return res.status(400).json({ success: false, error: 'Select a valid product.' });
      }
      const qty = Math.round(Number(quantity) * 100) / 100;
      if (!Number.isFinite(qty) || qty <= 0) {
        return res.status(400).json({ success: false, error: 'Quantity must be greater than 0.' });
      }

      const prod = await SalonProduct.findOne({ _id: productId, tenantId: tenantScope, isActive: true });
      if (!prod) {
        return res.status(404).json({ success: false, error: 'Product not found.' });
      }

      const prevStock = Math.max(0, Number(prod.stockLevel || 0));
      if (qty > prevStock) {
        return res.status(409).json({
          success: false,
          error: `Only ${prevStock} unit(s) available in stock for "${prod.name}".`,
        });
      }

      const nextStock = Math.max(0, Math.round((prevStock - qty) * 100) / 100);
      const actualDelta = Math.round((nextStock - prevStock) * 100) / 100;
      const movementType: SalonStockMovementType = type === 'wastage' ? 'wastage' : 'backbar_usage';

      prod.stockLevel = nextStock;
      const hist = Array.isArray(prod.stockHistory) ? prod.stockHistory : [];
      prod.stockHistory = [
        ...hist,
        {
          date: new Date(),
          type: 'deduct',
          delta: actualDelta,
          previousStock: prevStock,
          newStock: nextStock,
          reason: String(reason || (movementType === 'wastage' ? 'Wastage / Spillage' : 'Backbar Consumption')).trim(),
          notes: staffName ? `Stylist: ${String(staffName).trim()}` : notes ? String(notes).trim() : undefined,
        },
      ].slice(-25);
      await prod.save();

      const movement = await recordSalonStockMovement({
        tenantId,
        branchId: prod.branchId || branchId,
        product: prod,
        type: movementType,
        delta: actualDelta,
        previousStock: prevStock,
        newStock: nextStock,
        reason: String(reason || (movementType === 'wastage' ? 'Wastage / Spillage' : 'Backbar Consumption')).trim(),
        notes: String(notes || '').trim(),
        performedBy: getActorName(req),
        staffId: staffId ? String(staffId).trim() : undefined,
        staffName: staffName ? String(staffName).trim() : undefined,
      });

      return res.status(201).json({ success: true, product: prod, movement });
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
        .select('_id name category price durationMinutes consumables')
        .sort({ category: 1, name: 1 })
        .lean();
      return res.status(200).json({ success: true, recipes: services });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: err.message });
    }
  });

  router.put('/inventory/recipes/:serviceId', async (req: Request, res: Response) => {
    try {
      const tenantId = getTenantId(req);
      const { serviceId } = req.params;
      if (!mongoose.Types.ObjectId.isValid(serviceId)) {
        return res.status(404).json({ success: false, error: 'Service not found.' });
      }
      const tenantScope = await getTenantQueryValue(tenantId);
      const rawConsumables = Array.isArray(req.body?.consumables) ? req.body.consumables : [];

      const prodIds = rawConsumables
        .map((c: any) => String(c.productId || ''))
        .filter((id: string) => mongoose.Types.ObjectId.isValid(id));
      const prods = await SalonProduct.find({ _id: { $in: prodIds }, tenantId: tenantScope }).lean();
      const prodMap = new Map<string, any>();
      prods.forEach((p: any) => prodMap.set(String(p._id), p));

      const cleaned = rawConsumables
        .map((c: any) => {
          const p = prodMap.get(String(c.productId || ''));
          if (!p) return null;
          const qty = Math.round(Number(c.qtyPerService || 0) * 100) / 100;
          if (!Number.isFinite(qty) || qty <= 0) return null;
          return {
            productId: String(p._id),
            productName: p.name,
            sku: p.sku,
            qtyPerService: qty,
            unit: String(c.unit || p.unitOfMeasure || 'pcs').trim(),
          };
        })
        .filter(Boolean);

      const updated = await SalonService.findOneAndUpdate(
        { _id: serviceId, tenantId: tenantScope },
        { $set: { consumables: cleaned } },
        { new: true }
      )
        .select('_id name category price durationMinutes consumables')
        .lean();

      if (!updated) {
        return res.status(404).json({ success: false, error: 'Service not found.' });
      }
      return res.status(200).json({ success: true, recipe: updated });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: err.message });
    }
  });

  // ── 6. PHYSICAL STOCK AUDIT / STOCKTAKE SESSIONS ───────────────────────────
  router.get('/inventory/audits', async (req: Request, res: Response) => {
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

  router.post('/inventory/audits', async (req: Request, res: Response) => {
    try {
      const tenantId = getTenantId(req);
      const branchId = extractBranchId(req);
      const scope = ['all', 'Retail', 'Professional_Supply', 'category'].includes(req.body?.scope)
        ? req.body.scope
        : 'all';
      const scopeCategory = String(req.body?.scopeCategory || '').trim();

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

  router.patch('/inventory/audits/:id', async (req: Request, res: Response) => {
    try {
      const tenantId = getTenantId(req);
      const { id } = req.params;
      if (!mongoose.Types.ObjectId.isValid(id)) {
        return res.status(404).json({ success: false, error: 'Audit session not found.' });
      }
      const tenantScope = await getTenantQueryValue(tenantId);
      const audit: any = await SalonStockAudit.findOne({ _id: id, tenantId: tenantScope });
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
          const counted = Math.max(0, Math.round(Number(upd.countedQty ?? entry.countedQty) * 100) / 100);
          entry.countedQty = counted;
          entry.varianceQty = Math.round((counted - Number(entry.systemQty || 0)) * 100) / 100;
          entry.varianceValue = Math.round(entry.varianceQty * Number(entry.unitCost || 0) * 100) / 100;
          if (upd.reason !== undefined) entry.reason = String(upd.reason).trim();
        }
        totalVarianceUnits += entry.varianceQty;
        totalVarianceValue += entry.varianceValue;
      }

      audit.totalVarianceUnits = Math.round(totalVarianceUnits * 100) / 100;
      audit.totalVarianceValue = Math.round(totalVarianceValue * 100) / 100;
      if (req.body?.notes !== undefined) audit.notes = String(req.body.notes).trim();
      await audit.save();

      return res.status(200).json({ success: true, audit });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: err.message });
    }
  });

  router.post('/inventory/audits/:id/finalize', async (req: Request, res: Response) => {
    try {
      const tenantId = getTenantId(req);
      const branchId = extractBranchId(req);
      const { id } = req.params;
      if (!mongoose.Types.ObjectId.isValid(id)) {
        return res.status(404).json({ success: false, error: 'Audit session not found.' });
      }
      const tenantScope = await getTenantQueryValue(tenantId);
      const audit: any = await SalonStockAudit.findOne({ _id: id, tenantId: tenantScope });
      if (!audit) {
        return res.status(404).json({ success: false, error: 'Audit session not found.' });
      }
      if (audit.status !== 'in_progress') {
        return res.status(400).json({ success: false, error: `Audit is already ${audit.status}.` });
      }

      // Accept final entries snapshot in finalize body as well
      const incoming = Array.isArray(req.body?.entries) ? req.body.entries : [];
      const incomingMap = new Map<string, any>();
      incoming.forEach((e: any) => {
        if (e?.productId) incomingMap.set(String(e.productId), e);
      });

      const actor = getActorName(req);
      const now = new Date();
      let adjustedCount = 0;
      let totalVarianceUnits = 0;
      let totalVarianceValue = 0;

      for (const entry of audit.entries) {
        const upd = incomingMap.get(String(entry.productId));
        if (upd) {
          entry.countedQty = Math.max(0, Math.round(Number(upd.countedQty ?? entry.countedQty) * 100) / 100);
          if (upd.reason !== undefined) entry.reason = String(upd.reason).trim();
        }
        entry.varianceQty = Math.round((Number(entry.countedQty) - Number(entry.systemQty || 0)) * 100) / 100;
        entry.varianceValue = Math.round(entry.varianceQty * Number(entry.unitCost || 0) * 100) / 100;
        totalVarianceUnits += entry.varianceQty;
        totalVarianceValue += entry.varianceValue;

        const prod = await SalonProduct.findOne({ _id: entry.productId, tenantId: tenantScope });
        if (!prod) continue;

        prod.lastAuditedAt = now;
        if (entry.varianceQty !== 0) {
          const prevStock = Math.max(0, Number(prod.stockLevel || 0));
          const nextStock = Math.max(0, Number(entry.countedQty));
          const delta = Math.round((nextStock - prevStock) * 100) / 100;
          prod.stockLevel = nextStock;
          const hist = Array.isArray(prod.stockHistory) ? prod.stockHistory : [];
          prod.stockHistory = [
            ...hist,
            {
              date: now,
              type: 'audit',
              delta,
              previousStock: prevStock,
              newStock: nextStock,
              reason: entry.reason || `Physical Audit (${audit.auditCode})`,
              notes: audit.notes || undefined,
            },
          ].slice(-25);

          await recordSalonStockMovement({
            tenantId,
            branchId: audit.branchId || branchId,
            product: prod,
            type: 'audit_adjustment',
            delta,
            previousStock: prevStock,
            newStock: nextStock,
            reason: entry.reason || `Stock Audit (${audit.auditCode})`,
            notes: audit.notes || '',
            performedBy: actor,
            auditSessionId: String(audit._id),
          });
          adjustedCount += 1;
        }
        await prod.save();
      }

      audit.totalVarianceUnits = Math.round(totalVarianceUnits * 100) / 100;
      audit.totalVarianceValue = Math.round(totalVarianceValue * 100) / 100;
      audit.status = 'completed';
      audit.completedAt = now;
      await audit.save();

      return res.status(200).json({
        success: true,
        audit,
        adjustedCount,
        message: `Audit ${audit.auditCode} finalized (${adjustedCount} SKU(s) reconciled).`,
      });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: err.message });
    }
  });
}
