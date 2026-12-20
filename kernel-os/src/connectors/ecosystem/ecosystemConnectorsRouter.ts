import { Router, Request, Response } from 'express';
import axios from 'axios';
import Tenant from '../../core/tenant/Tenant';
import Customer from '../../core/messaging/Customer';
import { requireAuth, requireRole } from '../../core/auth/authMiddleware';
import { enforceTenantScope } from '../../core/auth/enforceTenantScope';
import { encryptSecret, decryptSecret } from '../../core/security/secretCrypto';
import { isSafeExternalWebhookUrl, assertSafeWebhookDns } from '../../core/automation/workflowValidator';
import { safeAxiosRequest } from '../../core/security/safeHttpClient';
import { triggerWorkflowsForEvent } from '../../core/automation/workflowEngine';
import SalonInvoice from '../../models/salon/SalonInvoice';
import { getOrCreateSalonSettings } from '../../core/salon/salonHelpers';
import { loadSalonTenantCapabilities, resolveSalonPersonaContext } from '../../core/salon/salonTierAndRoleGuards';

const router = Router();
router.use(requireAuth);
router.use(enforceTenantScope);

async function resolveTenant(req: Request) {
  const tenantId =
    req.user?.role === 'SUPER_ADMIN'
      ? (req.query.tenantId || req.body?.tenantId || req.user?.tenantId)
      : req.user?.tenantId;
  if (!tenantId) return null;
  return Tenant.findById(tenantId);
}

