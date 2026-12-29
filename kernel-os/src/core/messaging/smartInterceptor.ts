import axios from 'axios';
import FormData from 'form-data';
import mongoose from 'mongoose';
import Tenant, { ITenant, IWhatsAppChannel, isCoexConnectionMode } from '../tenant/Tenant';
import { assertWorkspaceBillingActive } from '../billing/subscriptionGuard';
import { updateChannelHealthState } from './coexOnboardingHelper';
import Customer, { ICustomer } from './Customer';
import Message from './Message';
import { broadcastRealtimeEvent } from '../events/pusherService';
import { recordSmartSavings } from './metaBillingService';
import { checkWhatsAppNumberExists } from './numberVerifier';
import MetaTemplate from '../templates/MetaTemplate';
import {
  buildDualFormatTemplate,
  formatNumberedPlainTextMenu,
  renderPlainTextWithParams,
  resolveSemanticActionId,
} from '../templates/templateCategoryClassifier';
import {
  SALON_WORKFLOW_KEY_TO_TEMPLATE,
} from '../templates/salonTemplateLibrary';
import {
  checkChannelCircuitBreaker,
  acquireCircuitBreakerProbe,
  releaseCircuitBreakerProbe,
  tripCircuitBreaker,
  resetCircuitBreaker,
  executeWithMetaBackoff,
  trackTierCapacity
} from '../resilience/circuitBreaker';
import { leakyBucketPacer } from '../resilience/rateLimiter';
import { systemLogService } from '../logging';
import { evaluateCxSurveillance } from '../ai/aiCopilotService';
import { resolveChannelAccessToken } from '../security/secretCrypto';
import { buildMetaGraphUrl } from '../meta/metaGraphConfig';

const FREE_SERVICE_MONTHLY_LIMIT = 1000;
const UTILITY_RATE_INR = 0.115;

export interface ServiceBillingEstimate {
  billingTier: 'ctwa_7d_free_entry_point' | 'waba_monthly_free_tier' | 'utility_overage';
  estimatedCostInr: number;
  freeServiceUsed: number;
  freeServiceRemaining: number;
  shouldIncrementFreeCounter: boolean;
  needsMonthlyReset: boolean;
}

/**
 * Evaluates Oct 1, 2026 Meta per-message billing for open-window API replies:
 * - Active 7-day CTWA free entry-point window -> ₹0
 * - Within WABA's 1,000 monthly free service messages -> ₹0
 * - Beyond 1,000/month -> billed at Utility rate (₹0.115)
 */
export function evaluateServiceMessageBilling(
  channel: IWhatsAppChannel,
  customer: Pick<ICustomer, 'ctwaFreeEntryPointExpiresAt'>,
  now: Date = new Date()
): ServiceBillingEstimate {
  const ctwaActive = Boolean(
    customer.ctwaFreeEntryPointExpiresAt &&
      new Date(customer.ctwaFreeEntryPointExpiresAt).getTime() > now.getTime()
  );

  const resetAt = channel.monthlyFreeServiceResetAt
    ? new Date(channel.monthlyFreeServiceResetAt)
    : null;
  const needsMonthlyReset =
    !resetAt ||
    resetAt.getUTCFullYear() !== now.getUTCFullYear() ||
    resetAt.getUTCMonth() !== now.getUTCMonth();

  const currentUsed = needsMonthlyReset
    ? 0
    : Math.max(0, Number(channel.monthlyFreeServiceUsed || 0));

  if (ctwaActive) {
    return {
      billingTier: 'ctwa_7d_free_entry_point',
      estimatedCostInr: 0,
      freeServiceUsed: currentUsed,
      freeServiceRemaining: Math.max(0, FREE_SERVICE_MONTHLY_LIMIT - currentUsed),
      shouldIncrementFreeCounter: false,
      needsMonthlyReset,
    };
  }

  if (currentUsed < FREE_SERVICE_MONTHLY_LIMIT) {
    const nextUsed = currentUsed + 1;
    return {
      billingTier: 'waba_monthly_free_tier',
      estimatedCostInr: 0,
      freeServiceUsed: nextUsed,
      freeServiceRemaining: Math.max(0, FREE_SERVICE_MONTHLY_LIMIT - nextUsed),
      shouldIncrementFreeCounter: true,
      needsMonthlyReset,
    };
  }

  return {
    billingTier: 'utility_overage',
    estimatedCostInr: UTILITY_RATE_INR,
    freeServiceUsed: currentUsed,
    freeServiceRemaining: 0,
    shouldIncrementFreeCounter: false,
    needsMonthlyReset,
  };
}

export interface IInteractiveButton {
  id: string;
  title: string;
}

export interface IInteractiveSectionRow {
  id: string;
  title: string;
  description?: string;
}

export interface IInteractiveSection {
  title: string;
  rows: IInteractiveSectionRow[];
}

export interface IInteractiveCarouselCard {
  cardIndex?: number;
  headerMediaUrl?: string;
  headerMediaType?: 'image' | 'video';
  bodyText: string;
  ctaType?: 'cta_url' | 'quick_reply';
  buttonText: string;
  buttonUrl?: string;
  buttonPayload?: string;
}

export interface IContactVCard {
  name: {
    formatted_name: string;
    first_name?: string;
    last_name?: string;
  };
  phones?: Array<{ phone: string; type?: string }>;
  emails?: Array<{ email: string; type?: string }>;
  org?: { company?: string; title?: string };
}

export interface IInteractivePayload {
  type:
    | 'button'
    | 'list'
    | 'flow'
    | 'order_details'
    | 'cta_url'
    | 'catalog_message'
    | 'product'
    | 'product_list'
    | 'carousel'
    | 'location_request_message'
    | 'address_message'
    | 'order_status';
  headerText?: string;
  headerMediaUrl?: string;
  headerMediaType?: 'image' | 'video' | 'document';
  bodyText: string;
  footerText?: string;
  action: {
    buttons?: IInteractiveButton[];
    buttonTitle?: string;
    sections?: Array<IInteractiveSection & { product_items?: Array<{ product_retailer_id: string }> }>;
    flowId?: string;
    flowCta?: string;
    flowToken?: string;
    flowActionPayload?: any;
    name?: string;
    parameters?: Record<string, any>;
    display_text?: string;
    url?: string;
    thumbnail_product_retailer_id?: string;
    catalog_id?: string;
    product_retailer_id?: string;
    cards?: IInteractiveCarouselCard[];
    country?: string;
    reference_id?: string;
    order_status?: string;
    description?: string;
  };
}

export interface ITemplateHeaderParam {
  type: 'text' | 'image' | 'video' | 'document';
  text?: string;
  mediaUrl?: string;
  link?: string;
  mediaId?: string;
  filename?: string;
}

export interface ITemplateButtonParam {
  subType?: 'url' | 'quick_reply' | 'copy_code';
  index?: number | string;
  text?: string;
  payload?: string;
}

export interface ISendMessageOptions {
  tenantId: string;
  customerId: string;
  channelId?: string; // Specific branch/number slug
  templateName?: string;
  templateLanguage?: string;
  templateParams?: string[];
  headerParams?: ITemplateHeaderParam[];
  buttonParams?: ITemplateButtonParam[];
  customData?: Record<string, any>;
  customText?: string;
  mediaUrl?: string;
  mediaId?: string;
  mimeType?: string;
  fileName?: string;
  mediaBuffer?: Buffer;
  mediaType?: 'image' | 'video' | 'document' | 'audio' | 'sticker';
  location?: {
    latitude: number;
    longitude: number;
    name?: string;
    address?: string;
  };
  contacts?: IContactVCard[];
  stickerUrl?: string;
  stickerId?: string;
  interactive?: IInteractivePayload;
  forceTemplate?: boolean;
  replyToMessageId?: string;
  replyTo?: {
    messageId?: string;
    content?: string;
    senderName?: string;
    direction?: 'inbound' | 'outbound';
  };
  senderRole?: string;
  userRole?: string;
  senderId?: string;
  senderName?: string;
  menuContext?: {
    appointmentId?: string;
    workflowKey?: string;
    vertical?: string;
    options?: Array<{
      index: number;
      label: string;
      actionId: string;
      payload?: Record<string, any>;
    }>;
  };
  forceNativeInteractive?: boolean;
  skipLeakyBucketPacer?: boolean;
}

