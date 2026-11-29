import { z } from 'zod';
import RealEstateProperty from '../../../../models/real_estate/RealEstateProperty';
import RealEstateMandate from '../../../../models/real_estate/RealEstateMandate';
import RealEstateListingImport from '../../../../models/real_estate/RealEstateListingImport';
import { escapeRegex } from '../../../real_estate/realEstateSecurity';
import { BrokerToolDefinition } from '../types';
import { formatINR, formatIndianDate, maskPhone, parseIndianCurrency } from '../formatters';
import { isStepRef, resolveProperty } from '../entityResolver';

export const propertiesTools: BrokerToolDefinition[] = [
  {
    name: 'properties.search',
    domain: 'PROPERTIES_STOCK',
    title: 'Search Properties & Inventory',
    description: 'Searches primary, resale, rental, and co-broking properties by locality, city, BHK, budget, status, or category (auto-masks co-broking owner phone).',
    riskTier: 'T0',
    minRole: 'advisor',
    undoSupported: false,
    deepLinkTab: 'properties',
    handbookHint: '{ query?: string, city?: string, locality?: string, bhk?: number, maxPrice?: number, minPrice?: number, listingType?: "Sale"|"Rent"|"Off-Plan", inventoryCategory?: "Primary Developer"|"Resale Direct"|"Rental"|"Co-Broking Network", status?: "Active"|"Under Offer"|"Sold"|"Rented"|"Draft", limit?: number }',
    inputSchema: z.object({
      query: z.string().optional(),
      city: z.string().optional(),
      locality: z.string().optional(),
      bhk: z.number().int().min(0).max(20).optional(),
      maxPrice: z.union([z.number(), z.string()]).optional(),
      minPrice: z.union([z.number(), z.string()]).optional(),
      listingType: z.enum(['Sale', 'Rent', 'Off-Plan']).optional(),
      inventoryCategory: z
        .enum(['Primary Developer', 'Resale Direct', 'Rental', 'Co-Broking Network'])
        .optional(),
      status: z.enum(['Active', 'Under Offer', 'Sold', 'Rented', 'Draft']).optional(),
      limit: z.number().int().min(1).max(20).optional()
    }),
    execute: async (args, ctx) => {
      const filter: Record<string, any> = { tenantId: ctx.tenantId };
      if (args.city) filter.city = new RegExp(escapeRegex(args.city), 'i');
      if (args.locality) {
        const rx = new RegExp(escapeRegex(args.locality), 'i');
        filter.$or = [{ community: rx }, { address: rx }, { title: rx }];
      }
      if (args.bhk !== undefined) filter.bedrooms = args.bhk;
      if (args.listingType) filter.listingType = args.listingType;
      if (args.inventoryCategory) filter.inventoryCategory = args.inventoryCategory;
      if (args.status) filter.status = args.status;
      const minP = parseIndianCurrency(args.minPrice);
      const maxP = parseIndianCurrency(args.maxPrice);
      if (minP !== null || maxP !== null) {
        filter.price = {};
        if (minP !== null) filter.price.$gte = minP;
        if (maxP !== null) filter.price.$lte = maxP;
      }
      if (args.query) {
        const rx = new RegExp(escapeRegex(args.query), 'i');
        const qOr = [{ title: rx }, { propertyCode: rx }, { community: rx }, { 'developerDetails.builderName': rx }];
        if (filter.$or) {
          filter.$and = [{ $or: filter.$or }, { $or: qOr }];
          delete filter.$or;
        } else {
          filter.$or = qOr;
        }
      }

      const props = await RealEstateProperty.find(filter)
        .sort({ updatedAt: -1 })
        .limit(args.limit || 8)
        .lean();

      return {
        success: true,
        summary:
          props.length > 0
            ? `Found ${props.length} propert${props.length > 1 ? 'ies' : 'y'} in inventory.`
            : 'No properties in the database matched those criteria.',
        deepLinkTab: 'properties',
        data: { count: props.length, properties: props },
        outputs: props[0]
          ? { propertyId: String((props[0] as any)._id), propertyTitle: (props[0] as any).title }
          : {},
        cards: (props as any[]).map((p) => ({
          title: p.title,
          subtitle: `${p.community || p.city} · ${p.bedrooms} BHK ${p.propertyType} · ${p.inventoryCategory || p.listingType}`,
          badge: p.status,
          deepLinkTab: 'properties',
          entityId: String(p._id),
          metrics: [
            { label: 'Price', value: formatINR(p.price) },
            { label: 'Carpet', value: `${p.carpetAreaSqFt || p.builtUpAreaSqFt || 0} sq.ft` }
          ]
        }))
      };
    }
  },
  {
    name: 'properties.get_detail',
    domain: 'PROPERTIES_STOCK',
    title: 'Property Detail Sheet',
    description: 'Fetches grounded specifications, RERA ID, price, carpet area, and masked/unmasked owner info for a property.',
    riskTier: 'T0',
    minRole: 'advisor',
    undoSupported: false,
    deepLinkTab: 'properties',
    handbookHint: '{ propertyQuery: string }',
    inputSchema: z.object({ propertyQuery: z.string().min(1) }),
    prepare: async (args, ctx) => {
      const res = await resolveProperty(ctx.tenantId, args.propertyQuery);
      if (res.status === 'AMBIGUOUS') {
        return {
          resolvedArgs: args,
          previewFields: [],
          preFlightWarnings: [],
          disambiguation: {
            fieldKey: 'propertyQuery',
            entityType: 'property',
            prompt: `Multiple properties matched "${args.propertyQuery}". Select one:`,
            candidates: res.candidates!
          }
        };
      }
      if (res.status === 'NOT_FOUND') {
        return {
          resolvedArgs: args,
          previewFields: [],
          preFlightWarnings: [],
          missingInfoPrompt: `Property "${args.propertyQuery}" was not found in inventory.`
        };
      }
      return { resolvedArgs: { ...args, propertyId: String(res.doc._id) }, previewFields: [], preFlightWarnings: [] };
    },
    execute: async (args, ctx) => {
      const p = (await RealEstateProperty.findOne({ _id: args.propertyId, tenantId: ctx.tenantId }).lean()) as any;
      if (!p) return { success: false, summary: 'Property not found.' };
      const ownerPhone =
        p.ownerDetails?.isMaskedForCoBroking && ctx.userRole !== 'principal'
          ? maskPhone(p.ownerDetails?.phone)
          : p.ownerDetails?.phone || 'Not recorded';

      return {
        success: true,
        summary: `${p.title} (${p.propertyCode}) — ${formatINR(p.price)}, ${p.bedrooms} BHK, ${p.carpetAreaSqFt || p.builtUpAreaSqFt || 0} sq.ft in ${p.community || p.city}. Status: ${p.status}.`,
        deepLinkTab: 'properties',
        outputs: { propertyId: String(p._id), propertyTitle: p.title },
        cards: [
          {
            title: p.title,
            subtitle: `${p.community || ''}, ${p.city || ''} · ${p.inventoryCategory || p.listingType}`,
            badge: p.status,
            deepLinkTab: 'properties',
            entityId: String(p._id),
            metrics: [
              { label: 'Price', value: formatINR(p.price) },
              { label: 'Carpet Area', value: `${p.carpetAreaSqFt || p.builtUpAreaSqFt || 0} sq.ft` },
              { label: 'RERA ID', value: p.developerDetails?.projectReraId || 'Not listed' },
              { label: 'Owner Contact', value: ownerPhone }
            ]
          }
        ]
      };
    }
  },
  {
    name: 'properties.create',
    domain: 'PROPERTIES_STOCK',
    title: 'Create Property Listing',
    description: 'Adds a new Indian property listing (Primary, Resale, Rental, or Co-Broking) to inventory.',
    riskTier: 'T1',
    minRole: 'advisor',
    undoSupported: true,
    deepLinkTab: 'properties',
    handbookHint: '{ title: string, city: string, community: string, price: number, bedrooms?: number, carpetAreaSqFt?: number, propertyType?: string, listingType?: "Sale"|"Rent"|"Off-Plan", inventoryCategory?: "Primary Developer"|"Resale Direct"|"Rental"|"Co-Broking Network", reraId?: string, builderName?: string, ownerName?: string, ownerPhone?: string, isMaskedForCoBroking?: boolean }',
    inputSchema: z.object({
      title: z.string().min(2),
      city: z.string().min(2),
      community: z.string().min(1),
      price: z.union([z.number(), z.string()]),
      bedrooms: z.number().int().min(0).max(20).optional(),
      bathrooms: z.number().int().min(0).max(20).optional(),
      carpetAreaSqFt: z.number().min(0).optional(),
      propertyType: z.string().optional(),
      listingType: z.enum(['Sale', 'Rent', 'Off-Plan']).optional(),
      inventoryCategory: z
        .enum(['Primary Developer', 'Resale Direct', 'Rental', 'Co-Broking Network'])
        .optional(),
      reraId: z.string().optional(),
      builderName: z.string().optional(),
      ownerName: z.string().optional(),
      ownerPhone: z.string().optional(),
      isMaskedForCoBroking: z.boolean().optional()
    }),
    prepare: async (args) => {
      const priceNum = parseIndianCurrency(args.price);
      if (priceNum === null || priceNum <= 0) {
        return {
          resolvedArgs: args,
          previewFields: [],
          preFlightWarnings: [],
          missingInfoPrompt: 'Please specify the property price in INR (for example: 3.2 Cr or 85 Lakhs).'
        };
      }
      return {
        resolvedArgs: { ...args, price: priceNum },
        previewFields: [
          { key: 'title', label: 'Listing Title', value: args.title, editable: true },
          { key: 'location', label: 'Locality / City', value: `${args.community}, ${args.city}` },
          { key: 'price', label: 'Price', value: formatINR(priceNum) },
          { key: 'config', label: 'Configuration', value: `${args.bedrooms ?? 2} BHK · ${args.propertyType || 'Apartment'}` },
          { key: 'inventoryCategory', label: 'Category', value: args.inventoryCategory || 'Resale Direct' },
          ...(args.reraId ? [{ key: 'reraId', label: 'RERA ID', value: args.reraId }] : [])
        ],
        preFlightWarnings: [],
        title: `Add Listing: ${args.title}`,
        deepLinkTab: 'properties'
      };
    },
    execute: async (args, ctx) => {
      const priceNum = parseIndianCurrency(args.price) || 0;
      const area = args.carpetAreaSqFt || 1000;
      const code = `IN-${Date.now().toString().slice(-6)}`;

      const created = await RealEstateProperty.create({
        tenantId: ctx.tenantId,
        vertical: 'broker_os',
        title: args.title.trim(),
        propertyCode: code,
        country: 'IN',
        currency: 'INR',
        city: args.city.trim(),
        community: args.community.trim(),
        address: `${args.community.trim()}, ${args.city.trim()}`,
        propertyType: args.propertyType || 'Apartment',
        listingType: args.listingType || 'Sale',
        inventoryCategory: args.inventoryCategory || 'Resale Direct',
        bedrooms: args.bedrooms ?? 2,
        bathrooms: args.bathrooms ?? 2,
        builtUpAreaSqFt: area,
        carpetAreaSqFt: args.carpetAreaSqFt || area,
        price: priceNum,
        pricePerSqFt: area > 0 ? Math.round(priceNum / area) : 0,
        status: 'Active',
        furnishingStatus: 'Unfurnished',
        assignedAgentName: ctx.userName || 'Advisor',
        developerDetails:
          args.builderName || args.reraId
            ? { builderName: args.builderName, projectReraId: args.reraId }
            : undefined,
        ownerDetails:
          args.ownerName || args.ownerPhone
            ? {
                name: args.ownerName,
                phone: args.ownerPhone,
                isMaskedForCoBroking: args.isMaskedForCoBroking ?? true
              }
            : undefined
      });

      return {
        success: true,
        summary: `Added listing "${created.title}" (${code}) at ${formatINR(created.price)} in ${created.community}, ${created.city}.`,
        affectedModel: 'RealEstateProperty',
        affectedId: String(created._id),
        deepLinkTab: 'properties',
        outputs: { propertyId: String(created._id), propertyTitle: created.title, propertyCode: code },
        undo: {
          operation: 'DELETE',
          modelName: 'RealEstateProperty',
          documentId: String(created._id)
        }
      };
    }
  },
  {
    name: 'properties.update_status_or_price',
    domain: 'PROPERTIES_STOCK',
    title: 'Update Property Price or Status',
    description: 'Updates asking price or listing status (Active, Under Offer, Sold, Rented, Draft) on a property.',
    riskTier: 'T2',
    minRole: 'advisor',
    undoSupported: true,
    deepLinkTab: 'properties',
    handbookHint: '{ propertyQuery: string, price?: number, status?: "Active"|"Under Offer"|"Sold"|"Rented"|"Draft" }',
    inputSchema: z.object({
      propertyQuery: z.string().min(1),
      price: z.union([z.number(), z.string()]).optional(),
      status: z.enum(['Active', 'Under Offer', 'Sold', 'Rented', 'Draft']).optional()
    }),
    prepare: async (args, ctx) => {
      const res = await resolveProperty(ctx.tenantId, args.propertyQuery);
      if (res.status === 'AMBIGUOUS') {
        return {
          resolvedArgs: args,
          previewFields: [],
          preFlightWarnings: [],
          disambiguation: {
            fieldKey: 'propertyQuery',
            entityType: 'property',
            prompt: `Multiple properties matched "${args.propertyQuery}". Pick which property to update:`,
            candidates: res.candidates!
          }
        };
      }
      if (res.status === 'NOT_FOUND') {
        return {
          resolvedArgs: args,
          previewFields: [],
          preFlightWarnings: [],
          missingInfoPrompt: `Property "${args.propertyQuery}" not found.`
        };
      }
      const p = res.doc;
      const newPrice = parseIndianCurrency(args.price);
      const previewFields: any[] = [
        { key: 'title', label: 'Property', value: isStepRef(args.propertyQuery) ? 'From earlier step' : p.title }
      ];
      if (newPrice !== null) {
        previewFields.push({ key: 'price', label: 'Asking Price', previousValue: formatINR(p?.price), value: formatINR(newPrice) });
      }
      if (args.status) {
        previewFields.push({ key: 'status', label: 'Status', previousValue: p?.status, value: args.status });
      }
      return {
        resolvedArgs: { ...args, propertyQuery: res.status === 'FOUND' ? String(p._id) : args.propertyQuery, price: newPrice ?? undefined },
        previewFields,
        preFlightWarnings: [],
        title: `Update Listing: ${p?.title || args.propertyQuery}`,
        deepLinkTab: 'properties'
      };
    },
    execute: async (args, ctx) => {
      const res = await resolveProperty(ctx.tenantId, args.propertyQuery);
      if (res.status !== 'FOUND' || !res.doc) return { success: false, summary: 'Property not found.' };
      const before = res.doc;
      const updates: Record<string, any> = {};
      const newPrice = parseIndianCurrency(args.price);
      if (newPrice !== null) updates.price = newPrice;
      if (args.status) updates.status = args.status;

      await RealEstateProperty.updateOne({ _id: before._id, tenantId: ctx.tenantId }, { $set: updates });
      return {
        success: true,
        summary: `Updated "${before.title}"${newPrice !== null ? ` price to ${formatINR(newPrice)}` : ''}${args.status ? ` status to ${args.status}` : ''}.`,
        affectedModel: 'RealEstateProperty',
        affectedId: String(before._id),
        deepLinkTab: 'properties',
        undo: {
          operation: 'RESTORE',
          modelName: 'RealEstateProperty',
          documentId: String(before._id),
          beforeSnapshot: { price: before.price, status: before.status }
        }
      };
    }
  },
  {
    name: 'mandates.list_or_create',
    domain: 'PROPERTIES_STOCK',
    title: 'Developer Mandates',
    description: 'Lists active developer mandates (mode="list") or creates a new sole-selling / co-mandate agreement (mode="create").',
    riskTier: 'T2',
    minRole: 'advisor',
    undoSupported: true,
    deepLinkTab: 'properties',
    handbookHint: '{ mode: "list"|"create", projectName?: string, developerName?: string, reraNumber?: string, mandateType?: "Sole Selling"|"Exclusive Post-OC"|"Co-Mandate"|"Managed Leasing Desk", commissionSlabPct?: number, targetUnits?: number, validityMonths?: number }',
    inputSchema: z.object({
      mode: z.enum(['list', 'create']).default('list'),
      projectName: z.string().optional(),
      developerName: z.string().optional(),
      reraNumber: z.string().optional(),
      mandateType: z.enum(['Sole Selling', 'Exclusive Post-OC', 'Co-Mandate', 'Managed Leasing Desk']).optional(),
      commissionSlabPct: z.number().min(0).max(25).optional(),
      targetUnits: z.number().int().min(1).optional(),
      validityMonths: z.number().int().min(1).max(60).optional()
    }),
    prepare: async (args) => {
      if (args.mode === 'list') {
        return { resolvedArgs: args, previewFields: [{ key: 'mode', label: 'Action', value: 'List active mandates' }], preFlightWarnings: [] };
      }
      if (!args.projectName || !args.developerName) {
        return {
          resolvedArgs: args,
          previewFields: [],
          preFlightWarnings: [],
          missingInfoPrompt: 'To create a developer mandate, please provide both Project Name and Developer Name.'
        };
      }
      return {
        resolvedArgs: args,
        previewFields: [
          { key: 'projectName', label: 'Project', value: args.projectName, editable: true },
          { key: 'developerName', label: 'Developer', value: args.developerName, editable: true },
          { key: 'mandateType', label: 'Type', value: args.mandateType || 'Sole Selling' },
          { key: 'commissionSlabPct', label: 'Commission Slab', value: `${args.commissionSlabPct ?? 2.5}%` },
          { key: 'targetUnits', label: 'Target Units', value: String(args.targetUnits ?? 20) }
        ],
        preFlightWarnings: [],
        title: `Create Mandate: ${args.projectName}`,
        deepLinkTab: 'properties'
      };
    },
    execute: async (args, ctx) => {
      if (args.mode === 'list') {
        const list = await RealEstateMandate.find({ tenantId: ctx.tenantId }).sort({ updatedAt: -1 }).limit(10).lean();
        return {
          success: true,
          summary: `Found ${list.length} developer mandate(s).`,
          deepLinkTab: 'properties',
          data: { mandates: list },
          cards: (list as any[]).map((m) => ({
            title: `${m.projectName} (${m.mandateCode})`,
            subtitle: `${m.developerName} · ${m.mandateType}`,
            badge: m.status,
            deepLinkTab: 'properties',
            metrics: [
              { label: 'Commission', value: `${m.commissionSlabPct}%` },
              { label: 'Sold / Target', value: `${m.unitsSoldCount}/${m.targetUnits}` },
              { label: 'Valid Till', value: formatIndianDate(m.validTo) }
            ]
          }))
        };
      }

      const validFrom = new Date();
      const validTo = new Date();
      validTo.setMonth(validTo.getMonth() + (args.validityMonths || 12));
      const mandateCode = `MND-${Date.now().toString().slice(-5)}`;

      const created = await RealEstateMandate.create({
        tenantId: ctx.tenantId,
        vertical: 'broker_os',
        mandateCode,
        projectId: mandateCode,
        projectName: args.projectName!.trim(),
        developerName: args.developerName!.trim(),
        reraNumber: args.reraNumber,
        mandateType: args.mandateType || 'Sole Selling',
        status: 'Active',
        commissionSlabPct: args.commissionSlabPct ?? 2.5,
        targetUnits: args.targetUnits ?? 20,
        validFrom,
        validTo
      });

      return {
        success: true,
        summary: `Created ${created.mandateType} mandate ${mandateCode} for ${created.projectName} (${created.developerName}) at ${created.commissionSlabPct}%.`,
        affectedModel: 'RealEstateMandate',
        affectedId: String(created._id),
        deepLinkTab: 'properties',
        outputs: { mandateId: String(created._id), mandateCode },
        undo: {
          operation: 'DELETE',
          modelName: 'RealEstateMandate',
          documentId: String(created._id)
        }
      };
    }
  },
  {
    name: 'cobroking.toggle_share',
    domain: 'PROPERTIES_STOCK',
    title: 'Share / Unshare on Co-Broking Pool',
    description: 'Shares or removes a property from the Co-Broking Network with owner contact masking enforced.',
    riskTier: 'T2',
    minRole: 'advisor',
    undoSupported: true,
    deepLinkTab: 'properties',
    handbookHint: '{ propertyQuery: string, share: boolean, splitTerms?: string }',
    inputSchema: z.object({
      propertyQuery: z.string().min(1),
      share: z.boolean(),
      splitTerms: z.string().optional()
    }),
    prepare: async (args, ctx) => {
      const res = await resolveProperty(ctx.tenantId, args.propertyQuery);
      if (res.status === 'AMBIGUOUS') {
        return {
          resolvedArgs: args,
          previewFields: [],
          preFlightWarnings: [],
          disambiguation: {
            fieldKey: 'propertyQuery',
            entityType: 'property',
            prompt: `Multiple properties matched "${args.propertyQuery}". Pick which listing to update:`,
            candidates: res.candidates!
          }
        };
      }
      if (res.status === 'NOT_FOUND') {
        return { resolvedArgs: args, previewFields: [], preFlightWarnings: [], missingInfoPrompt: `Property "${args.propertyQuery}" not found.` };
      }
      const p = res.doc;
      return {
        resolvedArgs: { ...args, propertyQuery: String(p._id) },
        previewFields: [
          { key: 'title', label: 'Listing', value: p.title },
          { key: 'share', label: 'Co-Broking Pool', value: args.share ? 'Shared (Owner Phone Masked)' : 'Private (Removed from Pool)' },
          { key: 'splitTerms', label: 'Split Terms', value: args.splitTerms || p.coBrokingDetails?.splitTerms || '50/50', editable: true }
        ],
        preFlightWarnings: [],
        title: `${args.share ? 'Share' : 'Remove'} Co-Broking: ${p.title}`,
        deepLinkTab: 'properties'
      };
    },
    execute: async (args, ctx) => {
      const res = await resolveProperty(ctx.tenantId, args.propertyQuery);
      if (res.status !== 'FOUND' || !res.doc) return { success: false, summary: 'Property not found.' };
      const before = res.doc;
      await RealEstateProperty.updateOne(
        { _id: before._id, tenantId: ctx.tenantId },
        {
          $set: {
            'coBrokingDetails.isSharedOnNetwork': args.share,
            'coBrokingDetails.splitTerms': args.splitTerms || before.coBrokingDetails?.splitTerms || '50/50',
            'ownerDetails.isMaskedForCoBroking': true
          }
        }
      );
      return {
        success: true,
        summary: `${args.share ? 'Shared' : 'Removed'} "${before.title}" ${args.share ? 'on' : 'from'} the Co-Broking Network (owner contact masked).`,
        affectedModel: 'RealEstateProperty',
        affectedId: String(before._id),
        deepLinkTab: 'properties',
        undo: {
          operation: 'RESTORE',
          modelName: 'RealEstateProperty',
          documentId: String(before._id),
          beforeSnapshot: { coBrokingDetails: before.coBrokingDetails, ownerDetails: before.ownerDetails }
        }
      };
    }
  },
  {
    name: 'imports.stage_or_review',
    domain: 'PROPERTIES_STOCK',
    title: 'Stage WhatsApp Listing to Import Queue',
    description: 'Stages a pasted WhatsApp group listing or partner forward into the Listing Import Review Queue for verification.',
    riskTier: 'T1',
    minRole: 'advisor',
    undoSupported: true,
    deepLinkTab: 'properties',
    handbookHint: '{ title: string, city?: string, community?: string, bedrooms?: number, price: number, carpetAreaSqFt?: number, partnerBrokerName?: string, splitTerms?: string, rawSnippet?: string }',
    inputSchema: z.object({
      title: z.string().min(2),
      city: z.string().optional(),
      community: z.string().optional(),
      bedrooms: z.number().int().min(0).max(20).optional(),
      price: z.union([z.number(), z.string()]),
      carpetAreaSqFt: z.number().min(0).optional(),
      partnerBrokerName: z.string().optional(),
      splitTerms: z.string().optional(),
      rawSnippet: z.string().optional()
    }),
    prepare: async (args) => {
      const priceNum = parseIndianCurrency(args.price) || 0;
      return {
        resolvedArgs: { ...args, price: priceNum },
        previewFields: [
          { key: 'title', label: 'Listing Title', value: args.title, editable: true },
          { key: 'location', label: 'Location', value: `${args.community || 'TBD'}, ${args.city || 'Mumbai'}` },
          { key: 'price', label: 'Price', value: formatINR(priceNum) },
          { key: 'partnerBrokerName', label: 'Partner Broker', value: args.partnerBrokerName || 'WhatsApp Group' }
        ],
        preFlightWarnings: [],
        title: `Stage Import: ${args.title}`,
        deepLinkTab: 'properties'
      };
    },
    execute: async (args, ctx) => {
      const priceNum = parseIndianCurrency(args.price) || 0;
      const created = await RealEstateListingImport.create({
        tenantId: ctx.tenantId,
        vertical: 'broker_os',
        sourceChannel: 'WhatsApp Group',
        rawSnippet: args.rawSnippet,
        title: args.title.trim(),
        city: args.city || 'Mumbai',
        community: args.community || '',
        bedrooms: args.bedrooms ?? 2,
        carpetAreaSqFt: args.carpetAreaSqFt || 0,
        price: priceNum,
        currency: 'INR',
        ownerMasked: true,
        partnerBrokerName: args.partnerBrokerName,
        splitTerms: args.splitTerms || '50/50',
        status: 'Pending Review'
      });

      return {
        success: true,
        summary: `Staged "${created.title}" (${formatINR(created.price)}) into Listing Import Review Queue.`,
        affectedModel: 'RealEstateListingImport',
        affectedId: String(created._id),
        deepLinkTab: 'properties',
        outputs: { importId: String(created._id) },
        undo: {
          operation: 'DELETE',
          modelName: 'RealEstateListingImport',
          documentId: String(created._id)
        }
      };
    }
  }
];
