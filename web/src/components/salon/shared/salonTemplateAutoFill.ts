'use client';

import type { MetaTemplate, TemplateVariableSlot } from '@/types';

export type SalonTemplateSlotRole =
  | 'client_name'
  | 'salon_location'
  | 'service_with_stylist'
  | 'service_name'
  | 'stylist_name'
  | 'appointment_datetime'
  | 'appointment_time'
  | 'review_url'
  | 'booking_url'
  | 'form_link'
  | 'invoice_amount'
  | 'invoice_number'
  | 'package_name'
  | 'remaining_sessions'
  | 'custom';

export interface SalonResolvedSlotMeta {
  index: number;
  role: SalonTemplateSlotRole;
  label: string;
  automateToken: string;
  sampleValue: string;
  autoFilledFrom?: string;
}

export interface SalonLiveServiceOption {
  _id?: string;
  name: string;
  category?: string;
  price?: number;
  durationMinutes?: number;
}

export interface SalonLiveStaffOption {
  _id?: string;
  name: string;
  role?: string;
  designation?: string;
}

export interface SalonLiveAppointmentOption {
  _id?: string;
  clientId?: string;
  clientName?: string;
  clientPhone?: string;
  serviceName?: string;
  stylistName?: string;
  scheduledTime?: string;
  status?: string;
  price?: number;
  branchId?: string;
}

export interface SalonLiveInvoiceOption {
  _id?: string;
  invoiceNumber?: string;
  clientName?: string;
  clientPhone?: string;
  totalAmount?: number;
  grandTotal?: number;
  createdAt?: string;
}

export interface SalonLiveClientOption {
  _id?: string;
  name?: string;
  phone?: string;
  preferredStylist?: string;
  packages?: Array<{
    name?: string;
    packageName?: string;
    remainingSessions?: number;
    sessionsRemaining?: number;
    isActive?: boolean;
  }>;
}

export interface SalonAutoFillContext {
  tenantName?: string;
  tenantSlug?: string;
  branchName?: string;
  branchCount?: number;
  reviewUrl?: string;
  customerName?: string;
  customerPhone?: string;
  services?: SalonLiveServiceOption[];
  staff?: SalonLiveStaffOption[];
  appointments?: SalonLiveAppointmentOption[];
  invoices?: SalonLiveInvoiceOption[];
  clients?: SalonLiveClientOption[];
  selectedAppointmentId?: string;
}

export interface SalonSmartFieldChip {
  role: SalonTemplateSlotRole;
  label: string;
  shortLabel: string;
  automateToken: string;
  sampleValue: string;
  triggers?: string[];
}

export const SALON_TRIGGER_SMART_FIELDS: SalonSmartFieldChip[] = [
  {
    role: 'client_name',
    label: 'Client Name',
    shortLabel: 'Client Name',
    automateToken: '{{name}}',
    sampleValue: 'Ananya Sharma',
  },
  {
    role: 'salon_location',
    label: 'Salon & Location',
    shortLabel: 'Salon & Location',
    automateToken: '{{salonLocation}}',
    sampleValue: 'Central Salon Thane (Maitri Garden)',
  },
  {
    role: 'service_with_stylist',
    label: 'Service & Stylist',
    shortLabel: 'Service & Stylist',
    automateToken: '{{serviceWithStylist}}',
    sampleValue: 'Precision Haircut with Zoya Khan',
  },
  {
    role: 'service_name',
    label: 'Service Name',
    shortLabel: 'Service',
    automateToken: '{{serviceName}}',
    sampleValue: 'Precision Haircut',
  },
  {
    role: 'stylist_name',
    label: 'Stylist Name',
    shortLabel: 'Stylist',
    automateToken: '{{stylistName}}',
    sampleValue: 'Zoya Khan',
  },
  {
    role: 'appointment_datetime',
    label: 'Date & Time',
    shortLabel: 'Date & Time',
    automateToken: '{{appointmentDateTime}}',
    sampleValue: 'Thu, 26 Nov at 03:00 PM',
  },
  {
    role: 'appointment_time',
    label: 'Appointment Time',
    shortLabel: 'Time',
    automateToken: '{{appointmentTime}}',
    sampleValue: '03:00 PM',
  },
  {
    role: 'review_url',
    label: 'Google Review Link',
    shortLabel: 'Review Link',
    automateToken: '{{reviewUrl}}',
    sampleValue: 'https://g.page/r/central-salon-review',
  },
  {
    role: 'invoice_amount',
    label: 'Invoice Amount',
    shortLabel: 'Amount',
    automateToken: '{{amount}}',
    sampleValue: '1,450',
  },
  {
    role: 'invoice_number',
    label: 'Invoice Number',
    shortLabel: 'Invoice #',
    automateToken: '{{invoiceNumber}}',
    sampleValue: 'SAL-1042',
  },
  {
    role: 'booking_url',
    label: 'Booking Link',
    shortLabel: 'Booking Link',
    automateToken: '{{bookingUrl}}',
    sampleValue: 'https://salon.tharo.tech/book/central-salon-thane',
  },
];