export const APPOINTMENT_CONFIRMATION_TEMPLATE_NAME = 'tharo_appointment_confirmation_v1';

export type BookingCompletionAction =
  | 'complete_only'
  | 'thank_you_only'
  | 'review_and_thank_you'
  | 'schedule_followup'
  | 'followup_and_review'
  | 'complete_all_three';

/**
 * Builds domain-appropriate completion WhatsApp copy for Dental, Salon, and Real Estate bookings.
 */
export function buildCompletionWhatsAppCopy(params: {
  vertical: 'dental' | 'salon' | 'real_estate';
  action: BookingCompletionAction;
  customerName: string;
  businessName: string;
  providerName?: string;
  reviewUrl?: string;
  followUpDateLabel?: string;
  followUpTimeLabel?: string;
  followUpSubject?: string;
}): string | null {
  if (params.action === 'complete_only') return null;

  const {
    vertical,
    action,
    customerName,
    businessName,
    providerName,
    reviewUrl,
    followUpDateLabel,
    followUpTimeLabel,
    followUpSubject
  } = params;

  const defaultReviewUrl =
    reviewUrl ||
    (vertical === 'dental'
      ? 'https://g.page/r/tharo-dental-review'
      : vertical === 'salon'
      ? 'https://g.page/r/tharo-salon-review'
      : 'https://g.page/r/tharo-realty-review');

  const when = followUpDateLabel
    ? `${followUpDateLabel}${followUpTimeLabel ? ` at ${followUpTimeLabel}` : ''}`
    : 'your upcoming slot';

  if (action === 'followup_and_review') {
    if (vertical === 'salon') {
      return `Hello ${customerName}, this is from ${businessName}. Your follow-up booking for ${followUpSubject || 'your next salon visit'} is fixed on ${when}. Please reply YES to confirm. You can also share a quick review of today's visit here: ${defaultReviewUrl}`;
    }
    return `Hello ${customerName}, your follow-up${followUpSubject ? ` for ${followUpSubject}` : ''} at ${businessName} is fixed on ${when}. Please reply YES to confirm. Share your quick review here: ${defaultReviewUrl}`;
  }

  if (action === 'complete_all_three') {
    if (vertical === 'salon') {
      return `Hello ${customerName}, thank you for visiting ${businessName} today. Your follow-up booking for ${followUpSubject || 'your next salon visit'} is fixed on ${when} (reply YES to confirm). We would appreciate your review of today's visit here: ${defaultReviewUrl}`;
    }
    return `Hello ${customerName}, thank you for visiting ${businessName} today! Your follow-up booking for ${followUpSubject || 'your next visit'} is fixed on ${when} (reply YES to confirm). Please share a quick review here: ${defaultReviewUrl}`;
  }

  if (action === 'review_and_thank_you') {
    if (vertical === 'dental') {
      return `Dear ${customerName}, thank you for visiting ${businessName} today! ${providerName || 'Our dental team'} was pleased to care for you. If you had a comfortable visit, we would appreciate a quick review here: ${defaultReviewUrl}`;
    }
    if (vertical === 'salon') {
      return `Hello ${customerName}, thank you for visiting ${businessName} today for your ${followUpSubject || 'session'} with ${providerName || 'our styling team'}. We hope you loved your visit. Share a quick review here: ${defaultReviewUrl}`;
    }
    return `Hello ${customerName}, thank you for touring ${followUpSubject || 'our property'} with ${businessName} today! ${providerName ? `Hosted by ${providerName}. ` : ''}Share your experience with a quick review here: ${defaultReviewUrl}`;
  }

  if (action === 'thank_you_only') {
    if (vertical === 'dental') {
      return `Dear ${customerName}, thank you for choosing ${businessName} today! Please follow the post-treatment instructions shared by ${providerName || 'your dentist'}. Reply here anytime if you have any questions.`;
    }
    if (vertical === 'salon') {
      return `Hello ${customerName}, thank you for visiting ${businessName} today for your ${followUpSubject || 'session'} with ${providerName || 'our team'}. Your appointment has been completed and your visit record is updated.`;
    }
    return `Hello ${customerName}, thank you for visiting ${followUpSubject || 'the site'} with ${businessName} today! Let us know if you would like the floor plan, cost sheet, or payment schedule sent over WhatsApp.`;
  }

  // schedule_followup
  if (vertical === 'dental') {
    return `Dear ${customerName}, thank you for visiting ${businessName} today! Your follow-up dental visit${followUpSubject ? ` (${followUpSubject})` : ''} with ${providerName || 'our clinic'} is confirmed for ${when}. Reply anytime if you need to reschedule.`;
  }
  if (vertical === 'salon') {
    return `Hello ${customerName}, this is from ${businessName}. Your follow-up booking for ${followUpSubject || 'your next salon session'} is fixed on ${when}. Please reply YES to confirm.`;
  }
  return `Hello ${customerName}, thank you for your site tour with ${businessName} today! Your 2nd visit${followUpSubject ? ` at ${followUpSubject}` : ''} with ${providerName || 'our relationship manager'} is confirmed for ${when}. Reply anytime if you need chauffeur pickup.`;
}

/**
 * Resolves approved appointment confirmation template options when Meta has approved the utility template.
 */
export async function resolveAppointmentConfirmationTemplate(params: {
  tenantId: string;
  customerName: string;
  serviceName: string;
  providerName: string;
  dateTimeLabel: string;
  businessName: string;
}): Promise<{ templateName?: string; templateLanguage?: string; templateParams?: string[] }> {
  if (!params.tenantId || !mongoose.Types.ObjectId.isValid(params.tenantId)) {
    return {};
  }
  const tpl = await MetaTemplate.findOne({
    tenantId: params.tenantId,
    name: APPOINTMENT_CONFIRMATION_TEMPLATE_NAME,
    status: 'APPROVED'
  })
    .select('name language')
    .lean();

  if (!tpl) {
    return {};
  }

  return {
    templateName: tpl.name,
    templateLanguage: tpl.language || 'en',
    templateParams: [
      params.customerName,
      params.serviceName,
      params.providerName,
      params.dateTimeLabel,
      params.businessName
    ]
  };
}

/**
 * Resolves a fixed Salon workflow template + dual-format options for instant confirmation,
 * 2-hour reminder, or post-visit completion actions.
 */
