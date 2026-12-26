import mongoose from 'mongoose';
import ScheduledMessage from '../queue/ScheduledMessage';
import SalonAppointment, { ISalonAppointment } from '../../models/salon/SalonAppointment';
import SalonSettings from '../../models/salon/SalonSettings';
import Workflow from '../automation/Workflow';
import MetaTemplate from '../templates/MetaTemplate';
import {
  dispatchSalonWhatsApp,
  getOrCreateSalonSettings,
  normalizeSalonBranchId,
  resolveMongoTenantId,
} from './salonHelpers';
import {
  BookingCompletionAction,
  buildCompletionWhatsAppCopy,
  resolveSalonWorkflowTemplate,
} from '../messaging/smartInterceptor';
import { ensureSalonFixedTemplatesSeeded } from '../templates/templateSyncService';
import { sanitizeMetaTemplateParam, sanitizeMetaTemplateParams } from '../templates/salonTemplateLibrary';

export const FIVE_HOURS_MS = 5 * 60 * 60 * 1000;
export const TWO_HOURS_MS = 2 * 60 * 60 * 1000;

export function evaluateTwoHourReminderWindow(
  scheduledTime: Date | string,
  nowMs: number = Date.now()
): {
  shouldSchedule: boolean;
  reminderScheduledAt?: Date;
  skippedReason?: string;
  msUntilStart: number;
} {
  const startMs = new Date(scheduledTime).getTime();
  const msUntilStart = startMs - nowMs;
  if (msUntilStart <= FIVE_HOURS_MS) {
    return {
      shouldSchedule: false,
      skippedReason: 'booked_within_5h_window',
      msUntilStart,
    };
  }
  return {
    shouldSchedule: true,
    reminderScheduledAt: new Date(startMs - TWO_HOURS_MS),
    msUntilStart,
  };
}

export function formatSalonDateTimeLabels(dt: Date) {
  const safeDate = Number.isNaN(dt.getTime()) ? new Date() : dt;
  const dateLabel = safeDate.toLocaleDateString('en-IN', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    timeZone: 'Asia/Kolkata',
  });
  const timeLabel = safeDate.toLocaleTimeString('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Asia/Kolkata',
  });
  return { dateLabel, timeLabel, dateTimeLabel: `${dateLabel} at ${timeLabel}` };
}

export interface ResolvedSalonLocationInfo {
  mongoTenantId: string | null;
  tenantSlug: string;
  salonName: string;
  branchId: string;
  branchName: string;
  branchAddress: string;
  salonLocation: string;
  reviewUrl: string;
  isMultiBranch: boolean;
}

/**
 * Resolves the canonical Salon & Location label:
 * - Multi-branch salon (e.g. Central Salon Thane -> Maitri Garden): "Central Salon Thane (Maitri Garden)"
 * - Single-branch salon (e.g. Santosh Salon): "Santosh Salon"
 */
export async function resolveSalonLocationInfo(
  tenantId: string,
  branchId: string = 'main'
): Promise<ResolvedSalonLocationInfo> {
  const normalizedBranch = normalizeSalonBranchId(branchId || 'main');
  const [{ mongoTenantId, tenantName, tenantSlug }, settings, branchDocs] = await Promise.all([
    resolveMongoTenantId(tenantId),
    getOrCreateSalonSettings(tenantId, normalizedBranch).catch(() => null),
    SalonSettings.find({ tenantId }).select('branchId branchName').lean().catch(() => []),
  ]);

  const salonName = sanitizeMetaTemplateParam(tenantName, 'Tharo Salon');
  const rawBranchName = String(settings?.branchName || '').trim();
  const cleanBranchName = rawBranchName.replace(/\s*\(flagship\)\s*$/i, '').trim();
  const distinctBranchIds = new Set(
    (branchDocs || [])
      .map((b: any) => normalizeSalonBranchId(b?.branchId || 'main'))
      .filter(Boolean)
  );
  const isMultiBranch = distinctBranchIds.size > 1;

  let salonLocation = salonName;
  if (isMultiBranch && cleanBranchName) {
    const lowerSalon = salonName.toLowerCase();
    const lowerBranch = cleanBranchName.toLowerCase();
    if (lowerBranch.includes(lowerSalon)) {
      salonLocation = sanitizeMetaTemplateParam(cleanBranchName, salonName);
    } else if (lowerSalon !== lowerBranch) {
      salonLocation = sanitizeMetaTemplateParam(`${salonName} (${cleanBranchName})`, salonName);
    }
  }

  const reviewUrl = String(
    settings?.googleProfile?.reviewUrl || settings?.googleProfile?.mapsUrl || ''
  ).trim();

  return {
    mongoTenantId,
    tenantSlug,
    salonName,
    branchId: normalizedBranch,
    branchName: cleanBranchName || salonName,
    branchAddress: String(settings?.address || '').trim(),
    salonLocation,
    reviewUrl,
    isMultiBranch,
  };
}

