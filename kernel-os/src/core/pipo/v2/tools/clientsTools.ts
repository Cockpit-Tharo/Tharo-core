import { z } from 'zod';
import RealEstateLead from '../../../../models/real_estate/RealEstateLead';
import { escapeRegex } from '../../../real_estate/realEstateSecurity';
import { syncDeveloperLeadToCustomer } from '../../../real_estate/developerClientSyncService';
import { BrokerToolDefinition } from '../types';
import { formatINR, formatIndianDate, isValidIndianPhoneInput, normalizeIndianPhone, parseIndianCurrency, parseIndianDateTime } from '../formatters';
import { isStepRef, resolveClient } from '../entityResolver';

const LEAD_STAGES = [
  'New',
  'Contacted',
  'Site Visit Scheduled',
  'Visited',
  'Negotiation',
  'Booked',
  'Lost'
] as const;

export const clientsTools: BrokerToolDefinition[] = [
  {
    name: 'clients.search',
    domain: 'CLIENTS_CRM',
    title: 'Search Clients & Leads',
    description: 'Searches brokerage leads/clients by name, phone, stage, rating (Hot/Warm/Cold), SLA status, locality, or budget.',
    riskTier: 'T0',
    minRole: 'advisor',
    undoSupported: false,
    deepLinkTab: 'leads',
    handbookHint: '{ query?: string, stage?: "New"|"Contacted"|"Site Visit Scheduled"|"Visited"|"Negotiation"|"Booked"|"Lost", rating?: "Hot"|"Warm"|"Cold", slaStatus?: "healthy"|"warning"|"breached", locality?: string, limit?: number }',
    inputSchema: z.object({
      query: z.string().optional(),
      stage: z.string().optional(),
      rating: z.enum(['Hot', 'Warm', 'Cold']).optional(),
      slaStatus: z.enum(['healthy', 'warning', 'breached']).optional(),
      locality: z.string().optional(),
      limit: z.number().int().min(1).max(25).optional()
    }),
    execute: async (args, ctx) => {
      const filter: Record<string, any> = { tenantId: ctx.tenantId };
      if (args.stage) filter.stage = new RegExp(`^${escapeRegex(args.stage)}$`, 'i');
      if (args.rating) filter.rating = args.rating;
      if (args.slaStatus) filter.slaStatus = args.slaStatus;
      if (args.locality) {
        const rx = new RegExp(escapeRegex(args.locality), 'i');
        filter.$or = [{ preferredLocations: rx }, { preferredCity: rx }, { preferredCommunity: rx }];
      }
      if (args.query) {
        const rx = new RegExp(escapeRegex(args.query), 'i');
        const queryOr = [{ name: rx }, { phone: rx }, { email: rx }, { interestedProject: rx }];
        if (filter.$or) {
          filter.$and = [{ $or: filter.$or }, { $or: queryOr }];
          delete filter.$or;
        } else {
          filter.$or = queryOr;
        }
      }

      const leads = await RealEstateLead.find(filter)
        .sort({ updatedAt: -1 })
        .limit(args.limit || 8)
        .lean();

      return {
        success: true,
        summary:
          leads.length > 0
            ? `Found ${leads.length} client(s) matching your criteria.`
            : 'No clients matched those exact filters in the workspace database.',
        deepLinkTab: 'leads',
        data: { count: leads.length, leads },
        outputs: leads[0] ? { clientId: String((leads[0] as any)._id), clientName: (leads[0] as any).name } : {},
        cards: (leads as any[]).map((l) => ({
          title: l.name,
          subtitle: `${l.phone}${l.preferredLocations?.length ? ` · ${l.preferredLocations.join(', ')}` : ''}`,
          badge: `${l.rating || 'Warm'} · ${l.stage || 'New'}`,
          deepLinkTab: 'leads',
          entityId: String(l._id),
          metrics: [
            { label: 'Budget', value: l.budgetMax ? formatINR(l.budgetMax) : 'Not set' },
            { label: 'SLA', value: l.slaStatus || 'healthy' }
          ]
        }))
      };
    }
  },
  {
    name: 'clients.get_detail',
    domain: 'CLIENTS_CRM',
    title: 'Client Profile Details',
    description: 'Fetches full grounded profile, budget, recent activities, and follow-up date for a specific client.',
    riskTier: 'T0',
    minRole: 'advisor',
    undoSupported: false,
    deepLinkTab: 'leads',
    handbookHint: '{ clientQuery: string }',
    inputSchema: z.object({
      clientQuery: z.string().min(1)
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
            prompt: `Multiple clients matched "${args.clientQuery}". Which one did you mean?`,
            candidates: res.candidates!
          }
        };
      }
      if (res.status === 'NOT_FOUND') {
        return {
          resolvedArgs: args,
          previewFields: [],
          preFlightWarnings: [],
          missingInfoPrompt: `No client found matching "${args.clientQuery}". Would you like me to create a new client record instead?`
        };
      }
      return { resolvedArgs: { ...args, clientId: String(res.doc._id) }, previewFields: [], preFlightWarnings: [] };
    },
    execute: async (args, ctx) => {
      const doc = (await RealEstateLead.findOne({ _id: args.clientId, tenantId: ctx.tenantId }).lean()) as any;
      if (!doc) return { success: false, summary: 'Client not found.' };
      const recentActs = (doc.activities || []).slice(-3).map((a: any) => `${a.type}: ${a.summary}`).join(' | ');
      return {
        success: true,
        summary: `${doc.name} (${doc.phone}) — Stage: ${doc.stage}, Rating: ${doc.rating || 'Warm'}, Budget: ${doc.budgetMax ? formatINR(doc.budgetMax) : 'Not set'}.${recentActs ? ` Recent: ${recentActs}` : ''}`,
        deepLinkTab: 'leads',
        outputs: { clientId: String(doc._id), clientName: doc.name, clientPhone: doc.phone },
        data: doc,
        cards: [
          {
            title: doc.name,
            subtitle: `${doc.phone}${doc.email ? ` · ${doc.email}` : ''}`,
            badge: doc.stage,
            deepLinkTab: 'leads',
            entityId: String(doc._id),
            metrics: [
              { label: 'Budget', value: doc.budgetMax ? `${formatINR(doc.budgetMin || 0)} – ${formatINR(doc.budgetMax)}` : 'Not set' },
              { label: 'Locations', value: doc.preferredLocations?.join(', ') || doc.preferredCity || 'Not set' },
              { label: 'Next Follow-up', value: formatIndianDate(doc.nextFollowUpAt) },
              { label: 'Calls Logged', value: String(doc.callCount || 0) }
            ]
          }
        ]
      };
    }
  },
  {
    name: 'clients.create',
    domain: 'CLIENTS_CRM',
    title: 'Create Client / Lead',
    description: 'Creates a new Indian brokerage client/lead in MongoDB with duplicate-phone pre-flight check.',
    riskTier: 'T1',
    minRole: 'advisor',
    undoSupported: true,
    deepLinkTab: 'leads',
    handbookHint: '{ name: string, phone: string, email?: string, budgetMin?: number, budgetMax?: number, preferredLocations?: string[], preferredCity?: string, bedroomPreference?: string, preferredType?: "Apartment"|"Villa"|"Penthouse"|"Commercial Office"|"Retail Shop"|"Plot", rating?: "Hot"|"Warm"|"Cold", source?: string, notes?: string }',
    inputSchema: z.object({
      name: z.string().min(1),
      phone: z.string().optional(),
      email: z.string().optional(),
      budgetMin: z.union([z.number(), z.string()]).optional(),
      budgetMax: z.union([z.number(), z.string()]).optional(),
      preferredLocations: z.array(z.string()).optional(),
      preferredCity: z.string().optional(),
      bedroomPreference: z.string().optional(),
      preferredType: z.string().optional(),
      rating: z.enum(['Hot', 'Warm', 'Cold']).optional(),
      source: z.string().optional(),
      notes: z.string().optional()
    }),
    prepare: async (args, ctx) => {
      if (!isValidIndianPhoneInput(args.phone)) {
        const existingRes = await resolveClient(ctx.tenantId, args.name);
        if (existingRes.status === 'FOUND' && existingRes.doc) {
          return {
            resolvedArgs: args,
            previewFields: [],
            preFlightWarnings: [],
            missingInfoPrompt: `"${existingRes.doc.name}" (${existingRes.doc.phone}) already exists in your CRM. Should I use the existing client or do you want to share a new 10-digit phone number?`,
            quickReplies: [`Use existing client ${existingRes.doc.name}`, 'No, cancel'],
            clarification: {
              question: `"${existingRes.doc.name}" (${existingRes.doc.phone}) already exists in your CRM. What would you like to do?`,
              kind: 'yes_no',
              missingFields: ['phone'],
              options: [
                {
                  label: `Use ${existingRes.doc.name} (${existingRes.doc.phone})`,
                  value: `Use existing client ${existingRes.doc.name} (${existingRes.doc.phone})`,
                  tone: 'primary'
                },
                { label: 'No, cancel', value: '__CANCEL__', tone: 'danger' }
              ]
            }
          };
        }
        return {
          resolvedArgs: args,
          previewFields: [],
          preFlightWarnings: [],
          missingInfoPrompt: `I don't have a valid 10-digit phone number for "${args.name}". Please type or speak their +91 mobile number (I will never guess numbers like 98XXXXXXXX).`,
          missingFields: ['phone'],
          clarification: {
            question: `No phone number was provided for "${args.name}". Reply with their 10-digit mobile number or cancel:`,
            kind: 'missing_fields',
            missingFields: ['phone'],
            options: [
              { label: 'Search existing CRM clients', value: `Search clients matching ${args.name}`, tone: 'neutral' },
              { label: 'No, cancel', value: '__CANCEL__', tone: 'danger' }
            ]
          }
        };
      }

      const normalizedPhone = normalizeIndianPhone(args.phone);
      const budgetMin = parseIndianCurrency(args.budgetMin) ?? 0;
      const budgetMax = parseIndianCurrency(args.budgetMax) ?? budgetMin;
      const warnings: string[] = [];

      const digits = normalizedPhone.replace(/\D/g, '').slice(-10);
      if (digits.length >= 10) {
        const dup = (await RealEstateLead.findOne({
          tenantId: ctx.tenantId,
          phone: { $regex: escapeRegex(digits) }
        }).lean()) as any;
        if (dup) {
          warnings.push(`Duplicate check: "${dup.name}" (${dup.phone}) already exists in stage ${dup.stage}.`);
        }
      }

      const resolvedArgs = {
        ...args,
        phone: normalizedPhone,
        budgetMin,
        budgetMax
      };

      const previewFields = [
        { key: 'name', label: 'Client Name', value: args.name, editable: true },
        { key: 'phone', label: 'Phone (+91)', value: normalizedPhone, editable: true },
        ...(budgetMax > 0 ? [{ key: 'budgetMax', label: 'Budget', value: formatINR(budgetMax) }] : []),
        ...(args.preferredLocations?.length
          ? [{ key: 'preferredLocations', label: 'Locations', value: args.preferredLocations.join(', ') }]
          : []),
        ...(args.bedroomPreference ? [{ key: 'bedroomPreference', label: 'Config', value: args.bedroomPreference }] : []),
        { key: 'rating', label: 'Rating', value: args.rating || 'Warm' },
        ...(args.notes ? [{ key: 'notes', label: 'Notes', value: args.notes, editable: true }] : [])
      ];

      return {
        resolvedArgs,
        previewFields,
        preFlightWarnings: warnings,
        title: `Add Client: ${args.name}`,
        deepLinkTab: 'leads'
      };
    },
    execute: async (args, ctx) => {
      if (!isValidIndianPhoneInput(args.phone)) {
        return {
          success: false,
          summary: `Refused to create client "${args.name}" without a valid 10-digit phone number.`
        };
      }
      const normalizedPhone = normalizeIndianPhone(args.phone);
      const budgetMin = parseIndianCurrency(args.budgetMin) ?? 0;
      const budgetMax = parseIndianCurrency(args.budgetMax) ?? budgetMin;

      const created = await RealEstateLead.create({
        tenantId: ctx.tenantId,
        vertical: 'broker_os',
        recordType: 'lead',
        name: args.name.trim(),
        fullName: args.name.trim(),
        phone: normalizedPhone,
        email: args.email?.trim() || undefined,
        country: 'IN',
        currency: 'INR',
        source: args.source || 'Referral',
        stage: 'New',
        rating: args.rating || 'Warm',
        budgetMin,
        budgetMax,
        preferredLocations: args.preferredLocations || [],
        preferredCity: args.preferredCity || undefined,
        bedroomPreference: args.bedroomPreference || undefined,
        preferredType: args.preferredType || 'Apartment',
        assignedAgentId: ctx.userId,
        assignedAgentName: ctx.userName || 'Advisor',
        notes: args.notes?.trim() || undefined,
        activities: [
          {
            type: 'Note',
            summary: 'Lead created via Pipo AI.',
            actor: ctx.userName || 'Pipo AI',
            createdAt: new Date()
          }
        ]
      });

      await syncDeveloperLeadToCustomer(created, {
        createIfMissing: true,
        syncTagsReplace: true
      }).catch(() => null);

      return {
        success: true,
        summary: `Created client ${created.name} (${created.phone})${budgetMax ? ` with budget ${formatINR(budgetMax)}` : ''}.`,
        affectedModel: 'RealEstateLead',
        affectedId: String(created._id),
        deepLinkTab: 'leads',
        outputs: {
          clientId: String(created._id),
          clientName: created.name,
          clientPhone: created.phone
        },
        undo: {
          operation: 'DELETE',
          modelName: 'RealEstateLead',
          documentId: String(created._id)
        }
      };
    }
  },
  {
    name: 'clients.update',
    domain: 'CLIENTS_CRM',
    title: 'Update Client Profile / Stage',
    description: 'Updates stage, rating (Hot/Warm/Cold), budget, locations, or next follow-up date for an existing client.',
    riskTier: 'T2',
    minRole: 'advisor',
    undoSupported: true,
    deepLinkTab: 'leads',
    handbookHint: '{ clientQuery: string, stage?: "New"|"Contacted"|"Site Visit Scheduled"|"Visited"|"Negotiation"|"Booked"|"Lost", rating?: "Hot"|"Warm"|"Cold", budgetMax?: number, preferredLocations?: string[], nextFollowUpDate?: string, nextFollowUpTime?: string, notes?: string }',
    inputSchema: z.object({
      clientQuery: z.string().min(1),
      stage: z.enum(LEAD_STAGES).optional(),
      rating: z.enum(['Hot', 'Warm', 'Cold']).optional(),
      budgetMin: z.union([z.number(), z.string()]).optional(),
      budgetMax: z.union([z.number(), z.string()]).optional(),
      preferredLocations: z.array(z.string()).optional(),
      nextFollowUpDate: z.string().optional(),
      nextFollowUpTime: z.string().optional(),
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
            prompt: `Multiple clients matched "${args.clientQuery}". Pick the exact client to update:`,
            candidates: res.candidates!
          }
        };
      }
      if (res.status === 'NOT_FOUND') {
        return {
          resolvedArgs: args,
          previewFields: [],
          preFlightWarnings: [],
          missingInfoPrompt: `Could not find client "${args.clientQuery}". Check the name or phone number.`
        };
      }

      const doc = res.doc;
      const previewFields: any[] = [
        { key: 'clientName', label: 'Client', value: isStepRef(args.clientQuery) ? 'From earlier step' : `${doc.name} (${doc.phone})` }
      ];
      if (args.stage) previewFields.push({ key: 'stage', label: 'Stage', previousValue: doc?.stage, value: args.stage });
      if (args.rating) previewFields.push({ key: 'rating', label: 'Rating', previousValue: doc?.rating, value: args.rating });
      const parsedBudget = parseIndianCurrency(args.budgetMax);
      if (parsedBudget !== null) {
        previewFields.push({
          key: 'budgetMax',
          label: 'Budget Max',
          previousValue: doc?.budgetMax ? formatINR(doc.budgetMax) : 'Not set',
          value: formatINR(parsedBudget)
        });
      }
      const nextFollowUp = parseIndianDateTime(args.nextFollowUpDate, args.nextFollowUpTime);
      if (nextFollowUp) {
        previewFields.push({ key: 'nextFollowUpAt', label: 'Next Follow-up', value: formatIndianDate(nextFollowUp) });
      }
      if (args.notes) previewFields.push({ key: 'notes', label: 'Notes', value: args.notes, editable: true });

      return {
        resolvedArgs: {
          ...args,
          clientQuery: res.status === 'FOUND' ? String(doc._id) : args.clientQuery,
          budgetMax: parsedBudget !== null ? parsedBudget : args.budgetMax
        },
        previewFields,
        preFlightWarnings: [],
        title: `Update Client: ${doc?.name || args.clientQuery}`,
        deepLinkTab: 'leads'
      };
    },
    execute: async (args, ctx) => {
      const res = await resolveClient(ctx.tenantId, args.clientQuery);
      if (res.status !== 'FOUND' || !res.doc) {
        return { success: false, summary: `Client "${args.clientQuery}" not found.` };
      }
      const before = res.doc;
      const updates: Record<string, any> = {};
      if (args.stage) updates.stage = args.stage;
      if (args.rating) updates.rating = args.rating;
      const bMin = parseIndianCurrency(args.budgetMin);
      const bMax = parseIndianCurrency(args.budgetMax);
      if (bMin !== null) updates.budgetMin = bMin;
      if (bMax !== null) updates.budgetMax = bMax;
      if (args.preferredLocations?.length) updates.preferredLocations = args.preferredLocations;
      if (args.notes) updates.notes = args.notes;
      const nextFollowUp = parseIndianDateTime(args.nextFollowUpDate, args.nextFollowUpTime);
      if (nextFollowUp) updates.nextFollowUpAt = nextFollowUp;

      await RealEstateLead.updateOne({ _id: before._id, tenantId: ctx.tenantId }, { $set: updates });

      return {
        success: true,
        summary: `Updated ${before.name}${args.stage ? ` → ${args.stage}` : ''}${args.rating ? ` (${args.rating})` : ''}.`,
        affectedModel: 'RealEstateLead',
        affectedId: String(before._id),
        deepLinkTab: 'leads',
        outputs: { clientId: String(before._id), clientName: before.name },
        undo: {
          operation: 'RESTORE',
          modelName: 'RealEstateLead',
          documentId: String(before._id),
          beforeSnapshot: {
            stage: before.stage,
            rating: before.rating,
            budgetMin: before.budgetMin,
            budgetMax: before.budgetMax,
            preferredLocations: before.preferredLocations,
            notes: before.notes,
            nextFollowUpAt: before.nextFollowUpAt
          }
        }
      };
    }
  },
  {
    name: 'clients.add_note',
    domain: 'CLIENTS_CRM',
    title: 'Log Client Note',
    description: 'Appends a timestamped activity note to a client timeline.',
    riskTier: 'T1',
    minRole: 'advisor',
    undoSupported: true,
    deepLinkTab: 'leads',
    handbookHint: '{ clientQuery: string, note: string }',
    inputSchema: z.object({
      clientQuery: z.string().min(1),
      note: z.string().min(1)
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
            prompt: `Multiple clients matched "${args.clientQuery}". Which client should receive this note?`,
            candidates: res.candidates!
          }
        };
      }
      if (res.status === 'NOT_FOUND') {
        return {
          resolvedArgs: args,
          previewFields: [],
          preFlightWarnings: [],
          missingInfoPrompt: `Client "${args.clientQuery}" was not found.`
        };
      }
      return {
        resolvedArgs: { ...args, clientQuery: res.status === 'FOUND' ? String(res.doc._id) : args.clientQuery },
        previewFields: [
          { key: 'clientName', label: 'Client', value: res.doc?.name || 'From earlier step' },
          { key: 'note', label: 'Note', value: args.note, editable: true }
        ],
        preFlightWarnings: [],
        title: `Add Note: ${res.doc?.name || 'Client'}`,
        deepLinkTab: 'leads'
      };
    },
    execute: async (args, ctx) => {
      const res = await resolveClient(ctx.tenantId, args.clientQuery);
      if (res.status !== 'FOUND' || !res.doc) return { success: false, summary: 'Client not found.' };
      const beforeActivities = Array.isArray(res.doc.activities) ? [...res.doc.activities] : [];

      await RealEstateLead.updateOne(
        { _id: res.doc._id, tenantId: ctx.tenantId },
        {
          $push: {
            activities: {
              type: 'Note',
              summary: args.note.trim(),
              actor: ctx.userName || 'Pipo AI',
              createdAt: new Date()
            }
          },
          $set: { lastContactedAt: new Date() }
        }
      );

      return {
        success: true,
        summary: `Logged note on ${res.doc.name}: "${args.note.trim().slice(0, 80)}".`,
        affectedModel: 'RealEstateLead',
        affectedId: String(res.doc._id),
        deepLinkTab: 'leads',
        outputs: { clientId: String(res.doc._id), clientName: res.doc.name },
        undo: {
          operation: 'RESTORE',
          modelName: 'RealEstateLead',
          documentId: String(res.doc._id),
          beforeSnapshot: { activities: beforeActivities, lastContactedAt: res.doc.lastContactedAt }
        }
      };
    }
  },
  {
    name: 'clients.log_call',
    domain: 'CLIENTS_CRM',
    title: 'Log Call Outcome & Callback',
    description: 'Logs a completed or missed call outcome, updates SLA/call count, and optionally schedules next callback.',
    riskTier: 'T1',
    minRole: 'advisor',
    undoSupported: true,
    deepLinkTab: 'leads',
    handbookHint: '{ clientQuery: string, outcome: string, summary?: string, nextFollowUpDate?: string, nextFollowUpTime?: string }',
    inputSchema: z.object({
      clientQuery: z.string().min(1),
      outcome: z.string().min(1),
      summary: z.string().optional(),
      nextFollowUpDate: z.string().optional(),
      nextFollowUpTime: z.string().optional()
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
            prompt: `Multiple clients matched "${args.clientQuery}". Pick the client you called:`,
            candidates: res.candidates!
          }
        };
      }
      if (res.status === 'NOT_FOUND') {
        return {
          resolvedArgs: args,
          previewFields: [],
          preFlightWarnings: [],
          missingInfoPrompt: `Client "${args.clientQuery}" not found.`
        };
      }
      const nextCb = parseIndianDateTime(args.nextFollowUpDate, args.nextFollowUpTime);
      return {
        resolvedArgs: { ...args, clientQuery: res.status === 'FOUND' ? String(res.doc._id) : args.clientQuery },
        previewFields: [
          { key: 'clientName', label: 'Client', value: res.doc?.name || 'From earlier step' },
          { key: 'outcome', label: 'Call Outcome', value: args.outcome, editable: true },
          ...(args.summary ? [{ key: 'summary', label: 'Summary', value: args.summary, editable: true }] : []),
          ...(nextCb ? [{ key: 'nextFollowUpDate', label: 'Callback', value: formatIndianDate(nextCb) }] : [])
        ],
        preFlightWarnings: [],
        title: `Log Call: ${res.doc?.name || 'Client'}`,
        deepLinkTab: 'leads'
      };
    },
    execute: async (args, ctx) => {
      const res = await resolveClient(ctx.tenantId, args.clientQuery);
      if (res.status !== 'FOUND' || !res.doc) return { success: false, summary: 'Client not found.' };
      const before = res.doc;
      const now = new Date();
      const nextCb = parseIndianDateTime(args.nextFollowUpDate, args.nextFollowUpTime);
      const nextStage = before.stage === 'New' ? 'Contacted' : before.stage;

      await RealEstateLead.updateOne(
        { _id: before._id, tenantId: ctx.tenantId },
        {
          $set: {
            lastCallAt: now,
            lastCallMode: 'manual',
            lastCallOutcome: args.outcome,
            lastCallSummary: args.summary || args.outcome,
            lastContactedAt: now,
            slaStatus: 'healthy',
            stage: nextStage,
            ...(nextCb ? { nextFollowUpAt: nextCb } : {})
          },
          $inc: { callCount: 1 },
          $push: {
            activities: {
              type: 'Call',
              summary: `${args.outcome}${args.summary ? ` — ${args.summary}` : ''}`,
              actor: ctx.userName || 'Pipo AI',
              createdAt: now
            }
          }
        }
      );

      return {
        success: true,
        summary: `Logged call outcome "${args.outcome}" for ${before.name}${nextCb ? ` (callback ${formatIndianDate(nextCb)})` : ''}.`,
        affectedModel: 'RealEstateLead',
        affectedId: String(before._id),
        deepLinkTab: 'leads',
        outputs: { clientId: String(before._id), clientName: before.name },
        undo: {
          operation: 'RESTORE',
          modelName: 'RealEstateLead',
          documentId: String(before._id),
          beforeSnapshot: {
            lastCallAt: before.lastCallAt,
            lastCallOutcome: before.lastCallOutcome,
            lastCallSummary: before.lastCallSummary,
            slaStatus: before.slaStatus,
            stage: before.stage,
            callCount: before.callCount || 0,
            activities: before.activities || [],
            nextFollowUpAt: before.nextFollowUpAt
          }
        }
      };
    }
  },
  {
    name: 'clients.get_calling_queue',
    domain: 'CLIENTS_CRM',
    title: 'Prioritized Calling Queue',
    description: 'Lists uncalled, SLA-breached, and callback-due leads prioritized for immediate telecalling.',
    riskTier: 'T0',
    minRole: 'advisor',
    undoSupported: false,
    deepLinkTab: 'leads',
    handbookHint: '{ limit?: number }',
    inputSchema: z.object({ limit: z.number().int().min(1).max(20).optional() }),
    execute: async (args, ctx) => {
      const now = new Date();
      const leads = await RealEstateLead.find({
        tenantId: ctx.tenantId,
        stage: { $nin: ['Booked', 'Lost'] },
        $or: [
          { slaStatus: { $in: ['breached', 'warning'] } },
          { callCount: { $in: [0, null] } },
          { nextFollowUpAt: { $lte: now } }
        ]
      })
        .sort({ slaStatus: 1, nextFollowUpAt: 1, updatedAt: -1 })
        .limit(args.limit || 8)
        .lean();

      return {
        success: true,
        summary:
          leads.length > 0
            ? `${leads.length} lead(s) queued for calling right now.`
            : 'Calling queue is clear — no overdue callbacks or SLA breaches.',
        deepLinkTab: 'leads',
        data: { leads },
        cards: (leads as any[]).map((l) => ({
          title: l.name,
          subtitle: `${l.phone} · ${l.stage} · ${l.lastCallOutcome || 'Not called yet'}`,
          badge: l.slaStatus === 'breached' ? 'SLA Breach' : l.rating || 'Due',
          deepLinkTab: 'leads',
          entityId: String(l._id)
        }))
      };
    }
  },
  {
    name: 'clients.reassign',
    domain: 'CLIENTS_CRM',
    title: 'Reassign Lead to Advisor',
    description: 'Reassigns a client/lead to another advisor (Manager/Principal only, manual confirmation required).',
    riskTier: 'T3',
    minRole: 'manager',
    undoSupported: true,
    deepLinkTab: 'leads',
    handbookHint: '{ clientQuery: string, assigneeName: string, reason?: string }',
    inputSchema: z.object({
      clientQuery: z.string().min(1),
      assigneeName: z.string().min(1),
      reason: z.string().optional()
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
            prompt: `Multiple clients matched "${args.clientQuery}". Pick the exact lead to reassign:`,
            candidates: res.candidates!
          }
        };
      }
      if (res.status === 'NOT_FOUND') {
        return {
          resolvedArgs: args,
          previewFields: [],
          preFlightWarnings: [],
          missingInfoPrompt: `Client "${args.clientQuery}" was not found.`
        };
      }
      return {
        resolvedArgs: { ...args, clientQuery: res.status === 'FOUND' ? String(res.doc._id) : args.clientQuery },
        previewFields: [
          { key: 'clientName', label: 'Client', value: res.doc?.name || 'From earlier step' },
          {
            key: 'assigneeName',
            label: 'Assigned Advisor',
            previousValue: res.doc?.assignedAgentName || 'Unassigned',
            value: args.assigneeName,
            editable: true
          },
          ...(args.reason ? [{ key: 'reason', label: 'Reason', value: args.reason, editable: true }] : [])
        ],
        preFlightWarnings: ['Lead ownership transfer is logged in the client audit timeline.'],
        title: `Reassign Lead: ${res.doc?.name || 'Client'}`,
        deepLinkTab: 'leads'
      };
    },
    execute: async (args, ctx) => {
      const res = await resolveClient(ctx.tenantId, args.clientQuery);
      if (res.status !== 'FOUND' || !res.doc) return { success: false, summary: 'Client not found.' };
      const before = res.doc;

      await RealEstateLead.updateOne(
        { _id: before._id, tenantId: ctx.tenantId },
        {
          $set: { assignedAgentName: args.assigneeName.trim(), assignedAgent: args.assigneeName.trim() },
          $push: {
            activities: {
              type: 'Note',
              summary: `Reassigned from ${before.assignedAgentName || 'Unassigned'} to ${args.assigneeName.trim()}${args.reason ? ` (${args.reason})` : ''}.`,
              actor: ctx.userName || 'Manager',
              createdAt: new Date()
            }
          }
        }
      );

      return {
        success: true,
        summary: `Reassigned ${before.name} to ${args.assigneeName.trim()}.`,
        affectedModel: 'RealEstateLead',
        affectedId: String(before._id),
        deepLinkTab: 'leads',
        outputs: { clientId: String(before._id), clientName: before.name },
        undo: {
          operation: 'RESTORE',
          modelName: 'RealEstateLead',
          documentId: String(before._id),
          beforeSnapshot: {
            assignedAgentName: before.assignedAgentName,
            assignedAgent: before.assignedAgent,
            activities: before.activities || []
          }
        }
      };
    }
  }
];