export async function resolveSalonWorkflowTemplate(params: {
  tenantId: string;
  workflowKey: string;
  templateParams: string[];
  appointmentId?: string;
}): Promise<{
  templateName?: string;
  templateLanguage?: string;
  templateParams?: string[];
  menuContext?: ISendMessageOptions['menuContext'];
}> {
  const catalogEntry = SALON_WORKFLOW_KEY_TO_TEMPLATE[params.workflowKey];
  if (!catalogEntry) return {};

  const WORKFLOW_TO_POLICY_MAP_KEY: Record<string, string> = {
    salon_booking_confirmation: 'bookingConfirm',
    salon_reminder_24h: 'reminder24h',
    salon_reminder_2h: 'reminder2h',
    salon_invoice_receipt: 'receipt',
    salon_birthday_wish: 'birthday',
    salon_rebooking_nudge: 'rebooking',
    salon_waitlist_slot_open: 'waitlistSlot',
    salon_payment_recovery: 'paymentRecovery',
  };

  let tpl: any = null;
  if (params.tenantId && mongoose.Types.ObjectId.isValid(params.tenantId)) {
    const tDoc: any = await Tenant.findById(params.tenantId).select('settings.salonPolicy').lean().catch(() => null);
    const mapKey = WORKFLOW_TO_POLICY_MAP_KEY[params.workflowKey];
    const customMappedName = mapKey
      ? String(tDoc?.settings?.salonPolicy?.notificationTemplateMap?.[mapKey] || '').trim()
      : '';
    if (customMappedName && customMappedName !== catalogEntry.name) {
      tpl = await MetaTemplate.findOne({
        tenantId: params.tenantId,
        name: customMappedName,
        status: 'APPROVED',
      })
        .select('name language workflowKey interactiveOptions')
        .lean();
    }
    if (!tpl) {
      tpl = await MetaTemplate.findOne({
        tenantId: params.tenantId,
        name: catalogEntry.name,
        status: 'APPROVED',
      })
        .select('name language workflowKey interactiveOptions')
        .lean();
    }
  }

  const quickOpts = (
    tpl?.interactiveOptions ||
    buildDualFormatTemplate(catalogEntry.components).interactiveOptions
  )
    .filter((o: any) => o.type === 'QUICK_REPLY' && o.index > 0)
    .map((o: any) => ({
      index: o.index,
      label: o.label,
      actionId: o.actionId,
    }));

  return {
    ...(tpl
      ? {
          templateName: tpl.name,
          templateLanguage: tpl.language || 'en',
          templateParams: params.templateParams,
        }
      : {}),
    menuContext: {
      appointmentId: params.appointmentId,
      workflowKey: params.workflowKey,
      vertical: 'salon',
      options: quickOpts,
    },
  };
}

/**
 * Smart 24-Hour Interceptor & Cost Optimizer
 * Automatically checks 24-hour customer window and tenant wallet balance.
 */