/**
 * Builds the standardized rich Salon context object passed into `triggerWorkflowsForEvent`
 * so any Automate workflow can cleanly interpolate {{salonLocation}}, {{serviceWithStylist}},
 * {{appointmentDateTime}}, {{reviewUrl}}, {{followUpDateTime}}, {{amount}}, {{invoiceNumber}}, etc.
 */
export async function buildSalonWorkflowContext(params: {
  tenantId: string;
  branchId?: string;
  appointment?: Partial<ISalonAppointment> | null;
  followUpAppointment?: Partial<ISalonAppointment> | null;
  serviceName?: string;
  stylistName?: string;
  scheduledTime?: Date | string;
  amount?: number;
  invoiceNumber?: string;
  invoiceId?: string;
  bookingUrl?: string;
  extra?: Record<string, any>;
}): Promise<Record<string, any>> {
  const effectiveBranch = params.branchId || params.appointment?.branchId || 'main';
  const loc = await resolveSalonLocationInfo(params.tenantId, effectiveBranch);

  const appt = params.appointment;
  const serviceName = sanitizeMetaTemplateParam(
    params.serviceName || appt?.serviceName,
    'Salon Service'
  );
  const stylistName = sanitizeMetaTemplateParam(
    params.stylistName || appt?.stylistName,
    'our stylist'
  );
  const serviceWithStylist = sanitizeMetaTemplateParam(
    `${serviceName} with ${stylistName}`,
    serviceName
  );

  const rawDt = params.scheduledTime || appt?.scheduledTime;
  const dtLabels = rawDt ? formatSalonDateTimeLabels(new Date(rawDt)) : null;

  const followUp = params.followUpAppointment;
  const followUpDtLabels = followUp?.scheduledTime
    ? formatSalonDateTimeLabels(new Date(followUp.scheduledTime))
    : null;
  const followUpServiceName = followUp?.serviceName
    ? sanitizeMetaTemplateParam(followUp.serviceName, serviceName)
    : undefined;
  const followUpStylistName = followUp?.stylistName
    ? sanitizeMetaTemplateParam(followUp.stylistName, stylistName)
    : undefined;
  const followUpServiceWithStylist = followUpServiceName
    ? sanitizeMetaTemplateParam(
        `${followUpServiceName} with ${followUpStylistName || stylistName}`,
        followUpServiceName
      )
    : undefined;

  const numericAmount =
    params.amount !== undefined
      ? Number(params.amount)
      : appt?.price !== undefined
      ? Number(appt.price)
      : undefined;
  const formattedAmount =
    numericAmount !== undefined && Number.isFinite(numericAmount)
      ? numericAmount.toLocaleString('en-IN')
      : undefined;

  const appBaseUrl = (
    process.env.PUBLIC_APP_URL ||
    process.env.APP_URL ||
    'https://salon.tharo.tech'
  ).replace(/\/+$/, '');
  const bookingUrl =
    params.bookingUrl || (loc.tenantSlug ? `${appBaseUrl}/book/${loc.tenantSlug}` : `${appBaseUrl}`);

  return {
    vertical: 'salon',
    branchId: loc.branchId,
    salonName: loc.salonName,
    branchName: loc.branchName,
    branchAddress: loc.branchAddress,
    salonLocation: loc.salonLocation,
    reviewUrl: loc.reviewUrl || bookingUrl,
    hasReviewUrl: Boolean(loc.reviewUrl),
    bookingUrl,
    ...(appt?._id ? { appointmentId: String(appt._id) } : {}),
    ...(appt?.clientName ? { clientName: sanitizeMetaTemplateParam(appt.clientName, 'Valued Client') } : {}),
    serviceName,
    stylistName,
    serviceWithStylist,
    ...(dtLabels
      ? {
          appointmentDate: dtLabels.dateLabel,
          appointmentTime: dtLabels.timeLabel,
          appointmentDateTime: dtLabels.dateTimeLabel,
        }
      : {}),
    ...(followUp?._id ? { followUpAppointmentId: String(followUp._id) } : {}),
    ...(followUpServiceName ? { followUpServiceName } : {}),
    ...(followUpStylistName ? { followUpStylistName } : {}),
    ...(followUpServiceWithStylist ? { followUpServiceWithStylist } : {}),
    ...(followUpDtLabels
      ? {
          followUpDate: followUpDtLabels.dateLabel,
          followUpTime: followUpDtLabels.timeLabel,
          followUpDateTime: followUpDtLabels.dateTimeLabel,
        }
      : {}),
    ...(numericAmount !== undefined && Number.isFinite(numericAmount)
      ? {
          price: numericAmount,
          paymentAmount: numericAmount,
          amount: formattedAmount,
        }
      : {}),
    ...(params.invoiceId ? { invoiceId: params.invoiceId } : {}),
    ...(params.invoiceNumber ? { invoiceNumber: sanitizeMetaTemplateParam(params.invoiceNumber, 'INV') } : {}),
    ...(params.extra || {}),
  };
}

