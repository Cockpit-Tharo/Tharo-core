import http from 'http';
import crypto from 'node:crypto';
import express from 'express';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import Tenant from '../core/tenant/Tenant';
import User from '../core/auth/User';
import UserSession from '../core/auth/UserSession';
import Customer from '../core/messaging/Customer';
import SalonInvoice from '../models/salon/SalonInvoice';
import { signAccessToken } from '../core/auth/authService';
import { isIpAllowedByCidrs, requireAuth } from '../core/auth/authMiddleware';
import authRouter from '../core/auth/authRouter';
import ecosystemConnectorsRouter from '../connectors/ecosystem/ecosystemConnectorsRouter';
import analyticsRouter from '../core/analytics/analyticsRouter';
import { onPaymentConfirmed } from '../core/billing/zeroGlueLoopService';
import { getMetaBillingSummary, recordSmartSavings } from '../core/messaging/metaBillingService';
import { decryptSecret } from '../core/security/secretCrypto';

async function startTestServer(): Promise<{ server: http.Server; baseUrl: string }> {
  const app = express();
  app.use(express.json());
  app.use('/api/auth', authRouter);
  app.use('/api/connectors/ecosystem', ecosystemConnectorsRouter);
  app.use('/api/analytics', analyticsRouter);
  app.get('/api/protected-ping', requireAuth, (req, res) => {
    res.json({ ok: true, userId: req.user?.userId, sid: req.user?.sid });
  });

  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
  const addr = server.address() as { port: number };
  return { server, baseUrl: `http://127.0.0.1:${addr.port}` };
}