export const SALON_TRIGGER_META_MAP: Record<
  string,
  { label: string; shortLabel: string; tone: 'teal' | 'amber' | 'violet' | 'slate' }
> = {
  appointment_booked: { label: 'On Appointment Booked', shortLabel: 'Booking', tone: 'teal' },
  appointment_confirmed: { label: 'On Appointment Confirmed', shortLabel: 'Confirmed', tone: 'teal' },
  appointment_reminder_2h: { label: '2h Before Appointment', shortLabel: '2h Reminder', tone: 'teal' },
  appointment_rescheduled: { label: 'On Reschedule', shortLabel: 'Rescheduled', tone: 'amber' },
  appointment_cancelled: { label: 'On Cancellation', shortLabel: 'Cancelled', tone: 'amber' },
  appointment_completed: { label: 'On Visit Completed', shortLabel: 'Completed', tone: 'teal' },
  followup_scheduled: { label: 'On Follow-Up Scheduled', shortLabel: 'Follow-Up', tone: 'teal' },
  appointment_noshow: { label: 'On No-Show', shortLabel: 'No-Show', tone: 'amber' },
  payment_received: { label: 'On Payment Received', shortLabel: 'Payment', tone: 'teal' },
  waitlist_slot_open: { label: 'On Waitlist Opening', shortLabel: 'Waitlist', tone: 'violet' },
  client_created: { label: 'On New Client Added', shortLabel: 'New Client', tone: 'teal' },
  broadcast: { label: 'Broadcast Campaign', shortLabel: 'Broadcast', tone: 'violet' },
};

const ROLE_DEFAULTS: Record<
  SalonTemplateSlotRole,
  { label: string; automateToken: string; sampleValue: string }