const OUTBOUND_WHATSAPP_NODE_TYPES = new Set([
  'send_message',
  'send_template',
  'send_media',
  'send_interactive',
  'send_list',
  'send_cta_url',
]);

/**
 * Returns true ONLY if the tenant has an enabled Salon Automate workflow for `eventType`
 * that actually contains an outbound WhatsApp node AND (for `send_template`) whose template
 * is already `APPROVED` by Meta. Pending/unapproved custom templates do NOT suppress the
 * built-in Salon lifecycle message so clients never go unnotified while Meta reviews them.
 */
export async function hasActiveCustomSalonWorkflowForEvent(
  mongoTenantId: string | null | undefined,
  eventType: string,
  branchId?: string
): Promise<boolean> {
  if (!mongoTenantId || !mongoose.Types.ObjectId.isValid(mongoTenantId)) return false;

  try {
    const workflows = await Workflow.find({
      tenantId: new mongoose.Types.ObjectId(mongoTenantId),
      enabled: true,
      vertical: 'salon',
    })
      .select('nodes triggerType')
      .lean();

    if (!workflows.length) return false;

    const normalizedBranch = branchId ? normalizeSalonBranchId(branchId) : '';
    const candidateTemplateNames = new Set<string>();
    let hasDirectNonTemplateMessageNode = false;
    const matchingTemplateNodes: string[] = [];

    for (const wf of workflows) {
      const nodes = Array.isArray(wf.nodes) ? wf.nodes : [];
      const triggerMatches = nodes.some((n: any) => {
        if (n?.category !== 'trigger') return false;
        const typeMatch =
          n.type === eventType ||
          n.type === `trigger_${eventType}` ||
          ((n.type === 'trigger_salon_event' || n.type === 'trigger_dental_event') &&
            (n.config?.event === eventType ||
              n.config?.eventType === eventType ||
              n.config?.triggerEvent === eventType)) ||
          n.config?.triggerEvent === eventType;
        if (!typeMatch) return false;
        const cfgBranch = String(n.config?.branchId || '').trim();
        if (
          cfgBranch &&
          cfgBranch.toLowerCase() !== 'all' &&
          normalizedBranch &&
          normalizeSalonBranchId(cfgBranch) !== normalizedBranch
        ) {
          return false;
        }
        return true;
      });
      if (!triggerMatches) continue;

      for (const n of nodes) {
        if (!OUTBOUND_WHATSAPP_NODE_TYPES.has(String(n?.type || ''))) continue;
        if (n.type === 'send_template') {
          const tplName = String(n.config?.templateName || '').trim();
          if (tplName) {
            candidateTemplateNames.add(tplName);
            matchingTemplateNodes.push(tplName);
          }
        } else {
          hasDirectNonTemplateMessageNode = true;
        }
      }
    }

    if (hasDirectNonTemplateMessageNode) return true;
    if (matchingTemplateNodes.length === 0) return false;

    const approvedCount = await MetaTemplate.countDocuments({
      tenantId: new mongoose.Types.ObjectId(mongoTenantId),
      name: { $in: Array.from(candidateTemplateNames) },
      status: 'APPROVED',
    });

    return approvedCount > 0;
  } catch (err: any) {
    console.warn('[SalonMessagingWorkflows] Custom workflow precedence check notice:', err?.message || err);
    return false;
  }
}