async function runTests() {
  console.log('=== STARTING ECOSYSTEM CONNECTORS, ZERO-GLUE ROI & SECURITY (PHASE 6-7) TEST SUITE ===\n');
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

  try {
    mongod = await MongoMemoryServer.create();
    await mongoose.connect(mongod.getUri());
    const srv = await startTestServer();
    server = srv.server;
    const baseUrl = srv.baseUrl;

    const tenant = await Tenant.create({
      name: 'Ecosystem Luxe Salon',
      slug: `eco-luxe-${Date.now()}`,
      vertical: 'salon',
      plan: 'enterprise',
    });

    const admin = await User.create({
      tenantId: tenant._id,
      name: 'Admin Eco',
      email: `eco-${Date.now()}@test.local`,
      passwordHash: 'hashed',
      role: 'TENANT_ADMIN',
      isActive: true,
    });

    const sid = crypto.randomUUID();
    await UserSession.create({
      sid,
      userId: admin._id,
      tenantId: tenant._id,
      ipAddress: '203.0.113.10',
      userAgent: 'Chrome/130 macOS',
      deviceLabel: 'Chrome on macOS',
    });

    const sidToken = signAccessToken({
      userId: admin._id.toString(),
      tenantId: tenant._id.toString(),
      role: 'TENANT_ADMIN',
      email: admin.email,
      sid,
    });

    const legacyToken = signAccessToken({
      userId: admin._id.toString(),
      tenantId: tenant._id.toString(),
      role: 'TENANT_ADMIN',
      email: admin.email,
    });

    // 1. Ecosystem Connectors: Zero CRM, Google Sheets Encrypted Key, Tally XML, Opt-in Shopify default false
    console.log('[1/5] Checking Ecosystem Connectors (Google Sheets, Tally XML, Opt-in Storefronts)...');
    const getEco0 = await fetch(`${baseUrl}/api/connectors/ecosystem`, {
      headers: { Authorization: `Bearer ${sidToken}` },
    });
    const ecoJson0 = (await getEco0.json()) as any;
    assert(getEco0.status === 200, 'GET /api/connectors/ecosystem returns 200');
    assert(ecoJson0.shopify?.optInEnabled === false, 'Shopify optInEnabled defaults to false');
    assert(ecoJson0.woocommerce?.optInEnabled === false, 'WooCommerce optInEnabled defaults to false');
    assert(!('zoho' in ecoJson0) && !('salesforce' in ecoJson0) && !('hubspot' in ecoJson0), 'Zero external CRMs present in ecosystem response');

    const gsPut = await fetch(`${baseUrl}/api/connectors/ecosystem/google-sheets`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${sidToken}`,
      },
      body: JSON.stringify({
        enabled: true,
        spreadsheetId: '1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms',
        sheetName: 'SalonLeads',
        serviceAccountEmail: 'sheets@salon.iam.gserviceaccount.com',
        privateKey: 'SECRET_PRIVATE_KEY_VALUE',
      }),
    });
    assert(gsPut.status === 200, 'Saves Google Sheets configuration');
    const reloadedTenant = await Tenant.findById(tenant._id).lean();
    const rawEncKey = (reloadedTenant as any)?.ecosystemConnectors?.googleSheets?.privateKeyEnc;
    assert(Boolean(rawEncKey) && rawEncKey !== 'SECRET_PRIVATE_KEY_VALUE', 'Encrypts Google Sheets private key at rest');
    assert(decryptSecret(rawEncKey) === 'SECRET_PRIVATE_KEY_VALUE', 'Encrypted Google Sheets private key decrypts cleanly');

    await SalonInvoice.create({
      tenantId: tenant._id.toString(),
      invoiceId: 'INV-ECO-101',
      clientName: 'Priya Nair',
      clientPhone: '+919876500111',
      lineItems: [{ itemId: 's1', itemType: 'service', name: 'Hair Spa', category: 'Hair', quantity: 1, unitPrice: 1000, totalPrice: 1000 }],
      subtotal: 1000,
      discountAmount: 0,
      taxPercentage: 18,
      cgstAmount: 90,
      sgstAmount: 90,
      totalAmount: 1180,
      paymentMethod: 'upi',
      status: 'paid',
    });

    const tallyRes = await fetch(`${baseUrl}/api/connectors/ecosystem/tally/export`, {
      headers: { Authorization: `Bearer ${sidToken}` },
    });
    const tallyXml = await tallyRes.text();
    assert(
      tallyRes.status === 200 && tallyXml.includes('<ENVELOPE>') && tallyXml.includes('<VOUCHER VCHTYPE="Sales"') && tallyXml.includes('Priya Nair'),
      'TallyPrime export returns valid <ENVELOPE><VOUCHER> XML with GST invoice'
    );

    // 2. Smart Savings ₹ + Meta Billing Summary
    console.log('\n[2/5] Checking Smart Interceptor Savings ₹ & Summary...');
    await recordSmartSavings(tenant._id, 'ctwa_72h', 0.78);
    await recordSmartSavings(tenant._id, 'free_service', 0.115);
    const updatedForSummary = await Tenant.findById(tenant._id);
    const summary = getMetaBillingSummary(updatedForSummary!);
    assert(Math.abs((summary.smartSavings?.savedInr || 0) - 0.895) < 0.01, 'Tracks cumulative CTWA 72h + 24h free-tier ₹ savings');
    assert(summary.smartSavings?.ctwaFreeConversations === 1 && summary.smartSavings?.freeServiceConversations === 1, 'Tracks free/CTWA conversation counts');

    // 3. Zero-Glue Payment Confirmed Loop + Analytics WhatsApp ROI
    console.log('\n[3/5] Checking Zero-Glue onPaymentConfirmed Loop & /api/analytics/whatsapp-roi...');
    const customer = await Customer.create({
      tenantId: tenant._id,
      name: 'Vikram Rao',
      phone: '+919876543210',
      chatStatus: 'open',
      sourceChannel: 'whatsapp',
    });
    const pendingInv = await SalonInvoice.create({
      tenantId: tenant._id.toString(),
      invoiceId: 'INV-ECO-102',
      clientId: customer._id.toString(),
      clientName: customer.name,
      clientPhone: customer.phone,
      lineItems: [{ itemId: 's2', itemType: 'service', name: 'Global Color', category: 'Hair', quantity: 1, unitPrice: 2000, totalPrice: 2000 }],
      subtotal: 2000,
      discountAmount: 0,
      taxPercentage: 18,
      cgstAmount: 180,
      sgstAmount: 180,
      totalAmount: 2360,
      paymentMethod: 'online_link',
      status: 'pending',
    });

    const loopRes = await onPaymentConfirmed({
      tenantId: tenant._id.toString(),
      customerId: customer._id.toString(),
      invoiceId: pendingInv._id.toString(),
      amountInr: 2360,
      paymentRef: 'cf_pay_9988',
      provider: 'cashfree',
      skipWhatsAppReceipt: true,
    });
    assert(loopRes.success && loopRes.invoiceSettled && loopRes.attributedRevenueInr === 2360, 'onPaymentConfirmed settles invoice & increments attributedRevenueInr');

    const roiRes = await fetch(`${baseUrl}/api/analytics/whatsapp-roi`, {
      headers: { Authorization: `Bearer ${sidToken}` },
    });
    const roiJson = (await roiRes.json()) as any;
    assert(roiRes.status === 200 && roiJson.attributedRevenueInr === 2360 && roiJson.paymentsCollectedCount === 1, 'GET /api/analytics/whatsapp-roi aggregates revenue & savings');

    // 4. CIDR Allowlist Helper & Loopback Bypass
    console.log('\n[4/5] Checking IPv4 CIDR Allowlist & Loopback Bypass...');
    assert(isIpAllowedByCidrs('203.0.113.45', ['203.0.113.0/24']), 'Permits IP matching CIDR /24');
    assert(!isIpAllowedByCidrs('198.51.100.5', ['203.0.113.0/24']), 'Blocks IP outside CIDR /24');
    assert(isIpAllowedByCidrs('127.0.0.1', ['203.0.113.0/24']), 'Always permits 127.0.0.1 loopback');
    assert(isIpAllowedByCidrs('::1', ['203.0.113.0/24']), 'Always permits ::1 loopback');

    // 5. UserSession sid Revocation & Legacy Token Backwards Compatibility
    console.log('\n[5/5] Checking UserSession Revocation & Legacy JWT Compatibility...');
    const pingValid = await fetch(`${baseUrl}/api/protected-ping`, {
      headers: { Authorization: `Bearer ${sidToken}` },
    });
    assert(pingValid.status === 200, 'Active sid token passes requireAuth');

    const pingLegacy = await fetch(`${baseUrl}/api/protected-ping`, {
      headers: { Authorization: `Bearer ${legacyToken}` },
    });
    assert(pingLegacy.status === 200, 'Legacy JWT without sid continues to pass requireAuth');

    const delSess = await fetch(`${baseUrl}/api/auth/sessions/${sid}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${sidToken}` },
    });
    assert(delSess.status === 200, 'DELETE /api/auth/sessions/:sid revokes active session');

    const pingAfterRevoke = await fetch(`${baseUrl}/api/protected-ping`, {
      headers: { Authorization: `Bearer ${sidToken}` },
    });
    assert(pingAfterRevoke.status === 401, 'Revoked sid token is rejected immediately with 401');

    console.log(`\n=== COMPLETED: ${passed} Passed, ${failed} Failed ===`);
    if (failed > 0) process.exitCode = 1;
  } catch (err) {
    console.error('Fatal Test Error:', err);
    process.exitCode = 1;
  } finally {
    if (server) await new Promise<void>((r) => server!.close(() => r()));
    await mongoose.disconnect().catch(() => {});
    if (mongod) await mongod.stop().catch(() => {});
    process.exit(failed > 0 ? 1 : 0);
  }
}

void runTests();