> = {
  client_name: { label: 'Client Name', automateToken: '{{name}}', sampleValue: 'Ananya Sharma' },
  salon_location: {
    label: 'Salon & Location',
    automateToken: '{{salonLocation}}',
    sampleValue: 'Central Salon Thane (Maitri Garden)',
  },
  service_with_stylist: {
    label: 'Service & Stylist',
    automateToken: '{{serviceWithStylist}}',
    sampleValue: 'Precision Haircut with Zoya Khan',
  },
  service_name: {
    label: 'Service Name',
    automateToken: '{{serviceName}}',
    sampleValue: 'Precision Haircut',
  },
  stylist_name: {
    label: 'Stylist Name',
    automateToken: '{{stylistName}}',
    sampleValue: 'Zoya Khan',
  },
  appointment_datetime: {
    label: 'Date & Time',
    automateToken: '{{appointmentDateTime}}',
    sampleValue: 'Thu, 26 Nov at 03:00 PM',
  },
  appointment_time: {
    label: 'Appointment Time',
    automateToken: '{{appointmentTime}}',
    sampleValue: '03:00 PM',
  },
  review_url: {
    label: 'Google Review Link',
    automateToken: '{{reviewUrl}}',
    sampleValue: 'https://g.page/r/central-salon-review',
  },
  booking_url: {
    label: 'Booking Link',
    automateToken: '{{bookingUrl}}',
    sampleValue: 'https://salon.tharo.tech/book/salon',
  },
  form_link: {
    label: 'Consultation Form Link',
    automateToken: '{{formLink}}',
    sampleValue: 'https://salon.tharo.tech/forms/fill',
  },
  invoice_amount: { label: 'Invoice Amount', automateToken: '{{amount}}', sampleValue: '1,450' },
  invoice_number: {
    label: 'Invoice Number',
    automateToken: '{{invoiceNumber}}',
    sampleValue: 'SAL-1042',
  },
  package_name: { label: 'Package Name', automateToken: '{{packageName}}', sampleValue: 'Hair Spa Club' },
  remaining_sessions: {
    label: 'Remaining Sessions',
    automateToken: '{{remainingSessions}}',
    sampleValue: '1 session',
  },
  custom: { label: 'Custom Value', automateToken: '{{name}}', sampleValue: 'Details' },
};

const KNOWN_SALON_TEMPLATE_SLOTS: Record<string, SalonTemplateSlotRole[]> = {
  salon_booking_confirmation: ['client_name', 'salon_location', 'service_with_stylist', 'appointment_datetime'],
  salon_appointment_reminder_2h: ['client_name', 'salon_location', 'service_with_stylist', 'appointment_time'],
  salon_visit_thank_you: ['client_name', 'salon_location', 'service_name', 'stylist_name'],
  salon_visit_thank_you_review: ['client_name', 'salon_location', 'service_name', 'stylist_name', 'review_url'],
  salon_followup_confirmed: ['client_name', 'salon_location', 'service_with_stylist', 'appointment_datetime'],
  salon_followup_with_review: ['client_name', 'salon_location', 'service_with_stylist', 'appointment_datetime', 'review_url'],
  salon_complete_thankyou_review_followup: ['client_name', 'salon_location', 'service_with_stylist', 'appointment_datetime', 'review_url'],
  salon_appointment_rescheduled: ['client_name', 'salon_location', 'service_with_stylist', 'appointment_datetime'],
  salon_appointment_cancelled: ['client_name', 'service_name', 'appointment_datetime', 'salon_location'],
  salon_payment_receipt_util: ['client_name', 'invoice_amount', 'invoice_number', 'salon_location'],
  salon_waitlist_slot_open: ['client_name', 'salon_location', 'stylist_name', 'appointment_datetime'],
  salon_consultation_form_link: ['client_name', 'service_name', 'salon_location', 'form_link'],
  salon_30day_maintenance_recall: ['client_name', 'service_name', 'salon_location', 'stylist_name'],
  salon_no_show_rebook_nudge: ['client_name', 'service_name', 'salon_location'],
  salon_package_renewal_alert: ['client_name', 'remaining_sessions', 'package_name', 'salon_location'],
};

const FOLLOW_UP_TEMPLATE_NAMES = new Set([
  'salon_followup_confirmed',
  'salon_followup_with_review',
  'salon_complete_thankyou_review_followup',
]);

const COMPLETED_VISIT_TEMPLATE_NAMES = new Set([
  'salon_visit_thank_you',
  'salon_visit_thank_you_review',
  'salon_30day_maintenance_recall',
  'salon_payment_receipt_util',
]);