/**
 * Schedules the 2-hour pre-appointment reminder (enforcing the strict 5-hour exception rule)
 * and ALWAYS cancels any stale pending reminder for this same appointment ID first —
 * even if the new/rescheduled time is < 5 hours away.
 */
export async function syncTwoHourAppointmentReminder(params: {
  mongoTenantId: string;
  customerId: string;
  appointment: ISalonAppointment;
  salonName: string;
  clientPhone: string;
}): Promise<{ scheduled: boolean; reminderScheduledAt?: Date; skippedReason?: string }> {
  const { mongoTenantId, customerId, appointment, salonName, clientPhone } = params;
  const apptIdStr = appointment._id.toString();

  // ALWAYS cancel any stale pending reminder for this appointment first
  await ScheduledMessage.updateMany(
    {
      tenantId: mongoTenantId,
      'payload.appointmentId': apptIdStr,
      jobType: 'appointment_reminder',
      status: 'pending',
    },
    { $set: { status: 'cancelled' } }
  );

  const windowCheck = evaluateTwoHourReminderWindow(appointment.scheduledTime);
  if (!windowCheck.shouldSchedule || !windowCheck.reminderScheduledAt) {
    await SalonAppointment.findOneAndUpdate(
      { _id: appointment._id, tenantId: appointment.tenantId || mongoTenantId },
      {
        $set: { reminderSkippedReason: windowCheck.skippedReason || 'booked_within_5h_window' },
        $unset: { reminderScheduledAt: 1 },
      }
    );
    return { scheduled: false, skippedReason: windowCheck.skippedReason };
  }

  const { timeLabel } = formatSalonDateTimeLabels(new Date(appointment.scheduledTime));
  const safeClientName = sanitizeMetaTemplateParam(appointment.clientName, 'Valued Client');
  const safeSalonLocation = sanitizeMetaTemplateParam(salonName, 'Tharo Salon');
  const serviceSummary = sanitizeMetaTemplateParam(
    `${appointment.serviceName || 'Salon Service'} with ${appointment.stylistName || 'our stylist'}`,
    'Salon Appointment'
  );
  const reminderParams = sanitizeMetaTemplateParams(
    [safeClientName, safeSalonLocation, serviceSummary, timeLabel],
    ['Valued Client', 'Tharo Salon', 'Salon Appointment', timeLabel]
  );

  const resolvedReminderTpl = await resolveSalonWorkflowTemplate({
    tenantId: mongoTenantId,
    workflowKey: 'salon_reminder_2h',
    templateParams: reminderParams,
    appointmentId: apptIdStr,
  });

  const reminderText = `Hello ${safeClientName}, this is a reminder from ${safeSalonLocation} that your appointment for ${serviceSummary} starts in 2 hours at ${timeLabel}. Please reply YES to confirm.`;

  await ScheduledMessage.create({
    tenantId: new mongoose.Types.ObjectId(mongoTenantId),
    customerId: new mongoose.Types.ObjectId(customerId),
    recipientPhone: clientPhone,
    jobType: 'appointment_reminder',
    priority: 1,
    scheduledAt: windowCheck.reminderScheduledAt,
    status: 'pending',
    payload: {
      ...(resolvedReminderTpl.templateName
        ? {
            templateName: resolvedReminderTpl.templateName,
            templateLanguage: resolvedReminderTpl.templateLanguage || 'en',
            components: sanitizeMetaTemplateParams(
              resolvedReminderTpl.templateParams || reminderParams,
              reminderParams
            ),
          }
        : {}),
      customText: reminderText,
      appointmentId: apptIdStr,
      menuContext: resolvedReminderTpl.menuContext,
    },
  });

  await SalonAppointment.findOneAndUpdate(
    { _id: appointment._id, tenantId: appointment.tenantId || mongoTenantId },
    {
      $set: { reminderScheduledAt: windowCheck.reminderScheduledAt },
      $unset: { reminderSkippedReason: 1, reminderSentAt: 1 },
    }
  );

  return { scheduled: true, reminderScheduledAt: windowCheck.reminderScheduledAt };
}

/**
 * Dispatches immediate booking/assignment confirmation (Smart Interceptor open/closed routing)
 * unless an enabled custom Automate workflow with an APPROVED template handles `appointment_booked`,
 * and ALWAYS schedules the 2-hour reminder unless booked within 5 hours of start time.
 */
