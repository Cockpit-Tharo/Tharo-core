import { z } from 'zod';
import RealEstateCpTag from '../../../../models/real_estate/RealEstateCpTag';
import RealEstateSubBroker from '../../../../models/real_estate/RealEstateSubBroker';
import { escapeRegex } from '../../../real_estate/realEstateSecurity';
import { BrokerToolDefinition } from '../types';
import { formatIndianDate, maskIdentifier, normalizeIndianPhone } from '../formatters';
import { isStepRef, resolveClient, resolveCpTag, resolveSubBroker } from '../entityResolver';

export const cpTagsPartnersTools: BrokerToolDefinition[] = [
  {
    name: 'cp_tags.list',
    domain: 'CP_TAGS_PARTNERS',
    title: 'List CP Tags',
    description: 'Lists developer Channel Partner lead protection tags (filterable by expiringSoon, developer, status, or client).',
    riskTier: 'T0',
    minRole: 'advisor',
    undoSupported: false,
    deepLinkTab: 'leads',
    handbookHint: '{ status?: "Active"|"Expiring Soon"|"Expired"|"Disputed"|"Converted", developerName?: string, expiringWithinDays?: number, clientQuery?: string }',
    inputSchema: z.object({
      status: z.enum(['Active', 'Expiring Soon', 'Expired', 'Disputed', 'Converted']).optional(),
      developerName: z.string().optional(),
      expiringWithinDays: z.number().int().min(1).max(90).optional(),
      clientQuery: z.string().optional()
    }),
    execute: async (args, ctx) => {
      const filter: Record<string, any> = { tenantId: ctx.tenantId };
      if (args.status) filter.status = args.status;
      if (args.developerName) filter.developerName = new RegExp(escapeRegex(args.developerName), 'i');
      if (args.clientQuery) {
        const rx = new RegExp(escapeRegex(args.clientQuery), 'i');
        filter.$or = [{ leadName: rx }, { leadPhone: rx }, { projectName: rx }];
      }
      if (args.expiringWithinDays) {
        const now = new Date();
        filter.expiresAt = { $gte: now, $lte: new Date(now.getTime() + args.expiringWithinDays * 86400000) };
      }

      const tags = await RealEstateCpTag.find(filter).sort({ expiresAt: 1 }).limit(10).lean();
      return {
        success: true,
        summary:
          tags.length > 0
            ? `Found ${tags.length} CP registration tag(s).`
            : 'No CP tags matched those filters.',
        deepLinkTab: 'leads',
        data: { tags },
        cards: (tags as any[]).map((t) => ({
          title: `${t.leadName} × ${t.developerName}`,
          subtitle: `${t.projectName} · Code ${t.tagCode}${t.hasConflict ? ' · Conflict Flagged' : ''}`,
          badge: t.status,
          deepLinkTab: 'leads',
          metrics: [
            { label: 'Expires', value: formatIndianDate(t.expiresAt) },
            { label: 'Channel', value: t.proofChannel || 'Developer Portal' }
          ]
        }))
      };
    }
  },
  {
    name: 'cp_tags.register',
    domain: 'CP_TAGS_PARTNERS',
    title: 'Register Developer CP Tag',
    description: 'Registers a lead with a developer/project for CP protection with automatic duplicate-phone conflict detection.',
    riskTier: 'T2',
    minRole: 'advisor',
    undoSupported: true,
    deepLinkTab: 'leads',
    handbookHint: '{ clientQuery: string, developerName: string, projectName: string, validityDays?: number, proofChannel?: "Developer Portal"|"WhatsApp"|"Email"|"Walk-in Slip", acknowledgementRef?: string, subBrokerName?: string }',
    inputSchema: z.object({
      clientQuery: z.string().min(1),
      developerName: z.string().min(1),
      projectName: z.string().min(1),
      validityDays: z.number().int().min(1).max(365).optional(),
      proofChannel: z.enum(['Developer Portal', 'WhatsApp', 'Email', 'Walk-in Slip']).optional(),
      acknowledgementRef: z.string().optional(),
      subBrokerName: z.string().optional()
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
            prompt: `Multiple clients matched "${args.clientQuery}". Which client should be CP-tagged?`,
            candidates: res.candidates!
          }
        };
      }
      if (res.status === 'NOT_FOUND') {
        return {
          resolvedArgs: args,
          previewFields: [],
          preFlightWarnings: [],
          missingInfoPrompt: `Client "${args.clientQuery}" was not found. Create the client first or confirm their name.`
        };
      }

      const warnings: string[] = [];
      const validityDays = args.validityDays || 45;
      const expiresAt = new Date(Date.now() + validityDays * 86400000);

      if (res.status === 'FOUND' && res.doc) {
        const normPhone = normalizeIndianPhone(res.doc.phone);
        const existing = (await RealEstateCpTag.findOne({
          tenantId: ctx.tenantId,
          normalizedPhone: normPhone,
          developerName: new RegExp(`^${escapeRegex(args.developerName)}$`, 'i'),
          status: { $in: ['Active', 'Expiring Soon'] }
        }).lean()) as any;
        if (existing) {
          warnings.push(
            `Conflict detected: Active CP tag (${existing.tagCode}) already exists for ${existing.leadName} with ${existing.developerName} until ${formatIndianDate(existing.expiresAt)}.`
          );
        }
      }

      return {
        resolvedArgs: {
          ...args,
          clientQuery: res.status === 'FOUND' ? String(res.doc._id) : args.clientQuery,
          validityDays
        },
        previewFields: [
          { key: 'clientName', label: 'Client', value: isStepRef(args.clientQuery) ? 'From earlier step' : res.doc.name },
          { key: 'developerName', label: 'Developer', value: args.developerName, editable: true },
          { key: 'projectName', label: 'Project', value: args.projectName, editable: true },
          { key: 'validityDays', label: 'Validity', value: `${validityDays} days (until ${formatIndianDate(expiresAt)})` },
          { key: 'proofChannel', label: 'Channel', value: args.proofChannel || 'Developer Portal' }
        ],
        preFlightWarnings: warnings,
        title: `Register CP Tag: ${args.developerName}`,
        deepLinkTab: 'leads'
      };
    },
    execute: async (args, ctx) => {
      const res = await resolveClient(ctx.tenantId, args.clientQuery);
      if (res.status !== 'FOUND' || !res.doc) return { success: false, summary: 'Client not found for CP tag.' };
      const client = res.doc;
      const normPhone = normalizeIndianPhone(client.phone);
      const validityDays = args.validityDays || 45;
      const expiresAt = new Date(Date.now() + validityDays * 86400000);

      const dup = (await RealEstateCpTag.findOne({
        tenantId: ctx.tenantId,
        normalizedPhone: normPhone,
        developerName: new RegExp(`^${escapeRegex(args.developerName)}$`, 'i'),
        status: { $in: ['Active', 'Expiring Soon'] }
      }).lean()) as any;

      const tagCode = `CP-${Date.now().toString().slice(-6)}`;
      const created = await RealEstateCpTag.create({
        tenantId: ctx.tenantId,
        vertical: 'broker_os',
        tagCode,
        leadId: String(client._id),
        leadName: client.name,
        leadPhone: client.phone,
        normalizedPhone: normPhone,
        developerName: args.developerName.trim(),
        projectName: args.projectName.trim(),
        subBrokerName: args.subBrokerName,
        assignedAgentName: ctx.userName || 'Advisor',
        validityDays,
        expiresAt,
        status: dup ? 'Disputed' : 'Active',
        proofChannel: args.proofChannel || 'Developer Portal',
        acknowledgementRef: args.acknowledgementRef,
        hasConflict: Boolean(dup),
        conflictReason: dup ? `Duplicate phone tag against ${dup.tagCode}` : undefined,
        conflictWithTagId: dup ? String(dup._id) : undefined,
        resolutionLog: [
          {
            action: 'Registered',
            actor: ctx.userName || 'Pipo AI',
            note: dup ? 'Registered with duplicate conflict flag.' : 'Registered cleanly via Pipo AI.',
            createdAt: new Date()
          }
        ]
      });

      return {
        success: true,
        summary: `Registered CP tag ${created.tagCode} for ${client.name} with ${created.developerName} (${created.projectName}), valid until ${formatIndianDate(expiresAt)}.`,
        affectedModel: 'RealEstateCpTag',
        affectedId: String(created._id),
        deepLinkTab: 'leads',
        outputs: { cpTagId: String(created._id), tagCode: created.tagCode },
        undo: {
          operation: 'DELETE',
          modelName: 'RealEstateCpTag',
          documentId: String(created._id)
        }
      };
    }
  },
  {
    name: 'cp_tags.update_status',
    domain: 'CP_TAGS_PARTNERS',
    title: 'Extend or Update CP Tag',
    description: 'Extends CP tag validity or updates status (Active, Converted, Expired, Disputed).',
    riskTier: 'T2',
    minRole: 'advisor',
    undoSupported: true,
    deepLinkTab: 'leads',
    handbookHint: '{ tagQuery: string, status?: "Active"|"Expiring Soon"|"Expired"|"Disputed"|"Converted", extendDays?: number, note?: string }',
    inputSchema: z.object({
      tagQuery: z.string().min(1),
      status: z.enum(['Active', 'Expiring Soon', 'Expired', 'Disputed', 'Converted']).optional(),
      extendDays: z.number().int().min(1).max(180).optional(),
      note: z.string().optional()
    }),
    prepare: async (args, ctx) => {
      const res = await resolveCpTag(ctx.tenantId, args.tagQuery);
      if (res.status === 'AMBIGUOUS') {
        return {
          resolvedArgs: args,
          previewFields: [],
          preFlightWarnings: [],
          disambiguation: {
            fieldKey: 'tagQuery',
            entityType: 'cp_tag',
            prompt: `Multiple CP tags matched "${args.tagQuery}". Choose the exact tag:`,
            candidates: res.candidates!
          }
        };
      }
      if (res.status === 'NOT_FOUND') {
        return {
          resolvedArgs: args,
          previewFields: [],
          preFlightWarnings: [],
          missingInfoPrompt: `No CP tag found matching "${args.tagQuery}".`
        };
      }
      const doc = res.doc;
      const newExpiry = args.extendDays
        ? new Date(Math.max(Date.now(), new Date(doc.expiresAt).getTime()) + args.extendDays * 86400000)
        : null;
      return {
        resolvedArgs: { ...args, tagQuery: String(doc._id) },
        previewFields: [
          { key: 'tag', label: 'CP Tag', value: `${doc.leadName} × ${doc.developerName} (${doc.tagCode})` },
          ...(args.status ? [{ key: 'status', label: 'Status', previousValue: doc.status, value: args.status }] : []),
          ...(newExpiry ? [{ key: 'expiresAt', label: 'New Expiry', previousValue: formatIndianDate(doc.expiresAt), value: formatIndianDate(newExpiry) }] : [])
        ],
        preFlightWarnings: [],
        title: `Update CP Tag: ${doc.tagCode}`,
        deepLinkTab: 'leads'
      };
    },
    execute: async (args, ctx) => {
      const res = await resolveCpTag(ctx.tenantId, args.tagQuery);
      if (res.status !== 'FOUND' || !res.doc) return { success: false, summary: 'CP tag not found.' };
      const before = res.doc;
      const updates: Record<string, any> = {};
      if (args.status) updates.status = args.status;
      if (args.extendDays) {
        updates.expiresAt = new Date(Math.max(Date.now(), new Date(before.expiresAt).getTime()) + args.extendDays * 86400000);
        updates.validityDays = (before.validityDays || 45) + args.extendDays;
      }

      await RealEstateCpTag.updateOne(
        { _id: before._id, tenantId: ctx.tenantId },
        {
          $set: updates,
          $push: {
            resolutionLog: {
              action: args.extendDays ? `Extended +${args.extendDays}d` : `Status -> ${args.status}`,
              actor: ctx.userName || 'Pipo AI',
              note: args.note || 'Updated via Pipo AI',
              createdAt: new Date()
            }
          }
        }
      );

      return {
        success: true,
        summary: `Updated CP tag ${before.tagCode} for ${before.leadName}.`,
        affectedModel: 'RealEstateCpTag',
        affectedId: String(before._id),
        deepLinkTab: 'leads',
        undo: {
          operation: 'RESTORE',
          modelName: 'RealEstateCpTag',
          documentId: String(before._id),
          beforeSnapshot: {
            status: before.status,
            expiresAt: before.expiresAt,
            validityDays: before.validityDays,
            resolutionLog: before.resolutionLog || []
          }
        }
      };
    }
  },
  {
    name: 'conflicts.list',
    domain: 'CP_TAGS_PARTNERS',
    title: 'List Lead Conflicts',
    description: 'Lists unresolved CP tag / duplicate lead ownership conflicts.',
    riskTier: 'T0',
    minRole: 'advisor',
    undoSupported: false,
    deepLinkTab: 'leads',
    handbookHint: '{}',
    inputSchema: z.object({}),
    execute: async (_args, ctx) => {
      const conflicts = await RealEstateCpTag.find({
        tenantId: ctx.tenantId,
        hasConflict: true,
        conflictResolvedAt: { $exists: false }
      })
        .sort({ createdAt: -1 })
        .limit(10)
        .lean();

      return {
        success: true,
        summary:
          conflicts.length > 0
            ? `Found ${conflicts.length} unresolved lead conflict(s).`
            : 'Zero open lead conflicts in the Conflict Centre.',
        deepLinkTab: 'leads',
        data: { conflicts },
        cards: (conflicts as any[]).map((c) => ({
          title: `${c.leadName} (${c.tagCode})`,
          subtitle: `${c.developerName} · ${c.conflictReason || 'Duplicate registration'}`,
          badge: 'Disputed',
          deepLinkTab: 'leads'
        }))
      };
    }
  },
  {
    name: 'conflicts.resolve',
    domain: 'CP_TAGS_PARTNERS',
    title: 'Resolve Lead Conflict',
    description: 'Resolves a disputed CP tag conflict (Manager/Principal only, manual confirmation required).',
    riskTier: 'T3',
    minRole: 'manager',
    undoSupported: true,
    deepLinkTab: 'leads',
    handbookHint: '{ tagQuery: string, resolution: "Active"|"Expired"|"Converted", resolutionNote: string }',
    inputSchema: z.object({
      tagQuery: z.string().min(1),
      resolution: z.enum(['Active', 'Expired', 'Converted']),
      resolutionNote: z.string().min(3)
    }),
    prepare: async (args, ctx) => {
      const res = await resolveCpTag(ctx.tenantId, args.tagQuery);
      if (res.status === 'AMBIGUOUS') {
        return {
          resolvedArgs: args,
          previewFields: [],
          preFlightWarnings: [],
          disambiguation: {
            fieldKey: 'tagQuery',
            entityType: 'cp_tag',
            prompt: `Multiple CP tags matched "${args.tagQuery}". Select the conflicted tag to resolve:`,
            candidates: res.candidates!
          }
        };
      }
      if (res.status === 'NOT_FOUND') {
        return {
          resolvedArgs: args,
          previewFields: [],
          preFlightWarnings: [],
          missingInfoPrompt: `Could not find CP tag "${args.tagQuery}".`
        };
      }
      const doc = res.doc;
      return {
        resolvedArgs: { ...args, tagQuery: String(doc._id) },
        previewFields: [
          { key: 'tag', label: 'Conflicted Tag', value: `${doc.leadName} × ${doc.developerName} (${doc.tagCode})` },
          { key: 'resolution', label: 'New Status', previousValue: doc.status, value: args.resolution },
          { key: 'resolutionNote', label: 'Audit Note', value: args.resolutionNote, editable: true }
        ],
        preFlightWarnings: ['Resolving a lead conflict clears the dispute flag and records a manager audit entry.'],
        title: `Resolve Conflict: ${doc.tagCode}`,
        deepLinkTab: 'leads'
      };
    },
    execute: async (args, ctx) => {
      const res = await resolveCpTag(ctx.tenantId, args.tagQuery);
      if (res.status !== 'FOUND' || !res.doc) return { success: false, summary: 'CP tag not found.' };
      const before = res.doc;

      await RealEstateCpTag.updateOne(
        { _id: before._id, tenantId: ctx.tenantId },
        {
          $set: {
            status: args.resolution,
            hasConflict: false,
            conflictResolvedAt: new Date(),
            conflictResolutionNote: args.resolutionNote
          },
          $push: {
            resolutionLog: {
              action: `Conflict Resolved -> ${args.resolution}`,
              actor: ctx.userName || 'Manager',
              note: args.resolutionNote,
              createdAt: new Date()
            }
          }
        }
      );

      return {
        success: true,
        summary: `Resolved conflict on ${before.tagCode} (${before.leadName}) → ${args.resolution}.`,
        affectedModel: 'RealEstateCpTag',
        affectedId: String(before._id),
        deepLinkTab: 'leads',
        undo: {
          operation: 'RESTORE',
          modelName: 'RealEstateCpTag',
          documentId: String(before._id),
          beforeSnapshot: {
            status: before.status,
            hasConflict: before.hasConflict,
            conflictResolvedAt: before.conflictResolvedAt,
            conflictResolutionNote: before.conflictResolutionNote,
            resolutionLog: before.resolutionLog || []
          }
        }
      };
    }
  },
  {
    name: 'sub_brokers.manage',
    domain: 'CP_TAGS_PARTNERS',
    title: 'List or Register Sub-Broker',
    description: 'Lists active sub-broker partners (mode="list") or registers a new Indian sub-broker partner with RERA & split % (mode="create").',
    riskTier: 'T2',
    minRole: 'advisor',
    undoSupported: true,
    deepLinkTab: 'leads',
    handbookHint: '{ mode: "list"|"create", agencyName?: string, contactPerson?: string, phone?: string, reraNumber?: string, defaultSplitPct?: number, tdsSection?: "194H"|"194M" }',
    inputSchema: z.object({
      mode: z.enum(['list', 'create']).default('list'),
      agencyName: z.string().optional(),
      contactPerson: z.string().optional(),
      phone: z.string().optional(),
      reraNumber: z.string().optional(),
      defaultSplitPct: z.number().min(0).max(100).optional(),
      tdsSection: z.enum(['194H', '194M']).optional()
    }),
    prepare: async (args, ctx) => {
      if (args.mode === 'list') {
        return { resolvedArgs: args, previewFields: [{ key: 'mode', label: 'Action', value: 'List active sub-brokers' }], preFlightWarnings: [] };
      }
      if (!args.agencyName || !args.contactPerson || !args.phone) {
        return {
          resolvedArgs: args,
          previewFields: [],
          preFlightWarnings: [],
          missingInfoPrompt: 'To register a sub-broker, please provide Agency Name, Contact Person, and +91 Phone number.'
        };
      }
      const normPhone = normalizeIndianPhone(args.phone);
      const dupRes = await resolveSubBroker(ctx.tenantId, args.agencyName);
      const warnings =
        dupRes.status === 'FOUND' ? [`Sub-broker "${dupRes.doc.agencyName}" already exists (${dupRes.doc.subBrokerCode}).`] : [];

      return {
        resolvedArgs: { ...args, phone: normPhone },
        previewFields: [
          { key: 'agencyName', label: 'Agency', value: args.agencyName, editable: true },
          { key: 'contactPerson', label: 'Contact', value: args.contactPerson, editable: true },
          { key: 'phone', label: 'Phone', value: normPhone, editable: true },
          { key: 'defaultSplitPct', label: 'Default Split', value: `${args.defaultSplitPct ?? 50}%` },
          ...(args.reraNumber ? [{ key: 'reraNumber', label: 'RERA ID', value: args.reraNumber }] : [])
        ],
        preFlightWarnings: warnings,
        title: `Register Sub-Broker: ${args.agencyName}`,
        deepLinkTab: 'leads'
      };
    },
    execute: async (args, ctx) => {
      if (args.mode === 'list') {
        const list = await RealEstateSubBroker.find({ tenantId: ctx.tenantId, active: true }).limit(12).lean();
        return {
          success: true,
          summary: `Found ${list.length} active sub-broker partner(s).`,
          deepLinkTab: 'leads',
          data: { subBrokers: list },
          cards: (list as any[]).map((sb) => ({
            title: sb.agencyName,
            subtitle: `${sb.contactPerson} · ${sb.phone} · Split ${sb.defaultSplitPct}%`,
            badge: sb.kycStatus,
            deepLinkTab: 'leads',
            metrics: [
              { label: 'RERA', value: sb.reraNumber || 'Not filed' },
              { label: 'PAN', value: ctx.userRole === 'principal' ? sb.panNumber || 'N/A' : maskIdentifier(sb.panNumber) }
            ]
          }))
        };
      }

      const subBrokerCode = `SB-${Date.now().toString().slice(-5)}`;
      const created = await RealEstateSubBroker.create({
        tenantId: ctx.tenantId,
        vertical: 'broker_os',
        subBrokerCode,
        agencyName: args.agencyName!.trim(),
        contactPerson: args.contactPerson!.trim(),
        phone: normalizeIndianPhone(args.phone),
        reraNumber: args.reraNumber?.trim(),
        defaultSplitPct: args.defaultSplitPct ?? 50,
        tdsSection: args.tdsSection || '194H',
        kycStatus: 'Pending Review',
        active: true
      });

      return {
        success: true,
        summary: `Registered sub-broker ${created.agencyName} (${created.subBrokerCode}) with ${created.defaultSplitPct}% default split.`,
        affectedModel: 'RealEstateSubBroker',
        affectedId: String(created._id),
        deepLinkTab: 'leads',
        outputs: { subBrokerId: String(created._id), subBrokerName: created.agencyName },
        undo: {
          operation: 'DELETE',
          modelName: 'RealEstateSubBroker',
          documentId: String(created._id)
        }
      };
    }
  }
];
