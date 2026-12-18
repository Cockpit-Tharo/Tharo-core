import { z } from 'zod';
import SalonAppointment from '../../../../../models/salon/SalonAppointment';
import SalonClient from '../../../../../models/salon/SalonClient';
import SalonService from '../../../../../models/salon/SalonService';
import SalonStaff from '../../../../../models/salon/SalonStaff';
import SalonWaitlist from '../../../../../models/salon/SalonWaitlist';
import {
  buildSalonFilter,
  checkSalonDateClosure,
  getOrCreateSalonSettings,
  normalizeSalonBranchId,
  resolveMongoTenantId
} from '../../../../salon/salonHelpers';
import { deductAppointmentBackbarConsumables } from '../../../../salon/salonInventoryRoutes';
import { syncSalonClientToCustomer } from '../../../../salon/salonCustomerSyncService';
import { invalidateSalonReportCache } from '../../../../salon/salonReportService';
import { triggerWorkflowsForEvent } from '../../../../automation/workflowEngine';
import { escapeRegex } from '../../../../real_estate/realEstateSecurity';
import { BrokerToolDefinition } from '../../types';
import {
  formatINR,
  formatIndianDateTime,
  getTodayIstIsoDate,
  isValidIndianPhoneInput,
  normalizeIndianPhone,
  parseIndianDateTime
} from '../../formatters';
import { isStepRef } from '../../entityResolver';
import {
  resolveSalonAppointment,
  resolveSalonClient,
  resolveSalonService,
  resolveSalonStaff,
  resolveSalonWaitlistEntry
} from '../../salonEntityResolver';

function resolveSalonDateWindow(dateHint?: string): { start: Date; end: Date; label: string } {
  const hint = String(dateHint || 'today').trim().toLowerCase();
  const baseDate = parseIndianDateTime(hint === 'all' ? 'today' : hint, null) || new Date();
  const istIso = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).format(baseDate);
  return {
    start: new Date(`${istIso}T00:00:00+05:30`),
    end: new Date(`${istIso}T23:59:59+05:30`),
    label: istIso
  };
}

