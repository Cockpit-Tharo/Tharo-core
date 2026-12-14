import mongoose from 'mongoose';
import ScheduledMessage from '../queue/ScheduledMessage';
import SalonAppointment, { ISalonAppointment } from '../../models/salon/SalonAppointment';
import { dispatchSalonWhatsApp, getOrCreateSalonSettings, resolveMongoTenantId } from './salonHelpers';
import {
  BookingCompletionAction,
  buildCompletionWhatsAppCopy,
  resolveSalonWorkflowTemplate,
} from '../messaging/smartInterceptor';
import { ensureSalonFixedTemplatesSeeded } from '../templates/templateSyncService';
import { SALON_WORKFLOW_KEY_TO_TEMPLATE } from '../templates/salonTemplateLibrary';
import { buildDualFormatTemplate } from '../templates/templateCategoryClassifier';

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

function formatSalonDateTimeLabels(dt: Date) {
  const dateLabel = dt.toLocaleDateString('en-IN', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    timeZone: 'Asia/Kolkata',
  });
  const timeLabel = dt.toLocaleTimeString('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Asia/Kolkata',
  });
  return { dateLabel, timeLabel, dateTimeLabel: `${dateLabel} at ${timeLabel}` };
}

/**
 * Schedules the 2-hour pre-appointment reminder (enforcing the strict 5-hour exception rule)
 * and cancels any stale pending reminder for this same appointment ID.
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
  const serviceSummary = `${appointment.serviceName} with ${appointment.stylistName}`;
  const reminderParams = [appointment.clientName, salonName, serviceSummary, timeLabel];
  const resolvedReminderTpl = await resolveSalonWorkflowTemplate({
    tenantId: mongoTenantId,
    workflowKey: 'salon_reminder_2h',
    templateParams: reminderParams,
    appointmentId: apptIdStr,
  });

  const reminderText = `Hello ${appointment.clientName}, this is a reminder from ${salonName} that your appointment for ${serviceSummary} starts in 2 hours at ${timeLabel}. Please reply YES to confirm.`;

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
            components: resolvedReminderTpl.templateParams || reminderParams,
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
      $unset: { reminderSkippedReason: 1 },
    }
  );

  return { scheduled: true, reminderScheduledAt: windowCheck.reminderScheduledAt };
}

/**
 * Dispatches immediate booking/assignment confirmation (Smart Interceptor open/closed routing)
 * and schedules the 2-hour reminder unless booked within 5 hours of start time.
 */
