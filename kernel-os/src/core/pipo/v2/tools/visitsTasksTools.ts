import crypto from 'node:crypto';
import { z } from 'zod';
import RealEstateSiteVisit from '../../../../models/real_estate/RealEstateSiteVisit';
import RealEstateActivityTask from '../../../../models/real_estate/RealEstateActivityTask';
import RealEstateDeal from '../../../../models/real_estate/RealEstateDeal';
import { BrokerToolDefinition } from '../types';
import {
  formatINR,
  formatIndianDate,
  formatIndianDateTime,
  isValidIndianPhoneInput,
  normalizeIndianPhone,
  parseIndianCurrency,
  parseIndianDateTime
} from '../formatters';
import {
  isStepRef,
  listAvailablePropertyCandidates,
  listRecentClientCandidates,
  resolveClient,
  resolveProperty,
  resolveTask,
  resolveVisit
} from '../entityResolver';

export const visitsTasksTools: BrokerToolDefinition[] = [
  {
    name: 'visits.list',
    domain: 'VISITS_TASKS',
    title: 'List Site Visits',
    description: 'Lists scheduled, today’s, upcoming, or completed site visits from MongoDB.',
    riskTier: 'T0',
    minRole: 'advisor',
    undoSupported: false,
    deepLinkTab: 'site_visits',
    handbookHint: '{ range?: "today"|"tomorrow"|"upcoming"|"all", status?: string, clientQuery?: string, limit?: number }',
    inputSchema: z.object({
      range: z.enum(['today', 'tomorrow', 'upcoming', 'all']).optional(),
      status: z.string().optional(),
      clientQuery: z.string().optional(),
      limit: z.number().int().min(1).max(20).optional()
    }),
    execute: async (args, ctx) => {
      const filter: Record<string, any> = { tenantId: ctx.tenantId };
      const now = new Date();
      if (args.range === 'today') {
        const start = new Date(now);
        start.setHours(0, 0, 0, 0);
        const end = new Date(now);
        end.setHours(23, 59, 59, 999);
        filter.scheduledAt = { $gte: start, $lte: end };
      } else if (args.range === 'tomorrow') {
        const start = new Date(now);
        start.setDate(start.getDate() + 1);
        start.setHours(0, 0, 0, 0);
        const end = new Date(start);
        end.setHours(23, 59, 59, 999);
        filter.scheduledAt = { $gte: start, $lte: end };
      } else if (args.range === 'upcoming') {
        filter.scheduledAt = { $gte: now };
      }
      if (args.status) filter.status = args.status;
      if (args.clientQuery) {
        filter.clientName = new RegExp(args.clientQuery.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      }

      const visits = await RealEstateSiteVisit.find(filter)
        .sort({ scheduledAt: 1 })
        .limit(args.limit || 10)
        .lean();

      return {
        success: true,
        summary:
          visits.length > 0
            ? `Found ${visits.length} site visit(s)${args.range ? ` (${args.range})` : ''}.`
            : `No site visits found${args.range ? ` for ${args.range}` : ''}.`,
        deepLinkTab: 'site_visits',
        data: { visits },
        cards: (visits as any[]).map((v) => ({
          title: `${v.clientName} @ ${v.projectNameOrProperty}`,
          subtitle: `${formatIndianDateTime(v.scheduledAt)} · Advisor: ${v.agentName}${v.visitProofOtp ? ` · OTP ${v.visitProofOtp}` : ''}`,
          badge: v.status,
          deepLinkTab: 'site_visits',
          entityId: String(v._id)
        }))
      };
    }
  },
  {
    name: 'visits.schedule',
    domain: 'VISITS_TASKS',
    title: 'Schedule Site Visit',
    description: 'Schedules a site visit with conflict detection and 4-digit OTP generation (supports {{step_N.clientId}} / {{step_N.propertyId}} chaining).',
    riskTier: 'T2',
    minRole: 'advisor',
    undoSupported: true,
    deepLinkTab: 'site_visits',
    handbookHint: '{ clientQuery: string, clientPhone?: string, propertyQuery: string, dateText: string, timeText?: string, agentName?: string, cabPickupLocation?: string, notes?: string }',
    inputSchema: z.object({
      clientQuery: z.string().min(1),
      clientPhone: z.string().optional(),
      propertyQuery: z.string().min(1),
      dateText: z.string().min(1),
      timeText: z.string().optional(),
      agentName: z.string().optional(),
      cabPickupLocation: z.string().optional(),
      notes: z.string().optional()
    }),
    prepare: async (args, ctx) => {
      const scheduledAt = parseIndianDateTime(args.dateText, args.timeText || '11:00 AM');
      if (!scheduledAt) {
        return {
          resolvedArgs: args,
          previewFields: [],
          preFlightWarnings: [],
          missingInfoPrompt: 'Please provide a clear date and time for the site visit (for example: "tomorrow 4 PM" or "02-12-2026 11:30 AM").'
        };
      }

      const clientRes = await resolveClient(ctx.tenantId, args.clientQuery);
      if (clientRes.status === 'AMBIGUOUS') {
        return {
          resolvedArgs: args,
          previewFields: [],
          preFlightWarnings: [],
          disambiguation: {
            fieldKey: 'clientQuery',
            entityType: 'client',
            prompt: `Multiple clients matched "${args.clientQuery}". Pick the client for this site visit:`,
            candidates: clientRes.candidates!
          }
        };
      }

      const propRes = await resolveProperty(ctx.tenantId, args.propertyQuery);
      if (propRes.status === 'AMBIGUOUS') {
        return {
          resolvedArgs: args,
          previewFields: [],
          preFlightWarnings: [],
          disambiguation: {
            fieldKey: 'propertyQuery',
            entityType: 'property',
            prompt: `Found ${propRes.candidates?.length || 'multiple'} properties matching "${args.propertyQuery}" in your database. Which one should I book?`,
            candidates: propRes.candidates!
          }
        };
      }
      if (propRes.status === 'NOT_FOUND') {
        const availableProps = await listAvailablePropertyCandidates(ctx.tenantId, args.propertyQuery, 5);
        if (availableProps.length > 0) {
          return {
            resolvedArgs: args,
            previewFields: [],
            preFlightWarnings: [],
            disambiguation: {
              fieldKey: 'propertyQuery',
              entityType: 'property',
              prompt: `I couldn't find an exact match for "${args.propertyQuery}". Pick a property from your database:`,
              candidates: availableProps
            }
          };
        }
        return {
          resolvedArgs: args,
          previewFields: [],
          preFlightWarnings: [],
          missingInfoPrompt: `No property matching "${args.propertyQuery}" exists in your inventory yet. Please share the exact property name or add the listing first.`,
          missingFields: ['propertyQuery'],
          quickReplies: ['No, cancel']
        };
      }

      if (clientRes.status === 'NOT_FOUND' && !isStepRef(args.clientQuery) && !isValidIndianPhoneInput(args.clientPhone)) {
        const recentClients = await listRecentClientCandidates(ctx.tenantId, 3);
        const options = [
          ...recentClients.map((c) => ({
            label: `${c.label} (${c.subtitle?.split('·')[0]?.trim() || 'CRM'})`,
            value: `Book visit for existing client ${c.label}`,
            tone: 'neutral' as const
          })),
          { label: 'No, cancel', value: '__CANCEL__', tone: 'danger' as const }
        ];
        return {
          resolvedArgs: args,
          previewFields: [],
          preFlightWarnings: [],
          missingInfoPrompt: `Client "${args.clientQuery}" is not in your CRM yet and no phone number was provided. Please share their 10-digit +91 mobile number to add them, or pick an existing client.`,
          missingFields: ['clientPhone'],
          clarification: {
            question: `"${args.clientQuery}" wasn't found in your CRM. Share their 10-digit +91 mobile number below or pick an existing client:`,
            kind: 'missing_fields',
            missingFields: ['clientPhone'],
            options
          }
        };
      }

      const warnings: string[] = [];
      // Slot collision pre-flight check (±45 minutes)
      const windowStart = new Date(scheduledAt.getTime() - 45 * 60000);
      const windowEnd = new Date(scheduledAt.getTime() + 45 * 60000);
      const conflict = (await RealEstateSiteVisit.findOne({
        tenantId: ctx.tenantId,
        scheduledAt: { $gte: windowStart, $lte: windowEnd },
        status: { $nin: ['Cancelled', 'Completed', 'No Show'] }
      }).lean()) as any;
      if (conflict) {
        warnings.push(
          `Time overlap: "${conflict.clientName}" already has a visit at ${conflict.projectNameOrProperty} (${formatIndianDateTime(conflict.scheduledAt)}).`
        );
      }

      const clientLabel =
        clientRes.status === 'FOUND'
          ? `${clientRes.doc.name} (${clientRes.doc.phone})`
          : isStepRef(args.clientQuery)
          ? 'From earlier step'
          : args.clientQuery;
      const propLabel =
        propRes.status === 'FOUND'
          ? propRes.doc.title || propRes.doc.name
          : isStepRef(args.propertyQuery)
          ? 'From earlier step'
          : args.propertyQuery;

      return {
        resolvedArgs: {
          ...args,
          clientQuery: clientRes.status === 'FOUND' ? String(clientRes.doc._id) : args.clientQuery,
          propertyQuery: propRes.status === 'FOUND' ? String(propRes.doc._id) : args.propertyQuery,
          scheduledAtIso: scheduledAt.toISOString(),
          resolvedPropTitle: propLabel
        },
        previewFields: [
          { key: 'client', label: 'Client', value: clientLabel },
          { key: 'property', label: 'Property / Project', value: propLabel },
          { key: 'scheduledAt', label: 'Date & Time (IST)', value: formatIndianDateTime(scheduledAt) },
          { key: 'agentName', label: 'Advisor', value: args.agentName || ctx.userName || 'Sales Desk', editable: true },
          ...(args.cabPickupLocation ? [{ key: 'cabPickupLocation', label: 'Cab Pickup', value: args.cabPickupLocation, editable: true }] : [])
        ],
        preFlightWarnings: warnings,
        title: `Schedule Visit: ${propLabel}`,
        deepLinkTab: 'site_visits'
      };
    },
    execute: async (args, ctx) => {
      const scheduledAt = args.scheduledAtIso
        ? new Date(args.scheduledAtIso)
        : parseIndianDateTime(args.dateText, args.timeText || '11:00 AM') || new Date(Date.now() + 86400000);

      const clientRes = await resolveClient(ctx.tenantId, args.clientQuery);
      const propRes = await resolveProperty(ctx.tenantId, args.propertyQuery);

      if (clientRes.status !== 'FOUND' && !isValidIndianPhoneInput(args.clientPhone)) {
        return {
          success: false,
          summary: `Client "${args.clientQuery}" must exist in your CRM (with a valid 10-digit phone number) before booking a visit.`
        };
      }

      const clientName = clientRes.status === 'FOUND' ? clientRes.doc.name : args.clientQuery;
      const clientPhone =
        clientRes.status === 'FOUND'
          ? clientRes.doc.phone
          : normalizeIndianPhone(args.clientPhone || '');
      const propTitle =
        propRes.status === 'FOUND'
          ? propRes.doc.title || propRes.doc.name
          : args.resolvedPropTitle || args.propertyQuery;

      const otp = String(crypto.randomInt(1000, 9999));

      const created = await RealEstateSiteVisit.create({
        tenantId: ctx.tenantId,
        vertical: 'broker_os',
        leadId: clientRes.status === 'FOUND' ? String(clientRes.doc._id) : undefined,
        propertyId: propRes.status === 'FOUND' ? String(propRes.doc._id) : undefined,
        clientName,
        clientPhone,
        agentName: args.agentName || ctx.userName || 'Sales Desk',
        projectNameOrProperty: propTitle,
        scheduledAt,
        status: 'Booked',
        cabPickupLocation: args.cabPickupLocation,
        visitProofOtp: otp,
        otpVerificationStatus: 'Pending',
        notes: args.notes
      });

      return {
        success: true,
        summary: `Booked site visit for ${clientName} at ${propTitle} on ${formatIndianDateTime(scheduledAt)} (OTP: ${otp}).`,
        affectedModel: 'RealEstateSiteVisit',
        affectedId: String(created._id),
        deepLinkTab: 'site_visits',
        outputs: { visitId: String(created._id), visitOtp: otp, clientName, propertyTitle: propTitle },
        undo: {
          operation: 'DELETE',
          modelName: 'RealEstateSiteVisit',
          documentId: String(created._id)
        }
      };
    }
  },
  {
    name: 'visits.bulk_schedule',
    domain: 'VISITS_TASKS',
    title: 'Bulk Schedule Site Visits',
    description: 'Schedules multiple site visits in a single tour itinerary (e.g., 2–5 properties back-to-back for a client).',
    riskTier: 'T2',
    minRole: 'advisor',
    undoSupported: false,
    deepLinkTab: 'site_visits',
    handbookHint: '{ items: Array<{ clientQuery: string, propertyQuery: string, dateText: string, timeText?: string, agentName?: string }> }',
    inputSchema: z.object({
      items: z
        .array(
          z.object({
            clientQuery: z.string().min(1),
            propertyQuery: z.string().min(1),
            dateText: z.string().min(1),
            timeText: z.string().optional(),
            agentName: z.string().optional()
          })
        )
        .min(1)
        .max(8)
    }),
    prepare: async (args, ctx) => {
      // 1. Validate & resolve property queries against MongoDB first so DB matches/choices are surfaced!
      const resolvedItems: any[] = [];
      const missingClients: string[] = [];

      for (let idx = 0; idx < args.items.length; idx++) {
        const it = args.items[idx];
        const dt = parseIndianDateTime(it.dateText, it.timeText || '11:00 AM');
        if (!dt) {
          return {
            resolvedArgs: args,
            previewFields: [],
            preFlightWarnings: [],
            missingInfoPrompt: `Please share a clear date and time for ${it.clientQuery}'s site visit (for example: "Today 4:00 PM" or "Tomorrow 11:00 AM").`,
            missingFields: ['dateText', 'timeText']
          };
        }

        const propRes = await resolveProperty(ctx.tenantId, it.propertyQuery);
        if (propRes.status === 'AMBIGUOUS') {
          return {
            resolvedArgs: args,
            previewFields: [],
            preFlightWarnings: [],
            disambiguation: {
              fieldKey: 'propertyQuery',
              entityType: 'property',
              prompt: `Found ${propRes.candidates?.length || 'multiple'} properties matching "${it.propertyQuery}" in your database. Which property should I book for these site visits?`,
              candidates: propRes.candidates!
            }
          };
        }
        if (propRes.status === 'NOT_FOUND') {
          const availableProps = await listAvailablePropertyCandidates(ctx.tenantId, it.propertyQuery, 5);
          if (availableProps.length > 0) {
            return {
              resolvedArgs: args,
              previewFields: [],
              preFlightWarnings: [],
              disambiguation: {
                fieldKey: 'propertyQuery',
                entityType: 'property',
                prompt: `I couldn't find an exact property matching "${it.propertyQuery}". Pick one from your database:`,
                candidates: availableProps
              }
            };
          }
          return {
            resolvedArgs: args,
            previewFields: [],
            preFlightWarnings: [],
            missingInfoPrompt: `No property matching "${it.propertyQuery}" was found in your database. Please add a property or share an exact project name.`,
            missingFields: ['propertyQuery'],
            quickReplies: ['No, cancel']
          };
        }

        const clientRes = await resolveClient(ctx.tenantId, it.clientQuery);
        if (clientRes.status === 'AMBIGUOUS') {
          return {
            resolvedArgs: args,
            previewFields: [],
            preFlightWarnings: [],
            disambiguation: {
              fieldKey: `items.${idx}.clientQuery`,
              entityType: 'client',
              prompt: `Multiple clients matched "${it.clientQuery}". Pick which client to book:`,
              candidates: clientRes.candidates!
            }
          };
        }
        if (clientRes.status === 'NOT_FOUND' && !isStepRef(it.clientQuery)) {
          missingClients.push(it.clientQuery);
        }

        const resolvedPropTitle =
          propRes.status === 'FOUND' ? propRes.doc.title || propRes.doc.name : it.propertyQuery;
        const resolvedPropId = propRes.status === 'FOUND' ? String(propRes.doc._id) : it.propertyQuery;
        const resolvedClientLabel =
          clientRes.status === 'FOUND'
            ? `${clientRes.doc.name} (${clientRes.doc.phone})`
            : isStepRef(it.clientQuery)
            ? 'New client (from earlier step)'
            : it.clientQuery;

        resolvedItems.push({
          ...it,
          propertyQuery: resolvedPropId,
          resolvedPropTitle,
          clientQuery: clientRes.status === 'FOUND' ? String(clientRes.doc._id) : it.clientQuery,
          resolvedClientLabel,
          scheduledAtIso: dt.toISOString()
        });
      }

      if (missingClients.length > 0) {
        const recentClients = await listRecentClientCandidates(ctx.tenantId, 3);
        const options = [
          ...recentClients.map((c) => ({
            label: `Use ${c.label}`,
            value: `Use existing client ${c.label}`,
            tone: 'neutral' as const
          })),
          { label: 'No, cancel', value: '__CANCEL__', tone: 'danger' as const }
        ];
        const uniqueMissing = Array.from(new Set(missingClients));
        return {
          resolvedArgs: args,
          previewFields: [],
          preFlightWarnings: [],
          missingInfoPrompt: `These client(s) are not in your CRM yet and no phone numbers were provided: ${uniqueMissing.join(', ')}. Please share their 10-digit +91 mobile numbers (or clarify which existing CRM clients to book).`,
          missingFields: ['clientPhone'],
          clarification: {
            question: `I couldn't find ${uniqueMissing.join(', ')} in your CRM and no phone numbers were mentioned. Please share their 10-digit +91 numbers below, or pick existing clients:`,
            kind: 'missing_fields',
            missingFields: ['clientPhone'],
            options
          }
        };
      }

      const previewFields = resolvedItems.map((it: any, idx: number) => ({
        key: `visit_${idx + 1}`,
        label: `Visit #${idx + 1}`,
        value: `${it.resolvedClientLabel} @ ${it.resolvedPropTitle} · ${formatIndianDateTime(new Date(it.scheduledAtIso))}`
      }));
      return {
        resolvedArgs: { items: resolvedItems },
        previewFields,
        preFlightWarnings: [],
        title: `Schedule ${resolvedItems.length} Site Visits`,
        deepLinkTab: 'site_visits'
      };
    },
    execute: async (args, ctx) => {
      const createdIds: string[] = [];
      for (const item of args.items) {
        const clientRes = await resolveClient(ctx.tenantId, item.clientQuery);
        if (clientRes.status !== 'FOUND' || !clientRes.doc) {
          return {
            success: false,
            summary: `Client "${item.clientQuery}" must exist in CRM (with a valid phone number) before booking a visit.`
          };
        }
        const propRes = await resolveProperty(ctx.tenantId, item.propertyQuery);
        const scheduledAt = item.scheduledAtIso
          ? new Date(item.scheduledAtIso)
          : parseIndianDateTime(item.dateText, item.timeText || '11:00 AM') || new Date(Date.now() + 86400000);
        const doc = await RealEstateSiteVisit.create({
          tenantId: ctx.tenantId,
          vertical: 'broker_os',
          leadId: String(clientRes.doc._id),
          propertyId: propRes.status === 'FOUND' ? String(propRes.doc._id) : undefined,
          clientName: clientRes.doc.name,
          clientPhone: clientRes.doc.phone,
          agentName: item.agentName || ctx.userName || 'Sales Desk',
          projectNameOrProperty:
            propRes.status === 'FOUND'
              ? propRes.doc.title || propRes.doc.name
              : item.resolvedPropTitle || item.propertyQuery,
          scheduledAt,
          status: 'Booked',
          visitProofOtp: String(crypto.randomInt(1000, 9999)),
          otpVerificationStatus: 'Pending'
        });
        createdIds.push(String(doc._id));
      }
      return {
        success: true,
        summary: `Scheduled ${createdIds.length} site visit(s) in bulk.`,
        affectedModel: 'RealEstateSiteVisit',
        affectedId: createdIds[0],
        deepLinkTab: 'site_visits',
        outputs: { visitIds: createdIds, visitId: createdIds[0] }
      };
    }
  },
  {
    name: 'visits.reschedule_or_cancel',
    domain: 'VISITS_TASKS',
    title: 'Reschedule or Cancel Site Visit',
    description: 'Reschedules a site visit to a new date/time or marks it Cancelled / No Show.',
    riskTier: 'T2',
    minRole: 'advisor',
    undoSupported: true,
    deepLinkTab: 'site_visits',
    handbookHint: '{ visitQuery: string, action: "reschedule"|"cancel"|"no_show", dateText?: string, timeText?: string, reason?: string }',
    inputSchema: z.object({
      visitQuery: z.string().min(1),
      action: z.enum(['reschedule', 'cancel', 'no_show']),
      dateText: z.string().optional(),
      timeText: z.string().optional(),
      reason: z.string().optional()
    }),
    prepare: async (args, ctx) => {
      const res = await resolveVisit(ctx.tenantId, args.visitQuery);
      if (res.status === 'AMBIGUOUS') {
        return {
          resolvedArgs: args,
          previewFields: [],
          preFlightWarnings: [],
          disambiguation: {
            fieldKey: 'visitQuery',
            entityType: 'visit',
            prompt: `Multiple site visits matched "${args.visitQuery}". Pick which visit to update:`,
            candidates: res.candidates!
          }
        };
      }
      if (res.status === 'NOT_FOUND') {
        return { resolvedArgs: args, previewFields: [], preFlightWarnings: [], missingInfoPrompt: `Site visit "${args.visitQuery}" not found.` };
      }
      const v = res.doc;
      const newDate = args.action === 'reschedule' ? parseIndianDateTime(args.dateText, args.timeText) : null;
      if (args.action === 'reschedule' && !newDate) {
        return {
          resolvedArgs: args,
          previewFields: [],
          preFlightWarnings: [],
          missingInfoPrompt: 'Please specify the new date and time to reschedule this visit.'
        };
      }
      return {
        resolvedArgs: { ...args, visitQuery: String(v._id), newDateIso: newDate?.toISOString() },
        previewFields: [
          { key: 'visit', label: 'Site Visit', value: `${v.clientName} @ ${v.projectNameOrProperty}` },
          ...(newDate
            ? [{ key: 'scheduledAt', label: 'New Time', previousValue: formatIndianDateTime(v.scheduledAt), value: formatIndianDateTime(newDate) }]
            : [{ key: 'status', label: 'Status', previousValue: v.status, value: args.action === 'cancel' ? 'Cancelled' : 'No Show' }]),
          ...(args.reason ? [{ key: 'reason', label: 'Reason', value: args.reason, editable: true }] : [])
        ],
        preFlightWarnings: [],
        title: args.action === 'reschedule' ? `Reschedule Visit: ${v.clientName}` : `Cancel Visit: ${v.clientName}`,
        deepLinkTab: 'site_visits'
      };
    },
    execute: async (args, ctx) => {
      const res = await resolveVisit(ctx.tenantId, args.visitQuery);
      if (res.status !== 'FOUND' || !res.doc) return { success: false, summary: 'Site visit not found.' };
      const before = res.doc;
      const updates: Record<string, any> = {};
      if (args.action === 'reschedule' && args.newDateIso) {
        updates.scheduledAt = new Date(args.newDateIso);
        updates.status = 'Booked';
      } else {
        updates.status = args.action === 'cancel' ? 'Cancelled' : 'No Show';
      }
      if (args.reason) updates.notes = args.reason;

      await RealEstateSiteVisit.updateOne({ _id: before._id, tenantId: ctx.tenantId }, { $set: updates });
      return {
        success: true,
        summary:
          args.action === 'reschedule'
            ? `Rescheduled ${before.clientName}’s visit to ${formatIndianDateTime(updates.scheduledAt)}.`
            : `Marked ${before.clientName}’s visit at ${before.projectNameOrProperty} as ${updates.status}.`,
        affectedModel: 'RealEstateSiteVisit',
        affectedId: String(before._id),
        deepLinkTab: 'site_visits',
        undo: {
          operation: 'RESTORE',
          modelName: 'RealEstateSiteVisit',
          documentId: String(before._id),
          beforeSnapshot: { scheduledAt: before.scheduledAt, status: before.status, notes: before.notes }
        }
      };
    }
  },
  {
    name: 'visits.verify_otp_or_feedback',
    domain: 'VISITS_TASKS',
    title: 'Complete Visit / Verify OTP & Feedback',
    description: 'Verifies visit proof OTP, logs structured client feedback, rating (1–5), and next step, and marks the visit Completed.',
    riskTier: 'T1',
    minRole: 'advisor',
    undoSupported: true,
    deepLinkTab: 'site_visits',
    handbookHint: '{ visitQuery: string, otp?: string, structuredFeedback?: "Interested"|"Price Issue"|"Layout Issue"|"Location Issue"|"Ready for Offer", nextStep?: "Send Cost Sheet"|"Schedule 2nd Visit"|"Make Offer"|"Not Interested", rating?: number, feedbackNotes?: string }',
    inputSchema: z.object({
      visitQuery: z.string().min(1),
      otp: z.string().optional(),
      structuredFeedback: z
        .enum(['Interested', 'Price Issue', 'Layout Issue', 'Location Issue', 'Ready for Offer'])
        .optional(),
      nextStep: z.enum(['Send Cost Sheet', 'Schedule 2nd Visit', 'Make Offer', 'Not Interested']).optional(),
      rating: z.number().int().min(1).max(5).optional(),
      feedbackNotes: z.string().optional()
    }),
    prepare: async (args, ctx) => {
      const res = await resolveVisit(ctx.tenantId, args.visitQuery);
      if (res.status === 'AMBIGUOUS') {
        return {
          resolvedArgs: args,
          previewFields: [],
          preFlightWarnings: [],
          disambiguation: {
            fieldKey: 'visitQuery',
            entityType: 'visit',
            prompt: `Multiple site visits matched "${args.visitQuery}". Pick the visit:`,
            candidates: res.candidates!
          }
        };
      }
      if (res.status === 'NOT_FOUND') {
        return { resolvedArgs: args, previewFields: [], preFlightWarnings: [], missingInfoPrompt: `Site visit "${args.visitQuery}" not found.` };
      }
      const v = res.doc;
      const warnings: string[] = [];
      if (args.otp && v.visitProofOtp && args.otp.trim() !== String(v.visitProofOtp).trim()) {
        warnings.push(`OTP mismatch: entered ${args.otp}, expected ${v.visitProofOtp}.`);
      }
      return {
        resolvedArgs: { ...args, visitQuery: String(v._id) },
        previewFields: [
          { key: 'visit', label: 'Site Visit', value: `${v.clientName} @ ${v.projectNameOrProperty}` },
          { key: 'status', label: 'Status', previousValue: v.status, value: 'Completed' },
          ...(args.structuredFeedback ? [{ key: 'structuredFeedback', label: 'Feedback', value: args.structuredFeedback }] : []),
          ...(args.nextStep ? [{ key: 'nextStep', label: 'Next Step', value: args.nextStep }] : []),
          ...(args.rating ? [{ key: 'rating', label: 'Rating', value: `${args.rating} / 5` }] : []),
          ...(args.feedbackNotes ? [{ key: 'feedbackNotes', label: 'Notes', value: args.feedbackNotes, editable: true }] : [])
        ],
        preFlightWarnings: warnings,
        title: `Complete Visit: ${v.clientName}`,
        deepLinkTab: 'site_visits'
      };
    },
    execute: async (args, ctx) => {
      const res = await resolveVisit(ctx.tenantId, args.visitQuery);
      if (res.status !== 'FOUND' || !res.doc) return { success: false, summary: 'Site visit not found.' };
      const before = res.doc;
      const otpValid = Boolean(args.otp && before.visitProofOtp && args.otp.trim() === String(before.visitProofOtp).trim());

      const updates: Record<string, any> = {
        status: 'Completed',
        completedAt: new Date(),
        ...(args.structuredFeedback ? { structuredFeedback: args.structuredFeedback } : {}),
        ...(args.nextStep ? { nextStep: args.nextStep } : {}),
        ...(args.rating ? { feedbackRating: args.rating } : {}),
        ...(args.feedbackNotes ? { feedbackNotes: args.feedbackNotes } : {}),
        ...(otpValid ? { otpVerificationStatus: 'Verified', otpVerifiedAt: new Date(), otpVerifiedBy: ctx.userName || 'Pipo AI' } : {})
      };

      await RealEstateSiteVisit.updateOne({ _id: before._id, tenantId: ctx.tenantId }, { $set: updates });
      return {
        success: true,
        summary: `Marked ${before.clientName}’s visit at ${before.projectNameOrProperty} Completed${otpValid ? ' (OTP verified)' : ''}${args.structuredFeedback ? ` — ${args.structuredFeedback}` : ''}.`,
        affectedModel: 'RealEstateSiteVisit',
        affectedId: String(before._id),
        deepLinkTab: 'site_visits',
        undo: {
          operation: 'RESTORE',
          modelName: 'RealEstateSiteVisit',
          documentId: String(before._id),
          beforeSnapshot: {
            status: before.status,
            completedAt: before.completedAt,
            structuredFeedback: before.structuredFeedback,
            nextStep: before.nextStep,
            feedbackRating: before.feedbackRating,
            feedbackNotes: before.feedbackNotes,
            otpVerificationStatus: before.otpVerificationStatus
          }
        }
      };
    }
  },
  {
    name: 'tasks.list',
    domain: 'VISITS_TASKS',
    title: 'List Follow-Up Tasks',
    description: 'Lists open, overdue, or due-today brokerage activity tasks and reminders.',
    riskTier: 'T0',
    minRole: 'advisor',
    undoSupported: false,
    deepLinkTab: 'site_visits',
    handbookHint: '{ filter?: "open"|"overdue"|"today"|"completed", limit?: number }',
    inputSchema: z.object({
      filter: z.enum(['open', 'overdue', 'today', 'completed']).optional(),
      limit: z.number().int().min(1).max(20).optional()
    }),
    execute: async (args, ctx) => {
      const now = new Date();
      const q: Record<string, any> = { tenantId: ctx.tenantId };
      if (args.filter === 'completed') {
        q.status = 'Completed';
      } else if (args.filter === 'overdue') {
        q.status = 'Open';
        q.dueAt = { $lt: now };
      } else if (args.filter === 'today') {
        const s = new Date(now);
        s.setHours(0, 0, 0, 0);
        const e = new Date(now);
        e.setHours(23, 59, 59, 999);
        q.status = 'Open';
        q.dueAt = { $gte: s, $lte: e };
      } else {
        q.status = { $in: ['Open', 'Snoozed'] };
      }

      const tasks = await RealEstateActivityTask.find(q).sort({ dueAt: 1 }).limit(args.limit || 10).lean();
      return {
        success: true,
        summary: tasks.length > 0 ? `Found ${tasks.length} task(s).` : 'No matching tasks found.',
        deepLinkTab: 'site_visits',
        data: { tasks },
        cards: (tasks as any[]).map((t) => ({
          title: t.title,
          subtitle: `${t.type}${t.clientName ? ` · ${t.clientName}` : ''} · Due ${formatIndianDateTime(t.dueAt)}`,
          badge: `${t.priority} · ${t.status}`,
          deepLinkTab: 'site_visits',
          entityId: String(t._id)
        }))
      };
    }
  },
  {
    name: 'tasks.create_or_update',
    domain: 'VISITS_TASKS',
    title: 'Create or Complete Follow-Up Task',
    description: 'Creates a new callback/follow-up/document-pickup task (mode="create") or marks an existing task Completed/Snoozed (mode="complete"|"snooze").',
    riskTier: 'T1',
    minRole: 'advisor',
    undoSupported: true,
    deepLinkTab: 'site_visits',
    handbookHint: '{ mode: "create"|"complete"|"snooze", title?: string, taskQuery?: string, type?: "Callback"|"Follow-up"|"Document Pickup"|"Builder Meeting"|"Site Visit Prep", clientQuery?: string, dueDate?: string, dueTime?: string, priority?: "High"|"Medium"|"Low", notes?: string }',
    inputSchema: z.object({
      mode: z.enum(['create', 'complete', 'snooze']).default('create'),
      title: z.string().optional(),
      taskQuery: z.string().optional(),
      type: z.enum(['Callback', 'Follow-up', 'Document Pickup', 'Builder Meeting', 'Site Visit Prep']).optional(),
      clientQuery: z.string().optional(),
      dueDate: z.string().optional(),
      dueTime: z.string().optional(),
      priority: z.enum(['High', 'Medium', 'Low']).optional(),
      notes: z.string().optional()
    }),
    prepare: async (args, ctx) => {
      if (args.mode === 'create') {
        const dueAt = parseIndianDateTime(args.dueDate || 'tomorrow', args.dueTime || '11:00 AM') || new Date(Date.now() + 86400000);
        const title = args.title || `${args.type || 'Follow-up'}${args.clientQuery && !isStepRef(args.clientQuery) ? ` — ${args.clientQuery}` : ''}`;
        return {
          resolvedArgs: { ...args, title, dueAtIso: dueAt.toISOString() },
          previewFields: [
            { key: 'title', label: 'Task', value: title, editable: true },
            { key: 'type', label: 'Type', value: args.type || 'Follow-up' },
            { key: 'dueAt', label: 'Due (IST)', value: formatIndianDateTime(dueAt) },
            { key: 'priority', label: 'Priority', value: args.priority || 'Medium' }
          ],
          preFlightWarnings: [],
          title: `Create Task: ${title}`,
          deepLinkTab: 'site_visits'
        };
      }

      const taskRes = await resolveTask(ctx.tenantId, args.taskQuery || args.title);
      if (taskRes.status === 'AMBIGUOUS') {
        return {
          resolvedArgs: args,
          previewFields: [],
          preFlightWarnings: [],
          disambiguation: {
            fieldKey: 'taskQuery',
            entityType: 'task',
            prompt: 'Multiple tasks matched. Pick the exact task:',
            candidates: taskRes.candidates!
          }
        };
      }
      if (taskRes.status === 'NOT_FOUND') {
        return { resolvedArgs: args, previewFields: [], preFlightWarnings: [], missingInfoPrompt: `Task "${args.taskQuery || args.title}" not found.` };
      }
      const t = taskRes.doc;
      return {
        resolvedArgs: { ...args, taskQuery: String(t._id) },
        previewFields: [
          { key: 'title', label: 'Task', value: t.title },
          { key: 'status', label: 'Status', previousValue: t.status, value: args.mode === 'complete' ? 'Completed' : 'Snoozed' }
        ],
        preFlightWarnings: [],
        title: `${args.mode === 'complete' ? 'Complete' : 'Snooze'} Task: ${t.title}`,
        deepLinkTab: 'site_visits'
      };
    },
    execute: async (args, ctx) => {
      if (args.mode === 'create') {
        let clientName: string | undefined;
        let clientPhone: string | undefined;
        let leadId: string | undefined;
        if (args.clientQuery) {
          const c = await resolveClient(ctx.tenantId, args.clientQuery);
          if (c.status === 'FOUND' && c.doc) {
            clientName = c.doc.name;
            clientPhone = c.doc.phone;
            leadId = String(c.doc._id);
          } else {
            clientName = args.clientQuery;
          }
        }
        const dueAt = args.dueAtIso
          ? new Date(args.dueAtIso)
          : parseIndianDateTime(args.dueDate || 'tomorrow', args.dueTime || '11:00 AM') || new Date(Date.now() + 86400000);
        const taskCode = `TSK-${Date.now().toString().slice(-5)}`;
        const baseType = args.type || 'Follow-up';
        const resolvedTitle =
          args.title && args.title !== baseType
            ? args.title
            : `${baseType}${clientName ? ` with ${clientName}` : ''}`;
        const created = await RealEstateActivityTask.create({
          tenantId: ctx.tenantId,
          vertical: 'broker_os',
          taskCode,
          title: resolvedTitle,
          type: baseType,
          leadId,
          clientName,
          clientPhone,
          dueAt,
          priority: args.priority || 'Medium',
          assignedTo: ctx.userName || 'Advisor',
          status: 'Open',
          notes: args.notes
        });
        return {
          success: true,
          summary: `Created task "${created.title}" due ${formatIndianDateTime(dueAt)}.`,
          affectedModel: 'RealEstateActivityTask',
          affectedId: String(created._id),
          deepLinkTab: 'site_visits',
          outputs: { taskId: String(created._id), taskCode },
          undo: { operation: 'DELETE', modelName: 'RealEstateActivityTask', documentId: String(created._id) }
        };
      }

      const taskRes = await resolveTask(ctx.tenantId, args.taskQuery || args.title);
      if (taskRes.status !== 'FOUND' || !taskRes.doc) return { success: false, summary: 'Task not found.' };
      const before = taskRes.doc;
      const updates: Record<string, any> =
        args.mode === 'complete'
          ? { status: 'Completed', completedAt: new Date(), outcomeNote: args.notes || 'Completed via Pipo AI' }
          : { status: 'Snoozed', snoozedUntil: new Date(Date.now() + 86400000), dueAt: new Date(Date.now() + 86400000) };

      await RealEstateActivityTask.updateOne({ _id: before._id, tenantId: ctx.tenantId }, { $set: updates });
      return {
        success: true,
        summary: `Marked task "${before.title}" as ${updates.status}.`,
        affectedModel: 'RealEstateActivityTask',
        affectedId: String(before._id),
        deepLinkTab: 'site_visits',
        undo: {
          operation: 'RESTORE',
          modelName: 'RealEstateActivityTask',
          documentId: String(before._id),
          beforeSnapshot: { status: before.status, completedAt: before.completedAt, dueAt: before.dueAt, snoozedUntil: before.snoozedUntil }
        }
      };
    }
  },

  {
    name: 'visits.convert_to_deal',
    domain: 'VISITS_TASKS',
    title: 'Convert Site Visit to Deal',
    description: 'Converts a scheduled or completed site visit directly into an active Deal 360° record.',
    riskTier: 'T2',
    minRole: 'advisor',
    undoSupported: true,
    deepLinkTab: 'deals',
    handbookHint:
      '{ visitQuery: string (visit ID, client name, or project), dealValue?: number|string ("4.5 Cr"), commissionPercentage?: number (default 2), dealCategory?: "Primary Developer"|"Resale"|"Rental", notes?: string }',
    inputSchema: z.object({
      visitQuery: z.string().min(1),
      dealValue: z.union([z.number(), z.string()]).optional(),
      commissionPercentage: z.number().min(0).max(25).optional(),
      dealCategory: z.enum(['Primary Developer', 'Resale', 'Rental']).optional(),
      notes: z.string().max(400).optional()
    }),
    prepare: async (args, ctx) => {
      const visitRes = await resolveVisit(ctx.tenantId, args.visitQuery);
      if (visitRes.status === 'AMBIGUOUS') {
        return {
          resolvedArgs: args,
          previewFields: [],
          preFlightWarnings: [],
          disambiguation: {
            fieldKey: 'visitQuery',
            entityType: 'visit',
            prompt: `Multiple site visits match "${args.visitQuery}". Which visit should be converted to a deal?`,
            candidates: visitRes.candidates || []
          }
        };
      }
      if (visitRes.status !== 'FOUND' || !visitRes.doc) {
        return {
          resolvedArgs: args,
          previewFields: [],
          preFlightWarnings: [],
          missingInfoPrompt: `Site visit "${args.visitQuery}" was not found. Which client or project visit should I convert to a deal?`,
          quickReplies: ['Show today’s site visits', 'No, cancel']
        };
      }
      const v = visitRes.doc;
      const parsedVal = parseIndianCurrency(args.dealValue) || 22500000;
      const pct = args.commissionPercentage ?? 2;
      const warnings: string[] = [];
      if (v.dealId) {
        warnings.push('This visit is already linked to an existing deal; executing will return the existing deal.');
      }
      return {
        resolvedArgs: {
          ...args,
          visitId: String(v._id),
          dealValueNum: parsedVal,
          commissionPercentage: pct
        },
        title: `Convert Visit → Deal: ${v.clientName}`,
        subtitle: v.projectNameOrProperty,
        previewFields: [
          { key: 'clientName', label: 'Client', value: v.clientName },
          { key: 'property', label: 'Property / Project', value: v.projectNameOrProperty },
          { key: 'dealValue', label: 'Deal Value', value: formatINR(parsedVal), editable: true, inputType: 'text' },
          { key: 'commissionPercentage', label: 'Brokerage %', value: `${pct}%`, editable: true, inputType: 'number' }
        ],
        preFlightWarnings: warnings,
        deepLinkTab: 'deals'
      };
    },
    execute: async (args, ctx) => {
      const visit = await RealEstateSiteVisit.findOne({ _id: args.visitId, tenantId: ctx.tenantId });
      if (!visit) return { success: false, summary: 'Site visit not found.' };

      if (visit.dealId) {
        const existing = await RealEstateDeal.findOne({ _id: visit.dealId, tenantId: ctx.tenantId }).lean() as any;
        if (existing) {
          return {
            success: true,
            summary: `Visit already linked to deal ${existing.dealNumber} (${existing.clientName}).`,
            affectedModel: 'RealEstateDeal',
            affectedId: String(existing._id),
            deepLinkTab: 'deals',
            outputs: { dealId: String(existing._id), dealNumber: existing.dealNumber },
            undo: { operation: 'NONE' }
          };
        }
      }

      const dealValue = parseIndianCurrency(args.dealValue) || Number(args.dealValueNum) || 22500000;
      const commissionPercentage = Number(args.commissionPercentage ?? 2);
      const grossCommission = Math.round(dealValue * (commissionPercentage / 100));
      const dealNumber = `CP-DL-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 8999)}`;

      const created = await RealEstateDeal.create({
        tenantId: ctx.tenantId,
        vertical: 'broker_os',
        dealNumber,
        visitId: String(visit._id),
        leadId: visit.leadId,
        propertyId: visit.propertyId,
        clientName: visit.clientName,
        clientPhone: visit.clientPhone,
        agentName: visit.agentName || ctx.userName || 'Advisor',
        propertyOrUnitTitle: visit.projectNameOrProperty,
        dealType: 'Sale',
        dealCategory: args.dealCategory || 'Primary Developer',
        dealValue,
        commissionPercentage,
        grossCommission,
        currency: 'INR',
        stage: 'Offer',
        country: 'IN',
        expectedCloseDate: new Date(Date.now() + 30 * 86400000),
        notes: args.notes || `Converted from site visit (${visit.projectNameOrProperty}) via Pipo AI.`
      });

      visit.dealId = String(created._id);
      visit.status = 'Completed';
      visit.completedAt = visit.completedAt || new Date();
      await visit.save();

      return {
        success: true,
        summary: `Converted ${visit.clientName}'s visit (${visit.projectNameOrProperty}) into Deal ${dealNumber} worth ${formatINR(dealValue)}.`,
        affectedModel: 'RealEstateDeal',
        affectedId: String(created._id),
        deepLinkTab: 'deals',
        outputs: { dealId: String(created._id), dealNumber },
        undo: { operation: 'DELETE', modelName: 'RealEstateDeal', documentId: String(created._id) }
      };
    }
  }
];