export async function dispatchSalonBookingConfirmationAndReminder(params: {
  tenantId: string;
  appointment: ISalonAppointment;
  customMessage?: string;
  triggerEventForSuppression?: 'appointment_booked' | 'appointment_confirmed';
}) {
  const { tenantId, appointment, customMessage, triggerEventForSuppression = 'appointment_booked' } = params;
  const loc = await resolveSalonLocationInfo(tenantId, appointment.branchId || 'main');
  const { mongoTenantId, salonLocation } = loc;

  if (mongoTenantId && mongoose.Types.ObjectId.isValid(mongoTenantId)) {
    await ensureSalonFixedTemplatesSeeded(mongoTenantId);
  }

  const suppressedByCustomWorkflow =
    !customMessage &&
    (await hasActiveCustomSalonWorkflowForEvent(mongoTenantId, triggerEventForSuppression, loc.branchId));

  const { dateTimeLabel } = formatSalonDateTimeLabels(new Date(appointment.scheduledTime));
  const safeClientName = sanitizeMetaTemplateParam(appointment.clientName, 'Valued Client');
  const serviceSummary = sanitizeMetaTemplateParam(
    `${appointment.serviceName || 'Salon Service'} with ${appointment.stylistName || 'our stylist'}`,
    'Salon Appointment'
  );
  const apptIdStr = appointment._id.toString();

  let whatsappConfirmation: any = {
    dispatched: false,
    mode: suppressedByCustomWorkflow ? 'handled_by_automate' : 'crm_queue',
    handledByAutomate: suppressedByCustomWorkflow,
  };

  if (!suppressedByCustomWorkflow) {
    const confirmationText =
      customMessage ||
      `Hello ${safeClientName}, this is from ${salonLocation}. Your booking for ${serviceSummary} is fixed on ${dateTimeLabel}. Please reply YES to confirm.`;

    const safeParams = sanitizeMetaTemplateParams(
      [safeClientName, salonLocation, serviceSummary, dateTimeLabel],
      ['Valued Client', 'Tharo Salon', 'Salon Appointment', dateTimeLabel]
    );

    const templateOptions = mongoTenantId
      ? await resolveSalonWorkflowTemplate({
          tenantId: mongoTenantId,
          workflowKey: 'salon_booking_confirmation',
          templateParams: safeParams,
          appointmentId: apptIdStr,
        })
      : {};

    whatsappConfirmation = await dispatchSalonWhatsApp({
      tenantId,
      clientName: safeClientName,
      clientPhone: appointment.clientPhone,
      text: confirmationText,
      ...templateOptions,
      sourceTag: 'Appointment Confirmation',
    });

    await SalonAppointment.findOneAndUpdate(
      { _id: appointment._id, tenantId: appointment.tenantId || mongoTenantId || tenantId },
      {
        $set: { confirmationSentAt: new Date() },
      }
    );
  }

  let reminderCustomerId = whatsappConfirmation.customerId;
  let reminderPhone = whatsappConfirmation.cleanPhone || appointment.clientPhone;

  if ((!reminderCustomerId || !mongoose.Types.ObjectId.isValid(reminderCustomerId)) && mongoTenantId) {
    const Customer = (await import('../messaging/Customer')).default;
    const { normalizeIndianPhone } = await import('./salonHelpers');
    const cleanPhone = normalizeIndianPhone(appointment.clientPhone) || appointment.clientPhone;
    const existingCust = await Customer.findOne({
      tenantId: new mongoose.Types.ObjectId(mongoTenantId),
      phone: cleanPhone,
    })
      .select('_id phone')
      .lean();
    if (existingCust?._id) {
      reminderCustomerId = String(existingCust._id);
      reminderPhone = existingCust.phone || cleanPhone;
    }
  }

  let reminderResult: { scheduled: boolean; reminderScheduledAt?: Date; skippedReason?: string } = {
    scheduled: false,
    skippedReason: 'customer_unresolved',
  };

  if (
    mongoTenantId &&
    mongoose.Types.ObjectId.isValid(mongoTenantId) &&
    reminderCustomerId &&
    mongoose.Types.ObjectId.isValid(reminderCustomerId)
  ) {
    reminderResult = await syncTwoHourAppointmentReminder({
      mongoTenantId,
      customerId: reminderCustomerId,
      appointment,
      salonName: salonLocation,
      clientPhone: reminderPhone,
    });
  }

  return {
    whatsappConfirmation,
    reminderResult,
  };
}

/**
 * Dispatches the dedicated `salon_appointment_rescheduled` notice and re-syncs the 2-hour
 * reminder to the new slot (cancelling any stale pending reminder first even if < 5h away).
 */
