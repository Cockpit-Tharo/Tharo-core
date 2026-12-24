import assert from 'node:assert/strict';
import http from 'node:http';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';

process.env.THARO_SKIP_AUTO_BOOTSTRAP = 'true';
process.env.JWT_ACCESS_SECRET = 'shared-web-jwt-access-secret-32chars!';
process.env.JWT_REFRESH_SECRET = 'shared-web-jwt-refresh-secret-32chars!';
process.env.PUBLIC_LINK_SECRET = 'shared-web-public-link-secret-32chars!';
process.env.CONNECTOR_ENCRYPTION_KEY = 'shared-web-connector-key-32chars!!';
process.env.HQ_JWT_SECRET = 'shared-web-hq-jwt-secret-64chars-distinct!!';
process.env.CASHFREE_APP_ID = 'TEST_SHARED_CF_APP';
process.env.CASHFREE_SECRET_KEY = 'test_shared_cf_secret';
process.env.ALLOWED_ORIGINS = 'https://tharo.tech,https://salon.tharo.tech';

import { app } from '../server';
import User from '../core/auth/User';
import UserSession from '../core/auth/UserSession';
import Membership from '../core/auth/Membership';
import WebsiteLead from '../core/leads/WebsiteLead';
import { hashPassword, signAccessToken } from '../core/auth/authService';
import { generateTotpCode, generateTotpSecret } from '../core/hq/totpService';
import { closeRealtimeEventHub } from '../core/events/realtimeEventHub';
import { disconnectRedis } from '../core/resilience/redisClient';

async function httpJson(
  url: string,
  method = 'GET',
  headers: Record<string, string> = {},
  body?: unknown
) {
  const res = await fetch(url, {
    method,
    headers: {
      ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      ...headers,
    },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });
  const data = await res.json().catch(() => ({}));
  return { status: res.status, data };
}

