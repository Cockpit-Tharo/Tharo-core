import assert from 'node:assert/strict';
import http from 'node:http';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';

process.env.THARO_SKIP_AUTO_BOOTSTRAP = 'true';
process.env.JWT_ACCESS_SECRET = 'p4a-matrix-jwt-access-secret-32chars!';
process.env.JWT_REFRESH_SECRET = 'p4a-matrix-jwt-refresh-secret-32chars!';
process.env.PUBLIC_LINK_SECRET = 'p4a-matrix-public-link-secret-32chars!';
process.env.CONNECTOR_ENCRYPTION_KEY = 'p4a-matrix-connector-key-32chars!!';

import { app } from '../server';
import { getAdapterForVertical } from '../adapters';
import Tenant from '../core/tenant/Tenant';
import User from '../core/auth/User';
import Customer from '../core/messaging/Customer';
import Message from '../core/messaging/Message';
import AiUsageLog from '../core/ai/AiUsageLog';
import { estimateAiCostUsd, logAiUsage } from '../core/ai/geminiService';
import { recordTenantR2Usage } from '../core/media/r2StorageService';
import { hashPassword, signAccessToken } from '../core/auth/authService';
import { closeRealtimeEventHub } from '../core/events/realtimeEventHub';
import { disconnectRedis } from '../core/resilience/redisClient';