export async function sendWhatsAppSmartMessage(options: ISendMessageOptions) {
  if (options.userRole === 'VIEWER' || options.senderRole === 'VIEWER') {
    const error: any = new Error('Access denied: Read-only accounts cannot send messages.');
    error.status = 403;
    throw error;
  }

  const {
    tenantId,
    customerId,
    channelId,
    templateName,
    templateLanguage = 'en',
    templateParams = [],
    headerParams = [],
    buttonParams = [],
    customData,
    customText,
    mediaUrl,
    mediaId,
    mimeType,
    fileName,
    mediaBuffer,
    mediaType = 'image',
    location,
    contacts,
    stickerUrl,
    stickerId,
    interactive,
    forceTemplate = false,
    replyToMessageId
  } = options;

  const tenant = await Tenant.findById(tenantId);
  if (!tenant) throw new Error(`Tenant not found: ${tenantId}`);
  assertWorkspaceBillingActive(tenant);

  const customer = await Customer.findOne({ _id: customerId, tenantId: tenant._id });
  if (!customer) throw new Error(`Customer not found: ${customerId}`);

  if (customer.optOut) {
    throw new Error(
      `Customer ${customer.phone || customer.whatsappUsername || customer.bsuid || customer._id} has opted out of WhatsApp messages.`
    );
  }

  // 1. Resolve Channel
  let channel: IWhatsAppChannel | undefined;
  if (channelId) {
    channel = tenant.channels.find(c => c.channelId === channelId || c.phoneNumberId === channelId);
  } else if (customer.lastChannelPhoneNumberId) {
    channel = tenant.channels.find(c => c.phoneNumberId === customer.lastChannelPhoneNumberId);
  }
  if (!channel) {
    channel = tenant.channels.find(c => c.isDefault) || tenant.channels[0];
  }
  if (!channel) throw new Error(`No active WhatsApp channel configured for tenant ${tenant.name}`);

  // 1.2 High-Scale Circuit Breaker Check
  const breaker = checkChannelCircuitBreaker(channel);
  if (!breaker.canProceed) {
    throw new Error(`Outbound messaging halted on channel ${channel.displayPhoneNumber}: ${breaker.reason}`);
  }
  let probeToken: string | null = null;
  if (breaker.isHalfOpenProbe) {
    probeToken = await acquireCircuitBreakerProbe(tenant._id.toString(), channel.phoneNumberId);
    if (!probeToken) {
      throw new Error(`Outbound messaging paused on channel ${channel.displayPhoneNumber}: half-open circuit breaker probe already in progress.`);
    }
  }

  let wamid!: string;
  try {

  const cleanPhone = customer.phone ? customer.phone.replace(/[^0-9]/g, '') : '';
  const targetBsuid = !cleanPhone ? String(customer.bsuid || '').trim() : '';
  if (!cleanPhone && !targetBsuid) {
    throw new Error(`Customer "${customer.name}" has neither a phone number nor a WhatsApp BSUID.`);
  }
  const recipientLabel = cleanPhone ? `+${cleanPhone}` : targetBsuid;
  const trackingRecipientId = cleanPhone || targetBsuid;

  // 1.5 Backup Verification: Verify number is registered on WhatsApp before dispatch
  // Outbound cold contacts (who haven't received a message within 24h) are validated to prevent wasted spend and deliverability penalties.
  if (cleanPhone && !customer.lastMessageReceivedAt) {
    const check = await checkWhatsAppNumberExists(cleanPhone, channel);
    if (!check.isOnWhatsApp) {
      throw new Error(check.error || `Recipient phone number (+${cleanPhone}) is not registered on WhatsApp.`);
    }
  }

  // 2. Check 24-Hour Active Service Window & Oct 1, 2026 Per-Message Service Quota
  const now = new Date();
  let isWindowOpen = false;
  if (customer.lastMessageReceivedAt) {
    const hoursSince = (now.getTime() - new Date(customer.lastMessageReceivedAt).getTime()) / (1000 * 60 * 60);
    if (hoursSince < 24) {
      isWindowOpen = true;
    }
  }
  const serviceBilling = evaluateServiceMessageBilling(channel, customer, now);

  // 3. Smart Interception Routing Rules:
  //    - Window OPEN: send FREE plain-text (and convert interactive quick-reply buttons to a numbered menu).
  //    - Window CLOSED: fall back strictly to an approved Meta template.
  let payload: any = {
    messaging_product: 'whatsapp',
    recipient_type: 'individual',
    ...(cleanPhone ? { to: cleanPhone } : { recipient: targetBsuid }),
  };

  if (replyToMessageId) {
    let targetWamid: string | undefined;
    if (replyToMessageId.startsWith('wamid.')) {
      targetWamid = replyToMessageId;
    } else {
      try {
        const parentDoc = await Message.findOne({ _id: replyToMessageId, tenantId: tenant._id });
        if (parentDoc?.whatsappMessageId && parentDoc.whatsappMessageId.startsWith('wamid.')) {
          targetWamid = parentDoc.whatsappMessageId;
        }
      } catch {
        // Not a valid ObjectId or not found
      }
    }
    // Meta Cloud API strictly requires a valid wamid in context.message_id
    if (targetWamid) {
      payload.context = { message_id: targetWamid };
    }
  }

  let templateDoc: any = null;
  if (templateName) {
    if (options.templateLanguage) {
      templateDoc = await MetaTemplate.findOne({
        tenantId: tenant._id,
        name: templateName,
        language: options.templateLanguage,
      });
    }
    if (!templateDoc) {
      templateDoc = await MetaTemplate.findOne({
        tenantId: tenant._id,
        name: templateName,
      });
    }
  }

  // Extract interactive quick-reply options (from caller menuContext, native button interactive, or MetaTemplate)
  let menuOptions: Array<{ index: number; label: string; actionId: string; payload?: Record<string, any> }> =
    Array.isArray(options.menuContext?.options) ? [...options.menuContext!.options] : [];

  if (menuOptions.length === 0 && interactive?.type === 'button' && interactive.action?.buttons?.length) {
    menuOptions = interactive.action.buttons.slice(0, 3).map((b, idx) => ({
      index: idx + 1,
      label: b.title.trim(),
      actionId: b.id || resolveSemanticActionId(b.title, idx + 1),
    }));
  } else if (menuOptions.length === 0 && templateDoc) {
    const quickOpts =
      Array.isArray(templateDoc.interactiveOptions) && templateDoc.interactiveOptions.length > 0
        ? templateDoc.interactiveOptions.filter((o: any) => o.type === 'QUICK_REPLY' && o.index > 0)
        : buildDualFormatTemplate(templateDoc.components || []).interactiveOptions.filter(
            (o) => o.type === 'QUICK_REPLY' && o.index > 0
          );
    menuOptions = quickOpts.map((o: any) => ({
      index: o.index,
      label: o.label,
      actionId: o.actionId,
    }));
  }

  const sendAsFreeForm = isWindowOpen && !(forceTemplate && templateName);
  let convertButtonToPlainMenu = false;
  let finalContent = customText || '';
  let resolvedText = customText;

  // When 24h window is OPEN and a template was requested, resolve its plain-text counterpart + numbered menu (₹0 Cost)
  if (sendAsFreeForm && templateName && (!resolvedText || resolvedText.trim() === '')) {
    try {
      if (templateDoc) {
        const baseTemplateText =
          templateDoc.plainTextBody ||
          buildDualFormatTemplate(templateDoc.components || []).plainTextBody;
        let text = renderPlainTextWithParams(baseTemplateText, templateParams || []);

        // Append non-quick-reply URL / Phone lines if any
        const linkOptions = (
          Array.isArray(templateDoc.interactiveOptions) && templateDoc.interactiveOptions.length > 0
            ? templateDoc.interactiveOptions
            : buildDualFormatTemplate(templateDoc.components || []).interactiveOptions
        ).filter((o: any) => (o.type === 'URL' && o.url) || (o.type === 'PHONE_NUMBER' && o.phoneNumber));

        const extraLinks = linkOptions
          .map((o: any) => (o.type === 'URL' ? `${o.label}: ${o.url}` : `${o.label}: ${o.phoneNumber}`))
          .filter((line: string) => line && !text.includes(line));
        if (extraLinks.length > 0) {
          text = text ? `${text}\n\n${extraLinks.join('\n')}` : extraLinks.join('\n');
        }

        resolvedText = text;
        finalContent = text;
      }
    } catch (tplErr: any) {
      console.warn(`[Smart Interceptor] Failed to resolve template copy for "${templateName}":`, tplErr.message);
    }
  }

  // Persist numbered menu context whenever options exist (supports both open-window "1/2/3" & template Quick Replies)
  const persistPendingNumericMenuIfNeeded = async () => {
    if (menuOptions.length === 0) return;
    customer.pendingNumericMenu = {
      templateName: templateName || options.menuContext?.workflowKey,
      workflowKey: options.menuContext?.workflowKey || templateDoc?.workflowKey,
      appointmentId: options.menuContext?.appointmentId,
      vertical: options.menuContext?.vertical || templateDoc?.vertical,
      options: menuOptions,
      createdAt: new Date(),
      expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
    };
  };

  if (interactive) {
    // ── INTERACTIVE PAYLOAD HANDLING ─────────────────────────────────────────
    if (!isWindowOpen) {
      if (!templateName) {
        throw new Error('Cannot send interactive message: 24-hour customer window is closed. Provide an approved Meta Template.');
      }
      // Window closed + template provided: fall back below to approved Meta template
    } else if (interactive.type === 'button' && !options.forceNativeInteractive) {
      // Meta Open-Window Policy: Convert native interactive buttons -> plain-text numbered menu ("Press 1 for ...")
      convertButtonToPlainMenu = true;
      const baseWithHeaderFooter = [
        interactive.headerText ? `*${interactive.headerText.trim()}*` : '',
        interactive.bodyText?.trim() || '',
        interactive.footerText?.trim() || '',
      ]
        .filter(Boolean)
        .join('\n\n');
      const numbered = formatNumberedPlainTextMenu(baseWithHeaderFooter, menuOptions);
      payload.type = 'text';
      payload.text = { body: numbered };
      finalContent = numbered;
      await persistPendingNumericMenuIfNeeded();
      console.log(`[Smart Interceptor] 24h window OPEN! Converted ${menuOptions.length} interactive button(s) to plain-text numeric menu for ${recipientLabel} (Cost: ₹0)`);
    } else {
      payload.type = 'interactive';
      const interPayload: any = {
        type: interactive.type,
        body: { text: interactive.bodyText }
      };
      if (interactive.headerText) {
        interPayload.header = { type: 'text', text: interactive.headerText };
      } else if (interactive.headerMediaUrl && interactive.headerMediaType) {
        interPayload.header = {
          type: interactive.headerMediaType,
          [interactive.headerMediaType]: { link: interactive.headerMediaUrl },
        };
      }
      if (interactive.footerText) {
        interPayload.footer = { text: interactive.footerText };
      }

      if (interactive.type === 'button') {
        interPayload.action = {
          buttons: (interactive.action.buttons || []).slice(0, 3).map(btn => ({
            type: 'reply',
            reply: { id: btn.id, title: btn.title.slice(0, 20) }
          }))
        };
        finalContent = `[Buttons] ${interactive.bodyText}`;
      } else if (interactive.type === 'list') {
        interPayload.action = {
          button: (interactive.action.buttonTitle || 'Select Option').slice(0, 20),
          sections: interactive.action.sections || []
        };
        finalContent = `[Menu] ${interactive.bodyText}`;
      } else if (interactive.type === 'cta_url') {
        interPayload.action = {
          name: 'cta_url',
          parameters: {
            display_text: (interactive.action.display_text || interactive.action.buttonTitle || 'Open Link').slice(0, 20),
            url: interactive.action.url || 'https://',
          },
        };
        finalContent = `[CTA Link: ${interPayload.action.parameters.display_text}] ${interactive.bodyText} (${interPayload.action.parameters.url})`;
      } else if (interactive.type === 'catalog_message') {
        interPayload.action = {
          name: 'catalog_message',
          ...(interactive.action.thumbnail_product_retailer_id
            ? { parameters: { thumbnail_product_retailer_id: interactive.action.thumbnail_product_retailer_id } }
            : {}),
        };
        finalContent = `[Catalog] ${interactive.bodyText}`;
      } else if (interactive.type === 'product') {
        delete interPayload.header;
        interPayload.action = {
          catalog_id: interactive.action.catalog_id || '',
          product_retailer_id: interactive.action.product_retailer_id || '',
        };
        finalContent = `[Product] ${interactive.bodyText}`;
      } else if (interactive.type === 'product_list') {
        interPayload.action = {
          catalog_id: interactive.action.catalog_id || '',
          sections: (interactive.action.sections || []).map((s) => ({
            title: s.title,
            product_items: s.product_items || (s.rows || []).map((r) => ({ product_retailer_id: r.id })),
          })),
        };
        finalContent = `[Multi-Product Catalog] ${interactive.bodyText}`;
      } else if (interactive.type === 'carousel') {
        const cards = (interactive.action.cards || []).slice(0, 10);
        interPayload.action = {
          cards: cards.map((card, idx) => ({
            card_index: card.cardIndex ?? idx,
            type: 'cta_url',
            header: {
              type: card.headerMediaType || 'image',
              [card.headerMediaType || 'image']: { link: card.headerMediaUrl || '' },
            },
            body: { text: card.bodyText || '' },
            action:
              card.ctaType === 'quick_reply'
                ? {
                    buttons: [
                      {
                        type: 'reply',
                        reply: {
                          id: card.buttonPayload || `card_${idx + 1}`,
                          title: (card.buttonText || 'Select').slice(0, 20),
                        },
                      },
                    ],
                  }
                : {
                    name: 'cta_url',
                    parameters: {
                      display_text: (card.buttonText || 'View').slice(0, 20),
                      url: card.buttonUrl || 'https://',
                    },
                  },
          })),
        };
        finalContent = `[Carousel (${cards.length} cards)] ${interactive.bodyText}`;
      } else if (interactive.type === 'location_request_message') {
        interPayload.action = { name: 'send_location' };
        finalContent = `[Location Request] ${interactive.bodyText}`;
      } else if (interactive.type === 'address_message') {
        interPayload.action = {
          name: 'address_message',
          parameters: {
            country: interactive.action.country || 'IN',
          },
        };
        finalContent = `[Address Request] ${interactive.bodyText}`;
      } else if (interactive.type === 'order_status') {
        interPayload.type = 'order_status';
        interPayload.action = {
          name: 'review_order',
          parameters: {
            reference_id: interactive.action.reference_id || `ORD-${Date.now()}`,
            order: {
              status: interactive.action.order_status || 'processing',
              description: interactive.action.description || interactive.bodyText,
            },
          },
        };
        finalContent = `[Order Status: ${interactive.action.order_status || 'processing'}] ${interactive.bodyText}`;
      } else if (interactive.type === 'flow') {
        interPayload.action = {
          name: 'flow',
          parameters: {
            flow_message_version: '3',
            flow_token: interactive.action.flowToken || `flow_${Date.now()}`,
            flow_id: interactive.action.flowId,
            flow_cta: (interactive.action.flowCta || 'View Details').slice(0, 20),
            flow_action: 'navigate',
            flow_action_payload: interactive.action.flowActionPayload || { screen: 'INIT' }
          }
        };
        finalContent = `[Flow] ${interactive.bodyText}`;
      } else if (interactive.type === 'order_details') {
        interPayload.action = {
          name: interactive.action.name || 'review_and_pay',
          parameters: interactive.action.parameters || {},
        };
        finalContent = `[WhatsApp Pay] ${interactive.bodyText}`;
      }

      payload.interactive = interPayload;
      console.log(`[Smart Interceptor] Dispatched interactive ${interactive.type} to ${recipientLabel} (Cost: ₹0)`);
    }
  }

  let resolvedMediaId = mediaId;
  const hasValidLocation = Boolean(
    location &&
      Number.isFinite(Number(location.latitude)) &&
      Number.isFinite(Number(location.longitude))
  );
  const hasContacts = Array.isArray(contacts) && contacts.length > 0;
  const hasSticker = Boolean((mediaType === 'sticker' && (mediaUrl || resolvedMediaId)) || stickerUrl || stickerId);

  if (!payload.type && sendAsFreeForm && (resolvedText || mediaUrl || resolvedMediaId || mediaBuffer || hasValidLocation || hasContacts || hasSticker)) {
    // ── SENDING AS FREE-FORM PLAIN TEXT, LOCATION OR MEDIA IN OPEN 24H WINDOW (₹0 META COST) ───
    const textWithMenu =
      menuOptions.length > 0 && resolvedText
        ? formatNumberedPlainTextMenu(resolvedText, menuOptions)
        : resolvedText || '';

    const decryptedChToken = resolveChannelAccessToken(channel);
    const isSimulatedChannel =
      !decryptedChToken || decryptedChToken.includes('Demo') || decryptedChToken.startsWith('mock_');
    const isPublicMediaUrl = Boolean(
      mediaUrl && /^https:\/\/(?!(localhost|127\.0\.0\.1|0\.0\.0\.0)(:|\/|$))/i.test(mediaUrl)
    );

    if (hasContacts) {
      payload.type = 'contacts';
      payload.contacts = contacts!.map((c) => ({
        name: c.name,
        ...(Array.isArray(c.phones) ? { phones: c.phones } : {}),
        ...(Array.isArray(c.emails) ? { emails: c.emails } : {}),
        ...(c.org ? { org: c.org } : {}),
      }));
      finalContent = `[Contact Card] ${contacts!.map((c) => c.name.formatted_name).join(', ')}`;
    } else if (hasSticker) {
      const sUrl = stickerUrl || mediaUrl;
      const sId = stickerId || resolvedMediaId;
      payload.type = 'sticker';
      payload.sticker = sId ? { id: sId } : { link: sUrl };
      finalContent = '[Sticker]';
    } else if (hasValidLocation) {
      const lat = Number(location!.latitude);
      const lng = Number(location!.longitude);
      const locPayload: { latitude: number; longitude: number; name?: string; address?: string } = {
        latitude: lat,
        longitude: lng,
      };
      if (location!.name && String(location!.name).trim()) {
        locPayload.name = String(location!.name).trim();
      }
      if (location!.address && String(location!.address).trim()) {
        locPayload.address = String(location!.address).trim();
      }
      payload.type = 'location';
      payload.location = locPayload;
      const locLabel = [locPayload.name, locPayload.address].filter(Boolean).join(' — ');
      finalContent = locLabel
        ? `[Location] ${locLabel} (${lat}, ${lng})`
        : `[Location] ${lat}, ${lng}`;
    } else if (mediaType === 'audio' && (mediaUrl || resolvedMediaId || mediaBuffer)) {
      // Meta Graph API requires audio payload with { id } or { link } and strictly forbids `caption`
      if (!isSimulatedChannel && !resolvedMediaId && mediaBuffer) {
        const baseMime = (mimeType || 'audio/ogg').split(';')[0].trim().toLowerCase();
        const formData = new FormData();
        formData.append('messaging_product', 'whatsapp');
        formData.append('type', baseMime);
        formData.append('file', mediaBuffer, {
          filename: fileName || `voice-note.${baseMime.includes('mp4') ? 'm4a' : 'ogg'}`,
          contentType: baseMime
        });
        const uploadRes = await executeWithMetaBackoff(() =>
          axios.post(buildMetaGraphUrl(`/${channel.phoneNumberId}/media`), formData, {
            headers: {
              Authorization: `Bearer ${decryptedChToken}`,
              ...formData.getHeaders()
            },
            timeout: 15000
          })
        );
        resolvedMediaId = uploadRes.data?.id;
      }

      if (resolvedMediaId) {
        payload.type = 'audio';
        payload.audio = { id: resolvedMediaId };
      } else if (mediaUrl && isPublicMediaUrl) {
        payload.type = 'audio';
        payload.audio = { link: mediaUrl };
      } else if (isSimulatedChannel && mediaUrl) {
        payload.type = 'audio';
        payload.audio = { link: mediaUrl };
      } else {
        throw new Error('Cannot dispatch voice message on live Meta WhatsApp without an uploaded media ID or public HTTPS audio URL.');
      }

      finalContent = textWithMenu || '[Voice message]';
    } else if (mediaUrl && isPublicMediaUrl) {
      payload.type = mediaType;
      payload[mediaType] = {
        link: mediaUrl,
        ...(textWithMenu ? { caption: textWithMenu } : {}),
        ...(mediaType === 'document' && fileName ? { filename: fileName } : {}),
      };
      finalContent = textWithMenu ? `[${mediaType.toUpperCase()}] ${textWithMenu}` : `[${mediaType.toUpperCase()}]`;
    } else if (!resolvedMediaId && mediaBuffer && mediaType && !isSimulatedChannel) {
      const baseMime = (mimeType || (mediaType === 'document' ? 'application/pdf' : 'application/octet-stream'))
        .split(';')[0]
        .trim()
        .toLowerCase();
      const formData = new FormData();
      formData.append('messaging_product', 'whatsapp');
      formData.append('type', baseMime);
      formData.append('file', mediaBuffer, {
        filename: fileName || 'document.pdf',
        contentType: baseMime,
      });
      const uploadRes = await executeWithMetaBackoff(() =>
        axios.post(buildMetaGraphUrl(`/${channel.phoneNumberId}/media`), formData, {
          headers: {
            Authorization: `Bearer ${decryptedChToken}`,
            ...formData.getHeaders(),
          },
          timeout: 15000,
        })
      );
      resolvedMediaId = uploadRes.data?.id;
      if (resolvedMediaId) {
        payload.type = mediaType;
        payload[mediaType] = {
          id: resolvedMediaId,
          ...(textWithMenu ? { caption: textWithMenu } : {}),
          ...(mediaType === 'document' && fileName ? { filename: fileName } : {}),
        };
        finalContent = textWithMenu ? `[${mediaType.toUpperCase()}] ${textWithMenu}` : `[${mediaType.toUpperCase()}]`;
      } else {
        const bodyWithFallbackLink =
          mediaUrl && textWithMenu && !textWithMenu.includes(mediaUrl)
            ? `${textWithMenu}\n\nDocument link: ${mediaUrl}`
            : textWithMenu || (mediaUrl ? `Document link: ${mediaUrl}` : 'Hello from our team!');
        payload.type = 'text';
        payload.text = { body: bodyWithFallbackLink };
        finalContent = payload.text.body;
      }
    } else if (resolvedMediaId) {
      payload.type = mediaType;
      payload[mediaType] = {
        id: resolvedMediaId,
        ...(textWithMenu ? { caption: textWithMenu } : {}),
        ...(mediaType === 'document' && fileName ? { filename: fileName } : {}),
      };
      finalContent = textWithMenu ? `[${mediaType.toUpperCase()}] ${textWithMenu}` : `[${mediaType.toUpperCase()}]`;
    } else {
      const bodyWithFallbackLink =
        mediaUrl && textWithMenu && !textWithMenu.includes(mediaUrl)
          ? `${textWithMenu}\n\nDocument link: ${mediaUrl}`
          : textWithMenu || (mediaUrl ? `Document link: ${mediaUrl}` : 'Hello from our team!');
      payload.type = 'text';
      payload.text = { body: bodyWithFallbackLink };
      finalContent = payload.text.body;
    }

    await persistPendingNumericMenuIfNeeded();

    if (templateName) {
      console.log(`[Smart Interceptor] 24h window OPEN! Converted template "${templateName}" to FREE plain text${menuOptions.length ? ' + numbered menu' : ''} for ${recipientLabel}. (Cost: ₹0.00)`);
    } else {
      console.log(`[Smart Interceptor] 24h window OPEN. Dispatched free-form message to ${recipientLabel} (Cost: ₹0)`);
    }
  } else if (!payload.type && templateName) {
    // ── SENDING AS META TEMPLATE (BILLED DIRECTLY BY META TO BUSINESS WABA) ─
    const normalizedTemplateParams = (Array.isArray(templateParams) ? templateParams : []).map((val) => {
      const str = val === null || val === undefined ? '' : String(val).trim();
      return (str.length > 0 ? str : '-').slice(0, 1024);
    });

    if (templateDoc) {
      if (templateDoc.status === 'PAUSED') {
        throw new Error(`Template "${templateName}" is currently PAUSED by Meta due to low user quality feedback. Please choose an alternate template.`);
      }
      if (templateDoc.status === 'REJECTED') {
        throw new Error(`Template "${templateName}" was REJECTED by Meta (${templateDoc.rejectionReason || 'Policy check failed'}).`);
      }
      if (templateDoc.status === 'PENDING' || templateDoc.status === 'DISABLED') {
        throw new Error(`Template "${templateName}" is currently ${templateDoc.status} on Meta and cannot be sent until approved.`);
      }
      const requiredVars = templateDoc.bodyVariableCount || 0;
      while (normalizedTemplateParams.length < requiredVars) {
        normalizedTemplateParams.push('-');
      }
    }

    payload.type = 'template';
    payload.template = {
      name: templateName,
      language: { code: templateLanguage },
      components: []
    };

    let hasHeaderComponent = false;
    if (Array.isArray(headerParams) && headerParams.length > 0) {
      const mappedHeaderParams = headerParams
        .map((hp) => {
          if (hp.type === 'text') {
            const headerTextVal = String(hp.text ?? '').trim();
            return { type: 'text', text: (headerTextVal || '-').slice(0, 60) };
          }
          if (hp.type === 'image' || hp.type === 'video' || hp.type === 'document') {
            const mediaObj: Record<string, any> = hp.mediaId
              ? { id: hp.mediaId }
              : { link: hp.mediaUrl || hp.link || '' };
            if (hp.type === 'document' && hp.filename) {
              mediaObj.filename = hp.filename;
            }
            return { type: hp.type, [hp.type]: mediaObj };
          }
          return null;
        })
        .filter(Boolean);
      if (mappedHeaderParams.length > 0) {
        payload.template.components.push({
          type: 'header',
          parameters: mappedHeaderParams,
        });
        hasHeaderComponent = true;
      }
    }

    if (!hasHeaderComponent && mediaUrl) {
      const normalizedMediaType = String(mediaType || '').toLowerCase();
      if (
        normalizedMediaType === 'image' ||
        normalizedMediaType === 'video' ||
        normalizedMediaType === 'document'
      ) {
        payload.template.components.push({
          type: 'header',
          parameters: [
            {
              type: normalizedMediaType,
              [normalizedMediaType]: {
                link: mediaUrl,
                ...(normalizedMediaType === 'document' ? { filename: fileName || 'Document' } : {}),
              },
            },
          ],
        });
      }
    }

    if (normalizedTemplateParams.length > 0) {
      payload.template.components.push({
        type: 'body',
        parameters: normalizedTemplateParams.map(val => ({ type: 'text', text: val }))
      });
    }

    if (Array.isArray(buttonParams) && buttonParams.length > 0) {
      buttonParams.forEach((bp, idx) => {
        const subType = bp.subType || 'url';
        const val = String(bp.text ?? bp.payload ?? '');
        payload.template.components.push({
          type: 'button',
          sub_type: subType,
          index: String(bp.index ?? idx),
          parameters: [
            subType === 'quick_reply'
              ? { type: 'payload', payload: val }
              : { type: 'text', text: val },
          ],
        });
      });
    }

    await persistPendingNumericMenuIfNeeded();
    finalContent = resolvedText
      ? `[Template: ${templateName}] ${resolvedText}`
      : `[Template: ${templateName}] ${normalizedTemplateParams.join(' | ')}`;
    console.log(`[Smart Interceptor] 24h window CLOSED. Sending approved template "${templateName}" to ${recipientLabel}`);
  } else if (!payload.type) {
    throw new Error('Cannot send message: 24-hour customer service window is closed and no approved Meta template provided.');
  }

  // 4. Dispatch to Meta Graph API
  const sendChToken = resolveChannelAccessToken(channel);
  let metaSendSucceeded = false;
  if (!sendChToken || sendChToken.includes('Demo') || sendChToken.startsWith('mock_')) {
    wamid = `wamid.sim_${Date.now()}_${Math.floor(Math.random() * 1000)}`;
    console.log(`[Smart Interceptor (Demo Mode)] Simulated Graph API dispatch for wamid: ${wamid}`);
  } else {
    try {
      // Leaky bucket traffic shaper: smooths outgoing calls to match Coex (15 MPS) or channel tier ceiling
      if (!options.skipLeakyBucketPacer) {
        const effectiveMpsCap = isCoexConnectionMode(channel.connectionMode)
          ? Math.min(15, Number(channel.throughputMps || 15))
          : channel.throughputMps;
        await leakyBucketPacer.acquireToken(
          channel.phoneNumberId,
          channel.messagingLimitTier || 'TIER_10K',
          effectiveMpsCap
        );
      }

      const useMarketingMessagesApi =
        payload.type === 'template' &&
        templateDoc?.category === 'MARKETING' &&
        Boolean((channel as any).marketingMessagesApiEnabled);
      const url = useMarketingMessagesApi
        ? buildMetaGraphUrl(`/${channel.phoneNumberId}/marketing_messages`)
        : buildMetaGraphUrl(`/${channel.phoneNumberId}/messages`);
      const response = await executeWithMetaBackoff(() =>
        axios.post(url, payload, {
          headers: {
            Authorization: `Bearer ${sendChToken}`,
            'Content-Type': 'application/json'
          },
          timeout: 10000
        })
      );
      wamid = response.data.messages?.[0]?.id || `wamid.${Date.now()}`;
      metaSendSucceeded = true;
    } catch (apiErr: any) {
      const errData = apiErr.response?.data?.error;
      const errorCode = errData?.code;

      // Log structured error with client-facing resolution playbook
      systemLogService.logError(
        'CHANNELS',
        'META_API_SEND_FAILED',
        `Meta message delivery failure to ${recipientLabel}: ${errData?.message || apiErr.message}`,
        apiErr,
        {
          tenantId: tenant._id,
          tenantSlug: tenant.slug,
          details: {
            phone: cleanPhone || undefined,
            bsuid: targetBsuid || undefined,
            errorCode,
            channelId: channel.channelId,
            phoneNumberId: channel.phoneNumberId
          },
          target: {
            type: 'message_recipient',
            id: trackingRecipientId
          }
        }
      );

      // Meta error code 190 (OAuthException): Token expired/revoked -> mark channel needs_reauth
      if (errorCode === 190 || errData?.type === 'OAuthException') {
        await updateChannelHealthState(tenant._id.toString(), channel.phoneNumberId, {
          healthStatus: 'needs_reauth',
        }).catch(() => {});
      }

      // Meta error code 131042 / 131031: WABA payment issue or account maintenance -> Trip Circuit Breaker
      if (errorCode === 131042 || errorCode === 131031) {
        await tripCircuitBreaker(
          tenant._id.toString(),
          channel.phoneNumberId,
          errData?.message || 'Meta account restriction or payment block',
          'PAYMENT_ISSUE'
        );
        throw new Error(`Meta Cloud API Account Error (${errorCode}): ${errData?.message || 'Payment or Account Block'}. Circuit breaker tripped.`);
      }

      // Meta error code 131063: Marketing Messages API not eligible / opted-in on WABA
      if (errorCode === 131063) {
        throw new Error(
          `Marketing Messages API requires WABA opt-in/eligibility in Meta Business Manager (Meta Error 131063): ${errData?.message || 'Account not eligible'}`
        );
      }

      // Meta error code 131049 / 131066: Per-recipient marketing frequency / quality / max-price suppression.
      // Never trip channel circuit breaker or flag customer as invalid/opted-out.
      if (errorCode === 131049 || errorCode === 131066) {
        throw new Error(
          `Marketing template delivery suppressed by Meta recipient quality/frequency limits (Meta Error ${errorCode}): ${errData?.message || 'Recipient cap reached'}. Do not auto-retry.`
        );
      }

      // Meta error code 131026: Message undeliverable / Recipient is not a valid WhatsApp user
      if (errorCode === 131026 || errorCode === 1013 || errorCode === 131009) {
        throw new Error(`Recipient ${recipientLabel} is not reachable on WhatsApp. (Meta Error ${errorCode}: Message undeliverable)`);
      }

      throw apiErr;
    }
  }

  // Post-send resilience updates run strictly OUTSIDE Meta send try/catch so DB failures never mimic send failure
  if (metaSendSucceeded) {
    try {
      if (breaker.isHalfOpenProbe) {
        await resetCircuitBreaker(tenant._id.toString(), channel.phoneNumberId);
      }
      await trackTierCapacity(tenant._id.toString(), channel.phoneNumberId, trackingRecipientId);
    } catch (postSendErr: any) {
      console.warn('[Smart Interceptor] Post-send circuit breaker / tier tracking warning:', postSendErr?.message || postSendErr);
    }
  }

  // 5. Record outbound message in MongoDB
  const savedMsg = await Message.create({
    tenantId: tenant._id,
    customerId: customer._id,
    phoneNumberId: channel.phoneNumberId,
    channelLabel: channel.label,
    senderType: options.senderRole === 'ai' ? 'ai' : 'agent',
    senderId: options.senderId && mongoose.Types.ObjectId.isValid(options.senderId)
      ? new mongoose.Types.ObjectId(options.senderId)
      : undefined,
    senderName: options.senderName || (options.senderRole === 'ai' ? 'Pipo Assist' : undefined),
    direction: 'outbound',
    messageType: interactive && !convertButtonToPlainMenu
      ? 'interactive'
      : sendAsFreeForm
      ? payload.type === 'contacts'
        ? 'contacts'
        : payload.type === 'sticker'
        ? 'sticker'
        : payload.type === 'location'
        ? 'location'
        : (mediaUrl || resolvedMediaId) && payload.type !== 'text'
        ? mediaType
        : 'text'
      : 'template',
    interactiveData: interactive && !convertButtonToPlainMenu
      ? { rawPayload: interactive }
      : hasContacts
      ? { kind: 'contacts', rawPayload: { contacts } }
      : menuOptions.length > 0
      ? { menuOptions }
      : undefined,
    status: 'sent',
    content: finalContent,
    ...(payload.type === 'location' && payload.location ? { location: payload.location } : {}),
    mediaUrl,
    mediaId: resolvedMediaId,
    mimeType,
    fileName,
    whatsappMessageId: wamid,
    contextMessageId: options.replyToMessageId || options.replyTo?.messageId,
    replyTo: options.replyTo,
    ...(customData ? { customData } : {})
  });

  // Track per-WABA monthly free-service counter when dispatching inside open 24h window
  if (sendAsFreeForm) {
    if (serviceBilling.needsMonthlyReset) {
      await Tenant.updateOne(
        { _id: tenant._id, 'channels.phoneNumberId': channel.phoneNumberId },
        {
          $set: {
            'channels.$.monthlyFreeServiceUsed': serviceBilling.shouldIncrementFreeCounter ? 1 : 0,
            'channels.$.monthlyFreeServiceResetAt': now,
          },
        }
      );
    } else if (serviceBilling.shouldIncrementFreeCounter) {
      await Tenant.updateOne(
        { _id: tenant._id, 'channels.phoneNumberId': channel.phoneNumberId },
        { $inc: { 'channels.$.monthlyFreeServiceUsed': 1 } }
      );
    }

    if (serviceBilling.estimatedCostInr === 0) {
      if (serviceBilling.billingTier === 'ctwa_7d_free_entry_point') {
        void recordSmartSavings(tenant._id, 'ctwa_72h', 0.78).catch(() => {});
      } else if (serviceBilling.billingTier === 'waba_monthly_free_tier') {
        void recordSmartSavings(tenant._id, 'free_service', 0.115).catch(() => {});
      }
    }
  }

  // Template and post-1,000 service charges are settled directly with Meta Business Manager and tracked via webhook `statuses[].pricing`.
  customer.lastMessageSentAt = new Date();
  customer.lastInteraction = new Date();
  customer.lastChannelPhoneNumberId = channel.phoneNumberId;
  customer.channelLabel = channel.label;
  customer.needsReply = false;
  if (options.senderRole !== 'ai') {
    customer.slaBreached = false;
    customer.slaReassignedAt = undefined;
    if (tenant.aiConfig?.humanProxyEnabled !== false) {
      const rawMute = tenant.settings?.humanTakeoverMuteMinutes;
      if (rawMute === 0) {
        customer.botMode = 'human';
        customer.botMutedUntil = undefined;
      } else {
        const muteMins = Math.max(5, Number(rawMute ?? 45));
        customer.botMutedUntil = new Date(Date.now() + muteMins * 60 * 1000);
      }
    }
  }
  const outboundCxEval = evaluateCxSurveillance({
    text: options.customText || '',
    direction: 'outbound',
  });
  if (outboundCxEval.flagged) {
    customer.cxRisk = {
      flagged: true,
      reason: outboundCxEval.reason,
      severity: outboundCxEval.severity || 'critical',
      flaggedAt: new Date(),
    };
  }
  await customer.save();

  if (outboundCxEval.flagged) {
    await broadcastRealtimeEvent(tenant._id.toString(), 'cx:risk_flagged', {
      customerId: customer._id.toString(),
      name: customer.name,
      phone: customer.phone,
      cxRisk: customer.cxRisk,
    });
  }

  // 7. Broadcast real-time update
  await broadcastRealtimeEvent(tenant._id.toString(), 'message:new', {
    customer: {
      id: customer._id,
      name: customer.name,
      phone: customer.phone,
      bsuid: customer.bsuid,
      whatsappUsername: customer.whatsappUsername,
      chatStatus: customer.chatStatus,
      channelLabel: customer.channelLabel,
      lastChannelPhoneNumberId: customer.lastChannelPhoneNumberId,
      assignedTo: customer.assignedTo,
      collaborators: customer.collaborators,
      needsReply: customer.needsReply,
      cxRisk: customer.cxRisk,
      sourceChannel: customer.sourceChannel || 'whatsapp',
    },
    message: savedMsg,
    ...(customData ? { customData } : {})
  });

  const estimatedCostInr = sendAsFreeForm
    ? serviceBilling.estimatedCostInr
    : templateDoc?.category === 'MARKETING'
    ? 0.78
    : UTILITY_RATE_INR;

    return {
      success: true,
      wamid,
      messageId: savedMsg._id.toString(),
      isFreeForm: sendAsFreeForm,
      billingTier: sendAsFreeForm ? serviceBilling.billingTier : 'template',
      estimatedCostInr,
      freeServiceRemaining: serviceBilling.freeServiceRemaining,
      ...(customData ? { customData } : {}),
    };
  } finally {
    if (probeToken) {
      await releaseCircuitBreakerProbe(tenant._id.toString(), channel.phoneNumberId, probeToken).catch(() => {});
    }
  }
}