export const salonScheduleWaitlistTools: BrokerToolDefinition[] = [
  {
    name: 'salon.schedule.list',
    vertical: 'salon',
    domain: 'SALON_SCHEDULE',
    title: 'List Salon Appointments',
    description: 'Lists salon appointments filtered by date (today/tomorrow/DD-MM-YYYY/all), stylist name, client name, or status.',
    riskTier: 'T0',
    minRole: 'advisor',
    undoSupported: false,
    deepLinkTab: 'schedule',
    handbookHint: '{ dateHint?: "today"|"tomorrow"|"all"|string, stylistQuery?: string, clientQuery?: string, status?: string, limit?: number }',
    inputSchema: z.object({
      dateHint: z.string().optional(),
      stylistQuery: z.string().optional(),
      clientQuery: z.string().optional(),
      status: z.string().optional(),
      limit: z.number().int().min(1).max(25).optional()
    }),
    execute: async (args, ctx) => {
      const extra: Record<string, any> = {};
      if (args.dateHint && String(args.dateHint).toLowerCase() !== 'all') {
        const w = resolveSalonDateWindow(args.dateHint);
        extra.scheduledTime = { $gte: w.start, $lte: w.end };
      } else if (!args.dateHint && !args.clientQuery) {
        const w = resolveSalonDateWindow('today');
        extra.scheduledTime = { $gte: w.start, $lte: w.end };
      }
      if (args.status) extra.status = String(args.status).toLowerCase();
      if (args.stylistQuery) extra.stylistName = { $regex: escapeRegex(String(args.stylistQuery).trim()), $options: 'i' };
      if (args.clientQuery) extra.clientName = { $regex: escapeRegex(String(args.clientQuery).trim()), $options: 'i' };

      const filter = await buildSalonFilter(ctx.tenantId, { branchId: ctx.branchId, extra });
      const appts = await SalonAppointment.find(filter)
        .sort({ scheduledTime: 1 })
        .limit(args.limit || 12)
        .lean();

      return {
        success: true,
        summary:
          appts.length > 0
            ? `Found ${appts.length} salon appointment(s).`
            : 'No salon appointments matched that filter.',
        deepLinkTab: 'schedule',
        data: { count: appts.length, appointments: appts },
        outputs: appts[0]
          ? {
              appointmentId: String((appts[0] as any)._id),
              clientName: (appts[0] as any).clientName
            }
          : {},
        cards: (appts as any[]).map((a) => ({
          title: `${a.clientName} — ${a.serviceName}`,
          subtitle: `${formatIndianDateTime(a.scheduledTime)} · ${a.stylistName} (${a.chairNumber})`,
          badge: String(a.status || 'confirmed').toUpperCase(),
          deepLinkTab: 'schedule',
          entityId: String(a._id),
          metrics: [
            { label: 'Duration', value: `${a.durationMinutes || 45}m` },
            { label: 'Price', value: formatINR(a.price) }
          ]
        }))
      };
    }
  },
  {
    name: 'salon.schedule.book',
    vertical: 'salon',
    domain: 'SALON_SCHEDULE',
    title: 'Book Salon Appointment',
    description:
      'Books a salon appointment after resolving client, treatment service, stylist/station, and checking time-slot overlaps.',
    riskTier: 'T1',
    minRole: 'advisor',
    undoSupported: true,
    deepLinkTab: 'schedule',
    handbookHint:
      '{ clientQuery: string, clientPhone?: string, serviceQuery: string, stylistQuery?: string, dateText: string, timeText: string, notes?: string }',
    inputSchema: z.object({
      clientQuery: z.string().min(1),
      clientPhone: z.string().optional(),
      serviceQuery: z.string().min(1),
      stylistQuery: z.string().optional(),
      dateText: z.string().optional(),
      timeText: z.string().optional(),
      notes: z.string().optional()
    }),
    prepare: async (args, ctx) => {
      const preFlightWarnings: string[] = [];

      // 1. Resolve Client
      let clientId: string | undefined;
      let clientName = args.clientQuery;
      let clientPhone = args.clientPhone ? normalizeIndianPhone(args.clientPhone) : '';

      if (!isStepRef(args.clientQuery)) {
        const cRes = await resolveSalonClient(ctx.tenantId, ctx.branchId, args.clientQuery);
        if (cRes.status === 'AMBIGUOUS') {
          return {
            resolvedArgs: args,
            previewFields: [],
            preFlightWarnings: [],
            disambiguation: {
              fieldKey: 'clientQuery',
              entityType: 'salon_client',
              prompt: `Multiple salon clients matched "${args.clientQuery}". Which client should I book?`,
              candidates: cRes.candidates!
            }
          };
        }
        if (cRes.status === 'NOT_FOUND') {
          if (!isValidIndianPhoneInput(args.clientPhone)) {
            return {
              resolvedArgs: args,
              previewFields: [],
              preFlightWarnings: [],
              missingInfoPrompt: `"${args.clientQuery}" is not in your Salon CRM yet. Please share their 10-digit +91 mobile number so I can create their profile and book the slot.`,
              missingFields: ['clientPhone'],
              quickReplies: ['No, cancel']
            };
          }
        } else if (cRes.doc) {
          clientId = String(cRes.doc._id);
          clientName = cRes.doc.name;
          clientPhone = cRes.doc.phone;
        }
      }

      // 2. Resolve Service
      const sRes = await resolveSalonService(ctx.tenantId, ctx.branchId, args.serviceQuery);
      if (sRes.status === 'AMBIGUOUS') {
        return {
          resolvedArgs: args,
          previewFields: [],
          preFlightWarnings: [],
          disambiguation: {
            fieldKey: 'serviceQuery',
            entityType: 'salon_service',
            prompt: `Multiple services matched "${args.serviceQuery}". Select the treatment:`,
            candidates: sRes.candidates!
          }
        };
      }
      if (sRes.status === 'NOT_FOUND') {
        const activeServices = await SalonService.find(
          await buildSalonFilter(ctx.tenantId, { branchId: ctx.branchId, extra: { isActive: true } })
        )
          .sort({ price: 1 })
          .limit(4)
          .lean();
        if (activeServices.length === 0) {
          return {
            resolvedArgs: args,
            previewFields: [],
            preFlightWarnings: [],
            missingInfoPrompt: `No active treatment matching "${args.serviceQuery}" was found in Service Menu.`,
            missingFields: ['serviceQuery'],
            quickReplies: ['List salon services', 'No, cancel']
          };
        }
        return {
          resolvedArgs: args,
          previewFields: [],
          preFlightWarnings: [],
          missingInfoPrompt: `Could not find "${args.serviceQuery}" in Service Menu. Pick one of your salon services:`,
          missingFields: ['serviceQuery'],
          clarification: {
            question: `Select a salon service for this booking:`,
            kind: 'choice',
            missingFields: ['serviceQuery'],
            options: [
              ...(activeServices as any[]).slice(0, 3).map((sv) => ({
                label: `${sv.name} (${formatINR(sv.price)})`,
                value: String(sv._id),
                tone: 'neutral' as const,
                patchField: 'serviceQuery'
              })),
              { label: 'No, cancel', value: '__CANCEL__', tone: 'danger' as const }
            ]
          }
        };
      }
      const serviceDoc: any = sRes.doc;

      // 3. Resolve Date/Time
      const scheduledAt = parseIndianDateTime(args.dateText || 'today', args.timeText);
      if (!scheduledAt || !args.timeText) {
        return {
          resolvedArgs: args,
          previewFields: [],
          preFlightWarnings: [],
          missingInfoPrompt: `What time should I book ${serviceDoc.name}?`,
          missingFields: ['timeText'],
          quickReplies: ['Today 4:00 PM', 'Tomorrow 11:00 AM', 'Tomorrow 4:00 PM', 'No, cancel']
        };
      }

      // 4. Resolve Stylist
      let staffDoc: any = null;
      if (args.stylistQuery) {
        const stRes = await resolveSalonStaff(ctx.tenantId, ctx.branchId, args.stylistQuery);
        if (stRes.status === 'AMBIGUOUS') {
          return {
            resolvedArgs: args,
            previewFields: [],
            preFlightWarnings: [],
            disambiguation: {
              fieldKey: 'stylistQuery',
              entityType: 'salon_staff',
              prompt: `Multiple stylists matched "${args.stylistQuery}". Which stylist should handle this?`,
              candidates: stRes.candidates!
            }
          };
        }
        staffDoc = stRes.doc || null;
      }
      if (!staffDoc) {
        const allStaff = await SalonStaff.find(
          await buildSalonFilter(ctx.tenantId, {
            branchId: ctx.branchId,
            extra: { isActive: true, status: { $ne: 'off_duty' } }
          })
        )
          .sort({ status: 1, name: 1 })
          .lean();
        const catWord = String(serviceDoc.category || '').split('&')[0].trim().toLowerCase();
        staffDoc =
          (allStaff as any[]).find(
            (s) =>
              Array.isArray(s.specialties) &&
              s.specialties.some((sp: string) => sp.toLowerCase().includes(catWord))
          ) ||
          allStaff[0] ||
          null;
      }

      const durationMinutes = Number(serviceDoc.durationMinutes || 45);
      const endTime = new Date(scheduledAt.getTime() + durationMinutes * 60000);
      const stylistName = staffDoc?.name || args.stylistQuery || 'Floor Stylist';
      const chairNumber = staffDoc?.chairNumber || 'Station 1';

      // Holiday / weekly off closure check
      const salonSettings = await getOrCreateSalonSettings(ctx.tenantId, ctx.branchId);
      const closure = checkSalonDateClosure({
        holidays: salonSettings.holidays,
        weeklyOffDays: salonSettings.weeklyOffDays,
        holidayWorkOverrides: salonSettings.holidayWorkOverrides,
        startDt: scheduledAt,
        endDt: endTime,
      });
      if (closure.closed) {
        return {
          resolvedArgs: args,
          previewFields: [],
          preFlightWarnings: [],
          missingInfoPrompt: `${closure.error || 'The salon is closed at this date/time.'} Please pick an open slot.`,
          missingFields: ['dateText'],
          quickReplies: ['Tomorrow 11:00 AM', 'Tomorrow 4:00 PM', 'No, cancel'],
        };
      }

      // Conflict check for stylist at overlapping time
      if (stylistName) {
        const overlap = await SalonAppointment.findOne(
          await buildSalonFilter(ctx.tenantId, {
            branchId: ctx.branchId,
            extra: {
              stylistName,
              status: { $nin: ['cancelled', 'no_show', 'completed'] },
              scheduledTime: { $lt: endTime },
              endTime: { $gt: scheduledAt }
            }
          })
        )
          .select('clientName serviceName scheduledTime')
          .lean();
        if (overlap) {
          preFlightWarnings.push(
            `${stylistName} already has ${(overlap as any).clientName} (${(overlap as any).serviceName}) overlapping this slot.`
          );
        }
      }

      // Conflict check for same client across stylists
      if (clientId || clientPhone) {
        const cleanDigits = String(clientPhone || '').replace(/\D/g, '');
        const tail10 = cleanDigits.length >= 10 ? cleanDigits.slice(-10) : cleanDigits;
        const clientOr: any[] = [];
        if (clientId) clientOr.push({ clientId: String(clientId) });
        if (clientPhone) clientOr.push({ clientPhone });
        if (tail10 && tail10.length >= 8) clientOr.push({ clientPhone: { $regex: `${escapeRegex(tail10)}$` } });
        if (clientOr.length > 0) {
          const clientOverlap = await SalonAppointment.findOne(
            await buildSalonFilter(ctx.tenantId, {
              extra: {
                status: { $nin: ['cancelled', 'no_show', 'completed'] },
                scheduledTime: { $lt: endTime },
                endTime: { $gt: scheduledAt },
                $or: clientOr,
              }
            })
          )
            .select('stylistName serviceName scheduledTime')
            .lean();
          if (clientOverlap) {
            preFlightWarnings.push(
              `${clientName} already has an overlapping appointment (${(clientOverlap as any).serviceName} with ${(clientOverlap as any).stylistName}).`
            );
          }
        }
      }

      return {
        resolvedArgs: {
          ...args,
          resolvedClientId: clientId,
          resolvedClientPhone: clientPhone,
          resolvedServiceId: String(serviceDoc._id),
          resolvedServiceName: serviceDoc.name,
          resolvedServiceCategory: serviceDoc.category,
          resolvedDurationMinutes: durationMinutes,
          resolvedPrice: Number(serviceDoc.price || 0),
          resolvedStylistId: staffDoc ? String(staffDoc._id) : undefined,
          resolvedStylistName: stylistName,
          resolvedChairNumber: chairNumber,
          scheduledIso: scheduledAt.toISOString(),
          endIso: endTime.toISOString()
        },
        previewFields: [
          {
            key: 'clientQuery',
            label: 'Client',
            value: isStepRef(args.clientQuery) ? `New Client (${args.clientQuery})` : clientName
          },
          { key: 'serviceQuery', label: 'Treatment', value: `${serviceDoc.name} (${formatINR(serviceDoc.price)})` },
          { key: 'stylistQuery', label: 'Stylist & Chair', value: `${stylistName} · ${chairNumber}` },
          { key: 'scheduledIso', label: 'Slot Time', value: formatIndianDateTime(scheduledAt) },
          { key: 'durationMinutes', label: 'Duration', value: `${durationMinutes} mins` }
        ],
        preFlightWarnings,
        title: `Book: ${serviceDoc.name}`,
        deepLinkTab: 'schedule'
      };
    },
    execute: async (args, ctx) => {
      const branchId = normalizeSalonBranchId(ctx.branchId);
      let clientDoc: any = null;
      if (args.resolvedClientId) {
        clientDoc = await SalonClient.findOne(
          await buildSalonFilter(ctx.tenantId, { extra: { _id: args.resolvedClientId } })
        ).lean();
      } else if (!isStepRef(args.clientQuery)) {
        const found = await resolveSalonClient(ctx.tenantId, branchId, args.clientQuery);
        if (found.status === 'FOUND') clientDoc = found.doc;
      }

      if (!clientDoc && args.clientPhone && isValidIndianPhoneInput(args.clientPhone)) {
        clientDoc = await SalonClient.create({
          tenantId: ctx.tenantId,
          branchId,
          name: args.clientQuery.trim(),
          phone: normalizeIndianPhone(args.clientPhone),
          gender: 'female',
          segment: 'New',
          tags: ['#pipo-booking']
        });
      }

      const clientName = clientDoc?.name || args.clientQuery;
      const clientPhone = clientDoc?.phone || args.resolvedClientPhone || '';
      if (!clientPhone) {
        return { success: false, summary: 'Cannot book appointment without a verified client phone.' };
      }

      const scheduledTime = new Date(args.scheduledIso);
      const endTime = new Date(args.endIso);

      // Runtime holiday closure & conflict enforcement
      const salonSettings = await getOrCreateSalonSettings(ctx.tenantId, branchId);
      const closure = checkSalonDateClosure({
        holidays: salonSettings.holidays,
        weeklyOffDays: salonSettings.weeklyOffDays,
        holidayWorkOverrides: salonSettings.holidayWorkOverrides,
        startDt: scheduledTime,
        endDt: endTime,
      });
      if (closure.closed) {
        return {
          success: false,
          summary: closure.error || 'Salon is closed during the selected date or hours.',
        };
      }

      const clientDigits = String(clientPhone).replace(/\D/g, '');
      const tail10 = clientDigits.length >= 10 ? clientDigits.slice(-10) : clientDigits;
      const clientConflict = await SalonAppointment.findOne(
        await buildSalonFilter(ctx.tenantId, {
          extra: {
            status: { $nin: ['cancelled', 'no_show', 'completed'] },
            scheduledTime: { $lt: endTime },
            endTime: { $gt: scheduledTime },
            $or: [
              ...(clientDoc?._id ? [{ clientId: String(clientDoc._id) }] : []),
              { clientPhone },
              ...(tail10 ? [{ clientPhone: { $regex: `${escapeRegex(tail10)}$` } }] : []),
            ],
          }
        })
      ).lean();
      if (clientConflict) {
        return {
          success: false,
          summary: `${clientName} already has an overlapping booking during that slot.`,
        };
      }

      if (clientDoc) {
        await syncSalonClientToCustomer(clientDoc, { branchId }).catch(() => null);
      }

      const appt = await SalonAppointment.create({
        tenantId: ctx.tenantId,
        branchId,
        clientId: clientDoc?._id ? String(clientDoc._id) : undefined,
        clientName,
        clientPhone,
        serviceId: args.resolvedServiceId,
        serviceName: args.resolvedServiceName,
        serviceCategory: args.resolvedServiceCategory || 'Hair & Styling',
        stylistId: args.resolvedStylistId,
        stylistName: args.resolvedStylistName || 'Floor Stylist',
        chairNumber: args.resolvedChairNumber || 'Station 1',
        scheduledTime,
        endTime,
        durationMinutes: Number(args.resolvedDurationMinutes || 45),
        price: Number(args.resolvedPrice || 0),
        status: 'confirmed',
        notes: args.notes ? `Pipo: ${args.notes}` : 'Booked via Pipo AI',
        source: 'manual'
      });

      return {
        success: true,
        summary: `Booked ${appt.serviceName} for ${appt.clientName} with ${appt.stylistName} (${appt.chairNumber}) at ${formatIndianDateTime(scheduledTime)}.`,
        affectedModel: 'SalonAppointment',
        affectedId: String(appt._id),
        deepLinkTab: 'schedule',
        outputs: {
          appointmentId: String(appt._id),
          clientId: appt.clientId || '',
          clientName: appt.clientName,
          serviceId: appt.serviceId || '',
          serviceName: appt.serviceName,
          stylistId: appt.stylistId || '',
          stylistName: appt.stylistName
        },
        undo: { operation: 'DELETE', modelName: 'SalonAppointment', documentId: String(appt._id) }
      };
    }
  },
  {
    name: 'salon.schedule.update_status',
    vertical: 'salon',
    domain: 'SALON_SCHEDULE',
    title: 'Update Appointment Status',
    description:
      'Updates a salon appointment status (checked_in, in_chair, completed, confirmed, cancelled, no_show).',
    riskTier: 'T1',
    minRole: 'advisor',
    undoSupported: true,
    deepLinkTab: 'schedule',
    handbookHint:
      '{ clientQuery: string, status: "booked"|"confirmed"|"checked_in"|"in_chair"|"completed"|"cancelled"|"no_show" }',
    inputSchema: z.object({
      clientQuery: z.string().min(1),
      status: z.enum(['booked', 'confirmed', 'checked_in', 'in_chair', 'completed', 'cancelled', 'no_show'])
    }),
    prepare: async (args, ctx) => {
      const aRes = await resolveSalonAppointment(ctx.tenantId, ctx.branchId, args.clientQuery);
      if (aRes.status === 'AMBIGUOUS') {
        return {
          resolvedArgs: args,
          previewFields: [],
          preFlightWarnings: [],
          disambiguation: {
            fieldKey: 'clientQuery',
            entityType: 'salon_appointment',
            prompt: `Multiple appointments matched "${args.clientQuery}". Which appointment should I update?`,
            candidates: aRes.candidates!
          }
        };
      }
      if (aRes.status === 'NOT_FOUND') {
        return {
          resolvedArgs: args,
          previewFields: [],
          preFlightWarnings: [],
          missingInfoPrompt: `No active salon appointment found matching "${args.clientQuery}".`,
          quickReplies: ['List today’s appointments', 'No, cancel']
        };
      }
      const appt: any = aRes.doc;
      return {
        resolvedArgs: { ...args, appointmentId: String(appt._id) },
        previewFields: [
          { key: 'clientName', label: 'Client', value: appt.clientName },
          { key: 'serviceName', label: 'Treatment', value: appt.serviceName },
          { key: 'status', label: 'New Status', value: args.status, previousValue: appt.status }
        ],
        preFlightWarnings: [],
        title: `Mark Appointment: ${args.status.replace('_', ' ')}`,
        deepLinkTab: 'schedule'
      };
    },
    execute: async (args, ctx) => {
      if (!args.appointmentId || !/^[0-9a-fA-F]{24}$/.test(String(args.appointmentId))) {
        return { success: false, summary: 'Appointment ID missing or invalid.' };
      }
      const existing = await SalonAppointment.findOne(
        await buildSalonFilter(ctx.tenantId, { extra: { _id: args.appointmentId } })
      );
      if (!existing) return { success: false, summary: 'Appointment not found.' };

      const beforeSnapshot = {
        status: existing.status,
        checkedInAt: existing.checkedInAt,
        chairStartedAt: existing.chairStartedAt,
        completedAt: existing.completedAt,
        completionProcessed: (existing as any).completionProcessed,
        crmRecordedByAppointment: (existing as any).crmRecordedByAppointment,
      };
      const prevStatus = existing.status;
      existing.status = args.status;
      if (args.status === 'checked_in' && !existing.checkedInAt) existing.checkedInAt = new Date();
      if (args.status === 'in_chair' && !existing.chairStartedAt) existing.chairStartedAt = new Date();
      if (args.status === 'completed' && !existing.completedAt) existing.completedAt = new Date();

      const extraUndoOps: Array<{
        operation: 'DELETE' | 'RESTORE';
        modelName: string;
        documentId: string;
        beforeSnapshot?: Record<string, any> | null;
      }> = [];

      const effectiveBranch = existing.branchId || normalizeSalonBranchId(ctx.branchId);
      const shouldProcessCompletion = args.status === 'completed' && prevStatus !== 'completed' && !(existing as any).completionProcessed;
      if (shouldProcessCompletion) {
        (existing as any).completionProcessed = true;
      }

      if (args.status === 'completed' && prevStatus !== 'completed' && !(existing as any).crmRecordedByAppointment) {
        const cleanPhone = normalizeIndianPhone(existing.clientPhone || '');
        const clientFilter = existing.clientId
          ? await buildSalonFilter(ctx.tenantId, { extra: { _id: existing.clientId } })
          : await buildSalonFilter(ctx.tenantId, { extra: { phone: cleanPhone } });
        const clientDoc = await SalonClient.findOne(clientFilter);
        if (clientDoc) {
          extraUndoOps.push({
            operation: 'RESTORE',
            modelName: 'SalonClient',
            documentId: String(clientDoc._id),
            beforeSnapshot: {
              totalVisits: clientDoc.totalVisits,
              totalSpent: clientDoc.totalSpent,
              loyaltyPoints: clientDoc.loyaltyPoints,
              lastVisit: clientDoc.lastVisit,
              treatmentHistory: Array.isArray(clientDoc.treatmentHistory) ? clientDoc.treatmentHistory : [],
            },
          });
          const svcPrice = Number(existing.price || 0);
          clientDoc.totalVisits = Number(clientDoc.totalVisits || 0) + 1;
          clientDoc.totalSpent = Number(clientDoc.totalSpent || 0) + svcPrice;
          clientDoc.loyaltyPoints = Number(clientDoc.loyaltyPoints || 0) + Math.floor(svcPrice / 100);
          clientDoc.lastVisit = new Date();
          clientDoc.treatmentHistory = clientDoc.treatmentHistory || [];
          clientDoc.treatmentHistory.unshift({
            date: new Date(),
            serviceName: existing.serviceName,
            stylistName: existing.stylistName,
            price: svcPrice,
            notes: existing.notes || 'Completed via Pipo AI',
          });
          await clientDoc.save();
          await syncSalonClientToCustomer(clientDoc, { branchId: effectiveBranch }).catch(() => null);
          (existing as any).crmRecordedByAppointment = true;
        }
      }

      await existing.save();

      if (args.status === 'completed' && prevStatus !== 'completed') {
        await deductAppointmentBackbarConsumables({
          tenantId: ctx.tenantId,
          branchId: effectiveBranch,
          appointment: existing,
          performedBy: 'Pipo AI',
        }).catch(() => {});

        const { mongoTenantId } = await resolveMongoTenantId(ctx.tenantId);
        if (mongoTenantId) {
          const cleanPhone = normalizeIndianPhone(existing.clientPhone || '');
          const customer = cleanPhone
            ? await (await import('../../../../messaging/Customer')).default
                .findOne({ tenantId: mongoTenantId, phone: cleanPhone })
                .catch(() => null)
            : null;
          if (customer) {
            await triggerWorkflowsForEvent(mongoTenantId, 'appointment_completed', customer, {
              vertical: 'salon',
              appointmentId: String(existing._id),
              serviceName: existing.serviceName,
              stylistName: existing.stylistName,
              price: Number(existing.price || 0),
              branchId: effectiveBranch,
            }).catch(() => {});
          }
        }
      }

      invalidateSalonReportCache(ctx.tenantId);

      return {
        success: true,
        summary: `Updated ${existing.clientName} (${existing.serviceName}) to ${args.status.replace('_', ' ')}.`,
        affectedModel: 'SalonAppointment',
        affectedId: String(existing._id),
        deepLinkTab: 'schedule',
        outputs: { appointmentId: String(existing._id), clientName: existing.clientName },
        undo: {
          operation: 'RESTORE',
          modelName: 'SalonAppointment',
          documentId: String(existing._id),
          beforeSnapshot,
          extraOps: extraUndoOps.length > 0 ? extraUndoOps : undefined,
        }
      };
    }
  },
  {
    name: 'salon.waitlist.list',
    vertical: 'salon',
    domain: 'SALON_WAITLIST',
    title: 'List Salon Waitlist Queue',
    description: 'Lists walk-in and slot-opening waitlist entries filtered by status.',
    riskTier: 'T0',
    minRole: 'advisor',
    undoSupported: false,
    deepLinkTab: 'waitlist',
    handbookHint: '{ status?: "Waiting"|"Notified"|"Booked"|"Cancelled", limit?: number }',
    inputSchema: z.object({
      status: z.enum(['Waiting', 'Notified', 'Booked', 'Cancelled']).optional(),
      limit: z.number().int().min(1).max(25).optional()
    }),
    execute: async (args, ctx) => {
      const extra: Record<string, any> = {};
      if (args.status) extra.status = args.status;
      else extra.status = { $in: ['Waiting', 'Notified'] };

      const list = await SalonWaitlist.find(
        await buildSalonFilter(ctx.tenantId, { branchId: ctx.branchId, extra })
      )
        .sort({ createdAt: 1 })
        .limit(args.limit || 10)
        .lean();

      return {
        success: true,
        summary:
          list.length > 0
            ? `Found ${list.length} guest(s) on the waitlist.`
            : 'Salon waitlist is currently clear.',
        deepLinkTab: 'waitlist',
        data: { count: list.length, waitlist: list },
        cards: (list as any[]).map((w) => ({
          title: `${w.clientName} — ${w.serviceName}`,
          subtitle: `${w.clientPhone} · ${w.stylistName} · ${w.preferredTime}`,
          badge: String(w.status || 'Waiting').toUpperCase(),
          deepLinkTab: 'waitlist',
          entityId: String(w._id),
          metrics: [{ label: 'Date', value: w.requestedDate }]
        }))
      };
    }
  },
  {
    name: 'salon.waitlist.add',
    vertical: 'salon',
    domain: 'SALON_WAITLIST',
    title: 'Add Guest to Salon Waitlist',
    description: 'Adds a walk-in or callback guest to the Salon Waitlist for a requested service and time band.',
    riskTier: 'T1',
    minRole: 'advisor',
    undoSupported: true,
    deepLinkTab: 'waitlist',
    handbookHint:
      '{ clientQuery: string, clientPhone?: string, serviceQuery: string, stylistQuery?: string, requestedDate?: string, preferredTime?: string, notes?: string }',
    inputSchema: z.object({
      clientQuery: z.string().min(1),
      clientPhone: z.string().optional(),
      serviceQuery: z.string().min(1),
      stylistQuery: z.string().optional(),
      requestedDate: z.string().optional(),
      preferredTime: z.string().optional(),
      notes: z.string().optional()
    }),
    prepare: async (args, ctx) => {
      let clientName = args.clientQuery;
      let clientPhone = args.clientPhone ? normalizeIndianPhone(args.clientPhone) : '';
      let clientId: string | undefined;

      if (!isStepRef(args.clientQuery)) {
        const cRes = await resolveSalonClient(ctx.tenantId, ctx.branchId, args.clientQuery);
        if (cRes.status === 'FOUND' && cRes.doc) {
          clientId = String(cRes.doc._id);
          clientName = cRes.doc.name;
          clientPhone = cRes.doc.phone;
        } else if (!isValidIndianPhoneInput(args.clientPhone)) {
          return {
            resolvedArgs: args,
            previewFields: [],
            preFlightWarnings: [],
            missingInfoPrompt: `Please share ${args.clientQuery}'s 10-digit +91 mobile number to add them to the waitlist.`,
            missingFields: ['clientPhone'],
            quickReplies: ['No, cancel']
          };
        }
      }

      const sRes = await resolveSalonService(ctx.tenantId, ctx.branchId, args.serviceQuery);
      const serviceName = (sRes.doc as any)?.name || args.serviceQuery;
      const stylistRes = args.stylistQuery
        ? await resolveSalonStaff(ctx.tenantId, ctx.branchId, args.stylistQuery)
        : { status: 'NOT_FOUND' as const };
      const stylistName = (stylistRes.doc as any)?.name || args.stylistQuery || 'Any Available Stylist';
      const requestedDate = args.requestedDate || getTodayIstIsoDate();
      const preferredTime = args.preferredTime || 'Afternoon (1:00 PM - 5:00 PM)';

      return {
        resolvedArgs: {
          ...args,
          resolvedClientId: clientId,
          resolvedClientName: clientName,
          resolvedClientPhone: clientPhone,
          resolvedServiceId: (sRes.doc as any)?._id ? String((sRes.doc as any)._id) : undefined,
          resolvedServiceName: serviceName,
          resolvedStylistId: (stylistRes.doc as any)?._id ? String((stylistRes.doc as any)._id) : undefined,
          resolvedStylistName: stylistName,
          requestedDate,
          preferredTime
        },
        previewFields: [
          { key: 'clientQuery', label: 'Client', value: clientName },
          { key: 'serviceQuery', label: 'Treatment', value: serviceName },
          { key: 'stylistQuery', label: 'Stylist', value: stylistName },
          { key: 'preferredTime', label: 'Window', value: `${requestedDate} · ${preferredTime}` }
        ],
        preFlightWarnings: [],
        title: `Add to Waitlist: ${clientName}`,
        deepLinkTab: 'waitlist'
      };
    },
    execute: async (args, ctx) => {
      const branchId = normalizeSalonBranchId(ctx.branchId);
      let clientDoc: any = null;
      if (args.resolvedClientId) {
        clientDoc = await SalonClient.findOne(
          await buildSalonFilter(ctx.tenantId, { extra: { _id: args.resolvedClientId } })
        ).lean();
      } else if (isObjectIdLike(args.clientQuery)) {
        clientDoc = await SalonClient.findOne(
          await buildSalonFilter(ctx.tenantId, { extra: { _id: args.clientQuery } })
        ).lean();
      }

      const clientName = clientDoc?.name || args.resolvedClientName || args.clientQuery;
      const clientPhone = clientDoc?.phone || args.resolvedClientPhone;
      if (!clientPhone) return { success: false, summary: 'Verified phone required for waitlist entry.' };

      const created = await SalonWaitlist.create({
        tenantId: ctx.tenantId,
        branchId,
        clientId: clientDoc?._id ? String(clientDoc._id) : args.resolvedClientId,
        clientName,
        clientPhone,
        serviceId: args.resolvedServiceId,
        serviceName: args.resolvedServiceName || args.serviceQuery,
        stylistId: args.resolvedStylistId,
        stylistName: args.resolvedStylistName || 'Any Available Stylist',
        requestedDate: args.requestedDate || getTodayIstIsoDate(),
        preferredTime: args.preferredTime || 'Afternoon (1:00 PM - 5:00 PM)',
        notes: args.notes,
        status: 'Waiting'
      });

      return {
        success: true,
        summary: `Added ${created.clientName} to waitlist for ${created.serviceName} (${created.preferredTime}).`,
        affectedModel: 'SalonWaitlist',
        affectedId: String(created._id),
        deepLinkTab: 'waitlist',
        outputs: { waitlistId: String(created._id), clientName: created.clientName },
        undo: { operation: 'DELETE', modelName: 'SalonWaitlist', documentId: String(created._id) }
      };
    }
  },
  {
    name: 'salon.waitlist.update_status',
    vertical: 'salon',
    domain: 'SALON_WAITLIST',
    title: 'Update Waitlist Entry Status',
    description: 'Updates a Salon Waitlist entry status (Waiting, Notified, Booked, Cancelled).',
    riskTier: 'T1',
    minRole: 'advisor',
    undoSupported: true,
    deepLinkTab: 'waitlist',
    handbookHint: '{ clientQuery: string, status: "Waiting"|"Notified"|"Booked"|"Cancelled" }',
    inputSchema: z.object({
      clientQuery: z.string().min(1),
      status: z.enum(['Waiting', 'Notified', 'Booked', 'Cancelled'])
    }),
    prepare: async (args, ctx) => {
      const wRes = await resolveSalonWaitlistEntry(ctx.tenantId, ctx.branchId, args.clientQuery);
      if (wRes.status === 'AMBIGUOUS') {
        return {
          resolvedArgs: args,
          previewFields: [],
          preFlightWarnings: [],
          disambiguation: {
            fieldKey: 'clientQuery',
            entityType: 'salon_waitlist',
            prompt: `Multiple waitlist entries matched "${args.clientQuery}". Select one:`,
            candidates: wRes.candidates!
          }
        };
      }
      if (wRes.status === 'NOT_FOUND') {
        return {
          resolvedArgs: args,
          previewFields: [],
          preFlightWarnings: [],
          missingInfoPrompt: `No active waitlist entry found for "${args.clientQuery}".`
        };
      }
      const entry: any = wRes.doc;
      return {
        resolvedArgs: { ...args, waitlistId: String(entry._id) },
        previewFields: [
          { key: 'clientName', label: 'Guest', value: entry.clientName },
          { key: 'serviceName', label: 'Service', value: entry.serviceName },
          { key: 'status', label: 'New Status', value: args.status, previousValue: entry.status }
        ],
        preFlightWarnings: [],
        title: `Update Waitlist: ${entry.clientName}`,
        deepLinkTab: 'waitlist'
      };
    },
    execute: async (args, ctx) => {
      const doc = await SalonWaitlist.findOne(
        await buildSalonFilter(ctx.tenantId, { extra: { _id: args.waitlistId } })
      );
      if (!doc) return { success: false, summary: 'Waitlist entry not found.' };
      const beforeSnapshot = { status: doc.status };
      doc.status = args.status;
      if (args.status === 'Notified') doc.notifiedAt = new Date();
      await doc.save();

      return {
        success: true,
        summary: `Updated waitlist entry for ${doc.clientName} to ${args.status}.`,
        affectedModel: 'SalonWaitlist',
        affectedId: String(doc._id),
        deepLinkTab: 'waitlist',
        outputs: { waitlistId: String(doc._id) },
        undo: { operation: 'RESTORE', modelName: 'SalonWaitlist', documentId: String(doc._id), beforeSnapshot }
      };
    }
  }
];

function isObjectIdLike(val: unknown): boolean {
  return typeof val === 'string' && /^[0-9a-fA-F]{24}$/.test(val);
}
