import { z } from 'zod';
import SalonService from '../../../../../models/salon/SalonService';
import SalonProduct from '../../../../../models/salon/SalonProduct';
import SalonInventoryBatch from '../../../../../models/salon/SalonInventoryBatch';
import { escapeRegex } from '../../../../real_estate/realEstateSecurity';
import { buildSalonFilter, generateSalonCode, normalizeSalonBranchId } from '../../../../salon/salonHelpers';
import { recordSalonStockMovement } from '../../../../salon/salonInventoryRoutes';
import {
  calculateBatchHierarchy,
  calculateLandedCostPerPiece,
  depleteProductBatches,
  ensureOpeningBatchForProduct,
  getResolvedInventorySettings,
  syncProductRollupFromBatches,
} from '../../../../salon/salonInventoryAccounting';
import { BrokerToolDefinition } from '../../types';
import { formatINR } from '../../formatters';
import { resolveSalonProduct, resolveSalonService } from '../../salonEntityResolver';

export const salonCatalogInventoryTools: BrokerToolDefinition[] = [
  {
    name: 'salon.services.search',
    vertical: 'salon',
    domain: 'SALON_SERVICES',
    title: 'Search Salon Service Menu',
    description: 'Searches active Salon treatments by name, category, or maximum price.',
    riskTier: 'T0',
    minRole: 'advisor',
    undoSupported: false,
    deepLinkTab: 'services',
    handbookHint: '{ query?: string, category?: string, maxPrice?: number, limit?: number }',
    inputSchema: z.object({
      query: z.string().optional(),
      category: z.string().optional(),
      maxPrice: z.number().positive().optional(),
      limit: z.number().int().min(1).max(25).optional()
    }),
    execute: async (args, ctx) => {
      const extra: Record<string, any> = { isActive: true };
      if (args.category) extra.category = { $regex: escapeRegex(args.category.trim()), $options: 'i' };
      if (typeof args.maxPrice === 'number') extra.price = { $lte: args.maxPrice };
      const rx = args.query ? new RegExp(escapeRegex(args.query.trim()), 'i') : null;

      const list = await SalonService.find(
        await buildSalonFilter(ctx.tenantId, {
          branchId: ctx.branchId,
          extra,
          searchOr: rx ? [{ name: rx }, { category: rx }, { description: rx }] : undefined
        })
      )
        .sort({ price: 1 })
        .limit(args.limit || 12)
        .lean();

      return {
        success: true,
        summary:
          list.length > 0
            ? `Found ${list.length} active salon service(s).`
            : 'No salon services matched that search.',
        deepLinkTab: 'services',
        data: { count: list.length, services: list },
        cards: (list as any[]).map((s) => ({
          title: s.name,
          subtitle: `${s.category} · ${s.durationMinutes} min`,
          badge: formatINR(s.price),
          deepLinkTab: 'services',
          entityId: String(s._id),
          metrics: [{ label: 'Stylist Share', value: `${s.commissionRate ?? 0}%` }]
        }))
      };
    }
  },
  {
    name: 'salon.services.create_or_update',
    vertical: 'salon',
    domain: 'SALON_SERVICES',
    title: 'Create or Update Salon Service',
    description: 'Creates a new Salon treatment or updates the price, duration, or commission rate of an existing one.',
    riskTier: 'T2',
    minRole: 'manager',
    undoSupported: true,
    deepLinkTab: 'services',
    handbookHint:
      '{ name: string, category?: string, durationMinutes?: number, price: number, commissionRate?: number }',
    inputSchema: z.object({
      name: z.string().min(1),
      category: z.string().optional(),
      durationMinutes: z.number().int().min(5).max(480).optional(),
      price: z.number().min(0),
      commissionRate: z.number().min(0).max(100).optional()
    }),
    prepare: async (args, ctx) => {
      const existing = await resolveSalonService(ctx.tenantId, ctx.branchId, args.name);
      const isUpdate = existing.status === 'FOUND' && existing.doc;
      const existingDoc: any = isUpdate ? existing.doc : null;
      return {
        resolvedArgs: { ...args, existingId: existingDoc ? String(existingDoc._id) : undefined },
        previewFields: [
          { key: 'name', label: 'Service Name', value: existingDoc?.name || args.name.trim(), editable: !isUpdate },
          { key: 'category', label: 'Category', value: args.category || existingDoc?.category || 'Hair & Styling' },
          {
            key: 'price',
            label: 'Price',
            value: formatINR(args.price),
            previousValue: existingDoc ? formatINR(existingDoc.price) : undefined
          },
          {
            key: 'durationMinutes',
            label: 'Duration',
            value: `${args.durationMinutes ?? existingDoc?.durationMinutes ?? 45} mins`
          }
        ],
        preFlightWarnings: [],
        title: isUpdate ? `Update Service: ${existingDoc.name}` : `Add Service: ${args.name.trim()}`,
        deepLinkTab: 'services'
      };
    },
    execute: async (args, ctx) => {
      const branchId = normalizeSalonBranchId(ctx.branchId);
      if (args.existingId) {
        const doc = await SalonService.findOne(
          await buildSalonFilter(ctx.tenantId, { extra: { _id: args.existingId } })
        );
        if (!doc) return { success: false, summary: 'Service not found.' };
        const beforeSnapshot = {
          category: doc.category,
          durationMinutes: doc.durationMinutes,
          price: doc.price,
          commissionRate: doc.commissionRate
        };
        if (args.category) doc.category = args.category;
        if (args.durationMinutes) doc.durationMinutes = args.durationMinutes;
        doc.price = args.price;
        if (typeof args.commissionRate === 'number') doc.commissionRate = args.commissionRate;
        await doc.save();

        return {
          success: true,
          summary: `Updated "${doc.name}" to ${formatINR(doc.price)} (${doc.durationMinutes} min).`,
          affectedModel: 'SalonService',
          affectedId: String(doc._id),
          deepLinkTab: 'services',
          outputs: { serviceId: String(doc._id), serviceName: doc.name },
          undo: { operation: 'RESTORE', modelName: 'SalonService', documentId: String(doc._id), beforeSnapshot }
        };
      }

      const created = await SalonService.create({
        tenantId: ctx.tenantId,
        branchId,
        name: args.name.trim(),
        category: args.category || 'Hair & Styling',
        durationMinutes: args.durationMinutes ?? 45,
        price: args.price,
        commissionRate: args.commissionRate ?? 15,
        isActive: true
      });

      return {
        success: true,
        summary: `Added salon service "${created.name}" at ${formatINR(created.price)} (${created.durationMinutes} min).`,
        affectedModel: 'SalonService',
        affectedId: String(created._id),
        deepLinkTab: 'services',
        outputs: { serviceId: String(created._id), serviceName: created.name },
        undo: { operation: 'DELETE', modelName: 'SalonService', documentId: String(created._id) }
      };
    }
  },
  {
    name: 'salon.inventory.list',
    vertical: 'salon',
    domain: 'SALON_INVENTORY',
    title: 'List Salon Inventory & Low Stock',
    description: 'Lists salon Retail or Backbar (Professional_Supply) inventory items, or filters to low-stock SKUs needing reorder.',
    riskTier: 'T0',
    minRole: 'advisor',
    undoSupported: false,
    deepLinkTab: 'inventory',
    handbookHint: '{ lowStockOnly?: boolean, category?: "Retail"|"Professional_Supply", query?: string, limit?: number }',
    inputSchema: z.object({
      lowStockOnly: z.boolean().optional(),
      category: z.enum(['Retail', 'Professional_Supply']).optional(),
      query: z.string().optional(),
      limit: z.number().int().min(1).max(25).optional()
    }),
    execute: async (args, ctx) => {
      const extra: Record<string, any> = { isActive: true };
      if (args.category) extra.category = args.category;
      const rx = args.query ? new RegExp(escapeRegex(args.query.trim()), 'i') : null;

      const raw = await SalonProduct.find(
        await buildSalonFilter(ctx.tenantId, {
          branchId: ctx.branchId,
          extra,
          searchOr: rx ? [{ name: rx }, { sku: rx }, { brand: rx }] : undefined
        })
      )
        .sort({ stockLevel: 1 })
        .limit(25)
        .lean();

      const items = (args.lowStockOnly
        ? (raw as any[]).filter((p) => Number(p.stockLevel ?? 0) <= Number(p.lowStockThreshold ?? 5))
        : (raw as any[])
      ).slice(0, args.limit || 12);

      return {
        success: true,
        summary:
          items.length > 0
            ? `${args.lowStockOnly ? 'Low-stock alerts: ' : ''}Showing ${items.length} inventory item(s).`
            : args.lowStockOnly
            ? 'All salon inventory SKUs are healthy above reorder thresholds.'
            : 'No inventory products matched your query.',
        deepLinkTab: 'inventory',
        data: { count: items.length, products: items },
        cards: items.map((p: any) => {
          const isLow = Number(p.stockLevel ?? 0) <= Number(p.lowStockThreshold ?? 5);
          return {
            title: p.name,
            subtitle: `SKU ${p.sku} · ${p.category === 'Professional_Supply' ? 'Backbar' : 'Retail'}`,
            badge: isLow ? `LOW (${p.stockLevel})` : `${p.stockLevel} IN STOCK`,
            deepLinkTab: 'inventory',
            entityId: String(p._id),
            metrics: [
              { label: 'Threshold', value: String(p.lowStockThreshold ?? 5) },
              { label: 'Retail Price', value: formatINR(p.price) }
            ]
          };
        })
      };
    }
  },
  {
    name: 'salon.inventory.adjust_stock',
    vertical: 'salon',
    domain: 'SALON_INVENTORY',
    title: 'Adjust Product Stock',
    description: 'Restocks or deducts stock units on a Salon retail/backbar SKU (strict manual confirmation only).',
    riskTier: 'T3',
    minRole: 'manager',
    undoSupported: true,
    deepLinkTab: 'inventory',
    handbookHint: '{ productQuery: string, mode: "restock"|"deduct", quantity: number, reason?: string }',
    inputSchema: z.object({
      productQuery: z.string().min(1),
      mode: z.enum(['restock', 'deduct']),
      quantity: z.number().int().min(1).max(10000),
      reason: z.string().optional()
    }),
    prepare: async (args, ctx) => {
      const pRes = await resolveSalonProduct(ctx.tenantId, ctx.branchId, args.productQuery);
      if (pRes.status === 'AMBIGUOUS') {
        return {
          resolvedArgs: args,
          previewFields: [],
          preFlightWarnings: [],
          disambiguation: {
            fieldKey: 'productQuery',
            entityType: 'salon_product',
            prompt: `Multiple products matched "${args.productQuery}". Select SKU:`,
            candidates: pRes.candidates!
          }
        };
      }
      if (pRes.status === 'NOT_FOUND') {
        return {
          resolvedArgs: args,
          previewFields: [],
          preFlightWarnings: [],
          missingInfoPrompt: `No salon inventory product matched "${args.productQuery}".`
        };
      }
      const prod: any = pRes.doc;
      const cur = Number(prod.stockLevel ?? 0);
      const next = args.mode === 'restock' ? cur + args.quantity : Math.max(0, cur - args.quantity);
      const warnings: string[] = [];
      if (args.mode === 'deduct' && args.quantity > cur) {
        warnings.push(`Requested deduction (${args.quantity}) exceeds current stock (${cur}); stock will clamp at 0.`);
      }
      return {
        resolvedArgs: { ...args, resolvedProductId: String(prod._id) },
        previewFields: [
          { key: 'productName', label: 'Product', value: `${prod.name} (${prod.sku})` },
          { key: 'mode', label: 'Movement', value: `${args.mode === 'restock' ? '+' : '-'}${args.quantity} units` },
          { key: 'stockAfter', label: 'Resulting Stock', value: `${next} units (was ${cur})` }
        ],
        preFlightWarnings: warnings,
        title: `${args.mode === 'restock' ? 'Restock' : 'Deduct Stock'}: ${prod.name}`,
        deepLinkTab: 'inventory'
      };
    },
    execute: async (args, ctx) => {
      const prod = await SalonProduct.findOne(
        await buildSalonFilter(ctx.tenantId, {
          extra: { _id: args.resolvedProductId || args.productQuery }
        })
      );
      if (!prod) return { success: false, summary: 'Product not found.' };

      const prodBranch = prod.branchId || normalizeSalonBranchId(ctx.branchId);
      const settings = await getResolvedInventorySettings(ctx.tenantId, prodBranch);
      await ensureOpeningBatchForProduct(prod, settings);

      const prevStock = Number(prod.stockLevel ?? 0);
      const beforeProdSnapshot = {
        stockLevel: prevStock,
        stockHistory: Array.isArray(prod.stockHistory) ? prod.stockHistory : []
      };
      const extraUndoOps: Array<{
        operation: 'DELETE' | 'RESTORE';
        modelName: string;
        documentId: string;
        beforeSnapshot?: Record<string, any> | null;
      }> = [];

      let actualDelta = 0;
      let newStock = prevStock;
      let batchNumberLabel: string | undefined;

      if (args.mode === 'restock') {
        const purchaseUnitCost = Math.max(0, Number(prod.costPrice || 0));
        const landed = calculateLandedCostPerPiece({
          purchaseUnitCost,
          discountPerPiece: 0,
          freightPerPiece: 0,
          gstRate: Number(prod.gstRate ?? settings.defaultGstRate ?? 18),
          taxInclusivePurchase: false,
          gstInputCreditEligible: settings.gstInputCreditEligible,
        });
        const hierarchy = calculateBatchHierarchy({
          batchCount: 1,
          piecesPerBatch: args.quantity,
          explicitTotalPieces: args.quantity,
          netContentPerPiece: Number(prod.netContentValue || 0) || undefined,
          contentUnit: (prod.contentUnit as any) || undefined,
          landedCostPerPiece: landed.landedCostPerPiece,
        });
        batchNumberLabel = generateSalonCode('LOT');
        const createdBatch = await SalonInventoryBatch.create({
          tenantId: ctx.tenantId,
          branchId: prodBranch,
          productId: String(prod._id),
          sku: prod.sku,
          batchNumber: batchNumberLabel,
          supplierId: prod.supplierId || undefined,
          supplierName: prod.supplierName || '',
          receivedAt: new Date(),
          expiryDate: null,
          batchCount: 1,
          piecesPerBatch: args.quantity,
          totalPieces: hierarchy.totalPieces,
          remainingPieces: hierarchy.totalPieces,
          unitOfMeasure: prod.unitOfMeasure || 'pcs',
          netContentPerPiece: hierarchy.effectiveContentPerPiece,
          contentUnit: hierarchy.contentUnit,
          totalContent: hierarchy.totalContent,
          remainingContent: hierarchy.totalContent,
          purchaseUnitCost,
          discountPerPiece: 0,
          freightPerPiece: 0,
          gstRate: Number(prod.gstRate ?? settings.defaultGstRate ?? 18),
          taxInclusivePurchase: false,
          itcApplied: settings.gstInputCreditEligible,
          landedCostPerPiece: landed.landedCostPerPiece,
          costPerContentUnit: hierarchy.costPerContentUnit,
          batchTotalCost: hierarchy.batchTotalCost,
          remainingValue: hierarchy.batchTotalCost,
          status: 'active',
          notes: args.reason || 'Adjusted via Pipo AI (restock)',
        });
        extraUndoOps.push({
          operation: 'DELETE',
          modelName: 'SalonInventoryBatch',
          documentId: String(createdBatch._id),
        });
        prod.lastRestockedAt = new Date();
        await prod.save();
        const refreshed = await syncProductRollupFromBatches(String(prod._id), ctx.tenantId, prodBranch);
        newStock = Number(refreshed?.stockLevel ?? prevStock + hierarchy.totalPieces);
        actualDelta = newStock - prevStock;
      } else {
        const priorBatches = await SalonInventoryBatch.find(
          await buildSalonFilter(ctx.tenantId, {
            branchId: prodBranch,
            extra: { productId: String(prod._id), status: 'active' }
          })
        ).lean();
        for (const b of priorBatches as any[]) {
          extraUndoOps.push({
            operation: 'RESTORE',
            modelName: 'SalonInventoryBatch',
            documentId: String(b._id),
            beforeSnapshot: {
              remainingPieces: b.remainingPieces,
              remainingContent: b.remainingContent,
              remainingValue: b.remainingValue,
              status: b.status,
            },
          });
        }
        const depleted = await depleteProductBatches({
          tenantId: ctx.tenantId,
          branchId: prodBranch,
          product: prod,
          requestedQty: args.quantity,
          qtyKind: 'pieces',
          valuationMethod: settings.valuationMethod,
          allowExpiredFallback: false,
        });
        actualDelta = -depleted.actualPiecesDeducted;
        newStock = depleted.newStock;
        batchNumberLabel = depleted.batchLabelSummary || undefined;
      }

      const freshProd = await SalonProduct.findOne(
        await buildSalonFilter(ctx.tenantId, { extra: { _id: prod._id } })
      );
      if (freshProd) {
        freshProd.stockHistory = [
          ...(Array.isArray(freshProd.stockHistory) ? freshProd.stockHistory : []),
          {
            date: new Date(),
            type: args.mode,
            delta: actualDelta,
            previousStock: prevStock,
            newStock,
            reason: args.reason || `Adjusted via Pipo AI (${args.mode})`
          }
        ].slice(-25);
        await freshProd.save();
      }

      const movement = await recordSalonStockMovement({
        tenantId: ctx.tenantId,
        branchId: prodBranch,
        product: freshProd || prod,
        type: args.mode === 'restock' ? 'manual_add' : 'manual_deduct',
        delta: newStock - prevStock,
        previousStock: prevStock,
        newStock,
        reason: args.reason || `Adjusted via Pipo AI (${args.mode})`,
        performedBy: 'Pipo AI',
        batchNumber: batchNumberLabel,
      }).catch(() => null);

      if (movement?._id) {
        extraUndoOps.push({
          operation: 'DELETE',
          modelName: 'SalonStockMovement',
          documentId: String(movement._id),
        });
      }

      return {
        success: true,
        summary: `Updated ${prod.name} (${prod.sku}) stock from ${prevStock} to ${newStock} units.`,
        affectedModel: 'SalonProduct',
        affectedId: String(prod._id),
        deepLinkTab: 'inventory',
        outputs: { productId: String(prod._id), stockLevel: newStock },
        undo: {
          operation: 'RESTORE',
          modelName: 'SalonProduct',
          documentId: String(prod._id),
          beforeSnapshot: beforeProdSnapshot,
          extraOps: extraUndoOps,
        }
      };
    }
  }
];
