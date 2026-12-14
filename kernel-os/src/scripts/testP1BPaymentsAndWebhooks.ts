import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import express from 'express';
import http from 'node:http';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import Tenant from '../core/tenant/Tenant';
import { SalonFormTemplate, SalonFormSubmission } from '../models/salon/SalonDigitalForm';
import SalonInvoice from '../models/salon/SalonInvoice';
import DentalConsentForm from '../models/dental/DentalConsentForm';
import DentalInvoice from '../models/dental/DentalInvoice';
import RealEstateUnit from '../models/real_estate/RealEstateUnit';
import RealEstateProperty from '../models/real_estate/RealEstateProperty';
import Customer from '../core/messaging/Customer';
import salonRouter from '../core/salon/salonRouter';
import dentalRouter from '../core/dental/dentalRouter';
import realEstateRouter from '../core/real_estate/realEstateRouter';
import paymentsRouter from '../connectors/payments/paymentsRouter';
import omnichannelRouter from '../core/webhook/omnichannelRouter';
import telephonyRouter from '../connectors/telephony/telephonyRouter';
import metaAdsRouter from '../connectors/meta-ads/metaAdsRouter';
import { verifyStripeSignature } from '../connectors/payments/stripeConnector';
import { signPublicLinkToken, verifyPublicLinkToken } from '../core/security/publicLinkToken';

async function httpJson(
  baseUrl: string,
  method: string,
  path: string,
  headers: Record<string, string> = {},
  body?: any
): Promise<{ status: number; data: any }> {
  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...headers,
    },
    ...(body !== undefined
      ? { body: typeof body === 'string' ? body : JSON.stringify(body) }
      : {}),
  });
  let data: any = null;
  try {
    data = await res.json();
  } catch {
    data = null;
  }
  return { status: res.status, data };
}