export function sanitizeSalonMetaParam(raw?: string | null): string {
  return String(raw ?? '')
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

export function formatSalonLocationLabel(
  tenantName?: string | null,
  branchName?: string | null,
  branchCount: number = 1
): string {
  const cleanSalon = sanitizeSalonMetaParam(tenantName || 'Tharo Salon') || 'Tharo Salon';
  const cleanBranch = sanitizeSalonMetaParam(branchName || '').replace(/\s*\(flagship\)\s*$/i, '').trim();
  if (branchCount > 1 && cleanBranch) {
    const lowerSalon = cleanSalon.toLowerCase();
    const lowerBranch = cleanBranch.toLowerCase();
    if (lowerBranch.includes(lowerSalon)) return cleanBranch;
    if (lowerBranch !== lowerSalon) return `${cleanSalon} (${cleanBranch})`;
  }
  return cleanSalon;
}

export function getSalonAutomateTokenForRole(
  role: SalonTemplateSlotRole,
  options?: { isFollowUp?: boolean }
): string {
  if (options?.isFollowUp) {
    if (role === 'service_with_stylist') return '{{followUpServiceWithStylist}}';
    if (role === 'appointment_datetime') return '{{followUpDateTime}}';
    if (role === 'appointment_time') return '{{followUpTime}}';
  }
  return ROLE_DEFAULTS[role]?.automateToken || '{{name}}';
}

function parseBodyIndices(bodyText: string, declaredCount = 0): number[] {
  const matches = Array.from(bodyText.matchAll(/\{\{(\d+)\}\}/g))
    .map((m) => parseInt(m[1], 10))
    .filter((n) => Number.isFinite(n) && n > 0);
  const maxIdx = Math.max(declaredCount, matches.length ? Math.max(...matches) : 0);
  const set = new Set<number>(matches);
  for (let i = 1; i <= maxIdx; i += 1) set.add(i);
  return Array.from(set).sort((a, b) => a - b);
}

function inferRoleFromSurroundingText(bodyText: string, index: number): SalonTemplateSlotRole {
  const token = `{{${index}}}`;
  const pos = bodyText.indexOf(token);
  if (pos < 0) return index === 1 ? 'client_name' : 'custom';

  const before = bodyText.slice(Math.max(0, pos - 48), pos).toLowerCase();
  const after = bodyText.slice(pos + token.length, Math.min(bodyText.length, pos + token.length + 36)).toLowerCase();
  const windowText = `${before} ${after}`;

  if (index === 1 && /\b(?:hi|hello|dear|hey|namaste)\b/.test(before)) {
    return 'client_name';
  }
  if (/\b(?:review|feedback|rate us)\b/.test(before)) {
    return 'review_url';
  }
  if (/\b(?:consultation form|intake form|consent form|form:)\b/.test(before)) {
    return 'form_link';
  }
  if (/(?:inr|rs\.?|₹)\s*$/.test(before) || /\b(?:amount|paid|received)\s*(?:inr|₹)?\s*$/.test(before)) {
    return 'invoice_amount';
  }
  if (/\b(?:invoice\s*#?|receipt\s*#?|bill\s*#?)\s*$/.test(before)) {
    return 'invoice_number';
  }
  if (/\b(?:remaining|left)\b/.test(after) && /\b(?:have|got)\b/.test(before)) {
    return 'remaining_sessions';
  }
  if (/\b(?:package|membership|pass)\b/.test(after)) {
    return 'package_name';
  }
  if (/\b(?:starts in|at)\s*$/.test(before) && /\b(?:reminder|hours?|mins?|today|confirm)\b/.test(windowText)) {
    return /\b(?:in \d+ hours? at|starts in)\b/.test(before) ? 'appointment_time' : 'appointment_datetime';
  }
  if (/\b(?:fixed on|scheduled on|moved to|rescheduled to|on)\s*$/.test(before)) {
    return 'appointment_datetime';
  }
  if (/\b(?:from|visiting|at)\s*$/.test(before) && !/\b(?:hours? at)\s*$/.test(before)) {
    return 'salon_location';
  }
  if (/\b(?:with)\s*$/.test(before)) {
    return 'stylist_name';
  }
  if (/\b(?:booking for|appointment for|follow-up booking for)\s*$/.test(before)) {
    return 'service_with_stylist';
  }
  if (/\b(?:your|upcoming|missed|for your)\s*$/.test(before) && /\b(?:visit|session|appointment|with|at)\b/.test(after)) {
    return 'service_name';
  }
  return index === 1 ? 'client_name' : 'custom';
}

export function inferSalonTemplateSlots(
  template?: Pick<MetaTemplate, 'name' | 'category' | 'components' | 'bodyVariableCount' | 'variableSlots'> | null
): SalonResolvedSlotMeta[] {
  if (!template) return [];
  const bodyText = template.components?.find((c) => c.type === 'BODY')?.text || '';
  const indices = parseBodyIndices(bodyText, template.bodyVariableCount || 0);
  if (indices.length === 0) return [];

  const isFollowUp = FOLLOW_UP_TEMPLATE_NAMES.has(template.name);
  const embeddedMap = new Map<number, TemplateVariableSlot>(
    (Array.isArray(template.variableSlots) ? template.variableSlots : []).map((s) => [Number(s.index), s])
  );
  const knownRoles = KNOWN_SALON_TEMPLATE_SLOTS[template.name];

  return indices.map((idx) => {
    const embedded = embeddedMap.get(idx);
    if (embedded) {
      const role = (embedded.role as SalonTemplateSlotRole) || 'custom';
      const defaults = ROLE_DEFAULTS[role] || ROLE_DEFAULTS.custom;
      return {
        index: idx,
        role,
        label: embedded.label || defaults.label,
        automateToken: embedded.automateToken || getSalonAutomateTokenForRole(role, { isFollowUp }),
        sampleValue: embedded.sampleValue || defaults.sampleValue,
      };
    }

    const knownRole = knownRoles?.[idx - 1];
    const role: SalonTemplateSlotRole =
      knownRole ||
      (template.category === 'AUTHENTICATION'
        ? 'custom'
        : inferRoleFromSurroundingText(bodyText, idx));
    const defaults = ROLE_DEFAULTS[role] || ROLE_DEFAULTS.custom;
    return {
      index: idx,
      role,
      label: defaults.label,
      automateToken: getSalonAutomateTokenForRole(role, { isFollowUp }),
      sampleValue: defaults.sampleValue,
    };
  });
}

function normalizePhoneTail(raw?: string | null): string {
  const digits = String(raw || '').replace(/\D/g, '');
  return digits.length >= 10 ? digits.slice(-10) : digits;
}

export function formatClientAppointmentSlotLabel(iso?: string): {
  dateLabel: string;
  timeLabel: string;
  dateTimeLabel: string;
} {
  if (!iso) return { dateLabel: '', timeLabel: '', dateTimeLabel: '' };
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return { dateLabel: '', timeLabel: '', dateTimeLabel: '' };
  const dateLabel = dt.toLocaleDateString('en-IN', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  });
  const timeLabel = dt.toLocaleTimeString('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
  });
  return { dateLabel, timeLabel, dateTimeLabel: `${dateLabel} at ${timeLabel}` };
}