function escapeXml(raw: unknown): string {
  return String(raw ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

// ── GET /api/connectors/ecosystem ────────────────────────────────────────────
router.get('/', async (req: Request, res: Response) => {
  try {
    const tenant = await resolveTenant(req);
    if (!tenant) return res.status(404).json({ error: 'Tenant not found.' });

    const ec = (tenant as any).ecosystemConnectors || {};
    return res.status(200).json({
      googleSheets: {
        enabled: Boolean(ec.googleSheets?.enabled),
        spreadsheetId: ec.googleSheets?.spreadsheetId || '',
        sheetName: ec.googleSheets?.sheetName || 'Leads',
        serviceAccountEmail: ec.googleSheets?.serviceAccountEmail || '',
        webhookUrl: ec.googleSheets?.webhookUrl || '',
        hasCredentials: Boolean(ec.googleSheets?.privateKeyEnc),
        lastSyncedAt: ec.googleSheets?.lastSyncedAt || null,
      },
      metaCatalog: {
        enabled: Boolean(ec.metaCatalog?.enabled),
        catalogId: ec.metaCatalog?.catalogId || '',
        itemCount: Number(ec.metaCatalog?.itemCount || 0),
        lastSyncedAt: ec.metaCatalog?.lastSyncedAt || null,
      },
      tally: {
        enabled: Boolean(ec.tally?.enabled),
        companyName: ec.tally?.companyName || tenant.name || '',
        gstin: ec.tally?.gstin || '',
      },
      googleCalendar: {
        enabled: Boolean(ec.googleCalendar?.enabled),
        calendarId: ec.googleCalendar?.calendarId || '',
      },
      googleReviews: {
        enabled: Boolean(ec.googleReviews?.enabled),
        placeId: ec.googleReviews?.placeId || '',
        reviewUrl: ec.googleReviews?.reviewUrl || '',
      },
      zapierPabbly: {
        enabled: Boolean(ec.zapierPabbly?.enabled),
        inboundHookUrl: ec.zapierPabbly?.inboundHookUrl || '',
      },
      shopify: {
        optInEnabled: Boolean(ec.shopify?.optInEnabled),
        shopDomain: ec.shopify?.shopDomain || '',
        hasToken: Boolean(ec.shopify?.accessTokenEnc),
      },
      woocommerce: {
        optInEnabled: Boolean(ec.woocommerce?.optInEnabled),
        storeUrl: ec.woocommerce?.storeUrl || '',
        hasCredentials: Boolean(ec.woocommerce?.consumerKeyEnc && ec.woocommerce?.consumerSecretEnc),
      },
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// ── PUT /api/connectors/ecosystem/google-sheets (Flagship 2-Way Sheets) ─────
router.put('/google-sheets', requireRole('TENANT_ADMIN', 'SUPER_ADMIN'), async (req: Request, res: Response) => {
  try {
    const tenant = await resolveTenant(req);
    if (!tenant) return res.status(404).json({ error: 'Tenant not found.' });

    const webhookUrl = String(req.body?.webhookUrl || '').trim();
    if (webhookUrl && !isSafeExternalWebhookUrl(webhookUrl)) {
      return res.status(400).json({ error: 'webhookUrl must be a safe public HTTPS URL.' });
    }

    const existing = (tenant as any).ecosystemConnectors?.googleSheets || {};
    const rawKey = typeof req.body?.privateKey === 'string' ? req.body.privateKey.trim() : '';

    if (!(tenant as any).ecosystemConnectors) (tenant as any).ecosystemConnectors = {};
    (tenant as any).ecosystemConnectors.googleSheets = {
      enabled: req.body?.enabled !== undefined ? Boolean(req.body.enabled) : true,
      spreadsheetId: String(req.body?.spreadsheetId ?? existing.spreadsheetId ?? '').trim(),
      sheetName: String(req.body?.sheetName ?? existing.sheetName ?? 'Leads').trim() || 'Leads',
      serviceAccountEmail: String(req.body?.serviceAccountEmail ?? existing.serviceAccountEmail ?? '').trim(),
      privateKeyEnc: rawKey ? encryptSecret(rawKey) : existing.privateKeyEnc,
      webhookUrl,
      lastSyncedAt: new Date(),
    };
    tenant.markModified('ecosystemConnectors');
    await tenant.save();

    return res.status(200).json({
      success: true,
      googleSheets: {
        enabled: (tenant as any).ecosystemConnectors.googleSheets.enabled,
        spreadsheetId: (tenant as any).ecosystemConnectors.googleSheets.spreadsheetId,
        sheetName: (tenant as any).ecosystemConnectors.googleSheets.sheetName,
        serviceAccountEmail: (tenant as any).ecosystemConnectors.googleSheets.serviceAccountEmail,
        webhookUrl: (tenant as any).ecosystemConnectors.googleSheets.webhookUrl,
        hasCredentials: Boolean((tenant as any).ecosystemConnectors.googleSheets.privateKeyEnc),
      },
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

router.post('/google-sheets/test', requireRole('TENANT_ADMIN', 'SUPER_ADMIN'), async (req: Request, res: Response) => {
  try {
    const tenant = await resolveTenant(req);
    if (!tenant) return res.status(404).json({ error: 'Tenant not found.' });
    const gs = (tenant as any).ecosystemConnectors?.googleSheets;
    if (!gs?.spreadsheetId && !gs?.webhookUrl) {
      return res.status(400).json({ error: 'Configure spreadsheetId or Apps Script webhookUrl first.' });
    }
    if (gs.webhookUrl) {
      await assertSafeWebhookDns(gs.webhookUrl);
      try {
        const pingRes = await safeAxiosRequest(gs.webhookUrl, {
          method: 'POST',
          data: { action: 'ping', sheetName: gs.sheetName || 'Leads', tenantId: tenant._id.toString() },
          timeout: 6000,
          allowHttp: process.env.NODE_ENV !== 'production',
        });
        const statusNum = Number((pingRes as any)?.status || 200);
        if (statusNum < 200 || statusNum >= 300) {
          return res.status(502).json({
            ok: false,
            success: false,
            error: `Google Sheets webhook returned HTTP ${statusNum}.`,
          });
        }
      } catch (pingErr: any) {
        return res.status(502).json({
          ok: false,
          success: false,
          error: pingErr?.message || 'Google Sheets webhook connectivity check failed.',
        });
      }
    }
    return res.status(200).json({
      ok: true,
      spreadsheetId: gs.spreadsheetId || null,
      hasPrivateKey: Boolean(gs.privateKeyEnc && decryptSecret(gs.privateKeyEnc)),
    });
  } catch (err: any) {
    return res.status(400).json({ error: err.message });
  }
});

router.post('/google-sheets/rows', requireRole('TENANT_ADMIN', 'SUPER_ADMIN', 'AGENT'), async (req: Request, res: Response) => {
  try {
    const tenant = await resolveTenant(req);
    if (!tenant) return res.status(404).json({ error: 'Tenant not found.' });
    const gs = (tenant as any).ecosystemConnectors?.googleSheets;
    const operation = String(req.body?.operation || 'append_row');
    const row = req.body?.row && typeof req.body.row === 'object' ? req.body.row : {};

    if (gs?.webhookUrl && isSafeExternalWebhookUrl(gs.webhookUrl)) {
      await assertSafeWebhookDns(gs.webhookUrl);
      await safeAxiosRequest(gs.webhookUrl, {
        method: 'POST',
        data: { operation, sheetName: gs.sheetName || 'Leads', row },
        timeout: 6000,
        allowHttp: process.env.NODE_ENV !== 'production',
      }).catch(() => {});
    }

    if (operation === 'trigger_new_row' && row.phone) {
      const cust = await Customer.findOne({ tenantId: tenant._id, phone: String(row.phone), isDeleted: { $ne: true } });
      if (cust) {
        void triggerWorkflowsForEvent(tenant._id.toString(), 'google_sheets_row', cust, {
          spreadsheetId: gs?.spreadsheetId || '',
          sheetName: gs?.sheetName || 'Leads',
          row,
        });
      }
    }

    return res.status(200).json({ ok: true, operation, sheetName: gs?.sheetName || 'Leads', row });
  } catch (err: any) {
    return res.status(400).json({ error: err.message });
  }
});

// ── META COMMERCE CATALOG ────────────────────────────────────────────────────
router.put('/meta-catalog', requireRole('TENANT_ADMIN', 'SUPER_ADMIN'), async (req: Request, res: Response) => {
  try {
    const tenant = await resolveTenant(req);
    if (!tenant) return res.status(404).json({ error: 'Tenant not found.' });
    if (!(tenant as any).ecosystemConnectors) (tenant as any).ecosystemConnectors = {};
    (tenant as any).ecosystemConnectors.metaCatalog = {
      enabled: req.body?.enabled !== undefined ? Boolean(req.body.enabled) : true,
      catalogId: String(req.body?.catalogId || '').trim(),
      itemCount: Number(req.body?.itemCount || 0),
      lastSyncedAt: new Date(),
    };
    tenant.markModified('ecosystemConnectors');
    await tenant.save();
    return res.status(200).json({ success: true, metaCatalog: (tenant as any).ecosystemConnectors.metaCatalog });
  } catch (err: any) {
    return res.status(400).json({ error: err.message });
  }
});

// ── TALLY PRIME GST XML VOUCHER EXPORT ───────────────────────────────────────
async function assertSalonErpAllowed(tenant: any, res: Response): Promise<boolean> {
  if (!tenant || String(tenant.vertical || '').toLowerCase() !== 'salon') return true;
  const caps = await loadSalonTenantCapabilities(String(tenant._id));
  if (!caps.features.erpWebhooksAndCapiConnectors) {
    res.status(403).json({
      success: false,
      code: 'PLAN_UPGRADE_REQUIRED',
      feature: 'erpWebhooksAndCapiConnectors',
      currentTier: caps.id,
      requiredTier: 'ultra',
      error: 'ERP, Tally, Zapier & Commerce connectors require Salon Ultra.',
    });
    return false;
  }
  return true;
}

router.put('/tally', requireRole('TENANT_ADMIN', 'SUPER_ADMIN'), async (req: Request, res: Response) => {
  try {
    const tenantCheck = await resolveTenant(req);
    if (tenantCheck && !(await assertSalonErpAllowed(tenantCheck, res))) return;
    const tenant = await resolveTenant(req);
    if (!tenant) return res.status(404).json({ error: 'Tenant not found.' });
    if (!(tenant as any).ecosystemConnectors) (tenant as any).ecosystemConnectors = {};
    (tenant as any).ecosystemConnectors.tally = {
      enabled: req.body?.enabled !== undefined ? Boolean(req.body.enabled) : true,
      companyName: String(req.body?.companyName || tenant.name || '').trim(),
      gstin: String(req.body?.gstin || '').trim().toUpperCase(),
    };
    tenant.markModified('ecosystemConnectors');
    await tenant.save();
    return res.status(200).json({ success: true, tally: (tenant as any).ecosystemConnectors.tally });
  } catch (err: any) {
    return res.status(400).json({ error: err.message });
  }
});

router.get('/tally/export', async (req: Request, res: Response) => {
  try {
    const roleUpper = String((req as any).user?.role || '').toUpperCase();
    const isAdminOrMgr = ['TENANT_ADMIN', 'MANAGER', 'SUPER_ADMIN'].includes(roleUpper);
    if (!isAdminOrMgr) {
      const personaCtx = await resolveSalonPersonaContext(req);
      if (!(personaCtx.isExplicitPersona && personaCtx.persona === 'accountant')) {
        return res.status(403).json({
          error: 'Tally XML export requires Admin, Manager, or Accountant authorization.',
        });
      }
    }
    const tenant = await resolveTenant(req);
    if (!tenant) return res.status(404).json({ error: 'Tenant not found.' });
    if (String((tenant as any).vertical || '').toLowerCase() === 'salon') {
      const caps = await loadSalonTenantCapabilities(String(tenant._id));
      if (!caps.features.erpWebhooksAndCapiConnectors) {
        return res.status(403).json({
          success: false,
          code: 'PLAN_UPGRADE_REQUIRED',
          feature: 'erpWebhooksAndCapiConnectors',
          currentTier: caps.id,
          requiredTier: 'ultra',
          error: 'Tally XML & ERP accounting exports require Salon Ultra.',
        });
      }
    }
    const companyName = (tenant as any).ecosystemConnectors?.tally?.companyName || tenant.name || 'Tharo Business';

    const invoices = await SalonInvoice.find({ tenantId: tenant._id.toString() })
      .sort({ createdAt: -1 })
      .limit(200)
      .lean();

    const vouchersXml = invoices
      .map((inv: any, idx: number) => {
        const dt = new Date(inv.createdAt || Date.now());
        const ymd = `${dt.getFullYear()}${String(dt.getMonth() + 1).padStart(2, '0')}${String(dt.getDate()).padStart(2, '0')}`;
        const total = Number(inv.totalAmount || inv.grandTotal || inv.amount || 0).toFixed(2);
        const party = escapeXml(inv.clientName || inv.customerName || 'Walk-in Client');
        const vNo = escapeXml(inv.invoiceNumber || `TH-${idx + 1}`);
        return `<TALLYMESSAGE xmlns:UDF="TallyUDF"><VOUCHER VCHTYPE="Sales" ACTION="Create"><DATE>${ymd}</DATE><VOUCHERNUMBER>${vNo}</VOUCHERNUMBER><PARTYLEDGERNAME>${party}</PARTYLEDGERNAME><NARRATION>WhatsApp / POS GST Invoice ${vNo}</NARRATION><ALLLEDGERENTRIES.LIST><LEDGERNAME>${party}</LEDGERNAME><ISDEEMEDPOSITIVE>Yes</ISDEEMEDPOSITIVE><AMOUNT>-${total}</AMOUNT></ALLLEDGERENTRIES.LIST><ALLLEDGERENTRIES.LIST><LEDGERNAME>Sales GST</LEDGERNAME><ISDEEMEDPOSITIVE>No</ISDEEMEDPOSITIVE><AMOUNT>${total}</AMOUNT></ALLLEDGERENTRIES.LIST></VOUCHER></TALLYMESSAGE>`;
      })
      .join('\n');

    const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<ENVELOPE>\n  <HEADER><TALLYREQUEST>Import Data</TALLYREQUEST></HEADER>\n  <BODY>\n    <IMPORTDATA>\n      <REQUESTDESC><REPORTNAME>Vouchers</REPORTNAME><STATICVARIABLES><SVCURRENTCOMPANY>${escapeXml(companyName)}</SVCURRENTCOMPANY></STATICVARIABLES></REQUESTDESC>\n      <REQUESTDATA>\n${vouchersXml}\n      </REQUESTDATA>\n    </IMPORTDATA>\n  </BODY>\n</ENVELOPE>`;

    res.setHeader('Content-Type', 'application/xml; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="tally-gst-${tenant.slug}.xml"`);
    return res.status(200).send(xml);
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// ── GOOGLE CALENDAR, REVIEWS & ZAPIER / PABBLY ───────────────────────────────
router.put('/google-calendar', requireRole('TENANT_ADMIN', 'SUPER_ADMIN'), async (req: Request, res: Response) => {
  try {
    const tenantCheck = await resolveTenant(req);
    if (tenantCheck && !(await assertSalonErpAllowed(tenantCheck, res))) return;
    const tenant = await resolveTenant(req);
    if (!tenant) return res.status(404).json({ error: 'Tenant not found.' });
    if (!(tenant as any).ecosystemConnectors) (tenant as any).ecosystemConnectors = {};
    (tenant as any).ecosystemConnectors.googleCalendar = {
      enabled: Boolean(req.body?.enabled),
      calendarId: String(req.body?.calendarId || '').trim(),
    };
    tenant.markModified('ecosystemConnectors');
    await tenant.save();
    return res.status(200).json({ success: true, googleCalendar: (tenant as any).ecosystemConnectors.googleCalendar });
  } catch (err: any) {
    return res.status(400).json({ error: err.message });
  }
});

router.put('/google-reviews', requireRole('TENANT_ADMIN', 'SUPER_ADMIN'), async (req: Request, res: Response) => {
  try {
    const tenant = await resolveTenant(req);
    if (!tenant) return res.status(404).json({ error: 'Tenant not found.' });
    const reviewUrl = String(req.body?.reviewUrl || '').trim();
    if (reviewUrl && !isSafeExternalWebhookUrl(reviewUrl)) {
      return res.status(400).json({ error: 'reviewUrl must be a valid https:// URL.' });
    }
    if (!(tenant as any).ecosystemConnectors) (tenant as any).ecosystemConnectors = {};
    (tenant as any).ecosystemConnectors.googleReviews = {
      enabled: Boolean(req.body?.enabled),
      placeId: String(req.body?.placeId || '').trim(),
      reviewUrl,
    };
    tenant.markModified('ecosystemConnectors');
    await tenant.save();
    if (String((tenant as any).vertical || '').toLowerCase() === 'salon') {
      try {
        const salonSettings = await getOrCreateSalonSettings(tenant._id.toString(), 'main');
        salonSettings.googleProfile = {
          businessName: salonSettings.googleProfile?.businessName || salonSettings.branchName || tenant.name,
          placeId: String(req.body?.placeId || salonSettings.googleProfile?.placeId || '').trim(),
          rating: salonSettings.googleProfile?.rating ?? 0,
          reviewCount: salonSettings.googleProfile?.reviewCount ?? 0,
          directCount: salonSettings.googleProfile?.directCount ?? 0,
          mapsUrl: salonSettings.googleProfile?.mapsUrl || '',
          reviewUrl,
          lastSyncedAt: new Date(),
        };
        await salonSettings.save();
      } catch {
        // Non-blocking Salon settings sync
      }
    }
    return res.status(200).json({ success: true, googleReviews: (tenant as any).ecosystemConnectors.googleReviews });
  } catch (err: any) {
    return res.status(400).json({ error: err.message });
  }
});

router.put('/zapier-pabbly', requireRole('TENANT_ADMIN', 'SUPER_ADMIN'), async (req: Request, res: Response) => {
  try {
    const tenantCheck = await resolveTenant(req);
    if (tenantCheck && !(await assertSalonErpAllowed(tenantCheck, res))) return;
    const tenant = await resolveTenant(req);
    if (!tenant) return res.status(404).json({ error: 'Tenant not found.' });
    const inboundHookUrl = String(req.body?.inboundHookUrl || '').trim();
    if (inboundHookUrl && !isSafeExternalWebhookUrl(inboundHookUrl)) {
      return res.status(400).json({ error: 'inboundHookUrl must be a safe public HTTPS URL.' });
    }
    if (!(tenant as any).ecosystemConnectors) (tenant as any).ecosystemConnectors = {};
    (tenant as any).ecosystemConnectors.zapierPabbly = {
      enabled: Boolean(req.body?.enabled),
      inboundHookUrl,
    };
    tenant.markModified('ecosystemConnectors');
    await tenant.save();
    return res.status(200).json({ success: true, zapierPabbly: (tenant as any).ecosystemConnectors.zapierPabbly });
  } catch (err: any) {
    return res.status(400).json({ error: err.message });
  }
});

// ── OPT-IN STOREFRONTS (DISABLED BY DEFAULT): SHOPIFY & WOOCOMMERCE ─────────
router.put('/opt-in/shopify', requireRole('TENANT_ADMIN', 'SUPER_ADMIN'), async (req: Request, res: Response) => {
  try {
    const tenantCheck = await resolveTenant(req);
    if (tenantCheck && !(await assertSalonErpAllowed(tenantCheck, res))) return;
    const tenant = await resolveTenant(req);
    if (!tenant) return res.status(404).json({ error: 'Tenant not found.' });
    if (!(tenant as any).ecosystemConnectors) (tenant as any).ecosystemConnectors = {};
    const existing = (tenant as any).ecosystemConnectors.shopify || {};
    const rawToken = typeof req.body?.accessToken === 'string' ? req.body.accessToken.trim() : '';
    (tenant as any).ecosystemConnectors.shopify = {
      optInEnabled: Boolean(req.body?.optInEnabled),
      shopDomain: String(req.body?.shopDomain ?? existing.shopDomain ?? '').trim(),
      accessTokenEnc: rawToken ? encryptSecret(rawToken) : existing.accessTokenEnc,
    };
    tenant.markModified('ecosystemConnectors');
    await tenant.save();
    return res.status(200).json({
      success: true,
      shopify: {
        optInEnabled: (tenant as any).ecosystemConnectors.shopify.optInEnabled,
        shopDomain: (tenant as any).ecosystemConnectors.shopify.shopDomain,
        hasToken: Boolean((tenant as any).ecosystemConnectors.shopify.accessTokenEnc),
      },
    });
  } catch (err: any) {
    return res.status(400).json({ error: err.message });
  }
});

router.put('/opt-in/woocommerce', requireRole('TENANT_ADMIN', 'SUPER_ADMIN'), async (req: Request, res: Response) => {
  try {
    const tenantCheck = await resolveTenant(req);
    if (tenantCheck && !(await assertSalonErpAllowed(tenantCheck, res))) return;
    const tenant = await resolveTenant(req);
    if (!tenant) return res.status(404).json({ error: 'Tenant not found.' });
    if (!(tenant as any).ecosystemConnectors) (tenant as any).ecosystemConnectors = {};
    const existing = (tenant as any).ecosystemConnectors.woocommerce || {};
    const storeUrl = String(req.body?.storeUrl ?? existing.storeUrl ?? '').trim();
    if (storeUrl && !isSafeExternalWebhookUrl(storeUrl)) {
      return res.status(400).json({ error: 'storeUrl must be a safe public HTTPS URL.' });
    }
    const ck = typeof req.body?.consumerKey === 'string' ? req.body.consumerKey.trim() : '';
    const cs = typeof req.body?.consumerSecret === 'string' ? req.body.consumerSecret.trim() : '';
    (tenant as any).ecosystemConnectors.woocommerce = {
      optInEnabled: Boolean(req.body?.optInEnabled),
      storeUrl,
      consumerKeyEnc: ck ? encryptSecret(ck) : existing.consumerKeyEnc,
      consumerSecretEnc: cs ? encryptSecret(cs) : existing.consumerSecretEnc,
    };
    tenant.markModified('ecosystemConnectors');
    await tenant.save();
    return res.status(200).json({
      success: true,
      woocommerce: {
        optInEnabled: (tenant as any).ecosystemConnectors.woocommerce.optInEnabled,
        storeUrl,
        hasCredentials: Boolean(
          (tenant as any).ecosystemConnectors.woocommerce.consumerKeyEnc &&
          (tenant as any).ecosystemConnectors.woocommerce.consumerSecretEnc
        ),
      },
    });
  } catch (err: any) {
    return res.status(400).json({ error: err.message });
  }
});

export default router;
