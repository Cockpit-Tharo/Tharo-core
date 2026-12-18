import { ICustomer } from './Customer';
import SalonAppointment from '../../models/salon/SalonAppointment';
import ScheduledMessage from '../queue/ScheduledMessage';
import { broadcastRealtimeEvent } from '../events/pusherService';
import { sendWhatsAppSmartMessage } from './smartInterceptor';
import { getPublicAppBaseUrl, normalizeIndianPhone } from '../salon/salonHelpers';

export interface INumericMenuHandleResult {
  handled: boolean;
  actionId?: string;
  appointmentId?: string;
  resolvedInteractiveData?: {
    actionId: string;
    actionTitle: string;
    numericChoice?: number;
  };
}

function parseNumericSelection(text: string): number | null {
  const match = (text || '').trim().match(/^(?:press|option|reply|choose|select|#)?\s*(\d{1,2})\s*(?:\.|\)|:)?$/i);
  if (!match) return null;
  const num = Number(match[1]);
  return Number.isInteger(num) && num >= 1 && num <= 20 ? num : null;
}

function isAffirmativeConfirmReply(text: string): boolean {
  return /^(?:yes|y|yeah|yep|ok|okay|confirm|confirmed|yes\s*[-,]?\s*confirm)$/i.test(
    (text || '').trim()
  );
}

async function resolveUpcomingSalonAppointment(params: {
  tenantId: string;
  customer: ICustomer;
  explicitAppointmentId?: string;
}) {
  if (params.explicitAppointmentId) {
    const byId = await SalonAppointment.findOne({
      _id: params.explicitAppointmentId,
      tenantId: params.tenantId,
    });
    if (byId) return byId;
  }

  const normalizedPhone = params.customer.phone ? normalizeIndianPhone(params.customer.phone) : '';
  const digits = normalizedPhone.replace(/[^0-9]/g, '');
  const last10 = digits.length >= 10 ? digits.slice(-10) : digits;
  const phoneRegex = last10 ? new RegExp(`${last10}$`) : undefined;

  const upcomingWindowStart = new Date(Date.now() - 45 * 60 * 1000);

  return SalonAppointment.findOne({
    tenantId: params.tenantId,
    status: { $in: ['pending', 'booked', 'confirmed'] },
    scheduledTime: { $gte: upcomingWindowStart },
    $or: [
      { clientId: params.customer._id.toString() },
      ...(params.customer.phone ? [{ clientPhone: params.customer.phone }] : []),
      ...(normalizedPhone ? [{ clientPhone: normalizedPhone }] : []),
      ...(phoneRegex ? [{ clientPhone: phoneRegex }] : []),
    ],
  }).sort({ scheduledTime: 1 });
}

/**
 * Resolves inbound numeric menu replies ("1", "2", "3", "Press 1"), plain-text "YES" confirmations,
 * and Meta template Quick Reply button taps into concrete Salon workflow actions.
 */
export async function handleInboundNumericMenuOrSalonReply(params: {
  tenant: any;
  customer: ICustomer;
  content: string;
  interactiveData?: { actionId?: string; actionTitle?: string; [key: string]: any };
  messageDoc?: any;
}): Promise<INumericMenuHandleResult> {
  const { tenant, customer, content, interactiveData, messageDoc } = params;
  const tenantIdStr = tenant._id.toString();
  const cleanText = (content || '').trim();
  const numericChoice = parseNumericSelection(cleanText);

  let matchedActionId: string | undefined = interactiveData?.actionId;
  let matchedTitle: string | undefined = interactiveData?.actionTitle;
  let linkedAppointmentId: string | undefined;
  let usedMenuOption = false;

  const menu = customer.pendingNumericMenu;
  const menuValid = Boolean(menu && menu.options?.length && (!menu.expiresAt || new Date(menu.expiresAt) > new Date()));

  if (menuValid && menu) {
    linkedAppointmentId = menu.appointmentId;
    let matchedOpt =
      numericChoice !== null
        ? menu.options.find((o) => Number(o.index) === numericChoice)
        : undefined;

    if (!matchedOpt && matchedActionId) {
      matchedOpt = menu.options.find((o) => o.actionId === matchedActionId);
    }

    if (!matchedOpt && cleanText) {
      const lower = cleanText.toLowerCase();
      matchedOpt = menu.options.find(
        (o) =>
          o.label.toLowerCase() === lower ||
          (isAffirmativeConfirmReply(lower) && o.actionId === 'confirm_appointment')
      );
    }

    if (matchedOpt) {
      matchedActionId = matchedOpt.actionId;
      matchedTitle = matchedOpt.label;
      usedMenuOption = true;
      customer.pendingNumericMenu = undefined;
      await customer.save();
    }
  }

  // Direct "YES" reply fallback for appointment confirmation even if menu expired or was bypassed
  if (!matchedActionId && isAffirmativeConfirmReply(cleanText)) {
    const appt = await resolveUpcomingSalonAppointment({ tenantId: tenantIdStr, customer });
    if (appt) {
      matchedActionId = 'confirm_appointment';
      matchedTitle = 'YES - Confirm';
      linkedAppointmentId = appt._id.toString();
    }
  }

  // Fallback mapping when clicking a template quick-reply button whose payload was button label
  if (matchedActionId && !usedMenuOption && interactiveData?.actionTitle) {
    const lowerTitle = interactiveData.actionTitle.toLowerCase();
    if (/\b(?:yes|confirm)\b/.test(lowerTitle)) matchedActionId = 'confirm_appointment';
    else if (/\bresched\b/.test(lowerTitle)) matchedActionId = 'reschedule_appointment';
    else if (/\bcancel\b/.test(lowerTitle)) matchedActionId = 'cancel_appointment';
  }

  if (!matchedActionId) {
    return { handled: false };
  }

  if (messageDoc) {
    messageDoc.interactiveData = {
      ...(messageDoc.interactiveData || {}),
      actionId: matchedActionId,
      actionTitle: matchedTitle || cleanText,
      ...(numericChoice !== null ? { numericChoice } : {}),
    };
    await messageDoc.save().catch(() => {});
  }

  const resolvedInteractiveData = {
    actionId: matchedActionId,
    actionTitle: matchedTitle || cleanText,
    ...(numericChoice !== null ? { numericChoice } : {}),
  };

  const salonActions = new Set([
    'confirm_appointment',
    'reschedule_appointment',
    'cancel_appointment',
    'feedback_positive',
    'share_feedback',
    'post_care_instructions',
    'contact_desk',
  ]);

  if (!salonActions.has(matchedActionId)) {
    return { handled: false, resolvedInteractiveData };
  }

  const appt = await resolveUpcomingSalonAppointment({
    tenantId: tenantIdStr,
    customer,
    explicitAppointmentId: linkedAppointmentId,
  });

  const salonName = tenant.name || 'our salon';
  const publicBase = getPublicAppBaseUrl();
  const bookingUrl = `${publicBase}/book/${tenant.slug}-salon`;

  if (matchedActionId === 'confirm_appointment') {
    if (appt) {
      appt.status = 'confirmed';
      appt.clientConfirmedAt = new Date();
      appt.clientConfirmedVia = numericChoice !== null || isAffirmativeConfirmReply(cleanText)
        ? 'whatsapp_reply'
        : 'whatsapp_button';
      await appt.save();

      await broadcastRealtimeEvent(tenantIdStr, 'salon:appointment_confirmed', {
        appointmentId: appt._id.toString(),
        clientName: appt.clientName,
        scheduledTime: appt.scheduledTime,
        confirmedVia: appt.clientConfirmedVia,
      });

      const dateStr = new Date(appt.scheduledTime).toLocaleDateString('en-IN', {
        weekday: 'short',
        month: 'short',
        day: 'numeric',
        timeZone: 'Asia/Kolkata',
      });
      const timeStr = new Date(appt.scheduledTime).toLocaleTimeString('en-IN', {
        hour: '2-digit',
        minute: '2-digit',
        timeZone: 'Asia/Kolkata',
      });

      await sendWhatsAppSmartMessage({
        tenantId: tenantIdStr,
        customerId: customer._id.toString(),
        customText: `Thank you ${appt.clientName}! Your ${appt.serviceName} appointment with ${appt.stylistName} at ${salonName} on ${dateStr} at ${timeStr} is confirmed. See you soon!`,
        senderRole: 'ai',
      });
    } else {
      await sendWhatsAppSmartMessage({
        tenantId: tenantIdStr,
        customerId: customer._id.toString(),
        customText: `Thank you! Your confirmation at ${salonName} has been noted by our front desk.`,
        senderRole: 'ai',
      });
    }
    return {
      handled: true,
      actionId: matchedActionId,
      appointmentId: appt?._id?.toString(),
      resolvedInteractiveData,
    };
  }

  if (matchedActionId === 'reschedule_appointment') {
    if (appt) {
      appt.rescheduleRequestedAt = new Date();
      await appt.save();
    }
    if (!customer.tags.includes('Reschedule Requested')) {
      customer.tags.push('Reschedule Requested');
      await customer.save();
    }

    await broadcastRealtimeEvent(tenantIdStr, 'salon:reschedule_requested', {
      appointmentId: appt?._id?.toString(),
      clientName: appt?.clientName || customer.name,
      clientPhone: customer.phone,
    });

    await sendWhatsAppSmartMessage({
      tenantId: tenantIdStr,
      customerId: customer._id.toString(),
      customText: `No problem ${appt?.clientName || customer.name}. You can pick a convenient new slot directly here: ${bookingUrl} or reply with your preferred date & time and our team will update it for you.`,
      senderRole: 'ai',
    });

    return {
      handled: true,
      actionId: matchedActionId,
      appointmentId: appt?._id?.toString(),
      resolvedInteractiveData,
    };
  }

  if (matchedActionId === 'cancel_appointment') {
    if (appt) {
      appt.status = 'cancelled';
      await appt.save();

      await ScheduledMessage.updateMany(
        {
          tenantId: tenant._id,
          jobType: 'appointment_reminder',
          status: 'pending',
          $or: [
            { 'payload.appointmentId': appt._id.toString() },
            { customerId: customer._id },
          ],
        },
        { $set: { status: 'cancelled' } }
      );

      await broadcastRealtimeEvent(tenantIdStr, 'salon:appointment_cancelled', {
        appointmentId: appt._id.toString(),
        clientName: appt.clientName,
      });
    }

    await sendWhatsAppSmartMessage({
      tenantId: tenantIdStr,
      customerId: customer._id.toString(),
      customText: `Your appointment${appt ? ` for ${appt.serviceName}` : ''} at ${salonName} has been cancelled. Whenever you are ready to rebook, you can book online here: ${bookingUrl}`,
      senderRole: 'ai',
    });

    return {
      handled: true,
      actionId: matchedActionId,
      appointmentId: appt?._id?.toString(),
      resolvedInteractiveData,
    };
  }

  if (matchedActionId === 'feedback_positive') {
    await sendWhatsAppSmartMessage({
      tenantId: tenantIdStr,
      customerId: customer._id.toString(),
      customText: `Thank you so much for your kind feedback! We look forward to welcoming you back at ${salonName}.`,
      senderRole: 'ai',
    });
    return { handled: true, actionId: matchedActionId, resolvedInteractiveData };
  }

  if (matchedActionId === 'share_feedback') {
    if (!customer.tags.includes('Feedback Pending')) {
      customer.tags.push('Feedback Pending');
      await customer.save();
    }
    await sendWhatsAppSmartMessage({
      tenantId: tenantIdStr,
      customerId: customer._id.toString(),
      customText: `We appreciate your honesty. Please reply with your feedback or suggestions and our salon manager at ${salonName} will follow up personally.`,
      senderRole: 'ai',
    });
    return { handled: true, actionId: matchedActionId, resolvedInteractiveData };
  }

  if (matchedActionId === 'post_care_instructions') {
    await sendWhatsAppSmartMessage({
      tenantId: tenantIdStr,
      customerId: customer._id.toString(),
      customText: `Post-visit care from ${salonName}: avoid harsh heat styling for 48 hours and use sulfate-free care products to lock in salon results. Reply anytime if you need product guidance.`,
      senderRole: 'ai',
    });
    return { handled: true, actionId: matchedActionId, resolvedInteractiveData };
  }

  // contact_desk
  await sendWhatsAppSmartMessage({
    tenantId: tenantIdStr,
    customerId: customer._id.toString(),
    customText: `Connecting you to the ${salonName} front desk now. Please share your question here and a team member will assist you shortly.`,
    senderRole: 'ai',
  });
  return { handled: true, actionId: matchedActionId, resolvedInteractiveData };
}
