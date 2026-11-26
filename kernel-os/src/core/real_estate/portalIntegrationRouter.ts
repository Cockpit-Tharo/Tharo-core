import crypto from 'crypto';
import { Router, Request, Response } from 'express';
import RealEstateProperty from '../../models/real_estate/RealEstateProperty';
import RealEstateSettings, {
  PortalChannelKey,
  getOrCreateRealEstateSettings
} from '../../models/real_estate/RealEstateSettings';
import {
  PORTAL_KEYS,
  encryptPortalSecret,
  generatePortalPropertiesCsv,
  generatePortalXmlFeed,
  ingestPortalLead,
  resolvePortalKey,
  safeTokenMatch,
  serializePortalConfigDto,
  syncConfiguredPortals,
  validatePublicPullEndpointUrl
} from './portalIntegrationService';
import { resolveTenantId, sanitizeInput } from './realEstateSecurity';

export const publicPortalRouter = Router();
export const authenticatedPortalRouter = Router();

function resolveRequestOrigin(req: Request): string {
  const configured = process.env.PUBLIC_APP_URL || process.env.FRONTEND_URL;
  if (configured && /^https?:\/\//i.test(configured)) {
    return configured.replace(/\/+$/, '');
  }
  const host = req.get('x-forwarded-host') || req.get('host');
  if (!host) return '';
  const proto = (req.get('x-forwarded-proto') || req.protocol || 'http').split(',')[0].trim();
  return `${proto}://${host}`;
}

async function getPortalCountsForTenant(tenantId: string) {
  const [ninetyNineAcres, magicBricks, totalActive] = await Promise.all([
    RealEstateProperty.countDocuments({
      tenantId,
      isPublicHidden: { $ne: true },
      status: { $in: ['Active', 'Under Offer'] },
      'portalSyndication.ninetyNineAcres': true
    }),
    RealEstateProperty.countDocuments({
      tenantId,
      isPublicHidden: { $ne: true },
      status: { $in: ['Active', 'Under Offer'] },
      'portalSyndication.magicBricks': true
    }),
    RealEstateProperty.countDocuments({
      tenantId,
      isPublicHidden: { $ne: true },
      status: { $in: ['Active', 'Under Offer'] }
    })
  ]);
  return { ninetyNineAcres, magicBricks, totalActive };
}

// ── PUBLIC WEBHOOK & XML FEED ROUTES (SECURED BY PER-TENANT SECRETS) ─────────

/**
 * POST /api/real-estate/portals/webhook/:portal
 * Inbound webhook endpoint for 99acres, MagicBricks, Housing.com, or Zapier/Make relays.
 * Secret verified via `?secret=...`, `?token=...`, `x-tharo-webhook-secret`, or `x-webhook-secret`.
 */
publicPortalRouter.post('/portals/webhook/:portal', async (req: Request, res: Response) => {
  try {
    const portalKey = resolvePortalKey(req.params.portal);
    if (!portalKey) {
      return res.status(400).json({
        success: false,
        error: 'Unsupported portal identifier. Use 99acres, magicbricks, or housing.'
      });
    }

    const providedSecret = String(
      req.headers['x-tharo-webhook-secret'] ||
        req.headers['x-webhook-secret'] ||
        req.query.secret ||
        req.query.token ||
        ''
    ).trim();

    if (!providedSecret || providedSecret.length < 16) {
      return res.status(401).json({
        success: false,
        error: 'Missing or invalid webhook secret.'
      });
    }

    const settingsDoc = await RealEstateSettings.findOne({
      'portalIntegrations.webhookSecret': providedSecret
    });

    if (
      !settingsDoc ||
      !safeTokenMatch(settingsDoc.portalIntegrations?.webhookSecret, providedSecret)
    ) {
      return res.status(401).json({
        success: false,
        error: 'Unauthorized webhook secret.'
      });
    }

    const outcome = await ingestPortalLead({
      tenantId: settingsDoc.tenantId,
      portalKey,
      payload: req.body || {}
    });

    return res.status(outcome.deduplicated ? 200 : 201).json({
      success: true,
      deduplicated: outcome.deduplicated,
      leadId: String(outcome.lead._id),
      source: outcome.lead.source,
      assignedAgentName: outcome.lead.assignedAgentName || null
    });
  } catch (error: any) {
    return res.status(400).json({
      success: false,
      error: error?.message || 'Unable to ingest portal lead.'
    });
  }
});

