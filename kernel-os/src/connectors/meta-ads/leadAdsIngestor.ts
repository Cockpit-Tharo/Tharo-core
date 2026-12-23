import axios from 'axios';
import Customer from '../../core/messaging/Customer';
import Message from '../../core/messaging/Message';
import Tenant from '../../core/tenant/Tenant';
import { sendWhatsAppSmartMessage } from '../../core/messaging/smartInterceptor';
import { sendMetaCAPIEvent } from './capiConnector';

const GRAPH_URL = `https://graph.facebook.com/${(process.env.META_GRAPH_API_VERSION || 'v24.0').trim() || 'v24.0'}`;

export interface IMetaLeadData {
  leadgenId: string;
  formId: string;
  adId?: string;
  adGroupId?: string;
  campaignId?: string;
  pageId: string;
  createdTime: number;
  fieldData: {
    name: string;
    values: string[];
  }[];
}

/**
 * Fetch complete Lead Gen payload from Meta Graph API using leadgen_id
 */
export async function fetchMetaLeadPayload(leadgenId: string, accessToken: string): Promise<IMetaLeadData | null> {
  try {
    const res = await axios.get(`${GRAPH_URL}/${leadgenId}`, {
      params: { access_token: accessToken }
    });

    const data = res.data;
    return {
      leadgenId: data.id,
      formId: data.form_id,
      adId: data.ad_id,
      adGroupId: data.adset_id,
      campaignId: data.campaign_id,
      pageId: data.page_id,
      createdTime: data.created_time,
      fieldData: data.field_data || []
    };
  } catch (err: any) {
    console.error(`[Meta Lead Ads] Failed to fetch lead payload for ${leadgenId}:`, err.response?.data || err.message);
    return null;
  }
}

/**
 * Speed-to-Lead Ingestion Engine:
 * 1. Parses form field answers (name, phone, email, custom questions).
 * 2. Normalizes phone to E.164.
 * 3. Creates/updates Customer record in MongoDB.
 * 4. Dispatches personalized WhatsApp greeting in <5 seconds.
 * 5. Sends CAPI feedback loop back to Meta.
 */
