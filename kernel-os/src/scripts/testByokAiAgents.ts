import http from 'http';
import express from 'express';
import axios from 'axios';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import Tenant from '../core/tenant/Tenant';
import User from '../core/auth/User';
import Customer from '../core/messaging/Customer';
import Message from '../core/messaging/Message';
import AiUsageLog from '../core/ai/AiUsageLog';
import aiAgentsRouter from '../core/ai/aiAgentsRouter';
import { signAccessToken } from '../core/auth/authService';
import { decryptSecret, encryptSecret } from '../core/security/secretCrypto';
import {
  GEMINI_DEFAULT_MODEL,
  parseHandoffSentinel,
  resolveTenantAiExecutionConfig,
  validateCustomAiEndpoint,
} from '../core/ai/geminiService';
import { handleAIAutoReply } from '../core/ai/aiReplyEngine';
import { pickRoundRobinHandoffAgent } from '../core/messaging/leadRoutingService';
import { generateChatAiSummary, polishAgentDraft } from '../core/ai/aiCopilotService';

async function runTests() {
  console.log('=== STARTING BYOK AI AGENTS & USAGE TEST SUITE ===\n');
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
  let mockLlmServer: http.Server | null = null;
  let apiServer: http.Server | null = null;
  const origNodeEnv = process.env.NODE_ENV;

  try {
    // 1. Start mock OpenAI-compatible LLM server on ephemeral loopback port
    let nextReplyContent = 'Mock BYOK AI response ready for your salon visit.';
    let llmCallCount = 0;
    let lastAuthHeader = '';
    let lastRequestUrl = '';

    mockLlmServer = http.createServer((req, res) => {
      let body = '';
      req.on('data', (chunk) => {
        body += chunk;
      });
      req.on('end', () => {
        llmCallCount++;
        lastAuthHeader = String(req.headers.authorization || '');
        lastRequestUrl = String(req.url || '');
        let parsed: any = {};
        try {
          parsed = JSON.parse(body || '{}');
        } catch {
          parsed = {};
        }

        const sysText = String(parsed?.messages?.[0]?.content || '');
        const wantJson =
          parsed?.response_format?.type === 'json_object' ||
          sysText.includes('Respond strictly with valid JSON');
        const content = wantJson
          ? JSON.stringify({
              overview: 'Client asked for bridal consultation and pricing.',
              keyTopics: ['Bridal Packages', 'Saturday Availability'],
              sentiment: 'positive',
              nextActions: ['Share bridal slot availability for Saturday.'],
              polishedDraft: 'Thank you for reaching out! Our senior stylist is happy to assist you.',
            })
          : nextReplyContent;

        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(
          JSON.stringify({
            id: `chatcmpl_mock_${llmCallCount}`,
            model: parsed?.model || 'mock-gpt-4o-mini',
            choices: [
              {
                index: 0,
                message: { role: 'assistant', content },
                finish_reason: 'stop',
              },
            ],
            usage: {
              prompt_tokens: 42,
              completion_tokens: 18,
              total_tokens: 60,
            },
          })
        );
      });
    });

    await new Promise<void>((resolve) => mockLlmServer!.listen(0, '127.0.0.1', resolve));
    const mockAddr = mockLlmServer.address() as { port: number };
    const mockEndpoint = `http://127.0.0.1:${mockAddr.port}/v1`;

    // 2. Connect in-memory MongoDB
    mongod = await MongoMemoryServer.create();
    await mongoose.connect(mongod.getUri());
    console.log('Connected to In-Memory MongoDB + Mock LLM Server.\n');

    // 3. Seed Tenant, Admin User, Agent User, Customer & Messages
    const tenant = await Tenant.create({
      name: 'Luxe Glow Salon BYOK Test',
      slug: 'luxe-glow-byok-test',
      vertical: 'salon',
      pipoCredits: {
        monthlyAllowance: 0,
        monthlyRemaining: 0,
        topUpBalance: 0,
        lastResetAt: new Date(),
      },
      aiConfig: {
        enabled: false, // Deliberately disabled to verify Playground still works!
        keyMode: 'default_pipo',
        provider: 'gemini',
        model: GEMINI_DEFAULT_MODEL,
        temperature: 0.2,
        maxTokens: 220,
      },
    });

    const adminUser = await User.create({
      tenantId: tenant._id,
      email: 'admin-byok@luxeglow.test',
      passwordHash: 'hashed-test-only',
      name: 'Admin User',
      role: 'TENANT_ADMIN',
    });

    const agentUser = await User.create({
      tenantId: tenant._id,
      email: 'agent-byok@luxeglow.test',
      passwordHash: 'hashed-test-only',
      name: 'Senior Stylist',
      role: 'AGENT',
    });

    const customer = await Customer.create({
      tenantId: tenant._id,
      phone: '919876543210',
      name: 'Riya Sharma',
      optInStatus: 'OPTED_IN',
      aiReplyCount: 0,
      aiAutoReplyDisabled: false,
    });

    await Message.create([
      {
        tenantId: tenant._id,
        customerId: customer._id,
        direction: 'inbound',
        messageType: 'text',
        content: 'Hi, do you have bridal makeup packages for next Saturday?',
        senderName: 'Riya Sharma',
        senderType: 'customer',
        whatsappMessageId: 'wamid_byok_1',
      },
      {
        tenantId: tenant._id,
        customerId: customer._id,
        direction: 'outbound',
        messageType: 'text',
        content: 'Yes! We offer HD and Airbrush bridal packages. Would you like a callback?',
        senderName: 'Senior Stylist',
        senderType: 'agent',
        whatsappMessageId: 'wamid_byok_2',
      },
    ]);

    // 4. Mount Express router on ephemeral HTTP port
    const app = express();
    app.use(express.json());
    app.use('/api/ai', aiAgentsRouter);
    apiServer = http.createServer(app);
    await new Promise<void>((resolve) => apiServer!.listen(0, '127.0.0.1', resolve));
    const apiAddr = apiServer.address() as { port: number };
    const apiBase = `http://127.0.0.1:${apiAddr.port}/api/ai`;

    const adminToken = signAccessToken({
      userId: adminUser._id.toString(),
      tenantId: tenant._id.toString(),
      role: 'TENANT_ADMIN',
      email: adminUser.email,
    });
    const agentToken = signAccessToken({
      userId: agentUser._id.toString(),
      tenantId: tenant._id.toString(),
      role: 'AGENT',
      email: agentUser.email,
    });
    const adminHeaders = { Authorization: `Bearer ${adminToken}` };
    const agentHeaders = { Authorization: `Bearer ${agentToken}` };

    // --- TEST GROUP 1: Unit checks (Sentinel, SSRF, Execution resolver) ---
    console.log('--- 1. Sentinel Parsing, SSRF & Execution Resolution ---');
    const handoffParsed = parseHandoffSentinel('Sure, let me get a specialist for you. [[handoff]]');
    assert(handoffParsed.handoff === true, 'parseHandoffSentinel detects [[handoff]] case-insensitively');
    assert(
      !handoffParsed.cleanText.includes('[['),
      'parseHandoffSentinel strips sentinel token cleanly from customer reply'
    );
    const cleanParsed = parseHandoffSentinel('We are open until 9 PM daily.');
    assert(cleanParsed.handoff === false, 'parseHandoffSentinel returns false without sentinel');

    let blockedMeta = false;
    try {
      validateCustomAiEndpoint('http://169.254.169.254/latest/meta-data');
    } catch {
      blockedMeta = true;
    }
    assert(blockedMeta, 'validateCustomAiEndpoint always blocks cloud metadata IP');

    process.env.NODE_ENV = 'production';
    let blockedLoopbackInProd = false;
    let blockedPrivateInProd = false;
    try {
      validateCustomAiEndpoint('http://127.0.0.1:8080/v1');
    } catch {
      blockedLoopbackInProd = true;
    }
    try {
      validateCustomAiEndpoint('http://10.0.0.5:8080/v1');
    } catch {
      blockedPrivateInProd = true;
    }
    process.env.NODE_ENV = origNodeEnv;
    assert(blockedLoopbackInProd, 'validateCustomAiEndpoint blocks loopback in production');
    assert(blockedPrivateInProd, 'validateCustomAiEndpoint blocks RFC1918 private IPs in production');

    const defaultExec = resolveTenantAiExecutionConfig(tenant.aiConfig);
    assert(
      defaultExec.keySource === 'default_pipo' && defaultExec.model === GEMINI_DEFAULT_MODEL,
      'Default keyMode resolves to default_pipo + hidden default model'
    );

    // --- TEST GROUP 2: /api/ai/config + /api/ai/test + Encryption ---
    console.log('\n--- 2. Config GET/POST, Credential Test & Encryption ---');
    const initialCfgRes = await axios.get(`${apiBase}/config`, { headers: adminHeaders });
    assert(initialCfgRes.status === 200, 'GET /api/ai/config returns 200');
    assert(
      initialCfgRes.data.configured === false && initialCfgRes.data.keyMode === 'default_pipo',
      'Initial config reports configured=false and keyMode=default_pipo'
    );

    const testKeyRes = await axios.post(
      `${apiBase}/test`,
      {
        provider: 'custom',
        model: 'mock-gpt-4o-mini',
        customEndpoint: mockEndpoint,
        customApiKey: 'sk-test-secret-key-9876',
      },
      { headers: adminHeaders }
    );
    assert(testKeyRes.status === 200 && testKeyRes.data.ok === true, 'POST /api/ai/test succeeds against custom endpoint');
    assert(
      lastRequestUrl === '/v1/chat/completions',
      'resolveOpenAiCompatibleEndpoint normalizes /v1 base URL to /v1/chat/completions'
    );
    assert(
      lastAuthHeader === 'Bearer sk-test-secret-key-9876',
      'POST /api/ai/test sends Bearer custom API key cleanly'
    );

    const saveCfgRes = await axios.post(
      `${apiBase}/config`,
      {
        keyMode: 'byok',
        provider: 'custom',
        model: 'mock-gpt-4o-mini',
        customEndpoint: mockEndpoint,
        customApiKey: 'sk-test-secret-key-9876',
        autoReplyMaxPerConversation: 2,
        handoffAgentId: agentUser._id.toString(),
      },
      { headers: adminHeaders }
    );
    assert(
      saveCfgRes.status === 200 &&
        saveCfgRes.data.configured === true &&
        saveCfgRes.data.hasCustomApiKey === true &&
        saveCfgRes.data.customApiKeyMasked === '••••9876',
      'POST /api/ai/config returns sanitized masked key without raw secret'
    );
    assert(!('customApiKey' in saveCfgRes.data), 'Sanitized response never exposes raw customApiKey field');

    const storedTenant = await Tenant.findById(tenant._id).lean();
    assert(
      Boolean(storedTenant?.aiConfig?.customApiKey) &&
        storedTenant?.aiConfig?.customApiKey !== 'sk-test-secret-key-9876' &&
        decryptSecret(storedTenant?.aiConfig?.customApiKey) === 'sk-test-secret-key-9876',
      'Tenant.aiConfig.customApiKey is encrypted at rest and decrypts accurately'
    );

    // Verify masked key submission preserves stored encrypted key
    const updateCapRes = await axios.post(
      `${apiBase}/config`,
      {
        keyMode: 'byok',
        customApiKey: '••••9876',
        autoReplyMaxPerConversation: 3,
      },
      { headers: adminHeaders }
    );
    const afterMaskUpdate = await Tenant.findById(tenant._id).lean();
    assert(
      updateCapRes.data.autoReplyMaxPerConversation === 3 &&
        decryptSecret(afterMaskUpdate?.aiConfig?.customApiKey) === 'sk-test-secret-key-9876',
      'Updating config with masked placeholder preserves existing encrypted BYOK secret'
    );

    const byokExec = resolveTenantAiExecutionConfig(afterMaskUpdate?.aiConfig);
    assert(
      byokExec.keySource === 'byok' &&
        byokExec.provider === 'custom' &&
        byokExec.apiKey === 'sk-test-secret-key-9876',
      'resolveTenantAiExecutionConfig returns decrypted BYOK credentials'
    );

    // Verify secretCrypto encryptSecret sanity directly too
    assert(encryptSecret('abc123') !== 'abc123', 'encryptSecret transforms plaintext');

    // --- TEST GROUP 3: Playground (Agent access, Disabled switch ok, [[HANDOFF]], 0 Credits) ---
    console.log('\n--- 3. Playground Multi-turn, [[HANDOFF]] & RBAC ---');
    nextReplyContent = 'I am connecting you to our bridal specialist right away! [[HANDOFF]]';
    const pgRes = await axios.post(
      `${apiBase}/playground`,
      {
        messages: [{ role: 'user', content: 'I need urgent custom pricing and legal contract terms.' }],
      },
      { headers: agentHeaders }
    );
    assert(pgRes.status === 200, 'AGENT can run POST /api/ai/playground even when aiConfig.enabled=false');
    assert(
      pgRes.data.handoff === true &&
        typeof pgRes.data.reply === 'string' &&
        !pgRes.data.reply.includes('[[HANDOFF]]'),
      'Playground strips [[HANDOFF]] sentinel and flags handoff=true'
    );
    assert(
      pgRes.data.keySource === 'byok' &&
        pgRes.data.creditsCharged === 0 &&
        pgRes.data.usage?.totalTokens === 60 &&
        typeof pgRes.data.latencyMs === 'number',
      'Playground returns BYOK keySource, 0 creditsCharged, token usage & latencyMs'
    );

    // --- TEST GROUP 4: BYOK 0-Credit Bypass in Copilot + Exhausted Wallet Guard in Default Pipo ---
    console.log('\n--- 4. BYOK 0-Credit Execution & Default Pipo Wallet Exhaustion Guard ---');
    const summaryRes = await generateChatAiSummary({
      tenantId: tenant._id.toString(),
      customerId: customer._id.toString(),
    });
    assert(
      Boolean(summaryRes.overview) && summaryRes.sentiment === 'positive' && summaryRes.creditsUsed === 0,
      'generateChatAiSummary executes via BYOK even with 0 Pipo Wallet 1 credits'
    );

    const polishRes = await polishAgentDraft({
      tenantId: tenant._id.toString(),
      draft: 'yes we can do saturday booking pls confirm',
      tone: 'friendly',
    });
    assert(
      Boolean(polishRes.polishedDraft) &&
        !polishRes.polishedDraft.includes('pls') &&
        polishRes.creditsUsed === 0,
      'polishAgentDraft executes via BYOK even with 0 Pipo Wallet 1 credits'
    );

    // Test autoReplyMaxPerConversation guard on inbound auto-reply
    await Tenant.updateOne({ _id: tenant._id }, { $set: { 'aiConfig.enabled': true } });
    await Customer.updateOne({ _id: customer._id }, { $set: { aiReplyCount: 3 } });
    const cappedTenant = await Tenant.findById(tenant._id);
    const cappedCustomer = await Customer.findById(customer._id);
    const cappedRes = await handleAIAutoReply({
      tenant: cappedTenant!,
      customer: cappedCustomer!,
      incomingText: 'Hello are you open?',
    });
    assert(
      cappedRes.replied === false && String(cappedRes.reason || '').includes('limit reached'),
      'handleAIAutoReply enforces autoReplyMaxPerConversation limit'
    );

    // Reset customer count & check Default Pipo mode stops when Wallet 1 has 0 credits
    await Customer.updateOne({ _id: customer._id }, { $set: { aiReplyCount: 0, aiAutoReplyDisabled: false } });
    await Tenant.updateOne({ _id: tenant._id }, { $set: { 'aiConfig.keyMode': 'default_pipo' } });
    const freshTenantDefault = await Tenant.findById(tenant._id);
    const freshCustomerDefault = await Customer.findById(customer._id);
    const noCreditsRes = await handleAIAutoReply({
      tenant: freshTenantDefault!,
      customer: freshCustomerDefault!,
      incomingText: 'What is the price of haircut?',
    });
    assert(
      noCreditsRes.replied === false && String(noCreditsRes.reason || '').includes('Insufficient Pipo AI credits'),
      'Default Pipo mode rejects auto-reply when Wallet 1 balance is 0'
    );

    // --- TEST GROUP 5: Usage Telemetry RBAC & Aggregation + DELETE Reset ---
    console.log('\n--- 5. Usage Telemetry Aggregation, RBAC & DELETE Reset ---');
    let agentUsageBlocked = false;
    try {
      await axios.get(`${apiBase}/usage?days=7`, { headers: agentHeaders });
    } catch (err: any) {
      agentUsageBlocked = err?.response?.status === 403;
    }
    assert(agentUsageBlocked, 'GET /api/ai/usage forbids AGENT role with HTTP 403');

    // Allow fire-and-forget logAiUsage writes to flush to MongoDB
    await new Promise((r) => setTimeout(r, 120));

    const usageLogsCount = await AiUsageLog.countDocuments({ tenantId: tenant._id });
    assert(usageLogsCount >= 3, `AiUsageLog recorded ${usageLogsCount} BYOK usage entries (playground/summary/polish)`);

    const usageRes = await axios.get(`${apiBase}/usage?days=7&tz=Asia/Kolkata`, { headers: adminHeaders });
    assert(usageRes.status === 200, 'TENANT_ADMIN GET /api/ai/usage returns 200');
    assert(
      usageRes.data.totals.calls >= 3 &&
        usageRes.data.totals.byokCalls >= 3 &&
        usageRes.data.totals.pipoCreditsUsed === 0 &&
        usageRes.data.totals.handoffs >= 1 &&
        usageRes.data.totals.totalTokens >= 180,
      'Usage totals report calls, byokCalls, handoffs, 0 pipoCreditsUsed & totalTokens matching UI contract'
    );
    const nonZeroDay = (usageRes.data.daily || []).find((d: any) => d.calls > 0);
    assert(
      Array.isArray(usageRes.data.daily) &&
        usageRes.data.daily.length === 7 &&
        Boolean(nonZeroDay) &&
        nonZeroDay.byokTokens > 0 &&
        nonZeroDay.defaultTokens === 0,
      'Usage daily array has 7 zero-filled buckets with byokTokens/defaultTokens populated'
    );
    assert(
      Array.isArray(usageRes.data.byMode) &&
        usageRes.data.byMode.some((m: any) => m.mode === 'playground' && m.calls >= 1) &&
        Array.isArray(usageRes.data.byModel) &&
        usageRes.data.byModel.some((m: any) => m.keySource === 'byok' && m.tokens >= 60),
      'Usage byMode and byModel breakdowns include expected fields (calls, tokens, credits)'
    );

    const rrSaveRes = await axios.post(
      `${apiBase}/config`,
      { handoffAgentId: 'round_robin' },
      { headers: adminHeaders }
    );
    assert(
      rrSaveRes.status === 200 && rrSaveRes.data.handoffAgentId === 'round_robin',
      'POST /api/ai/config accepts handoffAgentId: "round_robin"'
    );
    const rr1 = await pickRoundRobinHandoffAgent(tenant);
    const rr2 = await pickRoundRobinHandoffAgent(tenant);
    assert(
      Boolean(rr1?._id) && Boolean(rr2?._id) && String(rr1?._id) !== String(rr2?._id),
      'pickRoundRobinHandoffAgent rotates across active staff via atomic tenant cursor'
    );

    const delRes = await axios.delete(`${apiBase}/config`, { headers: adminHeaders });
    assert(
      delRes.status === 200 &&
        delRes.data.configured === false &&
        delRes.data.keyMode === 'default_pipo' &&
        delRes.data.hasCustomApiKey === false,
      'DELETE /api/ai/config clears BYOK key and reverts to default_pipo'
    );

    console.log(`\n=== TEST SUITE FINISHED: ${passed} PASSED, ${failed} FAILED ===`);
    if (failed > 0) process.exitCode = 1;
  } finally {
    process.env.NODE_ENV = origNodeEnv;
    await new Promise<void>((resolve) => (apiServer ? apiServer.close(() => resolve()) : resolve()));
    await new Promise<void>((resolve) => (mockLlmServer ? mockLlmServer.close(() => resolve()) : resolve()));
    await mongoose.disconnect().catch(() => {});
    if (mongod) await mongod.stop();
  }
}

runTests().catch((err) => {
  console.error('Fatal test harness error:', err);
  process.exit(1);
});
