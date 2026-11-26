import express from 'express';
import http from 'http';
import axios from 'axios';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import realEstateRouter from '../core/real_estate/realEstateRouter';
import Tenant from '../core/tenant/Tenant';
import User from '../core/auth/User';
import RealEstateProperty from '../models/real_estate/RealEstateProperty';
import RealEstateLead from '../models/real_estate/RealEstateLead';
import RealEstateSettings from '../models/real_estate/RealEstateSettings';
import { signAccessToken } from '../core/auth/authService';
import { syncConfiguredPortals } from '../core/real_estate/portalIntegrationService';

async function runPortalIntegrationTests() {
  console.log('=== STARTING REAL ESTATE PORTAL INTEGRATION TESTS ===\n');
  let passed = 0;
  let failed = 0;

  const assert = (condition: boolean, msg: string) => {
    if (condition) {
      console.log(`  [PASS]: ${msg}`);
      passed++;
    } else {
      console.error(`  [FAIL]: ${msg}`);
      failed++;
    }
  };

  let mongod: MongoMemoryServer | null = null;
  let server: http.Server | null = null;
  let mockPortalServer: http.Server | null = null;

  try {
    mongod = await MongoMemoryServer.create();
    await mongoose.connect(mongod.getUri());

    const tenantA = await Tenant.create({
      name: 'Apex Homes Mumbai',
      slug: 'apex-homes-mumbai',
      vertical: 'real_estate',
      planTier: 'enterprise',
      billingStatus: 'active'
    });

    const tenantB = await Tenant.create({
      name: 'Other Realty Pune',
      slug: 'other-realty-pune',
      vertical: 'real_estate',
      planTier: 'enterprise',
      billingStatus: 'active'
    });

    await User.create({
      tenantId: tenantA._id,
      name: 'Riya Deshmukh',
      email: 'riya@apexhomes.in',
      passwordHash: 'test-hash-not-used',
      role: 'AGENT',
      isActive: true,
      isOnline: true
    });

    const tokenA = signAccessToken({
      userId: 'user_portal_a',
      role: 'TENANT_ADMIN',
      tenantId: tenantA._id.toString(),
      email: 'admin@apexhomes.in'
    });

    const tokenB = signAccessToken({
      userId: 'user_portal_b',
      role: 'TENANT_ADMIN',
      tenantId: tenantB._id.toString(),
      email: 'admin@otherrealty.in'
    });

    const app = express();
    app.use(express.json());
    app.use(express.urlencoded({ extended: true }));
    app.use('/api/real-estate', realEstateRouter);

    await new Promise<void>((resolve) => {
      server = app.listen(0, () => resolve());
    });
    const addr = server!.address() as { port: number };
    const baseUrl = `http://127.0.0.1:${addr.port}/api/real-estate`;

    const headersA = { Authorization: `Bearer ${tokenA}`, 'x-active-vertical': 'broker_os' };
    const headersB = { Authorization: `Bearer ${tokenB}`, 'x-active-vertical': 'broker_os' };

    // 1. Seed properties for Tenant A & Tenant B
    const propA1 = await RealEstateProperty.create({
      tenantId: tenantA._id.toString(),
      vertical: 'broker_os',
      title: 'Sea Breeze 3BHK <Penthouse> & Terrace',
      propertyCode: 'CP-99A-01',
      country: 'IN',
      city: 'Mumbai',
      community: 'Worli',
      address: 'Dr Annie Besant Rd, Worli',
      propertyType: 'Apartment',
      listingType: 'Sale',
      bedrooms: 3,
      bathrooms: 3,
      builtUpAreaSqFt: 1850,
      carpetAreaSqFt: 1420,
      price: 42000000,
      currency: 'INR',
      status: 'Active',
      images: ['https://cdn.example.com/worli-1.jpg'],
      permitNumber: 'P51900012345',
      portalSyndication: { ninetyNineAcres: false, magicBricks: true }
    });

    const propAHidden = await RealEstateProperty.create({
      tenantId: tenantA._id.toString(),
      vertical: 'broker_os',
      title: 'Secret Private Off-Market Villa',
      propertyCode: 'CP-99A-HID',
      country: 'IN',
      city: 'Mumbai',
      community: 'Alibaug',
      address: 'Mandwa Jetty Rd',
      propertyType: 'Villa',
      listingType: 'Sale',
      bedrooms: 4,
      bathrooms: 4,
      builtUpAreaSqFt: 4200,
      price: 95000000,
      currency: 'INR',
      status: 'Active',
      isPublicHidden: true,
      portalSyndication: { ninetyNineAcres: true, magicBricks: true }
    });

    // Formula injection property for CSV export safety
    await RealEstateProperty.create({
      tenantId: tenantA._id.toString(),
      vertical: 'broker_os',
      title: '=CMD|calc!A1 Special Formula Plot',
      propertyCode: 'CP-CSV-02',
      country: 'IN',
      city: 'Mumbai',
      community: 'Panvel',
      address: 'Plot 7, Panvel',
      propertyType: 'Plot',
      listingType: 'Sale',
      bedrooms: 0,
      bathrooms: 0,
      builtUpAreaSqFt: 2500,
      price: 15000000,
      currency: 'INR',
      status: 'Active',
      portalSyndication: { ninetyNineAcres: true, magicBricks: false }
    });

    // 2. Fetch config & verify generated secrets + zero-state counts
    const cfgRes1 = await axios.get(`${baseUrl}/cp/portals/config`, { headers: headersA });
    assert(cfgRes1.status === 200 && cfgRes1.data.success, 'GET /cp/portals/config succeeds');
    const cfg1 = cfgRes1.data.config;
    assert(
      typeof cfg1.webhookSecret === 'string' && cfg1.webhookSecret.length >= 32,
      'Per-tenant webhookSecret auto-provisioned'
    );
    assert(
      typeof cfg1.feedToken === 'string' && cfg1.feedToken.length >= 32,
      'Per-tenant feedToken auto-provisioned'
    );
    assert(
      cfg1.syndicatedCounts.ninetyNineAcres === 1 && cfg1.syndicatedCounts.magicBricks === 1,
      'Hidden properties excluded from syndicated counts'
    );

    // 3. Partial portalSyndication update via PUT /properties/:id preserves sibling portal flag
    const propUpdateRes = await axios.put(
      `${baseUrl}/properties/${propA1._id.toString()}`,
      { portalSyndication: { ninetyNineAcres: true } },
      { headers: headersA }
    );
    assert(
      propUpdateRes.data.property?.portalSyndication?.ninetyNineAcres === true &&
        propUpdateRes.data.property?.portalSyndication?.magicBricks === true,
      'Partial portalSyndication update enables 99acres without wiping magicBricks flag'
    );

    // 4. Reject SSRF private pull endpoint URL
    let ssrfBlocked = false;
    try {
      await axios.put(
        `${baseUrl}/cp/portals/config`,
        {
          ninetyNineAcres: {
            enabled: true,
            pullEndpointUrl: 'http://169.254.169.254/latest/meta-data'
          }
        },
        { headers: headersA }
      );
    } catch (err: any) {
      ssrfBlocked = err?.response?.status === 400;
    }
    assert(ssrfBlocked, 'Private/metadata pullEndpointUrl blocked by SSRF guard');

    // 5. Save encrypted API keys and confirm masking in GET response
    const saveCfgRes = await axios.put(
      `${baseUrl}/cp/portals/config`,
      {
        ninetyNineAcres: {
          enabled: true,
          accountId: 'ACC-99-IND',
          username: 'apex_mumbai_99',
          apiKey: 'live_99acres_secret_key_8842',
          apiSecret: 'sec_99acres_9911',
          autoAssignRoundRobin: true
        },
        magicBricks: {
          enabled: true,
          username: 'apex_mb',
          apiKey: 'mb_token_abcd1234'
        },
        housing: {
          enabled: true
        }
      },
      { headers: headersA }
    );
    const saved99 = saveCfgRes.data.config.ninetyNineAcres;
    assert(
      saved99.hasApiKey === true &&
        saved99.apiKeyMasked === '••••8842' &&
        !JSON.stringify(saveCfgRes.data).includes('live_99acres_secret_key_8842'),
      'API key masked cleanly and raw secret never returned in API response'
    );

    const rawDbSettings = await RealEstateSettings.findOne({ tenantId: tenantA._id.toString() }).lean();
    assert(
      typeof (rawDbSettings as any)?.portalIntegrations?.ninetyNineAcres?.apiKey === 'string' &&
        (rawDbSettings as any).portalIntegrations.ninetyNineAcres.apiKey.startsWith('enc:v1:'),
      'API key stored AES-256-GCM encrypted in MongoDB'
    );

    // 6. XML Feed Security + Escaping
    let feedRejected = false;
    try {
      await axios.get(`${baseUrl}/portals/feed/99acres.xml?token=invalidtoken00000000`);
    } catch (err: any) {
      feedRejected = err?.response?.status === 401;
    }
    assert(feedRejected, 'XML feed rejects unauthorized token with 401');

    const xmlRes = await axios.get(`${baseUrl}/portals/feed/99acres.xml?token=${cfg1.feedToken}`);
    const xmlText = String(xmlRes.data || '');
    assert(
      xmlRes.status === 200 &&
        xmlText.includes('&lt;Penthouse&gt; &amp; Terrace') &&
        !xmlText.includes('CP-99A-HID'),
      '99acres XML feed validates token, escapes XML entities, and excludes hidden inventory'
    );

    // 7. Webhook Lead Ingestion + Auth + Deduplication
    let webhookRejected = false;
    try {
      await axios.post(`${baseUrl}/portals/webhook/99acres?secret=badsecret000000000000`, {
        name: 'Bad Actor',
        phone: '9820011223'
      });
    } catch (err: any) {
      webhookRejected = err?.response?.status === 401;
    }
    assert(webhookRejected, 'Webhook rejects invalid secret with 401');

    const hookCreate = await axios.post(
      `${baseUrl}/portals/webhook/99acres?secret=${cfg1.webhookSecret}`,
      {
        enquiryId: '99A-ENQ-5501',
        buyerName: 'Karan Malhotra',
        senderMobile: '9820099887',
        emailId: 'karan.m@example.com',
        projectName: 'Sea Breeze Worli',
        locality: 'Worli',
        city: 'Mumbai',
        budgetMax: '4.5 Cr',
        comments: 'Interested in top floor availability.'
      }
    );
    assert(
      hookCreate.status === 201 &&
        hookCreate.data.deduplicated === false &&
        hookCreate.data.source === '99acres' &&
        hookCreate.data.assignedAgentName === 'Riya Deshmukh',
      '99acres webhook creates lead with source=99acres and atomic round-robin assignee'
    );

    // Duplicate replay with same enquiryId
    const hookDup = await axios.post(
      `${baseUrl}/portals/webhook/99acres?secret=${cfg1.webhookSecret}`,
      {
        enquiryId: '99A-ENQ-5501',
        buyerName: 'Karan Malhotra',
        senderMobile: '+91 98200 99887',
        comments: 'Callback requested again'
      }
    );
    assert(
      hookDup.status === 200 && hookDup.data.deduplicated === true,
      'Duplicate 99acres webhook delivery merges cleanly instead of duplicating lead'
    );

    // Form-urlencoded MagicBricks webhook
    const formBody = new URLSearchParams({
      leadId: 'MB-2026-88',
      leadName: 'Pooja Nair',
      mobile: '9819011223',
      project: 'Indiranagar Aurelia',
      city: 'Bengaluru',
      budget: '2.4 Cr'
    });
    const mbRes = await axios.post(
      `${baseUrl}/portals/webhook/magicbricks?secret=${cfg1.webhookSecret}`,
      formBody.toString(),
      { headers: { 'Content-Type': 'application/x-www-form-urlencoded' } }
    );
    assert(
      mbRes.status === 201 && mbRes.data.source === 'MagicBricks',
      'MagicBricks URL-encoded webhook payload ingests lead with source=MagicBricks'
    );

    const leadCountA = await RealEstateLead.countDocuments({ tenantId: tenantA._id.toString() });
    const leadCountB = await RealEstateLead.countDocuments({ tenantId: tenantB._id.toString() });
    assert(leadCountA === 2 && leadCountB === 0, 'Portal leads strictly isolated to Tenant A');

    // 8. Pull sync without pullEndpointUrl returns honest pending_credentials status
    const syncPendingRes = await axios.post(`${baseUrl}/cp/portals/sync`, {}, { headers: headersA });
    const ninetyResult = syncPendingRes.data.results?.find(
      (r: any) => r.portal === 'ninetyNineAcres'
    );
    assert(
      syncPendingRes.status === 200 && ninetyResult?.status === 'pending_credentials',
      'Pull sync gracefully reports pending_credentials when pullEndpointUrl is unset'
    );

    // 9. Live Pull Sync execution against a mock external JSON feed
    const mockApp = express();
    mockApp.get('/leads', (req, res) => {
      if (req.headers['x-api-key'] !== 'live_99acres_secret_key_8842') {
        return res.status(401).json({ message: 'Invalid portal API key' });
      }
      return res.json({
        leads: [
          {
            enquiryId: '99A-PULL-9001',
            buyerName: 'Siddharth Kulkarni',
            senderMobile: '9930055441',
            projectName: 'Sea Breeze Worli',
            city: 'Mumbai',
            budgetMax: '3.9 Cr'
          }
        ]
      });
    });
    await new Promise<void>((resolve) => {
      mockPortalServer = mockApp.listen(0, () => resolve());
    });
    const mockPort = (mockPortalServer!.address() as { port: number }).port;

    await RealEstateSettings.updateOne(
      { tenantId: tenantA._id.toString() },
      {
        $set: {
          'portalIntegrations.ninetyNineAcres.pullEndpointUrl': `http://127.0.0.1:${mockPort}/leads`
        }
      }
    );

    const livePullResults = await syncConfiguredPortals({
      tenantId: tenantA._id.toString(),
      targetPortal: 'ninetyNineAcres',
      allowPrivateUrlsForTest: true
    });
    assert(
      livePullResults[0]?.status === 'ok' && livePullResults[0]?.createdCount === 1,
      'Live pull sync decrypts API key, authenticates upstream, and imports 1 new lead'
    );

    // 10. CSV Export + Formula Injection Neutralization
    const csvRes = await axios.get(`${baseUrl}/cp/portals/export.csv?portal=99acres`, {
      headers: headersA
    });
    const csvText = String(csvRes.data || '');
    assert(
      csvRes.status === 200 &&
        csvText.includes("'=CMD|calc!A1 Special Formula Plot") &&
        !csvText.includes('CP-99A-HID'),
      'CSV export neutralizes spreadsheet formulas and excludes hidden listings'
    );

    // Check Tenant B cannot read Tenant A tokens
    const cfgBRes = await axios.get(`${baseUrl}/cp/portals/config`, { headers: headersB });
    assert(
      cfgBRes.data.config.webhookSecret !== cfg1.webhookSecret,
      'Tenant B receives isolated distinct webhookSecret'
    );

    void propAHidden;
  } catch (err: any) {
    console.error('Fatal test error:', err?.response?.data || err);
    failed++;
  } finally {
    if (mockPortalServer) await new Promise<void>((r) => mockPortalServer!.close(() => r()));
    if (server) await new Promise<void>((r) => server!.close(() => r()));
    await mongoose.disconnect().catch(() => {});
    if (mongod) await mongod.stop();
  }

  console.log(`\n=== PORTAL TEST SUMMARY: ${passed} Passed, ${failed} Failed ===`);
  if (failed > 0) process.exit(1);
}

runPortalIntegrationTests();