export async function processInboundMetaLead(payload: {
  leadgenId: string;
  formId: string;
  pageId: string;
  accessToken: string;
  tenantId?: string;
}) {
  const { leadgenId, accessToken, tenantId } = payload;

  // 1. Fetch raw lead fields from Meta
  const leadData = await fetchMetaLeadPayload(leadgenId, accessToken);
  if (!leadData) {
    throw new Error(`Could not fetch lead details from Meta Graph API for leadgenId ${leadgenId}`);
  }

  // 2. Extract standard and custom fields
  let fullName = 'Valued Customer';
  let phone = '';
  let email = '';
  const customResponses: Record<string, string> = {};

  for (const field of leadData.fieldData) {
    const key = field.name.toLowerCase();
    const val = field.values?.[0] || '';

    if (key.includes('full_name') || key.includes('name')) {
      fullName = val;
    } else if (key.includes('phone') || key.includes('number')) {
      phone = val;
    } else if (key.includes('email')) {
      email = val;
    } else {
      customResponses[field.name] = val;
    }
  }

  if (!phone) {
    console.warn(`[Meta Lead Ads] Lead ${leadgenId} has no phone number. Cannot ingest.`);
    return null;
  }

  // 3. E.164 Normalization
  let normalizedPhone = phone.replace(/[^0-9]/g, '');
  if (normalizedPhone.length === 10) {
    normalizedPhone = `+91${normalizedPhone}`; // Default to India if 10 digits
  } else if (!normalizedPhone.startsWith('+')) {
    normalizedPhone = `+${normalizedPhone}`;
  }

  // 4. Resolve Tenant (strictly require explicit tenantId or exact pageId match — never pick arbitrary tenant)
  let resolvedTenant;
  if (tenantId) {
    resolvedTenant = await Tenant.findById(tenantId);
  } else if (payload.pageId) {
    const pageIdStr = String(payload.pageId);
    resolvedTenant = await Tenant.findOne({
      $or: [
        { 'integrations.metaAds.pageId': pageIdStr },
        { 'channels.wabaId': pageIdStr },
        { 'channels.phoneNumberId': pageIdStr }
      ]
    });
  }

  if (!resolvedTenant) {
    console.warn(`[Meta Lead Ads] Dead-lettered lead ${leadgenId}: no matching tenant found.`);
    return null;
  }

  // 5. Upsert Customer in CRM
  let customer = await Customer.findOne({
    tenantId: resolvedTenant._id,
    phone: normalizedPhone
  });

  const notesText = `🎯 [Meta Lead Ad] Captured from Form ID: ${leadData.formId}\n` +
    (leadData.campaignId ? `• Campaign ID: ${leadData.campaignId}\n` : '') +
    Object.entries(customResponses).map(([k, v]) => `• ${k}: ${v}`).join('\n');

  if (!customer) {
    customer = await Customer.create({
      tenantId: resolvedTenant._id,
      phone: normalizedPhone,
      name: fullName,
      email: email || undefined,
      metaLeadId: leadData.leadgenId,
      metaAdId: leadData.adId,
      metaCampaignId: leadData.campaignId,
      metaFormId: leadData.formId,
      leadStage: 'new_lead',
      chatStatus: 'open',
      tags: ['Meta Ad Lead'],
      customFields: customResponses
    });
    console.log(`[Meta Lead Ads] Created new Customer ${normalizedPhone} (${fullName})`);
  } else {
    customer.metaLeadId = leadData.leadgenId;
    if (leadData.adId) customer.metaAdId = leadData.adId;
    if (leadData.campaignId) customer.metaCampaignId = leadData.campaignId;
    if (leadData.formId) customer.metaFormId = leadData.formId;
    if (email && !customer.email) customer.email = email;
    await customer.save();
  }

  // Record internal note in Message history
  await Message.create({
    tenantId: resolvedTenant._id,
    customerId: customer._id,
    senderName: 'Meta Ads Automation',
    senderType: 'agent',
    direction: 'outbound',
    isInternalNote: true,
    messageType: 'text',
    status: 'sent',
    content: notesText
  });

  // 6. SPEED-TO-LEAD: Instant WhatsApp Greeting (<5 seconds)
  const greetingText = `Hi ${fullName.split(' ')[0]}! 👋 Thank you for inquiring on our Instagram/Facebook page.\n\n` +
    `Our advisory team has received your details and we are ready to assist you. What is the best time for a quick 2-minute chat today?`;

  try {
    await sendWhatsAppSmartMessage({
      tenantId: resolvedTenant._id.toString(),
      customerId: customer._id.toString(),
      customText: greetingText
    });
    console.log(`[Meta Speed-to-Lead] WhatsApp greeting dispatched to ${normalizedPhone}`);
  } catch (err: any) {
    console.error(`[Meta Speed-to-Lead Error]: Could not send instant WhatsApp greeting:`, err.message);
  }

  // 7. Conversions API Feedback Loop
  // Immediately feed back to Meta that lead was acknowledged with leadId and creative adId
  const metaPixelId = process.env.META_PIXEL_ID;
  if (metaPixelId) {
    await sendMetaCAPIEvent({
      pixelId: metaPixelId,
      accessToken,
      eventName: 'Lead',
      userPhone: normalizedPhone,
      userEmail: email,
      leadId: leadgenId, // Meta Leadgen ID for 100% Match Rate on Conversion Leads
      customData: {
        formId: leadData.formId,
        leadgenId,
        adId: leadData.adId,
        campaignId: leadData.campaignId
      }
    });
  }

  return {
    customerId: customer._id,
    phone: normalizedPhone,
    name: fullName,
    leadgenId
  };
}
