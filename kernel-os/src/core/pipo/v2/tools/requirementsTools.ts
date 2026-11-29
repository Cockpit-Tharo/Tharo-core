import { z } from 'zod';
import RealEstateBuyerRequirement from '../../../../models/real_estate/RealEstateBuyerRequirement';
import RealEstateProperty from '../../../../models/real_estate/RealEstateProperty';
import { escapeRegex } from '../../../real_estate/realEstateSecurity';
import { BrokerToolDefinition } from '../types';
import { formatINR, maskPhone, parseIndianCurrency } from '../formatters';
import { isStepRef, resolveClient } from '../entityResolver';

export const requirementsTools: BrokerToolDefinition[] = [
  {
    name: 'requirements.list',
    domain: 'REQUIREMENTS_MATCH',
    title: 'List Buyer Requirements',
    description: 'Lists active buyer requirement briefs filtered by client, urgency, intent (Buy/Rent/Invest), or locality.',
    riskTier: 'T0',
    minRole: 'advisor',
    undoSupported: false,
    deepLinkTab: 'leads',
    handbookHint: '{ clientQuery?: string, urgency?: "Hot"|"Warm"|"Exploratory", intent?: "Buy"|"Rent"|"Invest", locality?: string, limit?: number }',
    inputSchema: z.object({
      clientQuery: z.string().optional(),
      urgency: z.enum(['Hot', 'Warm', 'Exploratory']).optional(),
      intent: z.enum(['Buy', 'Rent', 'Invest']).optional(),
      locality: z.string().optional(),
      limit: z.number().int().min(1).max(20).optional()
    }),
    execute: async (args, ctx) => {
      const filter: Record<string, any> = { tenantId: ctx.tenantId };
      if (args.urgency) filter.urgency = args.urgency;
      if (args.intent) filter.intent = args.intent;
      if (args.locality) filter.preferredLocations = new RegExp(escapeRegex(args.locality), 'i');
      if (args.clientQuery) {
        const rx = new RegExp(escapeRegex(args.clientQuery), 'i');
        filter.$or = [{ contactName: rx }, { contactPhone: rx }, { title: rx }];
      }

      const items = await RealEstateBuyerRequirement.find(filter)
        .sort({ updatedAt: -1 })
        .limit(args.limit || 8)
        .lean();

      return {
        success: true,
        summary:
          items.length > 0
            ? `Found ${items.length} buyer requirement brief(s).`
            : 'No buyer requirement briefs matched those filters.',
        deepLinkTab: 'leads',
        data: { items },
        outputs: items[0] ? { requirementId: String((items[0] as any)._id) } : {},
        cards: (items as any[]).map((r) => ({
          title: r.title,
          subtitle: `${r.contactName} · ${r.preferredLocations?.join(', ') || r.preferredCity || 'Flexible'}`,
          badge: `${r.urgency} · ${r.status}`,
          deepLinkTab: 'leads',
          metrics: [
            { label: 'Budget', value: `${formatINR(r.budgetMin)} – ${formatINR(r.budgetMax)}` },
            { label: 'Config', value: r.bhkConfig || r.propertyTypes?.join(', ') || r.intent }
          ]
        }))
      };
    }
  },
  {
    name: 'requirements.create',
    domain: 'REQUIREMENTS_MATCH',
    title: 'Create Buyer Requirement Brief',
    description: 'Creates a structured Indian buyer requirement brief linked to a client (supports {{step_1.clientId}} chaining!).',
    riskTier: 'T1',
    minRole: 'advisor',
    undoSupported: true,
    deepLinkTab: 'leads',
    handbookHint: '{ clientQuery: string, title?: string, intent?: "Buy"|"Rent"|"Invest", bhkConfig?: string, propertyTypes?: string[], budgetMin?: number, budgetMax?: number, preferredLocations?: string[], preferredCity?: string, possessionTimeline?: "Immediate"|"Within 6 Months"|"Within 1 Year"|"1-3 Years"|"Under Construction"|"Flexible", fundingMode?: "Home Loan"|"Self Funded"|"Loan + Self"|"Investor / Syndicate", urgency?: "Hot"|"Warm"|"Exploratory", notes?: string }',
    inputSchema: z.object({
      clientQuery: z.string().min(1),
      title: z.string().optional(),
      intent: z.enum(['Buy', 'Rent', 'Invest']).optional(),
      bhkConfig: z.string().optional(),
      propertyTypes: z.array(z.string()).optional(),
      budgetMin: z.union([z.number(), z.string()]).optional(),
      budgetMax: z.union([z.number(), z.string()]).optional(),
      preferredLocations: z.array(z.string()).optional(),
      preferredCity: z.string().optional(),
      possessionTimeline: z
        .enum(['Immediate', 'Within 6 Months', 'Within 1 Year', '1-3 Years', 'Under Construction', 'Flexible'])
        .optional(),
      fundingMode: z.enum(['Home Loan', 'Self Funded', 'Loan + Self', 'Investor / Syndicate']).optional(),
      urgency: z.enum(['Hot', 'Warm', 'Exploratory']).optional(),
      notes: z.string().optional()
    }),
    prepare: async (args, ctx) => {
      const res = await resolveClient(ctx.tenantId, args.clientQuery);
      if (res.status === 'AMBIGUOUS') {
        return {
          resolvedArgs: args,
          previewFields: [],
          preFlightWarnings: [],
          disambiguation: {
            fieldKey: 'clientQuery',
            entityType: 'client',
            prompt: `Multiple clients matched "${args.clientQuery}". Which buyer is this requirement for?`,
            candidates: res.candidates!
          }
        };
      }
      if (res.status === 'NOT_FOUND') {
        return {
          resolvedArgs: args,
          previewFields: [],
          preFlightWarnings: [],
          missingInfoPrompt: `Client "${args.clientQuery}" was not found. Create the client first or mention their exact name.`
        };
      }

      const bMin = parseIndianCurrency(args.budgetMin) ?? 0;
      const bMax = parseIndianCurrency(args.budgetMax) ?? bMin;
      const computedTitle =
        args.title ||
        `${args.bhkConfig || args.propertyTypes?.[0] || 'Property'} in ${args.preferredLocations?.[0] || args.preferredCity || 'Preferred Area'}`;

      return {
        resolvedArgs: {
          ...args,
          clientQuery: res.status === 'FOUND' ? String(res.doc._id) : args.clientQuery,
          title: computedTitle,
          budgetMin: bMin,
          budgetMax: bMax
        },
        previewFields: [
          { key: 'clientName', label: 'Client', value: isStepRef(args.clientQuery) ? 'From earlier step' : res.doc.name },
          { key: 'title', label: 'Brief Title', value: computedTitle, editable: true },
          { key: 'intent', label: 'Intent', value: args.intent || 'Buy' },
          ...(bMax > 0 ? [{ key: 'budgetMax', label: 'Budget', value: bMin && bMin !== bMax ? `${formatINR(bMin)} – ${formatINR(bMax)}` : formatINR(bMax) }] : []),
          ...(args.preferredLocations?.length ? [{ key: 'preferredLocations', label: 'Locations', value: args.preferredLocations.join(', ') }] : []),
          { key: 'urgency', label: 'Urgency', value: args.urgency || 'Warm' }
        ],
        preFlightWarnings: [],
        title: `Add Requirement: ${computedTitle}`,
        deepLinkTab: 'leads'
      };
    },
    execute: async (args, ctx) => {
      const res = await resolveClient(ctx.tenantId, args.clientQuery);
      if (res.status !== 'FOUND' || !res.doc) return { success: false, summary: 'Client not found for requirement.' };
      const client = res.doc;
      const bMin = parseIndianCurrency(args.budgetMin) ?? client.budgetMin ?? 0;
      const bMax = parseIndianCurrency(args.budgetMax) ?? client.budgetMax ?? bMin;

      const created = await RealEstateBuyerRequirement.create({
        tenantId: ctx.tenantId,
        vertical: 'broker_os',
        leadId: String(client._id),
        contactName: client.name,
        contactPhone: client.phone,
        title:
          args.title ||
          `${args.bhkConfig || 'Property'} in ${args.preferredLocations?.[0] || args.preferredCity || 'Mumbai'}`,
        intent: args.intent || 'Buy',
        propertyTypes: args.propertyTypes?.length ? args.propertyTypes : ['Apartment'],
        bhkConfig: args.bhkConfig,
        budgetMin: bMin,
        budgetMax: bMax,
        currency: 'INR',
        preferredLocations: args.preferredLocations || [],
        preferredCity: args.preferredCity,
        possessionTimeline: args.possessionTimeline || 'Flexible',
        fundingMode: args.fundingMode || 'Loan + Self',
        urgency: args.urgency || 'Warm',
        status: 'Active',
        assignedAgentId: ctx.userId,
        assignedAgentName: ctx.userName || 'Advisor',
        notes: args.notes
      });

      return {
        success: true,
        summary: `Added requirement "${created.title}" for ${client.name}${bMax ? ` (${formatINR(bMax)})` : ''}.`,
        affectedModel: 'RealEstateBuyerRequirement',
        affectedId: String(created._id),
        deepLinkTab: 'leads',
        outputs: {
          requirementId: String(created._id),
          clientId: String(client._id),
          clientName: client.name
        },
        undo: {
          operation: 'DELETE',
          modelName: 'RealEstateBuyerRequirement',
          documentId: String(created._id)
        }
      };
    }
  },
  {
    name: 'requirements.update_status',
    domain: 'REQUIREMENTS_MATCH',
    title: 'Update Requirement Status',
    description: 'Changes a buyer requirement status to Active, Matched, Visited, Closed, or Paused.',
    riskTier: 'T1',
    minRole: 'advisor',
    undoSupported: true,
    deepLinkTab: 'leads',
    handbookHint: '{ clientOrTitleQuery: string, status: "Active"|"Matched"|"Visited"|"Closed"|"Paused" }',
    inputSchema: z.object({
      clientOrTitleQuery: z.string().min(1),
      status: z.enum(['Active', 'Matched', 'Visited', 'Closed', 'Paused'])
    }),
    prepare: async (args, ctx) => {
      const rx = new RegExp(escapeRegex(args.clientOrTitleQuery), 'i');
      const reqs = await RealEstateBuyerRequirement.find({
        tenantId: ctx.tenantId,
        $or: [{ contactName: rx }, { title: rx }, { leadId: args.clientOrTitleQuery }]
      })
        .sort({ updatedAt: -1 })
        .limit(5)
        .lean();
      if (reqs.length === 0) {
        return {
          resolvedArgs: args,
          previewFields: [],
          preFlightWarnings: [],
          missingInfoPrompt: `No buyer requirement found matching "${args.clientOrTitleQuery}".`
        };
      }
      if (reqs.length > 1) {
        return {
          resolvedArgs: args,
          previewFields: [],
          preFlightWarnings: [],
          disambiguation: {
            fieldKey: 'clientOrTitleQuery',
            entityType: 'requirement',
            prompt: 'Multiple buyer briefs matched. Select which one to update:',
            candidates: (reqs as any[]).map((r) => ({
              id: String(r._id),
              label: r.title,
              subtitle: `${r.contactName} · ${r.status} · ${formatINR(r.budgetMax)}`
            }))
          }
        };
      }
      const doc = reqs[0] as any;
      return {
        resolvedArgs: { ...args, requirementId: String(doc._id) },
        previewFields: [
          { key: 'title', label: 'Brief', value: `${doc.title} (${doc.contactName})` },
          { key: 'status', label: 'Status', previousValue: doc.status, value: args.status }
        ],
        preFlightWarnings: [],
        title: `Update Brief Status: ${doc.contactName}`,
        deepLinkTab: 'leads'
      };
    },
    execute: async (args, ctx) => {
      const doc = (await RealEstateBuyerRequirement.findOne({ _id: args.requirementId, tenantId: ctx.tenantId }).lean()) as any;
      if (!doc) return { success: false, summary: 'Requirement not found.' };
      await RealEstateBuyerRequirement.updateOne({ _id: doc._id, tenantId: ctx.tenantId }, { $set: { status: args.status } });
      return {
        success: true,
        summary: `Updated "${doc.title}" status from ${doc.status} to ${args.status}.`,
        affectedModel: 'RealEstateBuyerRequirement',
        affectedId: String(doc._id),
        deepLinkTab: 'leads',
        outputs: { requirementId: String(doc._id) },
        undo: {
          operation: 'RESTORE',
          modelName: 'RealEstateBuyerRequirement',
          documentId: String(doc._id),
          beforeSnapshot: { status: doc.status }
        }
      };
    }
  },
  {
    name: 'requirements.match_inventory',
    domain: 'REQUIREMENTS_MATCH',
    title: 'Match Inventory to Buyer',
    description: 'Deterministically scores & matches active Indian brokerage inventory against a buyer brief or criteria (budget, BHK, locality).',
    riskTier: 'T0',
    minRole: 'advisor',
    undoSupported: false,
    deepLinkTab: 'properties',
    handbookHint: '{ clientQuery?: string, budgetMax?: number, bhk?: number, locality?: string, listingType?: "Sale"|"Rent"|"Off-Plan", limit?: number }',
    inputSchema: z.object({
      clientQuery: z.string().optional(),
      budgetMax: z.union([z.number(), z.string()]).optional(),
      bhk: z.number().int().min(0).max(15).optional(),
      locality: z.string().optional(),
      listingType: z.enum(['Sale', 'Rent', 'Off-Plan']).optional(),
      limit: z.number().int().min(1).max(10).optional()
    }),
    execute: async (args, ctx) => {
      let targetBudget = parseIndianCurrency(args.budgetMax) || 0;
      let targetBhk = args.bhk;
      let targetLocality = args.locality || '';
      let targetLabel = 'criteria';

      if (args.clientQuery && !isStepRef(args.clientQuery)) {
        const clientRes = await resolveClient(ctx.tenantId, args.clientQuery);
        if (clientRes.status === 'FOUND' && clientRes.doc) {
          targetLabel = clientRes.doc.name;
          const brief = (await RealEstateBuyerRequirement.findOne({
            tenantId: ctx.tenantId,
            leadId: String(clientRes.doc._id),
            status: { $ne: 'Closed' }
          })
            .sort({ updatedAt: -1 })
            .lean()) as any;
          if (brief) {
            if (!targetBudget && brief.budgetMax) targetBudget = brief.budgetMax;
            if (!targetLocality && brief.preferredLocations?.[0]) targetLocality = brief.preferredLocations[0];
            if (targetBhk === undefined && brief.bhkConfig) {
              const m = String(brief.bhkConfig).match(/(\d+)/);
              if (m) targetBhk = parseInt(m[1], 10);
            }
          } else {
            if (!targetBudget && clientRes.doc.budgetMax) targetBudget = clientRes.doc.budgetMax;
            if (!targetLocality && clientRes.doc.preferredLocations?.[0]) targetLocality = clientRes.doc.preferredLocations[0];
          }
        }
      }

      const props = (await RealEstateProperty.find({
        tenantId: ctx.tenantId,
        status: 'Active',
        ...(args.listingType ? { listingType: args.listingType } : {})
      })
        .limit(60)
        .lean()) as any[];

      const scored = props
        .map((p) => {
          let score = 40;
          if (targetLocality) {
            const locLower = targetLocality.toLowerCase();
            const haystack = `${p.community || ''} ${p.city || ''} ${p.address || ''} ${p.title || ''}`.toLowerCase();
            if (haystack.includes(locLower)) score += 30;
          }
          if (targetBudget > 0 && p.price > 0) {
            if (p.price <= targetBudget * 1.1 && p.price >= targetBudget * 0.65) score += 20;
            else if (p.price <= targetBudget * 1.2) score += 10;
          }
          if (targetBhk !== undefined && p.bedrooms === targetBhk) score += 10;
          return { prop: p, score: Math.min(100, score) };
        })
        .sort((a, b) => b.score - a.score)
        .slice(0, args.limit || 5);

      return {
        success: true,
        summary:
          scored.length > 0
            ? `Found ${scored.length} best-matching active propert${scored.length > 1 ? 'ies' : 'y'} for ${targetLabel}.`
            : `No active properties in inventory matched ${targetLabel}.`,
        deepLinkTab: 'properties',
        outputs: scored[0]
          ? {
              topPropertyId: String(scored[0].prop._id),
              propertyId: String(scored[0].prop._id),
              propertyTitle: scored[0].prop.title,
              matches: scored.map((s) => ({ propertyId: String(s.prop._id), title: s.prop.title, score: s.score }))
            }
          : {},
        data: { matches: scored },
        cards: scored.map(({ prop, score }) => ({
          title: prop.title,
          subtitle: `${prop.community || prop.city} · ${prop.bedrooms} BHK ${prop.propertyType}${prop.ownerDetails?.isMaskedForCoBroking ? ` · Owner ${maskPhone(prop.ownerDetails.phone)}` : ''}`,
          badge: `${score}% Match`,
          deepLinkTab: 'properties',
          entityId: String(prop._id),
          metrics: [
            { label: 'Price', value: formatINR(prop.price) },
            { label: 'Area', value: `${prop.carpetAreaSqFt || prop.builtUpAreaSqFt || 0} sq.ft` }
          ]
        }))
      };
    }
  }
];
