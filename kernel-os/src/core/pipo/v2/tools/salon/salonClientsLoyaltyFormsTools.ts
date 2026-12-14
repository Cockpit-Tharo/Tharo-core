import mongoose from 'mongoose';
import { z } from 'zod';
import SalonClient from '../../../../../models/salon/SalonClient';
import SalonPackageTemplate from '../../../../../models/salon/SalonPackage';
import { SalonFormSubmission } from '../../../../../models/salon/SalonDigitalForm';
import Customer from '../../../../messaging/Customer';
import { escapeRegex } from '../../../../real_estate/realEstateSecurity';
import { buildSalonFilter, normalizeSalonBranchId } from '../../../../salon/salonHelpers';
import { syncSalonClientToCustomer } from '../../../../salon/salonCustomerSyncService';
import { BrokerToolDefinition } from '../../types';
import { formatINR, isValidIndianPhoneInput, normalizeIndianPhone } from '../../formatters';
import { resolveSalonClient } from '../../salonEntityResolver';

export const salonClientsLoyaltyFormsTools: BrokerToolDefinition[] = [
  {
    name: 'salon.clients.search',
    vertical: 'salon',
    domain: 'SALON_CLIENTS',
    title: 'Search Salon Clients',
    description: 'Searches salon clients by name, phone, segment (VIP/Regular/New/At-Risk/Inactive), or membership tier.',
    riskTier: 'T0',
    minRole: 'advisor',
    undoSupported: false,
    deepLinkTab: 'clients',
    handbookHint: '{ query?: string, segment?: "VIP"|"Regular"|"New"|"At-Risk"|"Inactive", membershipTier?: "None"|"Silver"|"Gold"|"Platinum", limit?: number }',
    inputSchema: z.object({
      query: z.string().optional(),
      segment: z.enum(['VIP', 'Regular', 'New', 'At-Risk', 'Inactive']).optional(),
      membershipTier: z.enum(['None', 'Silver', 'Gold', 'Platinum']).optional(),
      limit: z.number().int().min(1).max(25).optional()
    }),
    execute: async (args, ctx) => {
      const extra: Record<string, any> = {};
      if (args.segment) extra.segment = args.segment;
      if (args.membershipTier) extra.membershipTier = args.membershipTier;
      const rx = args.query ? new RegExp(escapeRegex(args.query.trim()), 'i') : null;
      const filter = await buildSalonFilter(ctx.tenantId, {
        extra,
        searchOr: rx ? [{ name: rx }, { phone: rx }, { email: rx }, { preferredStylist: rx }] : undefined
      });

      const clients = await SalonClient.find(filter)
        .sort({ totalVisits: -1, updatedAt: -1 })
        .limit(args.limit || 10)
        .lean();

      return {
        success: true,
        summary:
          clients.length > 0
            ? `Found ${clients.length} salon client(s).`
            : 'No salon clients matched that search.',
        deepLinkTab: 'clients',
        data: { count: clients.length, clients },
        outputs: clients[0]
          ? { clientId: String((clients[0] as any)._id), clientName: (clients[0] as any).name }
          : {},
        cards: (clients as any[]).map((c) => ({
          title: c.name,
          subtitle: `${c.phone}${c.preferredStylist ? ` · Stylist: ${c.preferredStylist}` : ''}`,
          badge: `${c.segment || 'New'}${c.membershipTier && c.membershipTier !== 'None' ? ` · ${c.membershipTier}` : ''}`,
          deepLinkTab: 'clients',
          entityId: String(c._id),
          metrics: [
            { label: 'Visits / Spend', value: `${c.totalVisits ?? 0} / ${formatINR(c.totalSpent)}` },
            { label: 'Loyalty Points', value: String(c.loyaltyPoints ?? 0) }
          ]
        }))
      };
    }
  },
  {
    name: 'salon.clients.create',
    vertical: 'salon',
    domain: 'SALON_CLIENTS',
    title: 'Add Salon Client',
    description: 'Creates a new Salon Client profile (requires genuine 10-digit Indian phone number).',
    riskTier: 'T1',
    minRole: 'advisor',
    undoSupported: true,
    deepLinkTab: 'clients',
    handbookHint:
      '{ name: string, phone: string, email?: string, gender?: "female"|"male"|"other", segment?: "VIP"|"Regular"|"New"|"At-Risk", preferredStylist?: string, notes?: string }',
    inputSchema: z.object({
      name: z.string().min(1),
      phone: z.string().min(6),
      email: z.string().optional(),
      gender: z.enum(['female', 'male', 'other']).optional(),
      segment: z.enum(['VIP', 'Regular', 'New', 'At-Risk', 'Inactive']).optional(),
      preferredStylist: z.string().optional(),
      notes: z.string().optional()
    }),
    prepare: async (args, ctx) => {
      if (!isValidIndianPhoneInput(args.phone)) {
        return {
          resolvedArgs: args,
          previewFields: [],
          preFlightWarnings: [],
          missingInfoPrompt: `Please provide a genuine 10-digit Indian mobile number (+91) for ${args.name}.`,
          missingFields: ['phone'],
          quickReplies: ['No, cancel']
        };
      }
      const phone = normalizeIndianPhone(args.phone);
      const existing = await SalonClient.findOne(
        await buildSalonFilter(ctx.tenantId, {
          extra: { phone: { $regex: escapeRegex(phone.slice(-10)), $options: 'i' } }
        })
      ).lean();

      const warnings: string[] = [];
      if (existing) {
        warnings.push(`Client ${(existing as any).name} (${(existing as any).phone}) already exists; confirming will link/update.`);
      }

      return {
        resolvedArgs: { ...args, phone, existingId: existing ? String((existing as any)._id) : undefined },
        previewFields: [
          { key: 'name', label: 'Client Name', value: args.name.trim(), editable: true },
          { key: 'phone', label: 'WhatsApp Mobile', value: phone, editable: true },
          { key: 'segment', label: 'Segment', value: args.segment || 'New' },
          ...(args.preferredStylist ? [{ key: 'preferredStylist', label: 'Preferred Stylist', value: args.preferredStylist }] : [])
        ],
        preFlightWarnings: warnings,
        title: `Add Salon Client: ${args.name.trim()}`,
        deepLinkTab: 'clients'
      };
    },
    execute: async (args, ctx) => {
      const branchId = normalizeSalonBranchId(ctx.branchId);
      const phone = normalizeIndianPhone(args.phone);

      if (args.existingId) {
        const existing = await SalonClient.findOne(
          await buildSalonFilter(ctx.tenantId, { extra: { _id: args.existingId } })
        );
        if (existing) {
          return {
            success: true,
            summary: `Linked existing salon client ${existing.name} (${existing.phone}).`,
            affectedModel: 'SalonClient',
            affectedId: String(existing._id),
            deepLinkTab: 'clients',
            outputs: {
              clientId: String(existing._id),
              clientName: existing.name,
              clientPhone: existing.phone
            },
            undo: { operation: 'NONE' }
          };
        }
      }

      const segment = args.segment || 'New';
      const client = await SalonClient.create({
        tenantId: ctx.tenantId,
        branchId,
        name: args.name.trim(),
        phone,
        email: args.email?.trim(),
        gender: args.gender || 'female',
        segment,
        membershipTier: segment === 'VIP' ? 'Gold' : 'None',
        preferredStylist: args.preferredStylist,
        generalNotes: args.notes || 'Added via Pipo AI',
        tags: ['#pipo-ai', segment],
        loyaltyPoints: 0,
        walletBalance: 0,
        totalVisits: 0,
        totalSpent: 0
      });

      if (mongoose.Types.ObjectId.isValid(ctx.tenantId)) {
        await syncSalonClientToCustomer(client, { branchId }).catch(() => null);
      }

      return {
        success: true,
        summary: `Added ${segment} salon client ${client.name} (${client.phone}).`,
        affectedModel: 'SalonClient',
        affectedId: String(client._id),
        deepLinkTab: 'clients',
        outputs: {
          clientId: String(client._id),
          clientName: client.name,
          clientPhone: client.phone
        },
        undo: { operation: 'DELETE', modelName: 'SalonClient', documentId: String(client._id) }
      };
    }
  },
  {
    name: 'salon.clients.update_profile_or_note',
    vertical: 'salon',
    domain: 'SALON_CLIENTS',
    title: 'Update Client Note / Formula / Segment',
    description: 'Updates hair color formula notes, patch-test alerts, general notes, preferred stylist, or VIP segment on a Salon Client.',
    riskTier: 'T1',
    minRole: 'advisor',
    undoSupported: true,
    deepLinkTab: 'clients',
    handbookHint:
      '{ clientQuery: string, note?: string, colorFormulaNotes?: string, patchTestAlert?: string, segment?: "VIP"|"Regular"|"New"|"At-Risk"|"Inactive", preferredStylist?: string }',
    inputSchema: z.object({
      clientQuery: z.string().min(1),
      note: z.string().optional(),
      colorFormulaNotes: z.string().optional(),
      patchTestAlert: z.string().optional(),
      segment: z.enum(['VIP', 'Regular', 'New', 'At-Risk', 'Inactive']).optional(),
      preferredStylist: z.string().optional()
    }),
    prepare: async (args, ctx) => {
      const cRes = await resolveSalonClient(ctx.tenantId, ctx.branchId, args.clientQuery);
      if (cRes.status === 'DEFERRED_REF') {
        return {
          resolvedArgs: args,
          previewFields: [
            { key: 'clientName', label: 'Client', value: `Linked from previous step (${args.clientQuery})` },
            ...(args.segment ? [{ key: 'segment', label: 'Segment', value: args.segment }] : []),
            ...(args.colorFormulaNotes ? [{ key: 'colorFormulaNotes', label: 'Color Formula', value: args.colorFormulaNotes, editable: true }] : []),
            ...(args.patchTestAlert ? [{ key: 'patchTestAlert', label: 'Patch Test Alert', value: args.patchTestAlert, editable: true }] : []),
            ...(args.note ? [{ key: 'note', label: 'Note', value: args.note, editable: true }] : [])
          ],
          preFlightWarnings: [],
          title: 'Update Client Profile',
          deepLinkTab: 'clients'
        };
      }
      if (cRes.status === 'AMBIGUOUS') {
        return {
          resolvedArgs: args,
          previewFields: [],
          preFlightWarnings: [],
          disambiguation: {
            fieldKey: 'clientQuery',
            entityType: 'salon_client',
            prompt: `Multiple clients matched "${args.clientQuery}". Select client:`,
            candidates: cRes.candidates!
          }
        };
      }
      if (cRes.status === 'NOT_FOUND') {
        return {
          resolvedArgs: args,
          previewFields: [],
          preFlightWarnings: [],
          missingInfoPrompt: `No salon client matched "${args.clientQuery}".`
        };
      }
      const client: any = cRes.doc;
      return {
        resolvedArgs: { ...args, resolvedClientId: String(client._id) },
        previewFields: [
          { key: 'clientName', label: 'Client', value: client.name },
          ...(args.segment ? [{ key: 'segment', label: 'Segment', value: args.segment, previousValue: client.segment }] : []),
          ...(args.colorFormulaNotes ? [{ key: 'colorFormulaNotes', label: 'Color Formula', value: args.colorFormulaNotes, editable: true }] : []),
          ...(args.patchTestAlert ? [{ key: 'patchTestAlert', label: 'Patch Test Alert', value: args.patchTestAlert, editable: true }] : []),
          ...(args.note ? [{ key: 'note', label: 'Note', value: args.note, editable: true }] : [])
        ],
        preFlightWarnings: [],
        title: `Update Client: ${client.name}`,
        deepLinkTab: 'clients'
      };
    },
    execute: async (args, ctx) => {
      const id = args.resolvedClientId || args.clientQuery;
      const client = await SalonClient.findOne(
        await buildSalonFilter(ctx.tenantId, { extra: { _id: id } })
      );
      if (!client) return { success: false, summary: 'Salon client not found.' };

      const beforeSnapshot = {
        segment: client.segment,
        preferredStylist: client.preferredStylist,
        colorFormulaNotes: client.colorFormulaNotes,
        patchTestAlert: client.patchTestAlert,
        generalNotes: client.generalNotes
      };

      if (args.segment) client.segment = args.segment;
      if (args.preferredStylist) client.preferredStylist = args.preferredStylist;
      if (args.colorFormulaNotes) client.colorFormulaNotes = args.colorFormulaNotes;
      if (args.patchTestAlert) client.patchTestAlert = args.patchTestAlert;
      if (args.note) {
        client.generalNotes = client.generalNotes ? `${client.generalNotes}\n• ${args.note}` : args.note;
      }
      await client.save();
      await syncSalonClientToCustomer(client, { branchId: client.branchId || ctx.branchId }).catch(() => null);

      return {
        success: true,
        summary: `Updated salon profile for ${client.name}.`,
        affectedModel: 'SalonClient',
        affectedId: String(client._id),
        deepLinkTab: 'clients',
        outputs: { clientId: String(client._id), clientName: client.name },
        undo: { operation: 'RESTORE', modelName: 'SalonClient', documentId: String(client._id), beforeSnapshot }
      };
    }
  },
  {
    name: 'salon.loyalty.summary',
    vertical: 'salon',
    domain: 'SALON_LOYALTY_FORMS',
    title: 'Loyalty Members Summary',
    description: 'Lists top loyalty clients, points balances, membership tiers, and active package passes.',
    riskTier: 'T0',
    minRole: 'advisor',
    undoSupported: false,
    deepLinkTab: 'loyalty',
    handbookHint: '{ tier?: "Silver"|"Gold"|"Platinum", limit?: number }',
    inputSchema: z.object({
      tier: z.enum(['Silver', 'Gold', 'Platinum']).optional(),
      limit: z.number().int().min(1).max(20).optional()
    }),
    execute: async (args, ctx) => {
      const extra: Record<string, any> = args.tier
        ? { membershipTier: args.tier }
        : { $or: [{ loyaltyPoints: { $gt: 0 } }, { membershipTier: { $ne: 'None' } }] };

      const members = await SalonClient.find(
        await buildSalonFilter(ctx.tenantId, { extra })
      )
        .sort({ loyaltyPoints: -1, totalSpent: -1 })
        .limit(args.limit || 8)
        .lean();

      return {
        success: true,
        summary:
          members.length > 0
            ? `Showing top ${members.length} loyalty member(s).`
            : 'No enrolled loyalty members found yet.',
        deepLinkTab: 'loyalty',
        cards: (members as any[]).map((m) => ({
          title: m.name,
          subtitle: `${m.phone} · Active Packages: ${(m.packages || []).filter((p: any) => p.isActive).length}`,
          badge: m.membershipTier && m.membershipTier !== 'None' ? m.membershipTier : 'MEMBER',
          deepLinkTab: 'loyalty',
          entityId: String(m._id),
          metrics: [
            { label: 'Points', value: String(m.loyaltyPoints ?? 0) },
            { label: 'Total Spent', value: formatINR(m.totalSpent) }
          ]
        }))
      };
    }
  },
  {
    name: 'salon.loyalty.adjust_points',
    vertical: 'salon',
    domain: 'SALON_LOYALTY_FORMS',
    title: 'Adjust Client Loyalty Points',
    description: 'Adds or deducts loyalty points on a Salon Client.',
    riskTier: 'T2',
    minRole: 'manager',
    undoSupported: true,
    deepLinkTab: 'loyalty',
    handbookHint: '{ clientQuery: string, deltaPoints: number, reason?: string }',
    inputSchema: z.object({
      clientQuery: z.string().min(1),
      deltaPoints: z.number().int().refine((n) => n !== 0, 'Points delta cannot be 0'),
      reason: z.string().optional()
    }),
    prepare: async (args, ctx) => {
      const cRes = await resolveSalonClient(ctx.tenantId, ctx.branchId, args.clientQuery);
      if (cRes.status === 'DEFERRED_REF') {
        return {
          resolvedArgs: args,
          previewFields: [
            { key: 'clientName', label: 'Client', value: `Linked from previous step (${args.clientQuery})` },
            { key: 'deltaPoints', label: 'Points Change', value: `${args.deltaPoints > 0 ? '+' : ''}${args.deltaPoints}` },
            { key: 'balanceAfter', label: 'New Balance', value: 'Calculated after previous step' }
          ],
          preFlightWarnings: [],
          title: 'Adjust Loyalty Points',
          deepLinkTab: 'loyalty'
        };
      }
      if (cRes.status === 'AMBIGUOUS') {
        return {
          resolvedArgs: args,
          previewFields: [],
          preFlightWarnings: [],
          disambiguation: {
            fieldKey: 'clientQuery',
            entityType: 'salon_client',
            prompt: `Multiple clients matched "${args.clientQuery}". Select client:`,
            candidates: cRes.candidates!
          }
        };
      }
      if (cRes.status === 'NOT_FOUND') {
        return {
          resolvedArgs: args,
          previewFields: [],
          preFlightWarnings: [],
          missingInfoPrompt: `No salon client matched "${args.clientQuery}".`
        };
      }
      const client: any = cRes.doc;
      const after = Math.max(0, Number(client.loyaltyPoints || 0) + args.deltaPoints);
      return {
        resolvedArgs: { ...args, resolvedClientId: String(client._id) },
        previewFields: [
          { key: 'clientName', label: 'Client', value: client.name },
          { key: 'deltaPoints', label: 'Points Change', value: `${args.deltaPoints > 0 ? '+' : ''}${args.deltaPoints}` },
          { key: 'balanceAfter', label: 'New Balance', value: `${after} pts (was ${client.loyaltyPoints || 0})` }
        ],
        preFlightWarnings: [],
        title: `Adjust Loyalty Points: ${client.name}`,
        deepLinkTab: 'loyalty'
      };
    },
    execute: async (args, ctx) => {
      const client = await SalonClient.findOne(
        await buildSalonFilter(ctx.tenantId, {
          extra: { _id: args.resolvedClientId || args.clientQuery }
        })
      );
      if (!client) return { success: false, summary: 'Salon client not found.' };
      const beforeSnapshot = { loyaltyPoints: client.loyaltyPoints };
      client.loyaltyPoints = Math.max(0, Number(client.loyaltyPoints || 0) + args.deltaPoints);
      await client.save();

      return {
        success: true,
        summary: `Updated ${client.name}'s loyalty balance to ${client.loyaltyPoints} pts (${args.deltaPoints > 0 ? '+' : ''}${args.deltaPoints}).`,
        affectedModel: 'SalonClient',
        affectedId: String(client._id),
        deepLinkTab: 'loyalty',
        outputs: { clientId: String(client._id), loyaltyPoints: client.loyaltyPoints },
        undo: { operation: 'RESTORE', modelName: 'SalonClient', documentId: String(client._id), beforeSnapshot }
      };
    }
  },
  {
    name: 'salon.loyalty.update_tier',
    vertical: 'salon',
    domain: 'SALON_LOYALTY_FORMS',
    title: 'Update Loyalty Membership Tier',
    description: 'Updates a Salon Client membership tier (None, Silver, Gold, Platinum).',
    riskTier: 'T2',
    minRole: 'manager',
    undoSupported: true,
    deepLinkTab: 'loyalty',
    handbookHint: '{ clientQuery: string, membershipTier: "None"|"Silver"|"Gold"|"Platinum" }',
    inputSchema: z.object({
      clientQuery: z.string().min(1),
      membershipTier: z.enum(['None', 'Silver', 'Gold', 'Platinum'])
    }),
    prepare: async (args, ctx) => {
      const cRes = await resolveSalonClient(ctx.tenantId, ctx.branchId, args.clientQuery);
      if (cRes.status === 'DEFERRED_REF') {
        return {
          resolvedArgs: args,
          previewFields: [
            { key: 'clientName', label: 'Client', value: `Linked from previous step (${args.clientQuery})` },
            { key: 'membershipTier', label: 'Tier', value: args.membershipTier }
          ],
          preFlightWarnings: [],
          title: `Update Tier -> ${args.membershipTier}`,
          deepLinkTab: 'loyalty'
        };
      }
      if (cRes.status === 'AMBIGUOUS') {
        return {
          resolvedArgs: args,
          previewFields: [],
          preFlightWarnings: [],
          disambiguation: {
            fieldKey: 'clientQuery',
            entityType: 'salon_client',
            prompt: `Multiple clients matched "${args.clientQuery}". Select client:`,
            candidates: cRes.candidates!
          }
        };
      }
      if (cRes.status === 'NOT_FOUND') {
        return { resolvedArgs: args, previewFields: [], preFlightWarnings: [], missingInfoPrompt: `Client "${args.clientQuery}" not found.` };
      }
      const client: any = cRes.doc;
      return {
        resolvedArgs: { ...args, resolvedClientId: String(client._id) },
        previewFields: [
          { key: 'clientName', label: 'Client', value: client.name },
          { key: 'membershipTier', label: 'Tier', value: args.membershipTier, previousValue: client.membershipTier || 'None' }
        ],
        preFlightWarnings: [],
        title: `Update Tier: ${client.name} -> ${args.membershipTier}`,
        deepLinkTab: 'loyalty'
      };
    },
    execute: async (args, ctx) => {
      const client = await SalonClient.findOne(
        await buildSalonFilter(ctx.tenantId, {
          extra: { _id: args.resolvedClientId || args.clientQuery }
        })
      );
      if (!client) return { success: false, summary: 'Salon client not found.' };
      const beforeSnapshot = { membershipTier: client.membershipTier };
      client.membershipTier = args.membershipTier;
      await client.save();
      return {
        success: true,
        summary: `Updated ${client.name}'s membership tier to ${args.membershipTier}.`,
        affectedModel: 'SalonClient',
        affectedId: String(client._id),
        deepLinkTab: 'loyalty',
        undo: { operation: 'RESTORE', modelName: 'SalonClient', documentId: String(client._id), beforeSnapshot }
      };
    }
  },
  {
    name: 'salon.packages.list',
    vertical: 'salon',
    domain: 'SALON_LOYALTY_FORMS',
    title: 'List Prepaid Package Passes',
    description: 'Lists active prepaid Salon Package templates with sessions count, validity, and savings.',
    riskTier: 'T0',
    minRole: 'advisor',
    undoSupported: false,
    deepLinkTab: 'loyalty',
    handbookHint: '{ limit?: number }',
    inputSchema: z.object({ limit: z.number().int().min(1).max(20).optional() }),
    execute: async (args, ctx) => {
      const list = await SalonPackageTemplate.find(
        await buildSalonFilter(ctx.tenantId, { branchId: ctx.branchId, extra: { isActive: true } })
      )
        .sort({ price: 1 })
        .limit(args.limit || 10)
        .lean();

      return {
        success: true,
        summary: list.length > 0 ? `Found ${list.length} active package template(s).` : 'No active package templates configured.',
        deepLinkTab: 'loyalty',
        cards: (list as any[]).map((p) => ({
          title: p.name,
          subtitle: `${p.category} · ${p.sessionsCount} sessions · Valid ${p.validityDays}d`,
          badge: formatINR(p.price),
          deepLinkTab: 'loyalty',
          entityId: String(p._id),
          metrics: [
            { label: 'Original Value', value: formatINR(p.originalValue) },
            { label: 'Savings', value: formatINR(p.savingsAmount) }
          ]
        }))
      };
    }
  },
  {
    name: 'salon.forms.list_submissions',
    vertical: 'salon',
    domain: 'SALON_LOYALTY_FORMS',
    title: 'List Digital Consultation & Allergy Forms',
    description: 'Lists salon digital consultation/consent form submissions filtered by status (pending/flagged/signed), allergy flags, or client name.',
    riskTier: 'T0',
    minRole: 'advisor',
    undoSupported: false,
    deepLinkTab: 'forms',
    handbookHint: '{ status?: "pending"|"flagged"|"signed", allergiesOnly?: boolean, clientQuery?: string, limit?: number }',
    inputSchema: z.object({
      status: z.enum(['pending', 'flagged', 'signed']).optional(),
      allergiesOnly: z.boolean().optional(),
      clientQuery: z.string().optional(),
      limit: z.number().int().min(1).max(20).optional()
    }),
    execute: async (args, ctx) => {
      const extra: Record<string, any> = {};
      if (args.status) extra.status = args.status;
      if (args.allergiesOnly) extra.hasAllergies = true;
      const rx = args.clientQuery ? new RegExp(escapeRegex(args.clientQuery.trim()), 'i') : null;
      const list = await SalonFormSubmission.find(
        await buildSalonFilter(ctx.tenantId, {
          branchId: ctx.branchId,
          extra,
          searchOr: rx ? [{ clientName: rx }, { formTitle: rx }] : undefined
        })
      )
        .sort({ updatedAt: -1 })
        .limit(args.limit || 10)
        .lean();

      return {
        success: true,
        summary:
          list.length > 0
            ? `Found ${list.length} digital form submission(s).`
            : 'No digital form submissions matched that filter.',
        deepLinkTab: 'forms',
        cards: (list as any[]).map((f) => ({
          title: `${f.clientName} — ${f.formTitle}`,
          subtitle: `${f.category}${f.hasAllergies ? ` · Allergies: ${(f.allergyDetails || []).join(', ') || 'Yes'}` : ''}`,
          badge: String(f.status || 'pending').toUpperCase(),
          deepLinkTab: 'forms',
          entityId: String(f._id)
        }))
      };
    }
  }
];