/**
 * Send WhatsApp Cloud API Read Receipt + Typing Indicator ("typing...")
 * Calls Meta POST /{phoneNumberId}/messages with status: 'read' & typing_indicator: { type: 'text' }.
 */
export async function sendTypingIndicator(params: {
  tenantId: string;
  customerId?: string;
  toPhone?: string;
  messageId?: string;
  channelPhoneNumberId?: string;
}) {
  const tenant = await Tenant.findById(params.tenantId);
  if (!tenant) throw new Error(`Tenant not found: ${params.tenantId}`);

  let customer: ICustomer | null = null;
  if (params.customerId && mongoose.Types.ObjectId.isValid(params.customerId)) {
    customer = await Customer.findOne({
      _id: params.customerId,
      tenantId: tenant._id,
      isDeleted: { $ne: true },
    });
  } else if (params.toPhone) {
    const digits = String(params.toPhone).replace(/[^0-9]/g, '');
    const normalizedDigits = digits.length === 10 ? `91${digits}` : digits;
    const candidates = Array.from(
      new Set([params.toPhone.trim(), normalizedDigits ? `+${normalizedDigits}` : '', normalizedDigits].filter(Boolean))
    );
    if (candidates.length > 0) {
      customer = await Customer.findOne({
        tenantId: tenant._id,
        phone: { $in: candidates },
        isDeleted: { $ne: true },
      });
    }
  }

  let channel: IWhatsAppChannel | undefined;
  if (params.channelPhoneNumberId) {
    channel = tenant.channels.find(
      (c) => c.phoneNumberId === params.channelPhoneNumberId || c.channelId === params.channelPhoneNumberId
    );
  } else if (customer?.lastChannelPhoneNumberId) {
    channel = tenant.channels.find((c) => c.phoneNumberId === customer!.lastChannelPhoneNumberId);
  }
  if (!channel) {
    channel = tenant.channels.find((c) => c.isDefault) || tenant.channels[0];
  }
  if (!channel) {
    throw new Error(`No active WhatsApp channel configured for tenant ${tenant.name}`);
  }

  let targetWamid: string | undefined;
  if (params.messageId) {
    if (params.messageId.startsWith('wamid.')) {
      targetWamid = params.messageId;
    } else if (mongoose.Types.ObjectId.isValid(params.messageId)) {
      const msgDoc = await Message.findOne({ _id: params.messageId, tenantId: tenant._id })
        .select('whatsappMessageId')
        .lean();
      targetWamid = msgDoc?.whatsappMessageId || undefined;
    } else {
      targetWamid = params.messageId;
    }
  }

  if (!targetWamid && customer) {
    const latestInbound = await Message.findOne({
      tenantId: tenant._id,
      customerId: customer._id,
      direction: 'inbound',
      whatsappMessageId: { $exists: true, $nin: [null, ''] },
      isDeleted: { $ne: true },
    })
      .sort({ createdAt: -1 })
      .select('whatsappMessageId')
      .lean();
    targetWamid = latestInbound?.whatsappMessageId || undefined;
  }

  if (!targetWamid) {
    return {
      success: false,
      skipped: true,
      phoneNumberId: channel.phoneNumberId,
      reason: 'No inbound WhatsApp messageId available for typing indicator.',
    };
  }

  const typingToken = resolveChannelAccessToken(channel);
  const isSimulatedChannel =
    !typingToken ||
    typingToken.includes('Demo') ||
    typingToken.startsWith('mock_') ||
    targetWamid.startsWith('wamid.sim_');

  if (isSimulatedChannel) {
    return {
      success: true,
      simulated: true,
      phoneNumberId: channel.phoneNumberId,
      messageId: targetWamid,
    };
  }

  await axios.post(
    buildMetaGraphUrl(`/${channel.phoneNumberId}/messages`),
    {
      messaging_product: 'whatsapp',
      status: 'read',
      message_id: targetWamid,
      typing_indicator: { type: 'text' },
    },
    {
      headers: {
        Authorization: `Bearer ${typingToken}`,
        'Content-Type': 'application/json',
      },
      timeout: 8000,
    }
  );

  return {
    success: true,
    simulated: false,
    phoneNumberId: channel.phoneNumberId,
    messageId: targetWamid,
  };
}