async function runTests() {
  console.log('🧪 Starting P1-B Payments, Webhooks & Public Endpoints Security Tests...');
  const origNodeEnv = process.env.NODE_ENV;
  const origPublicLinkSecret = process.env.PUBLIC_LINK_SECRET;
  const origJwtAccessSecret = process.env.JWT_ACCESS_SECRET;
  const origRzpSecret = process.env.RAZORPAY_WEBHOOK_SECRET;
  const origStripeSecret = process.env.STRIPE_WEBHOOK_SECRET;
  const origCfSecret = process.env.CASHFREE_WEBHOOK_SECRET;
  const origMetaSecret = process.env.META_APP_SECRET;
  const origTwilioToken = process.env.TWILIO_AUTH_TOKEN;
  const origAllowUnsignedTwilio = process.env.ALLOW_UNSIGNED_TELEPHONY_WEBHOOKS;

  process.env.PUBLIC_LINK_SECRET = 'p1b-test-public-link-secret-32chars!';
  process.env.JWT_ACCESS_SECRET = 'p1b-test-jwt-access-secret-32chars!';
  process.env.RAZORPAY_WEBHOOK_SECRET = 'platform_rzp_wh_secret';
  process.env.STRIPE_WEBHOOK_SECRET = 'platform_stripe_wh_secret';
  process.env.CASHFREE_WEBHOOK_SECRET = 'platform_cf_wh_secret';
  process.env.META_APP_SECRET = 'platform_meta_app_secret';
  delete process.env.TWILIO_AUTH_TOKEN;

  const mongod = await MongoMemoryServer.create();
  await mongoose.connect(mongod.getUri());

  const appWithRaw = express();
  appWithRaw.use(
    express.json({
      verify: (req: any, _res, buf) => {
        req.rawBody = buf;
      },
    })
  );
  appWithRaw.use('/api/salon', salonRouter);
  appWithRaw.use('/api/dental', dentalRouter);
  appWithRaw.use('/api/real-estate', realEstateRouter);
  appWithRaw.use('/api/payments', paymentsRouter);
  appWithRaw.use('/api/omnichannel', omnichannelRouter);
  appWithRaw.use('/api/telephony', telephonyRouter);
  appWithRaw.use('/api/meta-ads', metaAdsRouter);

  const serverWithRaw = await new Promise<http.Server>((resolve) => {
    const s = appWithRaw.listen(0, '127.0.0.1', () => resolve(s));
  });
  const baseUrl = `http://127.0.0.1:${(serverWithRaw.address() as { port: number }).port}`;

  // Second express instance WITHOUT rawBody verify hook to verify rawBody Buffer guard
  const appNoRaw = express();
  appNoRaw.use(express.json());
  appNoRaw.use('/api/payments', paymentsRouter);
  appNoRaw.use('/api/omnichannel', omnichannelRouter);
  appNoRaw.use('/api/telephony', telephonyRouter);
  appNoRaw.use('/api/meta-ads', metaAdsRouter);

  const serverNoRaw = await new Promise<http.Server>((resolve) => {
    const s = appNoRaw.listen(0, '127.0.0.1', () => resolve(s));
  });
  const noRawUrl = `http://127.0.0.1:${(serverNoRaw.address() as { port: number }).port}`;

  try {
    const tenantA = await Tenant.create({
      name: 'Tenant Alpha',
      slug: 'tenant-alpha-p1b',
      whatsappNumber: '+919900001001',
      paymentGateways: {
        razorpay: { enabled: true, webhookSecret: 'alpha_rzp_secret' },
        stripe: { enabled: true, webhookSecret: 'alpha_stripe_secret' },
        cashfree: { enabled: true, webhookSecret: 'alpha_cf_secret' },
      },
    });
    const tenantB = await Tenant.create({
      name: 'Tenant Beta (Victim)',
      slug: 'tenant-beta-p1b',
      whatsappNumber: '+919900002002',
      integrations: { metaAds: { enabled: true, pageId: 'PAGE_BETA_ONLY' } },
      channels: [
        {
          channelId: 'ch_beta_1',
          label: 'Beta WA',
          phoneNumberId: 'PNID_BETA',
          displayPhoneNumber: '+919900002002',
          accessToken: 'tok_beta',
          wabaId: 'WABA_BETA',
        },
      ],
    });

    // 1. Public link HMAC sign & verify + Salon/Dental public endpoint checks
    const salonTpl = await SalonFormTemplate.create({
      tenantId: tenantA._id.toString(),
      branchId: 'main',
      title: 'Color Patch Consent',
      category: 'Chemical & Color',
      description: 'Test consent',
      fields: [],
    });
    const salonInv = await SalonInvoice.create({
      tenantId: tenantA._id.toString(),
      branchId: 'main',
      invoiceId: 'SLN-P1B-001',
      clientName: 'Riya',
      clientPhone: '+919800000001',
      totalAmount: 1500,
      status: 'pending',
    });
    const dentalForm = await DentalConsentForm.create({
      tenantId: tenantA._id.toString(),
      branchId: 'main',
      patientName: 'Aarav',
      patientPhone: '+919800000002',
      formType: 'surgical_extraction',
      title: 'Extraction Consent',
      doctorName: 'Dr. Manoj',
      content: 'Clinical consent body',
      status: 'pending_signature',
    });
    const dentalInv = await DentalInvoice.create({
      tenantId: tenantA._id.toString(),
      branchId: 'main',
      invoiceNumber: 'DEN-P1B-001',
      customerId: new mongoose.Types.ObjectId().toString(),
      patientName: 'Aarav',
      patientPhone: '+919800000002',
      doctorId: 'doc_manoj_1',
      doctorName: 'Dr. Manoj',
      totalAmount: 2500,
      grandTotal: 2500,
      paidAmount: 0,
      pendingDue: 2500,
      status: 'pending',
    });

    const salonFormToken = signPublicLinkToken({
      scope: 'salon_form',
      resourceId: salonTpl._id.toString(),
      tenantId: tenantA._id.toString(),
    });
    const dentalFormToken = signPublicLinkToken({
      scope: 'dental_form',
      resourceId: dentalForm._id.toString(),
      tenantId: tenantA._id.toString(),
    });
    const salonInvToken = signPublicLinkToken({
      scope: 'salon_invoice',
      resourceId: salonInv._id.toString(),
      tenantId: tenantA._id.toString(),
    });
    const dentalInvToken = signPublicLinkToken({
      scope: 'dental_invoice',
      resourceId: dentalInv._id.toString(),
      tenantId: tenantA._id.toString(),
    });

    assert.equal(
      verifyPublicLinkToken(salonFormToken, {
        scope: 'salon_form',
        resourceId: salonTpl._id.toString(),
        tenantId: tenantA._id.toString(),
      }),
      true
    );
    assert.equal(
      verifyPublicLinkToken(salonFormToken, {
        scope: 'salon_invoice',
        resourceId: salonTpl._id.toString(),
        tenantId: tenantA._id.toString(),
      }),
      false
    );

    process.env.NODE_ENV = 'production';
    assert.equal((await httpJson(baseUrl, 'GET', `/api/salon/public/forms/${salonTpl._id}`)).status, 401);
    assert.equal((await httpJson(baseUrl, 'GET', `/api/salon/public/forms/${salonTpl._id}?token=bad.sig`)).status, 403);
    assert.equal(
      (await httpJson(baseUrl, 'GET', `/api/salon/public/forms/${salonTpl._id}?token=${encodeURIComponent(salonFormToken)}`)).status,
      200
    );

    assert.equal((await httpJson(baseUrl, 'GET', `/api/dental/public/forms/${dentalForm._id}`)).status, 401);
    assert.equal(
      (await httpJson(baseUrl, 'GET', `/api/dental/public/forms/${dentalForm._id}?token=${encodeURIComponent(dentalFormToken)}`)).status,
      200
    );

    assert.equal((await httpJson(baseUrl, 'GET', `/api/salon/public/invoices/${salonInv._id}`)).status, 401);
    assert.equal(
      (await httpJson(baseUrl, 'GET', `/api/salon/public/invoices/${salonInv._id}?token=${encodeURIComponent(salonInvToken)}`)).status,
      200
    );
    assert.equal((await httpJson(baseUrl, 'GET', `/api/dental/public/invoices/${dentalInv._id}`)).status, 401);
    assert.equal(
      (await httpJson(baseUrl, 'GET', `/api/dental/public/invoices/${dentalInv._id}?token=${encodeURIComponent(dentalInvToken)}`)).status,
      200
    );

    // Public capture MUST fail 403 in production even with valid token
    const salonCapProd = await httpJson(
      baseUrl,
      'POST',
      `/api/salon/public/invoices/${salonInv._id}/capture?token=${encodeURIComponent(salonInvToken)}`,
      {},
      { mode: 'upi' }
    );
    assert.equal(salonCapProd.status, 403);

    const dentalCapProd = await httpJson(
      baseUrl,
      'POST',
      `/api/dental/public/invoices/${dentalInv._id}/capture?token=${encodeURIComponent(dentalInvToken)}`,
      {},
      { amount: 2500, mode: 'upi' }
    );
    assert.equal(dentalCapProd.status, 403);

    // Salon form submit ignores attacker tenantSlug and saves under template.tenantId
    const salonSubmitRes = await httpJson(
      baseUrl,
      'POST',
      `/api/salon/public/forms/${salonTpl._id}/submit?token=${encodeURIComponent(salonFormToken)}`,
      {},
      {
        tenantSlug: tenantB.slug,
        clientName: 'Riya',
        clientPhone: '9800000001',
        signatureData: 'data:image/png;base64,iVBORw0KGgo=',
      }
    );
    assert.equal(salonSubmitRes.status, 201);
    const createdSub: any = await SalonFormSubmission.findOne({ _id: salonSubmitRes.data.submission._id })
      .setOptions({ controlPlaneBypass: true } as any)
      .lean();
    assert.equal(String(createdSub.tenantId), tenantA._id.toString());

    // Signed Dental consent form cannot be overwritten
    const sign1 = await httpJson(
      baseUrl,
      'POST',
      `/api/dental/public/forms/${dentalForm._id}/sign?token=${encodeURIComponent(dentalFormToken)}`,
      {},
      { signatureDataUrl: 'data:image/png;base64,SIG1' }
    );
    assert.equal(sign1.status, 200);
    const sign2 = await httpJson(
      baseUrl,
      'POST',
      `/api/dental/public/forms/${dentalForm._id}/sign?token=${encodeURIComponent(dentalFormToken)}`,
      {},
      { signatureDataUrl: 'data:image/png;base64,TAMPERED' }
    );
    assert.equal(sign2.status, 409);

    // 2. Real Estate hidden unit/property public inquiry blocked (404)
    const hiddenUnit = await RealEstateUnit.create({
      tenantId: tenantA._id.toString(),
      projectId: 'proj-p1b',
      projectName: 'Hidden Tower',
      unitNumber: 'PH-999',
      tower: 'Tower A',
      floor: 9,
      carpetAreaSqFt: 1800,
      superBuiltUpSqFt: 2200,
      baseRatePerSqFt: 9090,
      totalAgreementValue: 20000000,
      isPublicHidden: true,
    });
    const hiddenProp = await RealEstateProperty.create({
      tenantId: tenantA._id.toString(),
      title: 'Private Off-Market Villa',
      propertyCode: 'PRIV-01',
      country: 'IN',
      city: 'Mumbai',
      community: 'Bandra',
      address: '101 Hill Rd',
      propertyType: 'Villa',
      listingType: 'Sale',
      builtUpAreaSqFt: 3500,
      price: 50000000,
      isPublicHidden: true,
    });
    assert.equal(
      (await httpJson(baseUrl, 'POST', `/api/real-estate/public/units/${hiddenUnit._id}/inquire`, {}, { phone: '9876543210', name: 'Test' })).status,
      404
    );
    assert.equal(
      (await httpJson(baseUrl, 'POST', `/api/real-estate/public/properties/${hiddenProp.propertyCode}/inquire`, {}, { phone: '9876543210', name: 'Test' })).status,
      404
    );

    // 3. Payment webhooks: rawBody required, query ?tenantId= confusion blocked, Stripe multi-v1
    const rzpBodyObj = {
      event: 'payment.captured',
      payload: { payment: { entity: { id: 'pay_123', amount: 50000, notes: { tenantId: tenantB._id.toString() } } } },
    };
    const rzpBodyStr = JSON.stringify(rzpBodyObj);
    const rzpSigAlpha = crypto.createHmac('sha256', 'alpha_rzp_secret').update(rzpBodyStr).digest('hex');
    const rzpSigPlatform = crypto.createHmac('sha256', 'platform_rzp_wh_secret').update(rzpBodyStr).digest('hex');

    // Query/notes mismatch rejected (401)
    assert.equal(
      (
        await httpJson(
          baseUrl,
          'POST',
          `/api/payments/razorpay/webhook?tenantId=${tenantA._id}`,
          { 'x-razorpay-signature': rzpSigAlpha },
          rzpBodyStr
        )
      ).status,
      401
    );
    // Victim tenant without tenant Razorpay webhook secret cannot be forged using platform secret
    const rzpNoNotesBody = JSON.stringify({ event: 'payment.captured', payload: { payment: { entity: { id: 'pay_9', amount: 100 } } } });
    const rzpPlatSigNoNotes = crypto.createHmac('sha256', 'platform_rzp_wh_secret').update(rzpNoNotesBody).digest('hex');
    assert.equal(
      (
        await httpJson(
          baseUrl,
          'POST',
          `/api/payments/razorpay/webhook?tenantId=${tenantB._id}`,
          { 'x-razorpay-signature': rzpPlatSigNoNotes },
          rzpNoNotesBody
        )
      ).status,
      401
    );
    // Missing rawBody Buffer rejected (400)
    assert.equal(
      (
        await httpJson(
          noRawUrl,
          'POST',
          `/api/payments/razorpay/webhook`,
          { 'x-razorpay-signature': rzpSigPlatform },
          rzpBodyStr
        )
      ).status,
      400
    );

    // Stripe multi-v1 signature rotation check
    const ts = Math.floor(Date.now() / 1000);
    const stripeRaw = '{"id":"evt_1","type":"checkout.session.completed"}';
    const validV1 = crypto.createHmac('sha256', 'stripe_new_secret').update(`${ts}.${stripeRaw}`).digest('hex');
    assert.equal(
      verifyStripeSignature(stripeRaw, `t=${ts},v1=deadbeef0000,v1=${validV1}`, 'stripe_new_secret'),
      true
    );
    // Cashfree query tenantId without victim tenant secret rejected even when CASHFREE_WEBHOOK_SECRET set
    const cfPayload = JSON.stringify({ type: 'PAYMENT_LINK_EVENT', data: { link_status: 'PAID' } });
    const cfSig = crypto.createHmac('sha256', 'platform_cf_wh_secret').update(`1700000000${cfPayload}`).digest('base64');
    assert.equal(
      (
        await httpJson(
          baseUrl,
          'POST',
          `/api/payments/cashfree/webhook?tenantId=${tenantB._id}`,
          { 'x-webhook-signature': cfSig, 'x-webhook-timestamp': '1700000000' },
          cfPayload
        )
      ).status,
      401
    );

    // 4. Omnichannel, Telephony & Meta Ads fail-closed checks
    process.env.NODE_ENV = 'development';
    // Even in dev, unsigned IG webhook fails when META_APP_SECRET is set
    assert.equal(
      (await httpJson(baseUrl, 'POST', '/api/omnichannel/instagram', {}, { entry: [] })).status,
      401
    );
    // Missing rawBody fails on Instagram & Meta Ads when signed
    assert.equal(
      (await httpJson(noRawUrl, 'POST', '/api/omnichannel/instagram', { 'x-hub-signature-256': 'sha256=abc' }, { entry: [] })).status,
      400
    );

    process.env.NODE_ENV = 'production';
    // Hardcoded cron secret fallback disabled in production on portal-lead
    assert.equal(
      (
        await httpJson(
          baseUrl,
          'POST',
          '/api/omnichannel/portal-lead',
          { 'x-webhook-secret': 'kernel_cron_secret_123' },
          { tenantId: tenantA._id.toString(), phone: '9876543210' }
        )
      ).status,
      401
    );

    // Telephony Twilio webhook fails closed when TWILIO_AUTH_TOKEN is missing even if ALLOW_UNSIGNED_TELEPHONY_WEBHOOKS=true
    process.env.ALLOW_UNSIGNED_TELEPHONY_WEBHOOKS = 'true';
    assert.equal(
      (await httpJson(baseUrl, 'POST', '/api/telephony/twiml', {}, { CallSid: 'CA123' })).status,
      401
    );
    assert.equal(
      (await httpJson(baseUrl, 'POST', '/api/telephony/status-callback', {}, { CallSid: 'CA123' })).status,
      401
    );

    // Meta Ads dead-letters unmatched pageId rather than assigning to Tenant B
    const metaPayload = JSON.stringify({
      object: 'page',
      entry: [{ id: 'UNMATCHED_PAGE_999', changes: [{ field: 'leadgen', value: { leadgen_id: 'lead_1', page_id: 'UNMATCHED_PAGE_999' } }] }],
    });
    const metaSig = `sha256=${crypto.createHmac('sha256', 'platform_meta_app_secret').update(metaPayload).digest('hex')}`;
    const metaRes = await httpJson(
      baseUrl,
      'POST',
      '/api/meta-ads/webhook',
      { 'x-hub-signature-256': metaSig },
      metaPayload
    );
    assert.equal(metaRes.status, 200);
    assert.equal(await Customer.countDocuments({ metaLeadId: 'lead_1' }).setOptions({ controlPlaneBypass: true } as any), 0);

    // Missing META_APP_SECRET in production rejects Meta Ads webhook 401
    delete process.env.META_APP_SECRET;
    assert.equal(
      (await httpJson(baseUrl, 'POST', '/api/meta-ads/webhook', {}, metaPayload)).status,
      401
    );

    console.log('✅ All P1-B payments, webhooks & public endpoint security assertions passed!');
  } finally {
    process.env.NODE_ENV = origNodeEnv;
    if (origPublicLinkSecret !== undefined) process.env.PUBLIC_LINK_SECRET = origPublicLinkSecret;
    else delete process.env.PUBLIC_LINK_SECRET;
    if (origJwtAccessSecret !== undefined) process.env.JWT_ACCESS_SECRET = origJwtAccessSecret;
    else delete process.env.JWT_ACCESS_SECRET;
    if (origRzpSecret !== undefined) process.env.RAZORPAY_WEBHOOK_SECRET = origRzpSecret;
    else delete process.env.RAZORPAY_WEBHOOK_SECRET;
    if (origStripeSecret !== undefined) process.env.STRIPE_WEBHOOK_SECRET = origStripeSecret;
    else delete process.env.STRIPE_WEBHOOK_SECRET;
    if (origCfSecret !== undefined) process.env.CASHFREE_WEBHOOK_SECRET = origCfSecret;
    else delete process.env.CASHFREE_WEBHOOK_SECRET;
    if (origMetaSecret !== undefined) process.env.META_APP_SECRET = origMetaSecret;
    else delete process.env.META_APP_SECRET;
    if (origTwilioToken !== undefined) process.env.TWILIO_AUTH_TOKEN = origTwilioToken;
    else delete process.env.TWILIO_AUTH_TOKEN;
    if (origAllowUnsignedTwilio !== undefined) process.env.ALLOW_UNSIGNED_TELEPHONY_WEBHOOKS = origAllowUnsignedTwilio;
    else delete process.env.ALLOW_UNSIGNED_TELEPHONY_WEBHOOKS;

    await new Promise<void>((resolve) => serverWithRaw.close(() => resolve()));
    await new Promise<void>((resolve) => serverNoRaw.close(() => resolve()));
    await mongoose.disconnect();
    await mongod.stop();
  }
}

runTests()
  .then(() => {
    process.exit(0);
  })
  .catch((err) => {
    console.error('❌ P1-B Security Test failed:', err);
    process.exit(1);
  });