export async function dispatchSalonRescheduledAndSyncReminder(params: {
  tenantId: string;
  appointment: ISalonAppointment;
  customMessage?: string;
}) {
  const { tenantId, appointment, customMessage } = params;
  const loc = await resolveSalonLocationInfo(tenantId, appointment.branchId || 'main');
  const { mongoTenantId, salonLocation } = loc;

  const suppressedByCustomWorkflow =
    !customMessage &&
    (await hasActiveCustomSalonWorkflowForEvent(mongoTenantId, 'appointment_rescheduled', loc.branchId));

  const { dateTimeLabel } = formatSalonDateTimeLabels(new Date(appointment.scheduledTime));
  const safeClientName = sanitizeMetaTemplateParam(appointment.clientName, 'Valued Client');
  const serviceSummary = sanitizeMetaTemplateParam(
    `${appointment.serviceName || 'Salon Service'} with ${appointment.stylistName || 'our stylist'}`,
    'Salon Appointment'
  );
  const apptIdStr = appointment._id.toString();

  let whatsappReschedule: any = {
    dispatched: false,
    mode: suppressedByCustomWorkflow ? 'handled_by_automate' : 'crm_queue',
    handledByAutomate: suppressedByCustomWorkflow,
  };

  if (!suppressedByCustomWorkflow) {
    const rescheduleText =
      customMessage ||
      `Hello ${safeClientName}, your appointment at ${salonLocation} for ${serviceSummary} has been moved to ${dateTimeLabel}. Please reply YES to confirm.`;

    const safeParams = sanitizeMetaTemplateParams(
      [safeClientName, salonLocation, serviceSummary, dateTimeLabel],
      ['Valued Client', 'Tharo Salon', 'Salon Appointment', dateTimeLabel]
    );

    const templateOptions = mongoTenantId
      ? await resolveSalonWorkflowTemplate({
          tenantId: mongoTenantId,
          workflowKey: 'salon_appointment_rescheduled',
          templateParams: safeParams,
          appointmentId: apptIdStr,
        })
      : {};

    whatsappReschedule = await dispatchSalonWhatsApp({
      tenantId,
      clientName: safeClientName,
      clientPhone: appointment.clientPhone,
      text: rescheduleText,
      ...templateOptions,
      sourceTag: 'Appointment Rescheduled',
    });
  }

  let reminderCustomerId = whatsappReschedule.customerId;
  let reminderPhone = whatsappReschedule.cleanPhone || appointment.clientPhone;

  if ((!reminderCustomerId || !mongoose.Types.ObjectId.isValid(reminderCustomerId)) && mongoTenantId) {
    const Customer = (await import('../messaging/Customer')).default;
    const { normalizeIndianPhone } = await import('./salonHelpers');
    const cleanPhone = normalizeIndianPhone(appointment.clientPhone) || appointment.clientPhone;
    const existingCust = await Customer.findOne({
      tenantId: new mongoose.Types.ObjectId(mongoTenantId),
      phone: cleanPhone,
    })
      .select('_id phone')
      .lean();
    if (existingCust?._id) {
      reminderCustomerId = String(existingCust._id);
      reminderPhone = existingCust.phone || cleanPhone;
    }
  }

  let reminderResult: { scheduled: boolean; reminderScheduledAt?: Date; skippedReason?: string } = {
    scheduled: false,
    skippedReason: 'customer_unresolved',
  };

  if (
    mongoTenantId &&
    mongoose.Types.ObjectId.isValid(mongoTenantId) &&
    reminderCustomerId &&
    mongoose.Types.ObjectId.isValid(reminderCustomerId)
  ) {
    reminderResult = await syncTwoHourAppointmentReminder({
      mongoTenantId,
      customerId: reminderCustomerId,
      appointment,
      salonName: salonLocation,
      clientPhone: reminderPhone,
    });
  }

  return {
    whatsappConfirmation: whatsappReschedule,
    reminderResult,
  };
}

/**
 * Dispatches the dedicated `salon_appointment_cancelled` notice (unless handled by an active
 * approved custom Automate workflow).
 */