/**
 * GET /api/real-estate/portals/feed/:portal.xml
 * Token-verified outbound XML inventory feed for 99acres / MagicBricks portal ingestion.
 */
publicPortalRouter.get('/portals/feed/:portal.xml', async (req: Request, res: Response) => {
  try {
    const portalParam = String(req.params.portal || 'all').toLowerCase();
    if (!['99acres', 'magicbricks', 'all'].includes(portalParam)) {
      return res.status(400).type('text/plain').send('Unsupported feed portal.');
    }

    const providedToken = String(
      req.headers['x-portal-feed-token'] || req.query.token || ''
    ).trim();

    if (!providedToken || providedToken.length < 16) {
      return res.status(401).type('text/plain').send('Missing or invalid XML feed token.');
    }

    const settingsDoc = await RealEstateSettings.findOne({
      'portalIntegrations.feedToken': providedToken
    });

    if (!settingsDoc || !safeTokenMatch(settingsDoc.portalIntegrations?.feedToken, providedToken)) {
      return res.status(401).type('text/plain').send('Unauthorized XML feed token.');
    }

    const xml = await generatePortalXmlFeed({
      tenantId: settingsDoc.tenantId,
      portalParam,
      baseUrl: resolveRequestOrigin(req)
    });

    return res.status(200).type('application/xml; charset=utf-8').send(xml);
  } catch (error: any) {
    return res
      .status(500)
      .type('text/plain')
      .send(error?.message || 'Failed to generate portal XML feed.');
  }
});

// ── AUTHENTICATED CP / REAL ESTATE PORTAL MANAGEMENT ROUTES ──────────────────

authenticatedPortalRouter.get('/cp/portals/config', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;

    const [settings, syndicatedCounts] = await Promise.all([
      getOrCreateRealEstateSettings(tenantId),
      getPortalCountsForTenant(tenantId)
    ]);

    return res.json({
      success: true,
      config: serializePortalConfigDto(settings.portalIntegrations, {
        origin: resolveRequestOrigin(req),
        syndicatedCounts
      })
    });
  } catch (error: any) {
    return res.status(500).json({ success: false, error: error.message });
  }
});

authenticatedPortalRouter.put('/cp/portals/config', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;

    const safe = sanitizeInput(req.body || {});
    const settings = await getOrCreateRealEstateSettings(tenantId);
    const current = settings.portalIntegrations!;

    if (safe.rotateTokens === true) {
      current.webhookSecret = crypto.randomBytes(20).toString('hex');
      current.feedToken = crypto.randomBytes(20).toString('hex');
    }

    if (safe.defaultVertical === 'broker_os' || safe.defaultVertical === 'developer_os') {
      current.defaultVertical = safe.defaultVertical;
    }

    for (const key of PORTAL_KEYS) {
      const incoming = safe[key];
      if (!incoming || typeof incoming !== 'object') continue;
      const channel = current[key];

      if (typeof incoming.enabled === 'boolean') channel.enabled = incoming.enabled;
      if (typeof incoming.accountId === 'string') {
        channel.accountId = incoming.accountId.trim().slice(0, 120);
      }
      if (typeof incoming.username === 'string') {
        channel.username = incoming.username.trim().slice(0, 120);
      }
      if (typeof incoming.autoAssignRoundRobin === 'boolean') {
        channel.autoAssignRoundRobin = incoming.autoAssignRoundRobin;
      }
      if (typeof incoming.pullEndpointUrl === 'string') {
        channel.pullEndpointUrl = validatePublicPullEndpointUrl(incoming.pullEndpointUrl);
      }

      if (incoming.clearApiKey === true) {
        channel.apiKey = '';
      } else if (typeof incoming.apiKey === 'string' && incoming.apiKey.trim()) {
        channel.apiKey = encryptPortalSecret(incoming.apiKey.trim());
      }

      if (incoming.clearApiSecret === true) {
        channel.apiSecret = '';
      } else if (typeof incoming.apiSecret === 'string' && incoming.apiSecret.trim()) {
        channel.apiSecret = encryptPortalSecret(incoming.apiSecret.trim());
      }
    }

    settings.markModified('portalIntegrations');
    await settings.save();

    const syndicatedCounts = await getPortalCountsForTenant(tenantId);
    return res.json({
      success: true,
      config: serializePortalConfigDto(settings.portalIntegrations, {
        origin: resolveRequestOrigin(req),
        syndicatedCounts
      })
    });
  } catch (error: any) {
    return res.status(400).json({ success: false, error: error.message });
  }
});