async function runTests() {
  console.log('🧪 Starting P4-A Lean Kernel, Entitlements, COGS Telemetry & $group Analytics Tests...');

  const mongod = await MongoMemoryServer.create();
  await mongoose.connect(mongod.getUri());

  const server = await new Promise<http.Server>((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  const baseUrl = `http://127.0.0.1:${(server.address() as { port: number }).port}`;

  try {
    // ── 1. Adapter Registry: zero silent DentalAdapter fallback ──
    assert.equal(getAdapterForVertical(undefined).verticalId, 'general');
    assert.equal(getAdapterForVertical('').verticalId, 'general');
    assert.equal(getAdapterForVertical('unknown_vertical_xyz').verticalId, 'general');
    assert.equal(getAdapterForVertical('dental').verticalId, 'dental');
    assert.equal(getAdapterForVertical('salon').verticalId, 'salon');
    assert.equal(getAdapterForVertical('real_estate').verticalId, 'real_estate');
    assert.equal(getAdapterForVertical('broker_os').verticalId, 'real_estate');
    console.log('  1. Adapter registry GeneralAdapter fallback (zero DentalAdapter hijack) verified.');

    // Seed restricted tenant vs entitled tenant
    const restrictedTenant = await Tenant.create({
      name: 'Restricted Salon',
      slug: 'p4a-restricted-salon',
      whatsappNumber: '+919700112201',
      active: true,
      billingStatus: 'active',
      entitlements: {
        maxWhatsAppNumbers: 1,
        maxAgentSeats: 5,
        hasMultiBranchRouting: false,
        hasCustomDomainAdapter: false,
        hasVoiceTranscription: false,
      },
      pipoCredits: {
        monthlyAllowance: 0,
        monthlyRemaining: 0,
        topUpBalance: 0,
        cycleResetAt: new Date(Date.now() + 30 * 86400_000),
      },
    });

    const restrictedAdmin = await User.create({
      name: 'Restricted Admin',
      email: 'p4a-admin@example.com',
      passwordHash: await hashPassword('Pass123!'),
      role: 'TENANT_ADMIN',
      tenantId: restrictedTenant._id,
      isActive: true,
    });
    const restrictedAgent = await User.create({
      name: 'Restricted Agent',
      email: 'p4a-agent@example.com',
      passwordHash: await hashPassword('Pass123!'),
      role: 'AGENT',
      tenantId: restrictedTenant._id,
      isActive: true,
    });

    const adminJwt = signAccessToken({
      userId: restrictedAdmin._id.toString(),
      email: restrictedAdmin.email,
      role: restrictedAdmin.role,
      tenantId: restrictedTenant._id.toString(),
    });
    const agentJwt = signAccessToken({
      userId: restrictedAgent._id.toString(),
      email: restrictedAgent.email,
      role: restrictedAgent.role,
      tenantId: restrictedTenant._id.toString(),
    });

    // ── 2. Entitlement Enforcement (hasCustomDomainAdapter) ──
    const salonBlocked = await fetch(`${baseUrl}/api/salon/services`, {
      headers: { Authorization: `Bearer ${adminJwt}` },
    });
    assert.equal(salonBlocked.status, 403, 'Salon vertical blocked when hasCustomDomainAdapter=false');
    const salonBlockedBody: any = await salonBlocked.json();
    assert.equal(salonBlockedBody.code, 'ENTITLEMENT_REQUIRED');

    const dentalBlocked = await fetch(`${baseUrl}/api/dental/appointments`, {
      headers: { Authorization: `Bearer ${adminJwt}` },
    });
    assert.equal(dentalBlocked.status, 403, 'Dental vertical blocked when hasCustomDomainAdapter=false');
    console.log('  2. Tenant.entitlements enforcement across vertical routers verified.');

    // ── 3. COGS Telemetry: LLM + STT + Failed Call + R2 Storage Counters ──
    const llmUsd = estimateAiCostUsd({
      provider: 'gemini',
      model: 'gemini-3.1-flash-lite',
      operationType: 'llm',
      promptTokens: 1000,
      completionTokens: 500,
    });
    assert.ok(llmUsd > 0, 'LLM USD cost estimated');

    const sttUsd = estimateAiCostUsd({
      provider: 'soniox',
      model: 'stt-async-v3',
      operationType: 'stt',
      audioDurationSeconds: 120,
    });
    assert.ok(sttUsd > 0, 'STT USD cost estimated');

    await logAiUsage({
      tenantId: restrictedTenant._id.toString(),
      mode: 'pipo_copilot',
      operationType: 'llm',
      keySource: 'default_pipo',
      provider: 'gemini',
      model: 'gemini-3.1-flash-lite',
      promptTokens: 1000,
      completionTokens: 500,
      creditsCharged: 1,
      latencyMs: 320,
      succeeded: true,
    });
    await logAiUsage({
      tenantId: restrictedTenant._id.toString(),
      mode: 'voice_analysis',
      operationType: 'stt',
      keySource: 'default_pipo',
      provider: 'soniox',
      model: 'stt-async-v3',
      audioDurationSeconds: 60,
      latencyMs: 450,
      succeeded: false,
      errorMessage: 'Empty transcript',
    });

    const loggedRows = await AiUsageLog.find({ tenantId: restrictedTenant._id }).lean();
    assert.equal(loggedRows.length, 2, 'Both successful LLM and failed STT provider-billed calls logged');
    assert.ok(loggedRows.every((r: any) => r.fxRateSnapshot > 0 && r.estimatedCostUsd > 0 && r.estimatedCostInr > 0));

    await recordTenantR2Usage(restrictedTenant._id.toString(), { bytesDelta: 102400, classAOps: 1 });
    await recordTenantR2Usage(restrictedTenant._id.toString(), { classBOps: 3 });
    const updatedTenant = await Tenant.findById(restrictedTenant._id).select('storageUsage').lean<any>();
    assert.equal(updatedTenant.storageUsage.r2StorageBytes, 102400);
    assert.equal(updatedTenant.storageUsage.r2ClassAOps, 1);
    assert.equal(updatedTenant.storageUsage.r2ClassBOps, 3);
    console.log('  3. Unified LLM/STT COGS snapshots & atomic R2 storage counters verified.');

    // ── 4. $group Analytics Refactors & /api/ai/playground Lockdown ──
    const usageRes = await fetch(`${baseUrl}/api/ai/usage?days=30`, {
      headers: { Authorization: `Bearer ${adminJwt}` },
    });
    assert.equal(usageRes.status, 200);
    const usageBody: any = await usageRes.json();
    assert.equal(usageBody.totals.requests, 2);
    assert.equal(usageBody.totals.totalTokens, 1500);
    assert.ok(usageBody.totals.estimatedCostUsd > 0);
    assert.ok(usageBody.totals.estimatedCostInr > 0);
    assert.equal(usageBody.byMode.length, 2);

    // Seed resolved customer + inbound/outbound messages for /api/analytics/agents $group test
    const nowMs = Date.now();
    const cust = await Customer.create({
      tenantId: restrictedTenant._id,
      phone: '+919700119999',
      name: 'Analytics Patient',
      assignedTo: restrictedAgent._id,
      chatStatus: 'resolved',
      lastInteraction: new Date(nowMs - 10 * 60_000),
    });
    await Message.create({
      tenantId: restrictedTenant._id,
      customerId: cust._id,
      direction: 'inbound',
      senderType: 'customer',
      messageType: 'text',
      content: 'Hello',
      createdAt: new Date(nowMs - 20 * 60_000),
    });
    await Message.create({
      tenantId: restrictedTenant._id,
      customerId: cust._id,
      direction: 'outbound',
      senderType: 'agent',
      senderId: restrictedAgent._id,
      messageType: 'text',
      content: 'Hi there!',
      createdAt: new Date(nowMs - 15 * 60_000),
    });

    const agentsRes = await fetch(`${baseUrl}/api/analytics/agents?days=30`, {
      headers: { Authorization: `Bearer ${adminJwt}` },
    });
    assert.equal(agentsRes.status, 200);
    const agentsBody: any = await agentsRes.json();
    const agentCard = agentsBody.agents.find((a: any) => a.agentId === restrictedAgent._id.toString());
    assert.ok(agentCard, 'Agent scorecard returned by $group aggregation');
    assert.equal(agentCard.closedChats, 1);
    assert.equal(agentCard.avgFirstResponseMinutes, 5);

    // Playground RBAC: AGENT forbidden
    const pgAgentRes = await fetch(`${baseUrl}/api/ai/playground`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${agentJwt}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ messages: [{ role: 'user', content: 'Hi' }] }),
    });
    assert.equal(pgAgentRes.status, 403, 'AGENT role blocked from /api/ai/playground');

    // Playground overrideConfig provider/endpoint hijack blocked
    const pgOverrideRes = await fetch(`${baseUrl}/api/ai/playground`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${adminJwt}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        messages: [{ role: 'user', content: 'Hi' }],
        overrideConfig: { customEndpoint: 'https://evil.example/v1' },
      }),
    });
    assert.equal(pgOverrideRes.status, 400, 'Playground arbitrary customEndpoint override blocked');

    // Playground platform-key credit check enforced (0 credits -> 402)
    const pgNoCreditsRes = await fetch(`${baseUrl}/api/ai/playground`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${adminJwt}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ messages: [{ role: 'user', content: 'Hi' }] }),
    });
    assert.equal(pgNoCreditsRes.status, 402, 'Playground enforces Pipo credit balance when using platform keys');
    console.log('  4. $group AI usage & agent analytics + /api/ai/playground lockdown verified.');

    console.log('✅ All P4-A tests passed!');
  } finally {
    await closeRealtimeEventHub();
    await disconnectRedis();
    server.closeAllConnections?.();
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await mongoose.disconnect();
    await mongod.stop();
  }
}

runTests()
  .then(() => {
    process.exit(0);
  })
  .catch((err) => {
    console.error('❌ P4-A test failed:', err);
    process.exit(1);
  });