export async function dispatchSalonCancelledNotification(params: {
  tenantId: string;
  appointment: ISalonAppointment;
  customMessage?: string;
}) {
  const { tenantId, appointment, customMessage } = params;
  const loc = await resolveSalonLocationInfo(tenantId, appointment.branchId || 'main');
  const { mongoTenantId, salonLocation } = loc;

  const suppressedByCustomWorkflow =
    !customMessage &&
    (await hasActiveCustomSalonWorkflowForEvent(mongoTenantId, 'appointment_cancelled', loc.branchId));

  if (suppressedByCustomWorkflow) {
    return { dispatched: false, mode: 'handled_by_automate', handledByAutomate: true };
  }

  const { dateTimeLabel } = formatSalonDateTimeLabels(new Date(appointment.scheduledTime));
  const safeClientName = sanitizeMetaTemplateParam(appointment.clientName, 'Valued Client');
  const safeServiceName = sanitizeMetaTemplateParam(appointment.serviceName, 'Salon');
  const apptIdStr = appointment._id.toString();

  const cancelText =
    customMessage ||
    `Hello ${safeClientName}, your ${safeServiceName} appointment scheduled on ${dateTimeLabel} at ${salonLocation} has been cancelled as requested. Contact us anytime to book a new slot.`;

  const safeParams = sanitizeMetaTemplateParams(
    [safeClientName, safeServiceName, dateTimeLabel, salonLocation],
    ['Valued Client', 'Salon', dateTimeLabel, 'Tharo Salon']
  );

  const templateOptions = mongoTenantId
    ? await resolveSalonWorkflowTemplate({
        tenantId: mongoTenantId,
        workflowKey: 'salon_appointment_cancelled',
        templateParams: safeParams,
        appointmentId: apptIdStr,
      })
    : {};

  return dispatchSalonWhatsApp({
    tenantId,
    clientName: safeClientName,
    clientPhone: appointment.clientPhone,
    text: cancelText,
    ...templateOptions,
    sourceTag: 'Appointment Cancelled',
  });
}

/**
 * Dispatches any of the 6 Salon post-appointment completion workflows through Smart Interceptor
 * and ALWAYS schedules the follow-up's 2-hour reminder when a follow-up appointment was created.
 */