authenticatedPortalRouter.post('/cp/portals/sync', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;

    const rawPortal = typeof req.body?.portal === 'string' ? req.body.portal : 'all';
    const targetPortal: PortalChannelKey | 'all' =
      rawPortal === 'all' ? 'all' : resolvePortalKey(rawPortal) || 'all';

    const results = await syncConfiguredPortals({
      tenantId,
      targetPortal
    });

    const [settings, syndicatedCounts] = await Promise.all([
      getOrCreateRealEstateSettings(tenantId),
      getPortalCountsForTenant(tenantId)
    ]);

    return res.json({
      success: true,
      results,
      config: serializePortalConfigDto(settings.portalIntegrations, {
        origin: resolveRequestOrigin(req),
        syndicatedCounts
      })
    });
  } catch (error: any) {
    return res.status(500).json({ success: false, error: error.message });
  }
});

authenticatedPortalRouter.post('/cp/portals/test-webhook', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;

    const safe = sanitizeInput(req.body || {});
    const portalKey = resolvePortalKey(safe.portal) || 'ninetyNineAcres';

    const outcome = await ingestPortalLead({
      tenantId,
      portalKey,
      payload: {
        name: safe.name || 'Test Portal Buyer',
        phone: safe.phone || '+919820012345',
        email: safe.email || 'test.buyer@example.com',
        project: safe.project || 'Crestview Seafront Residences',
        locality: safe.locality || 'Worli',
        city: safe.city || 'Mumbai',
        budgetMax: safe.budgetMax || 32500000,
        notes: safe.notes || `Simulated ${portalKey} webhook inquiry check.`
      },
      actorLabel: 'Tharo Portal Connection Tester'
    });

    const [settings, syndicatedCounts] = await Promise.all([
      getOrCreateRealEstateSettings(tenantId),
      getPortalCountsForTenant(tenantId)
    ]);

    return res.status(outcome.deduplicated ? 200 : 201).json({
      success: true,
      deduplicated: outcome.deduplicated,
      lead: outcome.lead,
      config: serializePortalConfigDto(settings.portalIntegrations, {
        origin: resolveRequestOrigin(req),
        syndicatedCounts
      })
    });
  } catch (error: any) {
    return res.status(400).json({ success: false, error: error.message });
  }
});

authenticatedPortalRouter.get('/cp/portals/export.csv', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;

    const portalParam = typeof req.query.portal === 'string' ? req.query.portal : 'all';
    const { csv } = await generatePortalPropertiesCsv({ tenantId, portalParam });

    const safeSuffix = ['99acres', 'magicbricks', 'all'].includes(portalParam.toLowerCase())
      ? portalParam.toLowerCase()
      : 'all';

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="tharo-portals-${safeSuffix}-${new Date().toISOString().slice(0, 10)}.csv"`
    );
    return res.status(200).send(csv);
  } catch (error: any) {
    return res.status(500).json({ success: false, error: error.message });
  }
});
