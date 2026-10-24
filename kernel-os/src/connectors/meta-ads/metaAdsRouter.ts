import { Router, Request, Response } from 'express';
import { requireAuth } from '../../core/auth/authMiddleware';
import Tenant from '../../core/tenant/Tenant';
import Customer from '../../core/messaging/Customer';
import { processInboundMetaLead } from './leadAdsIngestor';
import { sendMetaCAPIEvent, IMetaCAPIEventOptions } from './capiConnector';

const router = Router();
const META_VERIFY_TOKEN = process.env.META_WEBHOOK_VERIFY_TOKEN || 'tharo_meta_verify_token_secure';

/**
 * GET /api/meta-ads/webhook
 * Meta Developer Webhook Handshake Challenge Verification
 */
router.get('/webhook', (req: Request, res: Response) => {
  const mode = req.query['hub.mode'];
  const token = req.query['hub.verify_token'];
  const challenge = req.query['hub.challenge'];

  if (mode === 'subscribe' && token === META_VERIFY_TOKEN) {
    console.log('[Meta Ads Webhook] Challenge verified successfully.');
    return res.status(200).send(challenge);
  }

  console.warn('[Meta Ads Webhook] Handshake verification failed: Token mismatch.');
  return res.sendStatus(403);
});

/**
 * POST /api/meta-ads/webhook
 * Ingests inbound Facebook & Instagram Lead Ads events (leadgen).
 */
router.post('/webhook', async (req: Request, res: Response) => {
  try {
    const body = req.body;

    if (body.object === 'page') {
      for (const entry of body.entry || []) {
        for (const change of entry.changes || []) {
          if (change.field === 'leadgen') {
            const leadgenId = change.value?.leadgen_id;
            const formId = change.value?.form_id;
            const pageId = change.value?.page_id;

            console.log(`[Meta Ads Webhook] Inbound Leadgen Event detected: ${leadgenId} from Page ${pageId}`);

            // Find tenant matching this page or system user token
            const tenant = await Tenant.findOne({ 'channels.0': { $exists: true } });
            const accessToken = tenant?.channels?.[0]?.accessToken || process.env.META_SYSTEM_USER_TOKEN || '';

            if (leadgenId && accessToken) {
              await processInboundMetaLead({
                leadgenId,
                formId,
                pageId,
                accessToken,
                tenantId: tenant?._id.toString()
              });
            }
          }
        }
      }
    }

    // Always acknowledge 200 OK to Meta immediately
    return res.status(200).send('EVENT_RECEIVED');
  } catch (err: any) {
    console.error('[Meta Ads Webhook Error]:', err.message);
    return res.status(200).send('EVENT_RECEIVED');
  }
});

/**
 * POST /api/meta-ads/capi/event
 * Allows frontend or vertical adapters to dispatch down-funnel offline conversion milestones.
 */
router.post('/capi/event', requireAuth, async (req: Request, res: Response) => {
  try {
    const { eventName, userPhone, userEmail, value, currency, customData, pixelId, accessToken, leadId, customerId } = req.body;

    if (!eventName || (!userPhone && !customerId)) {
      return res.status(400).json({ error: 'eventName and userPhone or customerId are required.' });
    }

    let resolvedPhone = userPhone;
    let resolvedEmail = userEmail;
    let resolvedLeadId = leadId;
    const resolvedCustomData = { ...(customData || {}) };

    if (customerId) {
      const customer = await Customer.findById(customerId);
      if (customer) {
        if (!resolvedPhone) resolvedPhone = customer.phone;
        if (!resolvedEmail && customer.email) resolvedEmail = customer.email;
        if (!resolvedLeadId && customer.metaLeadId) resolvedLeadId = customer.metaLeadId;
        if (customer.metaAdId && !resolvedCustomData.adId) resolvedCustomData.adId = customer.metaAdId;
        if (customer.metaCampaignId && !resolvedCustomData.campaignId) resolvedCustomData.campaignId = customer.metaCampaignId;
      }
    }

    const resolvedPixelId = pixelId || process.env.META_PIXEL_ID;
    const resolvedAccessToken = accessToken || process.env.META_SYSTEM_USER_TOKEN;

    if (!resolvedPixelId || !resolvedAccessToken) {
      return res.status(400).json({ error: 'Meta Pixel ID or Access Token is missing.' });
    }

    const result = await sendMetaCAPIEvent({
      pixelId: resolvedPixelId,
      accessToken: resolvedAccessToken,
      eventName,
      userPhone: resolvedPhone,
      userEmail: resolvedEmail,
      leadId: resolvedLeadId,
      value: value || 0,
      currency: currency || 'INR',
      customData: resolvedCustomData
    });

    return res.json({
      success: true,
      result
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

/**
 * GET /api/meta-ads/config
 * Returns current Meta Ads / CAPI integration status
 */
router.get('/config', requireAuth, async (req: Request, res: Response) => {
  try {
    const tenantId = req.user!.tenantId;
    const tenant = tenantId ? await Tenant.findById(tenantId) : null;
    const metaConfig = tenant?.integrations?.metaAds;

    const pixelId = metaConfig?.pixelId || process.env.META_PIXEL_ID || '';
    const hasToken = Boolean(metaConfig?.accessToken || process.env.META_SYSTEM_USER_TOKEN);

    return res.json({
      success: true,
      configured: Boolean(pixelId && hasToken),
      pixelId: pixelId ? `${pixelId.slice(0, 4)}••••${pixelId.slice(-4)}` : '',
      testEventCode: metaConfig?.testEventCode || '',
      webhookUrl: 'https://api.tharo.tech/api/meta-ads/webhook',
      verifyToken: 'tharo_meta_verify_token_secure'
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

/**
 * PUT /api/meta-ads/config
 * Saves merchant Meta Pixel ID and Conversions API System User Access Token
 */
router.put('/config', requireAuth, async (req: Request, res: Response) => {
  try {
    const tenantId = req.user!.tenantId;
    if (!tenantId) return res.status(400).json({ error: 'Tenant context required.' });

    const { pixelId, accessToken, testEventCode } = req.body;
    const tenant = await Tenant.findById(tenantId);
    if (!tenant) return res.status(404).json({ error: 'Tenant not found.' });

    if (!tenant.integrations) {
      tenant.integrations = {};
    }

    tenant.integrations.metaAds = {
      enabled: Boolean(pixelId && accessToken),
      pixelId: pixelId?.trim(),
      accessToken: accessToken?.trim(),
      testEventCode: testEventCode?.trim()
    };

    await tenant.save();

    return res.json({
      success: true,
      message: 'Meta Ads & Conversions API credentials saved successfully.'
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

export default router;