async function run() {
  console.log('🧪 Starting Shared Backend Dynamic Pricing, Plan Quiz, WebsiteLead & HQ Funnel Tests...');
  const testTotpSecret = generateTotpSecret();
  process.env.HQ_TOTP_SECRET = testTotpSecret;
  process.env.HQ_REQUIRE_TOTP = 'true';
  delete process.env.HQ_ALLOWED_CIDRS;
  delete process.env.HQ_OWNER_EMAILS;

  const mongod = await MongoMemoryServer.create();
  await mongoose.connect(mongod.getUri());
  await Promise.all([
    User.syncIndexes(),
    UserSession.syncIndexes(),
    Membership.syncIndexes(),
    WebsiteLead.syncIndexes(),
  ]);

  const server = await new Promise<http.Server>((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  const baseUrl = `http://127.0.0.1:${(server.address() as { port: number }).port}`;

  try {
    // 1. Dynamic plans endpoint
    const plansRes = await httpJson(`${baseUrl}/api/saas/plans?vertical=wedding`);
    assert.equal(plansRes.status, 200);
    assert.ok(Array.isArray(plansRes.data.plans) && plansRes.data.plans.length === 4);
    assert.equal(plansRes.data.verticalCatalog.vertical, 'wedding');
    assert.equal(plansRes.data.verticalCatalog.launchStatus, 'coming_soon');
    for (const plan of plansRes.data.verticalCatalog.plans) {
      assert.equal(plan.priceInr, null, 'Coming soon vertical must have null price (Talk to Sales)');
    }
    const salonCat = plansRes.data.allVerticals.find((v: any) => v.vertical === 'salon');
    assert.equal(salonCat.launchStatus, 'live');
    assert.equal(salonCat.plans.find((p: any) => p.id === 'basic')?.priceInr, 2499);
    assert.equal(salonCat.plans.find((p: any) => p.id === 'pro')?.priceInr, 4999);
    assert.equal(salonCat.plans.find((p: any) => p.id === 'ultra')?.priceInr, 9999);

    // 2. Plan Recommender Quiz API
    const quizSalonPro = await httpJson(`${baseUrl}/api/saas/recommend-plan`, 'POST', {}, {
      vertical: 'salon',
      branchCount: '2-3',
      teamSize: '6-20',
      priority: 'pos_billing',
    });
    assert.equal(quizSalonPro.status, 200);
    assert.equal(quizSalonPro.data.recommendedPlanId, 'pro');
    assert.equal(quizSalonPro.data.launchStatus, 'live');

    const quizWedding = await httpJson(`${baseUrl}/api/saas/recommend-plan`, 'POST', {}, {
      vertical: 'wedding',
      branchCount: '10+',
      teamSize: '6-20',
      priority: 'agency',
    });
    assert.equal(quizWedding.status, 200);
    assert.equal(quizWedding.data.launchStatus, 'coming_soon');
    assert.equal(quizWedding.data.recommendedPlanId, 'agency_pack');
    assert.equal(quizWedding.data.catalogCard.priceInr, null);

    // 3. Authenticated checkout blocks coming_soon vertical cleanly
    const signupUser = await User.create({
      name: 'Riya Salon Buyer',
      email: 'riya.buyer@tharo.tech',
      passwordHash: await hashPassword('StrongPass!2026'),
      role: 'AGENT',
      isActive: true,
    });
    const buyerToken = signAccessToken({
      userId: String(signupUser._id),
      tenantId: null,
      role: 'AGENT',
      email: signupUser.email,
    });

    const blockedCheckout = await httpJson(
      `${baseUrl}/api/saas/checkout`,
      'POST',
      { Authorization: `Bearer ${buyerToken}` },
      {
        workspaceName: 'Royal Weddings Co',
        vertical: 'wedding',
        planTier: 'standard_pro',
        returnUrl: 'https://tharo.tech/onboarding',
      }
    );
    assert.equal(blockedCheckout.status, 400);
    assert.equal(blockedCheckout.data.code, 'VERTICAL_COMING_SOON');

    // 4. Website Lead persistence + honeypot + HQ overview & leads CRUD
    const leadRes = await httpJson(
      `${baseUrl}/api/public/website-leads`,
      'POST',
      { Authorization: `Bearer ${buyerToken}` },
      {
        source: 'plan_quiz',
        name: 'Riya Patel',
        phone: '9820012345',
        businessName: 'Aura Spa',
        vertical: 'salon',
        recommendedPlanId: 'pro',
        quizAnswers: { vertical: 'salon', branchCount: '2-3' },
        message: 'Interested in Pro setup',
      }
    );
    assert.equal(leadRes.status, 201);
    assert.equal(leadRes.data.storedInDatabase, true);
    const leadId = String(leadRes.data.leadId);

    // Honeypot ignored silently
    const botRes = await httpJson(`${baseUrl}/api/public/website-leads`, 'POST', {}, {
      source: 'contact_form',
      name: 'Bot',
      phone: '9999999999',
      website_hp: 'http://spam.invalid',
    });
    assert.equal(botRes.status, 201);
    assert.equal(botRes.data.storedInDatabase, false);

    // HQ Login & verify overview + leads list + status patch
    const founderPass = 'FounderSecret!2026';
    const founder = await User.create({
      name: 'Founder Admin',
      email: 'founder.test@tharo.tech',
      passwordHash: await hashPassword(founderPass),
      role: 'SUPER_ADMIN',
      isActive: true,
    });
    const hqLogin = await httpJson(`${baseUrl}/api/hq/auth/login`, 'POST', {}, {
      email: founder.email,
      password: founderPass,
      totpCode: generateTotpCode(testTotpSecret),
    });
    assert.equal(hqLogin.status, 200);
    const hqToken = String(hqLogin.data.accessToken);

    const overviewRes = await httpJson(`${baseUrl}/api/hq/overview`, 'GET', {
      Authorization: `Bearer ${hqToken}`,
    });
    assert.equal(overviewRes.status, 200);
    assert.equal(overviewRes.data.registeredUsersCount, 2);
    assert.equal(overviewRes.data.unconvertedUsersCount, 1);
    assert.equal(overviewRes.data.websiteLeadsTotal, 1);
    assert.equal(overviewRes.data.websiteLeadsNew, 1);

    const hqLeadsRes = await httpJson(`${baseUrl}/api/hq/leads?source=plan_quiz`, 'GET', {
      Authorization: `Bearer ${hqToken}`,
    });
    assert.equal(hqLeadsRes.status, 200);
    assert.equal(hqLeadsRes.data.total, 1);
    assert.equal(String(hqLeadsRes.data.leads[0].linkedUserId), String(signupUser._id));

    const patchLeadRes = await httpJson(
      `${baseUrl}/api/hq/leads/${leadId}`,
      'PATCH',
      { Authorization: `Bearer ${hqToken}` },
      { status: 'contacted', notes: 'Called Riya and shared demo time.' }
    );
    assert.equal(patchLeadRes.status, 200);
    assert.equal(patchLeadRes.data.lead.status, 'contacted');
    assert.equal(patchLeadRes.data.lead.notes, 'Called Riya and shared demo time.');

    console.log('✅ Shared Backend Dynamic Pricing, Plan Quiz, WebsiteLead & HQ Tests PASSED.');
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await mongoose.disconnect().catch(() => {});
    await mongod.stop().catch(() => {});
    await closeRealtimeEventHub();
    await disconnectRedis();
  }
}

run().catch((err) => {
  console.error('❌ Test failed:', err);
  process.exit(1);
});
