import { Router, Request, Response } from 'express';
import crypto from 'node:crypto';
import { requireAuth, requireRole } from '../../core/auth/authMiddleware';
import { enforceTenantScope, rejectViewerMutations } from '../../core/auth/enforceTenantScope';
import Tenant, { invalidateTenantCache } from '../../core/tenant/Tenant';
import Customer from '../../core/messaging/Customer';
import { encryptSecret, decryptSecret } from '../../core/security/secretCrypto';
import { processInboundMetaLead } from './leadAdsIngestor';
import { sendMetaCAPIEvent } from './capiConnector';

const router = Router();

function getMetaVerifyToken(): string {
  const configured = (process.env.META_WEBHOOK_VERIFY_TOKEN || '').trim();
  if (configured) return configured;
  return process.env.NODE_ENV === 'production' ? '' : 'tharo_meta_verify_token_secure';
}

/**
 * GET /api/meta-ads/webhook
 * Meta Developer Webhook Handshake Challenge Verification
 */
router.get('/webhook', (req: Request, res: Response) => {
  const mode = req.query['hub.mode'];
  const token = req.query['hub.verify_token'];
  const challenge = req.query['hub.challenge'];
  const expectedToken = getMetaVerifyToken();

  if (expectedToken && mode === 'subscribe' && token === expectedToken) {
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
    const appSecret = (process.env.META_APP_SECRET || '').trim();
    const sigHeader = String(req.headers['x-hub-signature-256'] || '');
    if (process.env.NODE_ENV === 'production' && !appSecret) {
      console.error('[Meta Ads Webhook] META_APP_SECRET not configured in production.');
      return res.status(401).json({ error: 'META_APP_SECRET not configured.' });
    }
    if (appSecret) {
      if (!sigHeader || !sigHeader.startsWith('sha256=')) {
        console.warn('[Meta Ads Webhook] Missing or malformed X-Hub-Signature-256 header.');
        return res.status(401).json({ error: 'Missing or invalid Meta webhook signature.' });
      }
      const rawBody = (req as any).rawBody;
      if (!Buffer.isBuffer(rawBody) || rawBody.length === 0) {
        return res.status(400).json({ error: 'Raw webhook payload missing.' });
      }
      const expected = `sha256=${crypto.createHmac('sha256', appSecret).update(rawBody).digest('hex')}`;
      const expectedBuf = Buffer.from(expected, 'utf8');
      const providedBuf = Buffer.from(sigHeader, 'utf8');
      if (expectedBuf.length !== providedBuf.length || !crypto.timingSafeEqual(expectedBuf, providedBuf)) {
        console.warn('[Meta Ads Webhook] Invalid X-Hub-Signature-256 signature.');
        return res.status(401).json({ error: 'Invalid Meta webhook signature.' });
      }
    }

    const body = req.body;

    if (body.object === 'page') {
      for (const entry of body.entry || []) {
        for (const change of entry.changes || []) {
          if (change.field === 'leadgen') {
            const leadgenId = change.value?.leadgen_id;
            const formId = change.value?.form_id;
            const pageId = change.value?.page_id || entry.id;
            const adAccountId = change.value?.ad_account_id || change.value?.adaccount_id;

            console.log(`[Meta Ads Webhook] Inbound Leadgen Event detected: ${leadgenId} from Page ${pageId}`);

            // Resolve tenant cleanly via pageId / adAccountId before falling back
            let tenant = null;
            const lookupOr: Record<string, any>[] = [];
            if (pageId) {
              const pageIdStr = String(pageId);
              lookupOr.push(
                { 'integrations.metaAds.pageId': pageIdStr },
                { 'channels.wabaId': pageIdStr },
                { 'channels.phoneNumberId': pageIdStr }
              );
            }
            if (adAccountId) {
              lookupOr.push({ 'integrations.metaAds.adAccountId': String(adAccountId) });
            }
            if (lookupOr.length > 0) {
              tenant = await Tenant.findOne({ $or: lookupOr });
            }
            if (!tenant) {
              console.warn(`[Meta Ads Webhook] Dead-lettered unmatched leadgen ${leadgenId} (pageId=${pageId || 'none'}, adAccountId=${adAccountId || 'none'}).`);
              continue;
            }

            const accessToken =
              decryptSecret(tenant?.integrations?.metaAds?.accessToken) ||
              decryptSecret(tenant?.channels?.[0]?.accessToken) ||
              process.env.META_SYSTEM_USER_TOKEN ||
              '';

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
router.post('/capi/event', requireAuth, enforceTenantScope, rejectViewerMutations, async (req: Request, res: Response) => {
  try {
    const {
      eventName,
      userPhone,
      userEmail,
      value,
      currency,
      customData,
      pixelId,
      accessToken,
      testEventCode,
      leadId,
      customerId
    } = req.body;

    if (!eventName || (!userPhone && !customerId)) {
      return res.status(400).json({ error: 'eventName and userPhone or customerId are required.' });
    }

    const tenantId = req.user?.tenantId;
    const tenant = tenantId
      ? await Tenant.findById(tenantId).select('integrations.metaAds').lean()
      : null;
    const tenantMeta = tenant?.integrations?.metaAds;

    let resolvedPhone = userPhone;
    let resolvedEmail = userEmail;
    let resolvedLeadId = leadId;
    const resolvedCustomData = { ...(customData || {}) };

    if (customerId) {
      const customer = await Customer.findOne({
        _id: customerId,
        ...(tenantId ? { tenantId } : {})
      });
      if (customer) {
        if (!resolvedPhone) resolvedPhone = customer.phone;
        if (!resolvedEmail && customer.email) resolvedEmail = customer.email;
        if (!resolvedLeadId && customer.metaLeadId) resolvedLeadId = customer.metaLeadId;
        if (customer.metaAdId && !resolvedCustomData.adId) resolvedCustomData.adId = customer.metaAdId;
        if (customer.metaCampaignId && !resolvedCustomData.campaignId) resolvedCustomData.campaignId = customer.metaCampaignId;
      }
    }

    const isAdminCaller = req.user?.role === 'TENANT_ADMIN' || req.user?.role === 'SUPER_ADMIN';
    const resolvedPixelId =
      (isAdminCaller && typeof pixelId === 'string' && pixelId.trim()) ||
      tenantMeta?.pixelId ||
      process.env.META_PIXEL_ID;
    const resolvedAccessToken =
      (isAdminCaller && typeof accessToken === 'string' && accessToken.trim()) ||
      decryptSecret(tenantMeta?.accessToken) ||
      process.env.META_SYSTEM_USER_TOKEN;
    const resolvedTestEventCode =
      (isAdminCaller && typeof testEventCode === 'string' && testEventCode.trim()) ||
      tenantMeta?.testEventCode ||
      undefined;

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
      testEventCode: resolvedTestEventCode,
      customData: resolvedCustomData
    });

    if (!result.success) {
      const status =
        result.statusCode && result.statusCode >= 400 && result.statusCode < 500 ? 400 : 502;
      return res.status(status).json({
        success: false,
        error: result.error || 'Meta Conversions API rejected the event.',
        result
      });
    }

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
router.get('/config', requireAuth, enforceTenantScope, requireRole('TENANT_ADMIN', 'SUPER_ADMIN'), async (req: Request, res: Response) => {
  try {
    const tenantId = req.user!.tenantId;
    const tenant = tenantId ? await Tenant.findById(tenantId).lean() : null;
    const metaConfig = tenant?.integrations?.metaAds;

    const rawPixelId = metaConfig?.pixelId || process.env.META_PIXEL_ID || '';
    const hasAccessToken = Boolean(
      decryptSecret(metaConfig?.accessToken) || process.env.META_SYSTEM_USER_TOKEN
    );
    const configured = Boolean(rawPixelId && hasAccessToken);
    const publicBackendUrl = (process.env.PUBLIC_BACKEND_URL || 'https://api.tharo.tech').replace(/\/+$/, '');

    return res.json({
      success: true,
      configured,
      enabled: metaConfig?.enabled === false ? false : configured,
      pixelId: rawPixelId ? `${rawPixelId.slice(0, 4)}••••${rawPixelId.slice(-4)}` : '',
      rawPixelId: metaConfig?.pixelId || '',
      testEventCode: metaConfig?.testEventCode || '',
      pageId: metaConfig?.pageId || '',
      adAccountId: metaConfig?.adAccountId || '',
      hasAccessToken,
      webhookUrl: `${publicBackendUrl}/api/meta-ads/webhook`,
      verifyToken: getMetaVerifyToken()
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

/**
 * PUT /api/meta-ads/config
 * Saves merchant Meta Pixel ID and Conversions API System User Access Token
 */
router.put(
  '/config',
  requireAuth,
  enforceTenantScope,
  requireRole('TENANT_ADMIN', 'SUPER_ADMIN'),
  async (req: Request, res: Response) => {
    try {
      const tenantId = req.user!.tenantId;
      if (!tenantId) return res.status(400).json({ error: 'Tenant context required.' });

      const { pixelId, accessToken, testEventCode, pageId, adAccountId, enabled } = req.body;
      const tenant = await Tenant.findById(tenantId);
      if (!tenant) return res.status(404).json({ error: 'Tenant not found.' });

      if (!tenant.integrations) {
        tenant.integrations = {};
      }

      const prev = tenant.integrations.metaAds || { enabled: false };
      const nextPixelId = pixelId !== undefined ? String(pixelId).trim() : prev.pixelId;
      const incomingToken = typeof accessToken === 'string' ? accessToken.trim() : '';
      const nextAccessToken =
        incomingToken && !incomingToken.startsWith('••')
          ? encryptSecret(incomingToken)
          : prev.accessToken;
      const nextTestEventCode =
        testEventCode !== undefined ? String(testEventCode).trim() : prev.testEventCode;
      const nextPageId = pageId !== undefined ? String(pageId).trim() : prev.pageId;
      const nextAdAccountId = adAccountId !== undefined ? String(adAccountId).trim() : prev.adAccountId;

      tenant.integrations.metaAds = {
        enabled:
          enabled !== undefined ? Boolean(enabled) : Boolean(nextPixelId && nextAccessToken),
        pixelId: nextPixelId,
        accessToken: nextAccessToken,
        testEventCode: nextTestEventCode,
        pageId: nextPageId,
        adAccountId: nextAdAccountId
      };

      await tenant.save();
      await invalidateTenantCache(tenant).catch(() => {});

      return res.json({
        success: true,
        message: 'Meta Ads & Conversions API credentials saved successfully.',
        pageId: nextPageId || '',
        adAccountId: nextAdAccountId || ''
      });
    } catch (err: any) {
      return res.status(500).json({ error: err.message });
    }
  }
);

export default router;
