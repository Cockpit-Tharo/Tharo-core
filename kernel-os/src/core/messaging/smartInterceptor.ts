import axios from 'axios';
import Tenant, { ITenant, IWhatsAppChannel } from '../tenant/Tenant';
import Customer, { ICustomer } from './Customer';
import Message from './Message';
import { broadcastRealtimeEvent } from '../events/pusherService';
import WalletTransaction from '../wallet/WalletTransaction';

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
}

/**
 * Smart 24-Hour Interceptor & Cost Optimizer
 * Automatically checks 24-hour customer window and tenant wallet balance.
 */
export async function sendWhatsAppSmartMessage(options: ISendMessageOptions) {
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

  const cleanPhone = customer.phone.replace(/[^0-9]/g, '');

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
    payload.context = { message_id: replyToMessageId };
  }

  let finalContent = customText || '';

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
        caption: customText || undefined
      };
      finalContent = customText ? `[${mediaType.toUpperCase()}] ${customText}` : `[${mediaType.toUpperCase()}]`;
    } else {
      payload.type = 'text';
      payload.text = { body: customText || 'Hello from our team!' };
      finalContent = payload.text.body;
    }
    console.log(`[Smart Interceptor] 24h window OPEN. Dispatched free-form message to ${cleanPhone} (Cost: ₹0)`);
  } else if (templateName) {
    // ── SENDING AS PAID META TEMPLATE ───────────────────────────────────────
    // Pre-flight check: Verify tenant wallet balance has at least ₹0.85 to prevent provider liability
    const ESTIMATED_TEMPLATE_COST = 0.85;
    if (tenant.wallet.balance < ESTIMATED_TEMPLATE_COST) {
      throw new Error(`Insufficient Meta credits. Wallet balance is ₹${tenant.wallet.balance.toFixed(2)}, required ₹${ESTIMATED_TEMPLATE_COST}. Please recharge.`);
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
        parameters: templateParams.map(val => ({ type: 'text', text: val }))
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
      const url = `${GRAPH_URL}/${channel.phoneNumberId}/messages`;
      const response = await axios.post(url, payload, {
        headers: {
          Authorization: `Bearer ${channel.accessToken}`,
          'Content-Type': 'application/json'
        }
      });
      wamid = response.data.messages?.[0]?.id || `wamid.${Date.now()}`;
    } catch (apiErr: any) {
      if (process.env.NODE_ENV === 'development' || !process.env.META_APP_SECRET) {
        console.warn(`[Smart Interceptor] Meta Graph API returned error (${apiErr.message}). Falling back to simulated wamid for local testing.`);
        wamid = `wamid.dev_${Date.now()}`;
      } else {
        throw apiErr;
      }
    }
  }

  // 5. Deduct Wallet Balance if sent as paid template
  let pendingTransaction: any = null;
  if (!sendAsFreeForm && templateName) {
    const cost = 0.85;
    const balanceBefore = tenant.wallet.balance;
    const balanceAfter = Math.max(0, balanceBefore - cost);
    tenant.wallet.balance = balanceAfter;
    await tenant.save();

    pendingTransaction = {
      tenantId: tenant._id,
      type: 'debit' as const,
      amount: cost,
      balanceBefore,
      balanceAfter,
      description: `Paid template "${templateName}" dispatched to ${cleanPhone}`,
      reference: wamid,
      category: 'template_send' as const
    };
  }

  // 6. Record outbound message in MongoDB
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
    whatsappMessageId: wamid
  });

  if (pendingTransaction) {
    pendingTransaction.messageId = savedMsg._id;
    await WalletTransaction.create(pendingTransaction);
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