export async function dispatchSalonBookingConfirmationAndReminder(params: {
  tenantId: string;
  appointment: ISalonAppointment;
  customMessage?: string;
}) {
  const { tenantId, appointment, customMessage } = params;
  const { mongoTenantId, tenantName } = await resolveMongoTenantId(tenantId);
  const salonName = tenantName || 'Tharo Salon';

  if (mongoTenantId && mongoose.Types.ObjectId.isValid(mongoTenantId)) {
    await ensureSalonFixedTemplatesSeeded(mongoTenantId);
  }

  const { dateTimeLabel } = formatSalonDateTimeLabels(new Date(appointment.scheduledTime));
  const serviceSummary = `${appointment.serviceName} with ${appointment.stylistName}`;
  const apptIdStr = appointment._id.toString();

  const confirmationText =
    customMessage ||
    `Hello ${appointment.clientName}, this is from ${salonName}. Your booking for ${serviceSummary} is fixed on ${dateTimeLabel}. Please reply YES to confirm.`;

  const templateOptions = mongoTenantId
    ? await resolveSalonWorkflowTemplate({
        tenantId: mongoTenantId,
        workflowKey: 'salon_booking_confirmation',
        templateParams: [appointment.clientName, salonName, serviceSummary, dateTimeLabel],
        appointmentId: apptIdStr,
      })
    : {};

  const whatsappConfirmation = await dispatchSalonWhatsApp({
    tenantId,
    clientName: appointment.clientName,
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

  let reminderResult: { scheduled: boolean; reminderScheduledAt?: Date; skippedReason?: string } = {
    scheduled: false,
    skippedReason: 'customer_unresolved',
  };

  if (
    mongoTenantId &&
    mongoose.Types.ObjectId.isValid(mongoTenantId) &&
    whatsappConfirmation.customerId &&
    mongoose.Types.ObjectId.isValid(whatsappConfirmation.customerId)
  ) {
    reminderResult = await syncTwoHourAppointmentReminder({
      mongoTenantId,
      customerId: whatsappConfirmation.customerId,
      appointment,
      salonName,
      clientPhone: whatsappConfirmation.cleanPhone || appointment.clientPhone,
    });
  }

  return {
    whatsappConfirmation,
    reminderResult,
  };
}

/**
 * Dispatches any of the 6 Salon post-appointment completion workflows through Smart Interceptor
 * and schedules the follow-up's 2-hour reminder when a follow-up appointment was created.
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

  const { mongoTenantId, tenantName } = await resolveMongoTenantId(tenantId);
  const salonName = tenantName || 'Tharo Salon';

  if (mongoTenantId && mongoose.Types.ObjectId.isValid(mongoTenantId)) {
    await ensureSalonFixedTemplatesSeeded(mongoTenantId);
  }

  const settings = await getOrCreateSalonSettings(tenantId, appointment.branchId || 'main');
  const reviewUrl = String(
    settings?.googleProfile?.reviewUrl ||
      settings?.googleProfile?.mapsUrl ||
      ''
  ).trim();

  let effectiveAction: Exclude<BookingCompletionAction, 'complete_only'> = action;
  if (!reviewUrl) {
    if (effectiveAction === 'review_and_thank_you') effectiveAction = 'thank_you_only';
    else if (effectiveAction === 'followup_and_review' || effectiveAction === 'complete_all_three') {
      effectiveAction = followUpAppointment ? 'schedule_followup' : 'thank_you_only';
    }
  }

  const followUpDt = followUpAppointment ? new Date(followUpAppointment.scheduledTime) : null;
  const followUpLabels = followUpDt ? formatSalonDateTimeLabels(followUpDt) : null;
  const followUpSubject = followUpAppointment?.serviceName || appointment.serviceName;

  const autoCopy = buildCompletionWhatsAppCopy({
    vertical: 'salon',
    action: effectiveAction,
    customerName: appointment.clientName,
    businessName: salonName,
    providerName: appointment.stylistName,
    reviewUrl: reviewUrl || undefined,
    followUpDateLabel: followUpLabels?.dateLabel,
    followUpTimeLabel: followUpLabels?.timeLabel,
    followUpSubject,
  });

  const textToSend = customMessage || autoCopy;
  if (!textToSend) {
    return { dispatched: false, mode: 'crm_queue' as const };
  }

  const workflowMap: Record<Exclude<BookingCompletionAction, 'complete_only'>, { key: string; params: string[] }> = {
    thank_you_only: {
      key: 'salon_complete_thank_you',
      params: [appointment.clientName, salonName, appointment.serviceName, appointment.stylistName],
    },
    review_and_thank_you: {
      key: 'salon_complete_thank_you_review',
      params: [appointment.clientName, salonName, appointment.serviceName, appointment.stylistName, reviewUrl],
    },
    schedule_followup: {
      key: 'salon_complete_followup',
      params: [
        appointment.clientName,
        salonName,
        `${followUpSubject} with ${followUpAppointment?.stylistName || appointment.stylistName}`,
        followUpLabels?.dateTimeLabel || 'your upcoming slot',
      ],
    },
    followup_and_review: {
      key: 'salon_complete_followup_review',
      params: [
        appointment.clientName,
        salonName,
        `${followUpSubject} with ${followUpAppointment?.stylistName || appointment.stylistName}`,
        followUpLabels?.dateTimeLabel || 'your upcoming slot',
        reviewUrl,
      ],
    },
    complete_all_three: {
      key: 'salon_complete_all_in_one',
      params: [
        appointment.clientName,
        salonName,
        `${followUpSubject} with ${followUpAppointment?.stylistName || appointment.stylistName}`,
        followUpLabels?.dateTimeLabel || 'your upcoming slot',
        reviewUrl,
      ],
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

  const dispatchRes = await dispatchSalonWhatsApp({
    tenantId,
    clientName: appointment.clientName,
    clientPhone: appointment.clientPhone,
    text: textToSend,
    ...templateOptions,
    sourceTag: 'Appointment Completed',
  });

  if (
    followUpAppointment &&
    mongoTenantId &&
    mongoose.Types.ObjectId.isValid(mongoTenantId) &&
    dispatchRes.customerId &&
    mongoose.Types.ObjectId.isValid(dispatchRes.customerId)
  ) {
    await syncTwoHourAppointmentReminder({
      mongoTenantId,
      customerId: dispatchRes.customerId,
      appointment: followUpAppointment,
      salonName,
      clientPhone: dispatchRes.cleanPhone || appointment.clientPhone,
    });
  }

  return dispatchRes;
}
