import axios from 'axios';
import Tenant, { ITenant, IWhatsAppChannel } from '../tenant/Tenant';
import Customer, { ICustomer } from './Customer';
import Message from './Message';
import { broadcastRealtimeEvent } from '../events/pusherService';
import WalletTransaction from '../wallet/WalletTransaction';
import { debitTenantWallet } from '../wallet/walletService';
import { checkWhatsAppNumberExists } from './numberVerifier';
import MetaTemplate from '../templates/MetaTemplate';
import {
  checkChannelCircuitBreaker,
  tripCircuitBreaker,
  resetCircuitBreaker,
  executeWithMetaBackoff,
  trackTierCapacity
} from '../resilience/circuitBreaker';
import { leakyBucketPacer } from '../resilience/rateLimiter';
import { systemLogService } from '../logging';

const GRAPH_URL = 'https://graph.facebook.com/v22.0';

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

export interface IInteractivePayload {
  type: 'button' | 'list' | 'flow';
  headerText?: string;
  bodyText: string;
  footerText?: string;
  action: {
    buttons?: IInteractiveButton[];
    buttonTitle?: string;
    sections?: IInteractiveSection[];
    flowId?: string;
    flowCta?: string;
    flowToken?: string;
    flowActionPayload?: any;
  };
}

export interface ISendMessageOptions {
  tenantId: string;
  customerId: string;
  channelId?: string; // Specific branch/number slug
  templateName?: string;
  templateLanguage?: string;
  templateParams?: string[];
  customText?: string;
  mediaUrl?: string;
  mediaType?: 'image' | 'video' | 'document';
  interactive?: IInteractivePayload;
  replyToMessageId?: string;
  replyTo?: {
    messageId?: string;
    content?: string;
    senderName?: string;
    direction?: 'inbound' | 'outbound';
  };
  senderRole?: string;
  userRole?: string;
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
    customText,
    mediaUrl,
    mediaType = 'image',
    interactive,
    replyToMessageId
  } = options;

  const tenant = await Tenant.findById(tenantId);
  if (!tenant) throw new Error(`Tenant not found: ${tenantId}`);

  const customer = await Customer.findById(customerId);
  if (!customer) throw new Error(`Customer not found: ${customerId}`);

  if (customer.optOut) {
    throw new Error(`Customer ${customer.phone} has opted out of WhatsApp messages.`);
  }

  // 1. Resolve Channel
  let channel: IWhatsAppChannel | undefined;
  if (channelId) {
    channel = tenant.channels.find(c => c.channelId === channelId);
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

  const cleanPhone = customer.phone.replace(/[^0-9]/g, '');

  // 1.5 Backup Verification: Verify number is registered on WhatsApp before dispatch
  // Outbound cold contacts (who haven't received a message within 24h) are validated to prevent wasted spend and deliverability penalties.
  if (!customer.lastMessageReceivedAt) {
    const check = await checkWhatsAppNumberExists(cleanPhone, channel);
    if (!check.isOnWhatsApp) {
      throw new Error(check.error || `Recipient phone number (+${cleanPhone}) is not registered on WhatsApp.`);
    }
  }

  // 2. Check 24-Hour Active Window
  let isWindowOpen = false;
  if (customer.lastMessageReceivedAt) {
    const hoursSince = (Date.now() - new Date(customer.lastMessageReceivedAt).getTime()) / (1000 * 60 * 60);
    if (hoursSince < 24) {
      isWindowOpen = true;
    }
  }

  // 3. Smart Interception Logic: Can we send as Free-Form instead of Paid Template?
  let sendAsFreeForm = isWindowOpen || (!templateName && (customText || interactive));
  let payload: any = {
    messaging_product: 'whatsapp',
    recipient_type: 'individual',
    to: cleanPhone
  };

  if (replyToMessageId) {
    let targetWamid: string | undefined;
    if (replyToMessageId.startsWith('wamid.')) {
      targetWamid = replyToMessageId;
    } else {
      try {
        const parentDoc = await Message.findById(replyToMessageId);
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

  let finalContent = customText || '';

  // If 24-hour window is open and a template was selected, dynamically resolve the template
  // copy and substitute variables so the customer receives the exact template content as a FREE-FORM message (₹0 Cost)
  let resolvedText = customText;
  if (sendAsFreeForm && templateName && (!resolvedText || resolvedText.trim() === '')) {
    try {
      const templateDoc = await MetaTemplate.findOne({
        tenantId: tenant._id,
        name: templateName,
        status: { $in: ['APPROVED', 'PENDING'] }
      });

      if (templateDoc) {
        const bodyComp = templateDoc.components?.find((c: any) => c.type === 'BODY');
        let text = bodyComp?.text || '';

        // Replace all {{1}}, {{2}}, {{N}} placeholders with supplied templateParams
        (templateParams || []).forEach((param, idx) => {
          text = text.replace(new RegExp(`\\{\\{${idx + 1}\\}\\}`, 'g'), param);
        });

        const headerComp = templateDoc.components?.find((c: any) => c.type === 'HEADER');
        if (headerComp?.text) {
          text = `*${headerComp.text}*\n\n` + text;
        }

        const footerComp = templateDoc.components?.find((c: any) => c.type === 'FOOTER');
        if (footerComp?.text) {
          text = text + `\n\n_${footerComp.text}_`;
        }

        resolvedText = text;
        finalContent = text;
      }
    } catch (tplErr: any) {
      console.warn(`[Smart Interceptor] Failed to resolve template copy for "${templateName}":`, tplErr.message);
    }
  }

  if (interactive) {
    // ── SENDING AS INTERACTIVE MESSAGE (Buttons, Menus, Flows) ───────────────
    if (!isWindowOpen) {
      throw new Error('Cannot send interactive message: 24-hour customer window is closed. Outbound message requires an approved Meta Template.');
    }

    payload.type = 'interactive';
    const interPayload: any = {
      type: interactive.type,
      body: { text: interactive.bodyText }
    };
    if (interactive.headerText) {
      interPayload.header = { type: 'text', text: interactive.headerText };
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
    }

    payload.interactive = interPayload;
    console.log(`[Smart Interceptor] Dispatched interactive ${interactive.type} to ${cleanPhone} (Cost: ₹0)`);
  } else if (sendAsFreeForm) {
    // ── SENDING AS FREE-FORM (₹0 META COST) ──────────────────────────────────
    if (mediaUrl) {
      payload.type = mediaType;
      payload[mediaType] = {
        link: mediaUrl,
        caption: resolvedText || undefined
      };
      finalContent = resolvedText ? `[${mediaType.toUpperCase()}] ${resolvedText}` : `[${mediaType.toUpperCase()}]`;
    } else {
      payload.type = 'text';
      payload.text = { body: resolvedText || 'Hello from our team!' };
      finalContent = payload.text.body;
    }

    if (templateName) {
      console.log(`[Smart Interceptor] 24h window OPEN! Successfully converted template "${templateName}" to FREE-FORM text for ${cleanPhone}. (Wallet Cost: ₹0.00, Saved: ₹0.85)`);
    } else {
      console.log(`[Smart Interceptor] 24h window OPEN. Dispatched free-form message to ${cleanPhone} (Cost: ₹0)`);
    }
  } else if (templateName) {
    // ── SENDING AS PAID META TEMPLATE ───────────────────────────────────────
    // Pre-flight check: Verify tenant wallet balance has at least ₹0.85 to prevent provider liability
    const ESTIMATED_TEMPLATE_COST = 0.85;
    if (tenant.wallet.balance < ESTIMATED_TEMPLATE_COST) {
      throw new Error(`Insufficient Meta credits. Wallet balance is ₹${tenant.wallet.balance.toFixed(2)}, required ₹${ESTIMATED_TEMPLATE_COST}. Please recharge.`);
    }

    // High-Scale Pre-flight Guard: Verify template quality & variable consistency before hitting Meta
    const templateDoc = await MetaTemplate.findOne({
      tenantId: tenant._id,
      name: templateName
    });

    if (templateDoc) {
      if (templateDoc.status === 'PAUSED') {
        throw new Error(`Template "${templateName}" is currently PAUSED by Meta due to low user quality feedback. Please choose an alternate template.`);
      }
      if (templateDoc.status === 'REJECTED') {
        throw new Error(`Template "${templateName}" was REJECTED by Meta (${templateDoc.rejectionReason || 'Policy check failed'}).`);
      }
      // Auto-pad missing params to prevent Meta 132015 parameter count mismatch error
      const requiredVars = templateDoc.bodyVariableCount || 0;
      while (templateParams.length < requiredVars) {
        templateParams.push('-');
      }
    }

    payload.type = 'template';
    payload.template = {
      name: templateName,
      language: { code: templateLanguage },
      components: []
    };

    if (templateParams.length > 0) {
      payload.template.components.push({
        type: 'body',
        parameters: templateParams.map(val => ({ type: 'text', text: (val || '').toString().slice(0, 1024) }))
      });
    }

    finalContent = `[Template: ${templateName}] ${templateParams.join(' | ')}`;
    console.log(`[Smart Interceptor] 24h window CLOSED. Sending paid template "${templateName}" to ${cleanPhone}`);
  } else {
    throw new Error('Cannot send message: 24-hour window closed and no approved Meta template provided.');
  }

  // 4. Dispatch to Meta Graph API
  let wamid: string;
  if (!channel.accessToken || channel.accessToken.includes('Demo') || channel.accessToken.startsWith('mock_')) {
    wamid = `wamid.sim_${Date.now()}_${Math.floor(Math.random() * 1000)}`;
    console.log(`[Smart Interceptor (Demo Mode)] Simulated Graph API dispatch for wamid: ${wamid}`);
  } else {
    try {
      // Leaky bucket traffic shaper: smooths outgoing calls to match channel tier ceiling (e.g. 80 msg/sec)
      await leakyBucketPacer.acquireToken(channel.phoneNumberId, tenant.planTier || 'TIER_10K');

      const url = `${GRAPH_URL}/${channel.phoneNumberId}/messages`;
      const response = await executeWithMetaBackoff(() =>
        axios.post(url, payload, {
          headers: {
            Authorization: `Bearer ${channel.accessToken}`,
            'Content-Type': 'application/json'
          },
          timeout: 10000
        })
      );
      wamid = response.data.messages?.[0]?.id || `wamid.${Date.now()}`;

      // Reset circuit breaker if half-open test probe succeeded
      if (breaker.isHalfOpenProbe) {
        await resetCircuitBreaker(tenant._id.toString(), channel.phoneNumberId);
      }

      // Track 24-hour sliding tier capacity for WABA health
      await trackTierCapacity(tenant._id.toString(), channel.phoneNumberId);
    } catch (apiErr: any) {
      const errData = apiErr.response?.data?.error;
      const errorCode = errData?.code;

      // Log structured error with client-facing resolution playbook
      systemLogService.logError(
        'CHANNELS',
        'META_API_SEND_FAILED',
        `Meta message delivery failure to +${cleanPhone}: ${errData?.message || apiErr.message}`,
        apiErr,
        {
          tenantId: tenant._id,
          tenantSlug: tenant.slug,
          details: {
            phone: cleanPhone,
            errorCode,
            channelId: channel.channelId,
            phoneNumberId: channel.phoneNumberId
          },
          target: {
            type: 'message_recipient',
            id: cleanPhone
          }
        }
      );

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

      // Meta error code 131026: Message undeliverable / Recipient is not a valid WhatsApp user
      if (errorCode === 131026 || errorCode === 1013 || errorCode === 131009) {
        throw new Error(`Phone number +${cleanPhone} is not registered on WhatsApp. (Meta Error ${errorCode}: Message undeliverable)`);
      }

      if (process.env.NODE_ENV === 'development' || !process.env.META_APP_SECRET) {
        console.warn(`[Smart Interceptor] Meta Graph API returned error (${apiErr.message}). Falling back to simulated wamid for local testing.`);
        wamid = `wamid.dev_${Date.now()}`;
      } else {
        throw apiErr;
      }
    }
  }

  // 5. Record outbound message in MongoDB
  const savedMsg = await Message.create({
    tenantId: tenant._id,
    customerId: customer._id,
    phoneNumberId: channel.phoneNumberId,
    channelLabel: channel.label,
    senderType: 'agent',
    direction: 'outbound',
    messageType: interactive ? 'interactive' : (sendAsFreeForm ? (mediaUrl ? mediaType : 'text') : 'template'),
    interactiveData: interactive ? { rawPayload: interactive } : undefined,
    status: 'sent',
    content: finalContent,
    mediaUrl,
    whatsappMessageId: wamid,
    contextMessageId: options.replyToMessageId || options.replyTo?.messageId,
    replyTo: options.replyTo
  });

  // 6. Atomically deduct Wallet Balance with ACID ledger entry if sent as paid template
  if (!sendAsFreeForm && templateName) {
    const cost = 0.85;
    try {
      await debitTenantWallet({
        tenantId: tenant._id,
        amount: cost,
        description: `Paid template "${templateName}" dispatched to ${cleanPhone}`,
        reference: wamid,
        category: 'template_send',
        messageId: savedMsg._id
      });
    } catch (debitErr: any) {
      console.error(`[Wallet Alert] Failed to debit wallet for message ${wamid}:`, debitErr.message);
    }
  }

  customer.lastMessageSentAt = new Date();
  customer.lastInteraction = new Date();
  await customer.save();

  // 7. Broadcast real-time update
  await broadcastRealtimeEvent(tenant._id.toString(), 'message:new', {
    customer: { id: customer._id, name: customer.name, phone: customer.phone },
    message: savedMsg
  });

  return { success: true, wamid, isFreeForm: sendAsFreeForm };
}