/**
 * Upload raw media buffer directly to Meta WhatsApp Cloud API Media endpoint
 * POST https://graph.facebook.com/v27.0/{phoneNumberId}/media
 */
export async function uploadMediaToMeta(params: {
  tenantId: string;
  buffer: Buffer;
  mimeType: string;
  filename?: string;
  channelPhoneNumberId?: string;
}): Promise<{ mediaId: string; phoneNumberId: string }> {
  if (!params.buffer || !Buffer.isBuffer(params.buffer) || params.buffer.length === 0) {
    throw new Error('Media buffer is required.');
  }

  const tenant = await Tenant.findById(params.tenantId);
  if (!tenant) throw new Error(`Tenant not found: ${params.tenantId}`);

  let channel: IWhatsAppChannel | undefined;
  if (params.channelPhoneNumberId) {
    channel = tenant.channels.find(
      (c) => c.phoneNumberId === params.channelPhoneNumberId || c.channelId === params.channelPhoneNumberId
    );
  }
  if (!channel) {
    channel = tenant.channels.find((c) => c.isDefault) || tenant.channels[0];
  }
  if (!channel) {
    throw new Error(`No active WhatsApp channel configured for tenant ${tenant.name}`);
  }

  const baseMime = String(params.mimeType || 'application/octet-stream').split(';')[0].trim().toLowerCase();
  const uploadToken = resolveChannelAccessToken(channel);
  const isSimulatedChannel =
    !uploadToken || uploadToken.includes('Demo') || uploadToken.startsWith('mock_');

  if (isSimulatedChannel) {
    return {
      mediaId: `media_sim_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
      phoneNumberId: channel.phoneNumberId,
    };
  }

  const formData = new FormData();
  formData.append('messaging_product', 'whatsapp');
  formData.append('type', baseMime);
  formData.append('file', params.buffer, {
    filename: params.filename || `media_${Date.now()}`,
    contentType: baseMime,
  });

  const uploadRes = await executeWithMetaBackoff(() =>
    axios.post(buildMetaGraphUrl(`/${channel!.phoneNumberId}/media`), formData, {
      headers: {
        Authorization: `Bearer ${uploadToken}`,
        ...formData.getHeaders(),
      },
      timeout: 20000,
    })
  );

  const mediaId = uploadRes.data?.id;
  if (!mediaId) {
    throw new Error('Meta Media API did not return a media ID.');
  }

  return {
    mediaId: String(mediaId),
    phoneNumberId: channel.phoneNumberId,
  };
}