export function resolveSalonTemplateAutoFill(
  template: MetaTemplate | null,
  ctx: SalonAutoFillContext
): {
  values: Record<string, string>;
  slotMeta: Record<string, SalonResolvedSlotMeta>;
  matchedAppointment: SalonLiveAppointmentOption | null;
  clientAppointments: SalonLiveAppointmentOption[];
} {
  const slots = inferSalonTemplateSlots(template);
  const values: Record<string, string> = {};
  const slotMeta: Record<string, SalonResolvedSlotMeta> = {};

  if (!template || slots.length === 0) {
    return { values, slotMeta, matchedAppointment: null, clientAppointments: [] };
  }

  const targetPhoneTail = normalizePhoneTail(ctx.customerPhone);
  const targetNameLower = sanitizeSalonMetaParam(ctx.customerName).toLowerCase();

  const matchesClient = (phone?: string, name?: string) => {
    const pTail = normalizePhoneTail(phone);
    if (targetPhoneTail && pTail && targetPhoneTail === pTail) return true;
    const nLower = sanitizeSalonMetaParam(name).toLowerCase();
    return Boolean(targetNameLower && nLower && nLower === targetNameLower);
  };

  const clientAppointments = (ctx.appointments || [])
    .filter((a) => matchesClient(a.clientPhone, a.clientName))
    .sort((a, b) => {
      const ta = a.scheduledTime ? new Date(a.scheduledTime).getTime() : 0;
      const tb = b.scheduledTime ? new Date(b.scheduledTime).getTime() : 0;
      return ta - tb;
    });

  const nowMs = Date.now();
  const prefersCompleted = COMPLETED_VISIT_TEMPLATE_NAMES.has(template.name);
  let matchedAppointment: SalonLiveAppointmentOption | null = null;

  if (ctx.selectedAppointmentId) {
    matchedAppointment =
      clientAppointments.find((a) => a._id === ctx.selectedAppointmentId) || null;
  }
  if (!matchedAppointment && clientAppointments.length > 0) {
    if (prefersCompleted) {
      const completed = [...clientAppointments]
        .reverse()
        .find((a) => String(a.status || '').toLowerCase() === 'completed');
      matchedAppointment = completed || clientAppointments[clientAppointments.length - 1];
    } else {
      const upcoming = clientAppointments.find((a) => {
        const st = String(a.status || '').toLowerCase();
        if (st === 'cancelled' || st === 'no_show') return false;
        const ts = a.scheduledTime ? new Date(a.scheduledTime).getTime() : 0;
        return ts >= nowMs - 2 * 60 * 60 * 1000;
      });
      matchedAppointment = upcoming || clientAppointments[clientAppointments.length - 1];
    }
  }

  const matchedClient = (ctx.clients || []).find((c) => matchesClient(c.phone, c.name)) || null;
  const matchedInvoice =
    (ctx.invoices || [])
      .filter((inv) => matchesClient(inv.clientPhone, inv.clientName))
      .sort((a, b) => {
        const ta = a.createdAt ? new Date(a.createdAt).getTime() : 0;
        const tb = b.createdAt ? new Date(b.createdAt).getTime() : 0;
        return tb - ta;
      })[0] || null;

  const salonLocation = formatSalonLocationLabel(ctx.tenantName, ctx.branchName, ctx.branchCount || 1);
  const resolvedServiceName =
    sanitizeSalonMetaParam(matchedAppointment?.serviceName) ||
    sanitizeSalonMetaParam(ctx.services?.[0]?.name) ||
    '';
  const resolvedStylistName =
    sanitizeSalonMetaParam(matchedAppointment?.stylistName) ||
    sanitizeSalonMetaParam(matchedClient?.preferredStylist) ||
    sanitizeSalonMetaParam(ctx.staff?.[0]?.name) ||
    '';
  const resolvedServiceWithStylist =
    resolvedServiceName && resolvedStylistName
      ? `${resolvedServiceName} with ${resolvedStylistName}`
      : resolvedServiceName || resolvedStylistName;

  const apptLabels = formatClientAppointmentSlotLabel(matchedAppointment?.scheduledTime);
  const activePkg = matchedClient?.packages?.find((p) => p?.isActive !== false) || matchedClient?.packages?.[0];
  const origin =
    typeof window !== 'undefined' && window.location?.origin
      ? window.location.origin
      : 'https://salon.tharo.tech';
  const bookingUrl = ctx.tenantSlug ? `${origin}/book/${ctx.tenantSlug}` : `${origin}`;
  const formLink = `${origin}/forms/fill`;

  for (const slot of slots) {
    let val = '';
    let autoFilledFrom: string | undefined;

    switch (slot.role) {
      case 'client_name': {
        val = sanitizeSalonMetaParam(ctx.customerName);
        if (val) autoFilledFrom = 'Client Profile';
        break;
      }
      case 'salon_location': {
        val = salonLocation;
        if (val) autoFilledFrom = (ctx.branchCount || 1) > 1 ? 'Active Branch' : 'Salon Profile';
        break;
      }
      case 'service_with_stylist': {
        val = resolvedServiceWithStylist;
        if (val) autoFilledFrom = matchedAppointment?.serviceName ? 'Appointment' : 'Service Menu';
        break;
      }
      case 'service_name': {
        val = resolvedServiceName;
        if (val) autoFilledFrom = matchedAppointment?.serviceName ? 'Appointment' : 'Service Menu';
        break;
      }
      case 'stylist_name': {
        val = resolvedStylistName;
        if (val) {
          autoFilledFrom = matchedAppointment?.stylistName
            ? 'Appointment'
            : matchedClient?.preferredStylist
            ? 'Preferred Stylist'
            : 'Staff Roster';
        }
        break;
      }
      case 'appointment_datetime': {
        val = apptLabels.dateTimeLabel;
        if (val) autoFilledFrom = 'Scheduled Slot';
        break;
      }
      case 'appointment_time': {
        val = apptLabels.timeLabel;
        if (val) autoFilledFrom = 'Scheduled Slot';
        break;
      }
      case 'review_url': {
        val = sanitizeSalonMetaParam(ctx.reviewUrl);
        if (val) autoFilledFrom = 'Salon Settings';
        break;
      }
      case 'booking_url': {
        val = bookingUrl;
        autoFilledFrom = 'Booking Portal';
        break;
      }
      case 'form_link': {
        val = formLink;
        autoFilledFrom = 'Consent Forms';
        break;
      }
      case 'invoice_amount': {
        const amt = matchedInvoice?.grandTotal ?? matchedInvoice?.totalAmount ?? matchedAppointment?.price;
        if (typeof amt === 'number' && Number.isFinite(amt) && amt > 0) {
          val = amt.toLocaleString('en-IN');
          autoFilledFrom = matchedInvoice ? 'Latest Invoice' : 'Appointment';
        }
        break;
      }
      case 'invoice_number': {
        val = sanitizeSalonMetaParam(matchedInvoice?.invoiceNumber);
        if (val) autoFilledFrom = 'Latest Invoice';
        break;
      }
      case 'package_name': {
        val = sanitizeSalonMetaParam(activePkg?.packageName || activePkg?.name);
        if (val) autoFilledFrom = 'Client Package';
        break;
      }
      case 'remaining_sessions': {
        const rem = activePkg?.remainingSessions ?? activePkg?.sessionsRemaining;
        if (typeof rem === 'number' && Number.isFinite(rem)) {
          val = `${rem} session${rem === 1 ? '' : 's'}`;
          autoFilledFrom = 'Client Package';
        }
        break;
      }
      default:
        val = '';
    }

    values[String(slot.index)] = val;
    slotMeta[String(slot.index)] = {
      ...slot,
      autoFilledFrom,
    };
  }

  return { values, slotMeta, matchedAppointment, clientAppointments };
}

export function getAutomateDefaultParamsForTemplate(
  template?: Pick<MetaTemplate, 'name' | 'category' | 'components' | 'bodyVariableCount' | 'variableSlots'> | null
): string[] {
  const slots = inferSalonTemplateSlots(template);
  if (slots.length === 0) return [];
  return slots.map((s) => s.automateToken || '{{name}}');
}

export function getBroadcastDefaultMappingForRole(
  role: SalonTemplateSlotRole,
  salonLocation: string
): { source: string; customValue: string; fallback: string } {
  switch (role) {
    case 'client_name':
      return { source: 'name', customValue: '', fallback: 'Valued Client' };
    case 'salon_location':
      return { source: 'custom', customValue: salonLocation, fallback: salonLocation };
    case 'service_name':
    case 'service_with_stylist':
      return { source: 'treatment', customValue: '', fallback: 'your signature service' };
    case 'stylist_name':
      return { source: 'doctor', customValue: '', fallback: 'our senior stylist' };
    case 'appointment_datetime':
    case 'appointment_time':
      return { source: 'date', customValue: '', fallback: 'your upcoming slot' };
    default:
      return { source: 'custom', customValue: '', fallback: 'Details' };
  }
}