export async function dispatchSalonCompletionWorkflow(params: {
  tenantId: string;
  appointment: ISalonAppointment;
  action: BookingCompletionAction;
  customMessage?: string;
  followUpAppointment?: ISalonAppointment | null;
}) {
  const { tenantId, appointment, action, customMessage, followUpAppointment } = params;
  if (action === 'complete_only') {
    return { dispatched: false, mode: 'complete_only' as const };
  }

  const loc = await resolveSalonLocationInfo(tenantId, appointment.branchId || 'main');
  const { mongoTenantId, salonLocation, reviewUrl } = loc;

  if (mongoTenantId && mongoose.Types.ObjectId.isValid(mongoTenantId)) {
    await ensureSalonFixedTemplatesSeeded(mongoTenantId);
  }

  const suppressionEvent = followUpAppointment ? 'followup_scheduled' : 'appointment_completed';
  const suppressedByCustomWorkflow =
    !customMessage &&
    ((await hasActiveCustomSalonWorkflowForEvent(mongoTenantId, suppressionEvent, loc.branchId)) ||
      (followUpAppointment
        ? await hasActiveCustomSalonWorkflowForEvent(mongoTenantId, 'appointment_completed', loc.branchId)
        : false));

  let effectiveAction: Exclude<BookingCompletionAction, 'complete_only'> = action;
  if (!reviewUrl) {
    if (effectiveAction === 'review_and_thank_you') effectiveAction = 'thank_you_only';
    else if (effectiveAction === 'followup_and_review' || effectiveAction === 'complete_all_three') {
      effectiveAction = followUpAppointment ? 'schedule_followup' : 'thank_you_only';
    }
  }

  const followUpDt = followUpAppointment ? new Date(followUpAppointment.scheduledTime) : null;
  const followUpLabels = followUpDt ? formatSalonDateTimeLabels(followUpDt) : null;
  const safeClientName = sanitizeMetaTemplateParam(appointment.clientName, 'Valued Client');
  const safeServiceName = sanitizeMetaTemplateParam(appointment.serviceName, 'Salon Service');
  const safeStylistName = sanitizeMetaTemplateParam(appointment.stylistName, 'our stylist');
  const followUpSubject = sanitizeMetaTemplateParam(
    followUpAppointment?.serviceName || appointment.serviceName,
    safeServiceName
  );
  const followUpStylist = sanitizeMetaTemplateParam(
    followUpAppointment?.stylistName || appointment.stylistName,
    safeStylistName
  );

  let dispatchRes: any = {
    dispatched: false,
    mode: suppressedByCustomWorkflow ? 'handled_by_automate' : 'crm_queue',
    handledByAutomate: suppressedByCustomWorkflow,
  };

  if (!suppressedByCustomWorkflow) {
    const autoCopy = buildCompletionWhatsAppCopy({
      vertical: 'salon',
      action: effectiveAction,
      customerName: safeClientName,
      businessName: salonLocation,
      providerName: safeStylistName,
      reviewUrl: reviewUrl || undefined,
      followUpDateLabel: followUpLabels?.dateLabel,
      followUpTimeLabel: followUpLabels?.timeLabel,
      followUpSubject,
    });

    const textToSend = customMessage || autoCopy;
    if (textToSend) {
      const followUpSummary = sanitizeMetaTemplateParam(
        `${followUpSubject} with ${followUpStylist}`,
        followUpSubject
      );
      const followUpSlotLabel = sanitizeMetaTemplateParam(
        followUpLabels?.dateTimeLabel,
        'your upcoming slot'
      );

      const workflowMap: Record<Exclude<BookingCompletionAction, 'complete_only'>, { key: string; params: string[] }> = {
        thank_you_only: {
          key: 'salon_complete_thank_you',
          params: sanitizeMetaTemplateParams([safeClientName, salonLocation, safeServiceName, safeStylistName]),
        },
        review_and_thank_you: {
          key: 'salon_complete_thank_you_review',
          params: sanitizeMetaTemplateParams([safeClientName, salonLocation, safeServiceName, safeStylistName, reviewUrl]),
        },
        schedule_followup: {
          key: 'salon_complete_followup',
          params: sanitizeMetaTemplateParams([safeClientName, salonLocation, followUpSummary, followUpSlotLabel]),
        },
        followup_and_review: {
          key: 'salon_complete_followup_review',
          params: sanitizeMetaTemplateParams([safeClientName, salonLocation, followUpSummary, followUpSlotLabel, reviewUrl]),
        },
        complete_all_three: {
          key: 'salon_complete_all_in_one',
          params: sanitizeMetaTemplateParams([safeClientName, salonLocation, followUpSummary, followUpSlotLabel, reviewUrl]),
        },
      };

      const wf = workflowMap[effectiveAction];
      const linkedApptId = followUpAppointment?._id?.toString() || appointment._id.toString();

      const templateOptions =
        wf && mongoTenantId
          ? await resolveSalonWorkflowTemplate({
              tenantId: mongoTenantId,
              workflowKey: wf.key,
              templateParams: wf.params,
              appointmentId: linkedApptId,
            })
          : {};

      dispatchRes = await dispatchSalonWhatsApp({
        tenantId,
        clientName: safeClientName,
        clientPhone: appointment.clientPhone,
        text: textToSend,
        ...templateOptions,
        sourceTag: 'Appointment Completed',
      });
    }
  }

  // ALWAYS schedule the new 2-hour reminder for the follow-up appointment even if custom Automate sent the confirmation
  if (followUpAppointment && mongoTenantId && mongoose.Types.ObjectId.isValid(mongoTenantId)) {
    let followUpCustomerId = dispatchRes.customerId;
    let followUpPhone = dispatchRes.cleanPhone || followUpAppointment.clientPhone || appointment.clientPhone;
    if (!followUpCustomerId || !mongoose.Types.ObjectId.isValid(followUpCustomerId)) {
      const Customer = (await import('../messaging/Customer')).default;
      const { normalizeIndianPhone } = await import('./salonHelpers');
      const cleanPhone = normalizeIndianPhone(followUpPhone) || followUpPhone;
      const existingCust = await Customer.findOne({
        tenantId: new mongoose.Types.ObjectId(mongoTenantId),
        phone: cleanPhone,
      })
        .select('_id phone')
        .lean();
      if (existingCust?._id) {
        followUpCustomerId = String(existingCust._id);
        followUpPhone = existingCust.phone || cleanPhone;
      }
    }

    if (followUpCustomerId && mongoose.Types.ObjectId.isValid(followUpCustomerId)) {
      const followUpLoc =
        followUpAppointment.branchId && followUpAppointment.branchId !== appointment.branchId
          ? await resolveSalonLocationInfo(tenantId, followUpAppointment.branchId)
          : loc;
      await syncTwoHourAppointmentReminder({
        mongoTenantId,
        customerId: followUpCustomerId,
        appointment: followUpAppointment,
        salonName: followUpLoc.salonLocation,
        clientPhone: followUpPhone,
      });
    }
  }

  return dispatchRes;
}
