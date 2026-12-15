import assert from 'node:assert/strict';
import http from 'node:http';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';

process.env.THARO_SKIP_AUTO_BOOTSTRAP = 'true';
process.env.JWT_ACCESS_SECRET = 'phase-a4-pipo-bars-access-secret-32!';
process.env.JWT_REFRESH_SECRET = 'phase-a4-pipo-bars-refresh-secret-32!';
process.env.PUBLIC_LINK_SECRET = 'phase-a4-pipo-bars-public-link-32!';
process.env.CONNECTOR_ENCRYPTION_KEY = 'phase-a4-pipo-bars-connector-32!';
process.env.WEDDING_JWT_SECRET = 'phase-a4-pipo-bars-wedding-secret!';
process.env.BULLMQ_ENABLED = 'false';

import { app } from '../server';
import Tenant from '../core/tenant/Tenant';
import User from '../core/auth/User';
import Customer from '../core/messaging/Customer';
import Snippet from '../core/messaging/Snippet';
import BroadcastGroup from '../core/campaign/BroadcastGroup';
import ShortLink from '../core/campaign/ShortLink';
import MetaTemplate from '../core/templates/MetaTemplate';
import Workflow from '../core/automation/Workflow';
import WorkflowRun from '../core/automation/WorkflowRun';
import CustomEvent from '../core/automation/CustomEvent';
import SalonClient from '../models/salon/SalonClient';
import SalonService from '../models/salon/SalonService';
import SalonStaff from '../models/salon/SalonStaff';
import SalonAppointment from '../models/salon/SalonAppointment';
import SalonProduct from '../models/salon/SalonProduct';
import SalonInventoryBatch from '../models/salon/SalonInventoryBatch';
import SalonStockMovement from '../models/salon/SalonStockMovement';
import SalonSettings from '../models/salon/SalonSettings';
import ScheduledMessage from '../core/queue/ScheduledMessage';
import { getIstDateKey } from '../core/salon/salonHelpers';
import { hashPassword, signAccessToken } from '../core/auth/authService';
import { disconnectRedis } from '../core/resilience/redisClient';
import { ensureSalonPipoV2Initialized, undoBrokerPipoV2Step } from '../core/pipo/v2';
import { getToolForVertical } from '../core/pipo/v2/toolRegistry';
import PipoAuditLog from '../core/pipo/PipoAuditLog';
import { buildWhisperVocabularyPrompt } from '../core/voice/whisperService';
import { triggerWorkflowsForEvent } from '../core/automation/workflowEngine';
import { validateWorkflowGraph } from '../core/automation/workflowValidator';
import { runSalonSweeps } from '../core/queue/dispatchEngine';
import {
  createBroadcastGroup,
  resolveAudience,
  previewCsvAudience,
} from '../core/campaign/broadcastService';
import {
  getTenantTemplatesList,
  seedDefaultTemplatesIfEmpty,
} from '../core/templates/templateSyncService';
import { verifyPlivoWebhookSignature } from '../connectors/telephony/plivoService';

async function httpJson(
  baseUrl: string,
  method: string,
  path: string,
  options: { headers?: Record<string, string>; body?: any } = {}
): Promise<{ status: number; data: any; headers: Headers }> {
  const headers: Record<string, string> = { ...(options.headers || {}) };
  let rawBody: string | undefined;
  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
    rawBody = JSON.stringify(options.body);
  }
  const res = await fetch(`${baseUrl}${path}`, { method, headers, body: rawBody, redirect: 'manual' });
  const text = await res.text();
  let data: any = null;
  try {
    data = JSON.parse(text);
  } catch {
    data = { raw: text };
  }
  return { status: res.status, data, headers: res.headers };
}

async function run() {
  console.log('🧪 Starting Phase A4 Pipo AI, Automate, Broadcast & Connectors Tests...');
  const mongod = await MongoMemoryServer.create();
  await mongoose.connect(mongod.getUri());

  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const baseUrl = `http://127.0.0.1:${(server.address() as any).port}`;

  try {
    const pwHash = await hashPassword('PhaseA4Pass#123');
    const tenant = await Tenant.create({
      name: 'Aura Luxe Salon',
      slug: 'aura-luxe-a4',
      vertical: 'salon',
      planTier: 'standard_pro',
      billingStatus: 'active',
      subscriptionStatus: 'active',
      activeBranches: ['main'],
      settings: {
        chatVisibilityMode: 'assigned_and_collaborating',
        allowMemberSelfConnectWhatsapp: true,
      },
      wallet: { balance: 1000, lowBalanceThreshold: 100, autoPauseOnEmpty: false },
      callingWallet: { creditsBalance: 500 },
      pipoCredits: { balance: 500, monthlyAllocation: 500, usedThisCycle: 0 },
    } as any);
    const tid = tenant._id.toString();

    const admin = await User.create({
      tenantId: tenant._id,
      email: 'admin@auraluxe.in',
      passwordHash: pwHash,
      name: 'Asha Admin',
      role: 'TENANT_ADMIN',
      isActive: true,
    });
    const agent = await User.create({
      tenantId: tenant._id,
      email: 'agent@auraluxe.in',
      passwordHash: pwHash,
      name: 'Maya Agent',
      role: 'AGENT',
      isActive: true,
    });
    const viewer = await User.create({
      tenantId: tenant._id,
      email: 'viewer@auraluxe.in',
      passwordHash: pwHash,
      name: 'Kiran Viewer',
      role: 'VIEWER',
      isActive: true,
    });

    const adminToken = signAccessToken({
      userId: admin._id.toString(),
      email: admin.email,
      role: 'TENANT_ADMIN',
      tenantId: tid,
    });
    const agentToken = signAccessToken({
      userId: agent._id.toString(),
      email: agent.email,
      role: 'AGENT',
      tenantId: tid,
    });
    const viewerToken = signAccessToken({
      userId: viewer._id.toString(),
      email: viewer.email,
      role: 'VIEWER',
      tenantId: tid,
    });
    const adminHeaders = { Authorization: `Bearer ${adminToken}`, 'x-active-vertical': 'salon' };
    const agentHeaders = { Authorization: `Bearer ${agentToken}`, 'x-active-vertical': 'salon' };
    const viewerHeaders = { Authorization: `Bearer ${viewerToken}`, 'x-active-vertical': 'salon' };

    // 1. Pipo AI V2 Salon Tools & Multi-Doc Undo + Role Checks
    {
      ensureSalonPipoV2Initialized();
      const navTool = getToolForVertical('salon', 'salon.navigate');
      assert(navTool, 'salon.navigate tool should exist');

      const updTool = getToolForVertical('salon', 'salon.clients.update_profile_or_note');
      assert(updTool?.prepare, 'salon.clients.update_profile_or_note should exist');
      const deferredPrep = await updTool.prepare!(
        { clientId: '$step_1.entityId', notes: 'VIP hair gloss preference' },
        { tenantId: tid, userId: admin._id.toString(), userRole: 'principal', rawJwtRole: 'TENANT_ADMIN', branchId: 'main' }
      );
      assert(deferredPrep.resolvedArgs?.clientId === '$step_1.entityId', 'update_profile_or_note should accept DEFERRED_REF in prepare()');

      const waTplTool = getToolForVertical('salon', 'salon.whatsapp.send_approved_template');
      assert(waTplTool?.prepare, 'salon.whatsapp.send_approved_template should exist');
      const tplDeferredPrep = await waTplTool.prepare!(
        { clientId: '$step_1.entityId', templateName: 'salon_booking_confirmation', templateParams: ['Riya'] },
        { tenantId: tid, userId: admin._id.toString(), userRole: 'principal', rawJwtRole: 'TENANT_ADMIN', branchId: 'main' }
      );
      assert(tplDeferredPrep.resolvedArgs?.clientId === '$step_1.entityId', 'whatsapp.send_approved_template should accept DEFERRED_REF');

      const product = await SalonProduct.create({
        tenantId: tid,
        branchId: 'main',
        name: 'Keratin Smooth Mask',
        sku: 'KER-500',
        category: 'Retail',
        subCategory: 'Hair Care',
        brand: 'Aura',
        unitOfMeasure: 'pcs',
        costPrice: 500,
        price: 1200,
        sellingPrice: 1200,
        stockLevel: 5,
        lowStockThreshold: 10,
        isActive: true,
      });

      const invTool = getToolForVertical('salon', 'salon.inventory.adjust_stock');
      assert(invTool?.prepare, 'salon.inventory.adjust_stock should exist');
      const invPrep = await invTool.prepare!(
        { productQuery: product.sku, mode: 'restock', quantity: 4, reason: 'Restock test' },
        { tenantId: tid, userId: admin._id.toString(), userRole: 'principal', rawJwtRole: 'TENANT_ADMIN', branchId: 'main' }
      );
      assert(invPrep.resolvedArgs?.resolvedProductId === product._id.toString(), 'prepare should resolve product id');
      const invExec = await invTool.execute(invPrep.resolvedArgs, {
        tenantId: tid,
        userId: admin._id.toString(),
        userRole: 'principal',
        rawJwtRole: 'TENANT_ADMIN',
        branchId: 'main',
      });
      assert.equal(invExec.success, true, invExec.summary);
      assert(invExec.undo?.extraOps && invExec.undo.extraOps.length >= 2, 'Stock adjust should populate multi-doc undo extraOps');

      const batchCountAfterRestock = await SalonInventoryBatch.countDocuments({ tenantId: tid, productId: product._id.toString() });
      assert(batchCountAfterRestock >= 1, 'Restock via Pipo should create SalonInventoryBatch');
      const refreshedProduct: any = await SalonProduct.findOne({ _id: product._id, tenantId: tid }).lean();
      assert.equal(refreshedProduct?.stockLevel, 9, 'Product stockLevel rollup should reflect 5 + 4 = 9');

      // Record audit log for undo testing
      const auditDoc = await PipoAuditLog.create({
        tenantId: tid,
        userId: admin._id.toString(),
        sessionId: 'sess-a4-1',
        action: 'V2_STEP_EXECUTE',
        rawTranscript: 'Restock Keratin Smooth Mask by 4 units',
        toolName: 'salon.inventory.adjust_stock',
        summary: 'Added 4 units',
        undoToken: 'undo_v2_a4_stock_1',
        undoModelName: invExec.undo!.modelName,
        undoDocumentId: invExec.undo!.documentId,
        beforeSnapshot: invExec.undo!.beforeSnapshot,
        undoSteps: invExec.undo!.extraOps,
        undoOperation: invExec.undo!.operation,
      });
      assert(auditDoc._id);

      // Viewer / unauthorized role cannot undo
      const viewerUndo = await undoBrokerPipoV2Step({
        tenantId: tid,
        userId: viewer._id.toString(),
        userRole: 'VIEWER',
        undoToken: 'undo_v2_a4_stock_1',
      });
      assert.equal(viewerUndo.handled, true);
      assert.equal(viewerUndo.success, false, 'VIEWER must be blocked from Pipo undo');

      const agentUndo = await undoBrokerPipoV2Step({
        tenantId: tid,
        userId: agent._id.toString(),
        userRole: 'AGENT',
        undoToken: 'undo_v2_a4_stock_1',
      });
      assert.equal(agentUndo.handled, true);
      assert.equal(agentUndo.success, false, 'AGENT must be blocked from undoing another user high-privilege Pipo op');

      const adminUndo = await undoBrokerPipoV2Step({
        tenantId: tid,
        userId: admin._id.toString(),
        userRole: 'TENANT_ADMIN',
        undoToken: 'undo_v2_a4_stock_1',
      });
      assert.equal(adminUndo.handled, true);
      assert.equal(adminUndo.success, true, `Admin undo should succeed (got: ${adminUndo.message})`);
      const rolledBackProduct: any = await SalonProduct.findOne({ _id: product._id, tenantId: tid }).lean();
      assert.equal(rolledBackProduct?.stockLevel, 5, 'Multi-doc undo should restore product stockLevel to 5');

      // Voice Whisper vocabulary
      const salonPrompt = buildWhisperVocabularyPrompt('salon');
      assert(salonPrompt.toLowerCase().includes('balayage'), 'Salon Whisper prompt should contain salon keywords');
      assert(!salonPrompt.toLowerCase().includes('rera'), 'Salon Whisper prompt should not use Real Estate RERA prompt');
    }

    // 2. Automate Hardening, RBAC, Non-Dummy Contact, and Salon Sweeps
    {
      const customersBefore = await Customer.countDocuments({ tenantId: tenant._id });
      const wf = await Workflow.create({
        tenantId: tenant._id,
        vertical: 'salon',
        name: 'Low Stock Internal Alert',
        triggerEvent: 'low_stock',
        isActive: true,
        nodes: [
          { id: 'n1', type: 'trigger_low_stock', label: 'Low Stock', category: 'trigger', x: 0, y: 0, config: {} },
          { id: 'n2', type: 'send_text', label: 'Notify', category: 'messaging', x: 100, y: 0, config: { message: 'Restock {{productName}}' } },
        ],
        edges: [{ id: 'e1', source: 'n1', target: 'n2' }],
      });
      await triggerWorkflowsForEvent(tid, 'low_stock', null, { productName: 'Keratin Smooth Mask' });
      const customersAfter = await Customer.countDocuments({ tenantId: tenant._id });
      assert.equal(customersAfter, customersBefore, 'System trigger without phone must not create synthetic +910000000000 Customer');

      const fakeRun = await WorkflowRun.create({
        tenantId: tenant._id,
        workflowId: wf._id,
        workflowName: wf.name,
        customerId: new mongoose.Types.ObjectId(),
        customerPhone: '',
        triggerEvent: 'low_stock',
        status: 'waiting_reply',
      });
      const ce = await CustomEvent.create({
        tenantId: tenant._id,
        name: 'VIP Birthday',
        key: 'salon_client_birthday',
      });

      const agentCancel = await httpJson(baseUrl, 'POST', `/api/workflows/runs/${fakeRun._id}/cancel`, {
        headers: agentHeaders,
        body: { tenantId: tid },
      });
      assert.equal(agentCancel.status, 403, 'AGENT should receive 403 on workflow run cancel');

      const agentDelCe = await httpJson(baseUrl, 'DELETE', `/api/custom-events/${ce._id}?tenantId=${tid}`, {
        headers: agentHeaders,
      });
      assert.equal(agentDelCe.status, 403, 'AGENT should receive 403 on custom event delete');

      const adminCancel = await httpJson(baseUrl, 'POST', `/api/workflows/runs/${fakeRun._id}/cancel`, {
        headers: adminHeaders,
        body: { tenantId: tid },
      });
      assert.equal(adminCancel.status, 200, 'TENANT_ADMIN can cancel workflow run');

      // Run Salon sweeps cleanly
      const sweepRes = await runSalonSweeps(tid);
      assert(sweepRes.remindersQueued >= 0 && sweepRes.birthdaysTriggered >= 0, 'runSalonSweeps should execute cleanly');
    }

    // 3. Broadcast Filters (LTV, Visits, Tier, Last Visit, Operators, Opt-out, Visibility, SSRF & ShortLink)
    {
      const c1 = await Customer.create({
        tenantId: tenant._id,
        phone: '+919820001111',
        name: 'Priya VIP',
        assignedTo: agent._id,
        optOut: false,
      });
      const c2 = await Customer.create({
        tenantId: tenant._id,
        phone: '+919820002222',
        name: 'Ananya AdminOnly',
        assignedTo: admin._id,
        optOut: false,
      });
      const c3OptOut = await Customer.create({
        tenantId: tenant._id,
        phone: '+919820003333',
        name: 'Rohan OptedOut',
        assignedTo: agent._id,
        optOut: true,
      });

      await SalonClient.create([
        {
          tenantId: tid,
          branchId: 'main',
          name: 'Priya VIP',
          phone: '+919820001111',
          totalSpent: 25000,
          totalVisits: 8,
          membershipTier: 'Gold',
          lastVisit: new Date(Date.now() - 40 * 86400000),
        },
        {
          tenantId: tid,
          branchId: 'main',
          name: 'Ananya AdminOnly',
          phone: '+919820002222',
          totalSpent: 30000,
          totalVisits: 12,
          membershipTier: 'Platinum',
          lastVisit: new Date(Date.now() - 5 * 86400000),
        },
      ]);

      // Dynamic group preserves not_equals & gt operators
      const dynGroup = await createBroadcastGroup(tid, {
        name: 'Gold & Platinum Exclude OptOut',
        type: 'dynamic',
        dynamicRules: {
          match: 'all',
          conditions: [{ field: 'leadStage', operator: 'not_equals', value: 'unsubscribed' }],
        },
      });
      const createdGroup = await BroadcastGroup.findOne({ _id: dynGroup._id, tenantId: tenant._id }).lean();
      assert.equal(createdGroup?.dynamicRules?.conditions?.[0]?.operator, 'not_equals');

      // Salon domain filters + cancelled/no-show appointment exclusion + agent visibility scope
      const svc = await SalonService.create({
        tenantId: tid,
        branchId: 'main',
        name: 'Balayage Color',
        category: 'Hair Color',
        durationMinutes: 90,
        price: 5500,
      });
      const stylist = await SalonStaff.create({
        tenantId: tid,
        branchId: 'main',
        name: 'Zara Stylist',
        role: 'Senior Stylist',
        phone: '+919811111111',
      });
      await SalonAppointment.create({
        tenantId: tid,
        branchId: 'main',
        clientName: 'Ananya AdminOnly',
        clientPhone: '+919820002222',
        serviceId: svc._id.toString(),
        serviceName: 'Balayage Color',
        serviceCategory: 'Hair Color',
        stylistId: stylist._id.toString(),
        stylistName: 'Zara Stylist',
        chairNumber: 'Station 1',
        scheduledTime: new Date(),
        startTime: new Date(),
        endTime: new Date(Date.now() + 60 * 60000),
        durationMinutes: 60,
        price: 5500,
        status: 'cancelled',
      });

      const adminAud = await resolveAudience(
        tid,
        { excludeOptedOut: false },
        undefined,
        { industry: 'salon', filters: { salonMinLtv: 20000, salonMinVisits: 5, salonTier: 'Gold,Platinum' } },
        { userId: admin._id.toString(), role: 'TENANT_ADMIN' }
      );
      const adminIds = new Set(adminAud.map((a) => a.customerId));
      assert(adminIds.has(c1._id.toString()), 'Admin audience should match Priya (LTV>=20k, visits>=5, Gold)');
      assert(adminIds.has(c2._id.toString()), 'Admin audience should match Ananya (LTV>=20k, visits>=5, Platinum)');
      assert(!adminIds.has(c3OptOut._id.toString()), 'Opted-out customer must ALWAYS be excluded even when excludeOptedOut: false');

      const agentAud = await resolveAudience(
        tid,
        { excludeOptedOut: false },
        undefined,
        { industry: 'salon', filters: { salonMinLtv: 20000 } },
        { userId: agent._id.toString(), role: 'AGENT' }
      );
      const agentIds = new Set(agentAud.map((a) => a.customerId));
      assert(agentIds.has(c1._id.toString()), 'Agent audience includes own assigned customer');
      assert(!agentIds.has(c2._id.toString()), 'Agent audience must NOT include admin-assigned customer');

      // CSV preview must still exclude opted-out even when excludeOptedOut: false
      const csvPrev = await previewCsvAudience(
        tid,
        [
          { phone: '+919820001111', name: 'Priya VIP' },
          { phone: '+919820003333', name: 'Rohan OptedOut' },
        ],
        { excludeOptedOut: false }
      );
      assert.equal(csvPrev.recipients.length, 1);
      assert.equal(csvPrev.optOutCount, 1);

      // SSRF blocked in campaign mediaHeaderUrl
      const ssrfCamp = await httpJson(baseUrl, 'POST', '/api/campaigns', {
        headers: adminHeaders,
        body: {
          tenantId: tid,
          name: 'SSRF Media Test',
          templateName: 'salon_booking_confirmation',
          mediaHeaderUrl: 'http://127.0.0.1:8080/internal-secret.jpg',
          scheduledAt: new Date(Date.now() + 3600 * 1000).toISOString(),
        },
      });
      assert.equal(ssrfCamp.status, 400, 'Private IP mediaHeaderUrl should be rejected with 400');

      // ShortLink safe redirect
      const badShort = await ShortLink.create({
        shortCode: 'badssrf1',
        tenantId: tenant._id,
        targetUrl: 'http://127.0.0.1/admin',
      });
      assert(badShort._id);
      const redirectRes = await httpJson(baseUrl, 'GET', '/r/badssrf1');
      assert.equal(redirectRes.status, 404, 'Unsafe internal ShortLink redirect target must be rejected with 404');
    }

    // 4. Template Seed Preservation & Salon Snippets + Meta Ads RBAC + Plivo Prod + Review Redirect
    {
      await seedDefaultTemplatesIfEmpty(tid, 'waba_test_1', 'salon');
      const tplDoc = await MetaTemplate.findOne({ tenantId: tenant._id, name: 'salon_booking_confirmation' });
      assert(tplDoc, 'Fixed Salon template should seed initially');
      const customDisplay = 'Customized Booking Title A4';
      await MetaTemplate.updateOne({ _id: tplDoc._id, tenantId: tenant._id }, { $set: { displayName: customDisplay } });

      // Calling GET /api/tenants/:slug/templates (getTenantTemplatesList) must NOT overwrite customized template
      await getTenantTemplatesList(tid, { vertical: 'salon', wabaId: 'waba_test_1' });
      const afterGet = await MetaTemplate.findOne({ _id: tplDoc._id, tenantId: tenant._id }).lean();
      assert.equal(afterGet?.displayName, customDisplay, 'GET /templates must not overwrite customized Salon template');

      // Snippets seeded on Salon workspace must NOT contain clinic copy
      const snippetsRes = await httpJson(baseUrl, 'GET', `/api/tenants/${tenant.slug}/snippets?vertical=salon`, {
        headers: adminHeaders,
      });
      assert.equal(snippetsRes.status, 200);
      const snippetJson = JSON.stringify(snippetsRes.data.snippets || []);
      assert(!snippetJson.includes('Clinic Address'), 'Salon snippets must not contain Clinic Address');
      assert(!snippetJson.includes('clinic@upi'), 'Salon snippets must not contain clinic@upi');

      // Meta Ads config locked to admins & persists pageId / adAccountId
      const agentMetaGet = await httpJson(baseUrl, 'GET', '/api/meta-ads/config', { headers: agentHeaders });
      assert.equal(agentMetaGet.status, 403, 'AGENT should receive 403 on GET /api/meta-ads/config');

      const adminMetaPut = await httpJson(baseUrl, 'PUT', '/api/meta-ads/config', {
        headers: adminHeaders,
        body: {
          pixelId: '123456789012345',
          pageId: 'page_998877',
          adAccountId: 'act_445566',
          enabled: true,
        },
      });
      assert.equal(adminMetaPut.status, 200);
      const adminMetaGet = await httpJson(baseUrl, 'GET', '/api/meta-ads/config', { headers: adminHeaders });
      assert.equal(adminMetaGet.status, 200);
      assert.equal(adminMetaGet.data.pageId, 'page_998877');
      assert.equal(adminMetaGet.data.adAccountId, 'act_445566');

      // Plivo unsigned webhook blocked in prod even with ALLOW_UNSIGNED_TELEPHONY_WEBHOOKS=true
      const prevEnv = process.env.NODE_ENV;
      const prevAllow = process.env.ALLOW_UNSIGNED_TELEPHONY_WEBHOOKS;
      process.env.NODE_ENV = 'production';
      process.env.ALLOW_UNSIGNED_TELEPHONY_WEBHOOKS = 'true';
      const plivoOk = verifyPlivoWebhookSignature({ header: () => '', protocol: 'https', originalUrl: '/api/plivo', get: () => 'api.tharo.tech' } as any);
      process.env.NODE_ENV = prevEnv;
      process.env.ALLOW_UNSIGNED_TELEPHONY_WEBHOOKS = prevAllow;
      assert.equal(plivoOk, false, 'Plivo webhook verification must fail closed in production');

      // Review redirect resolves SalonSettings.googleProfile.reviewUrl
      await SalonSettings.findOneAndUpdate(
        { tenantId: tid, branchId: 'main' },
        { $set: { googleProfile: { reviewUrl: 'https://g.page/r/aura-luxe-verified/review' } } },
        { upsert: true }
      );
      const custForReview = await Customer.findOne({ tenantId: tenant._id, phone: '+919820001111' });
      const revRes = await httpJson(baseUrl, 'GET', `/r/${tid}/${custForReview!._id.toString()}`);
      assert.equal(revRes.status, 302);
      assert.equal(
        revRes.headers.get('location'),
        'https://g.page/r/aura-luxe-verified/review',
        'Review redirect should use SalonSettings.googleProfile.reviewUrl'
      );

      // Clean unused snippet reference check
      const snipCount = await Snippet.countDocuments({ tenantId: tenant._id });
      assert(snipCount > 0, 'Salon snippets should be created');
    }

    // 5. Phase A5 Polish: Loop-Break Default Edge, Book Slot Conflicts & Snippet Ownership RBAC
    {
      // 5a. send_interactive wired via default edge inside cycle triggers INFINITE_LOOP_RISK
      const defaultCycleRes = validateWorkflowGraph(
        [
          { id: 't1', type: 'trigger_keyword', label: 'Keyword', category: 'trigger', x: 0, y: 0, config: { keywords: ['hi'] } },
          { id: 'n1', type: 'send_interactive', label: 'Menu', category: 'messaging', x: 100, y: 0, config: { bodyText: 'Choose:', buttons: [{ id: 'btn_0', title: 'Yes' }] } },
          { id: 'n2', type: 'send_text', label: 'Ping', category: 'messaging', x: 200, y: 0, config: { message: 'hi' } },
        ],
        [
          { id: 'e1', source: 't1', target: 'n1' },
          { id: 'e2', source: 'n1', target: 'n2' },
          { id: 'e3', source: 'n2', target: 'n1' },
        ]
      );
      assert.equal(defaultCycleRes.valid, false, 'Cycle through send_interactive default edge must fail validation');
      assert(defaultCycleRes.errors.some((e) => e.code === 'INFINITE_LOOP_RISK'));

      // 5b. Branched send_interactive (all outgoing edges have sourceHandle) breaks loop validly
      const branchedCycleRes = validateWorkflowGraph(
        [
          { id: 't1', type: 'trigger_keyword', label: 'Keyword', category: 'trigger', x: 0, y: 0, config: { keywords: ['hi'] } },
          { id: 'n1', type: 'send_interactive', label: 'Menu', category: 'messaging', x: 100, y: 0, config: { bodyText: 'Choose:', buttons: [{ id: 'btn_0', title: 'Yes' }] } },
          { id: 'n2', type: 'send_text', label: 'Retry', category: 'messaging', x: 200, y: 0, config: { message: 'retry' } },
        ],
        [
          { id: 'e1', source: 't1', target: 'n1' },
          { id: 'e2', source: 'n1', sourceHandle: 'btn_0', target: 'n2' },
          { id: 'e3', source: 'n2', target: 'n1' },
        ]
      );
      assert.equal(branchedCycleRes.valid, true, 'Branched send_interactive cycle should pass validation');

      // 5c. Non-admin agent cannot PUT/DELETE global or peer snippets, only own created snippets
      const globalSnippet = await Snippet.findOne({ tenantId: tenant._id }).lean();
      assert(globalSnippet, 'Global Salon snippet should exist');
      const agentEditGlobal = await httpJson(
        baseUrl,
        'PUT',
        `/api/tenants/${tenant.slug}/snippets/${globalSnippet!._id}`,
        { headers: agentHeaders, body: { content: 'Hacked hours' } }
      );
      assert.equal(agentEditGlobal.status, 403, 'AGENT must receive 403 editing global snippet');

      const agentDelGlobal = await httpJson(
        baseUrl,
        'DELETE',
        `/api/tenants/${tenant.slug}/snippets/${globalSnippet!._id}`,
        { headers: agentHeaders }
      );
      assert.equal(agentDelGlobal.status, 403, 'AGENT must receive 403 deleting global snippet');

      const ownCreate = await httpJson(baseUrl, 'POST', `/api/tenants/${tenant.slug}/snippets`, {
        headers: agentHeaders,
        body: { code: 'agent_note', title: 'My Note', content: 'Custom greeting', scope: 'everyone' },
      });
      assert.equal(ownCreate.status, 201);
      const ownEdit = await httpJson(
        baseUrl,
        'PUT',
        `/api/tenants/${tenant.slug}/snippets/${ownCreate.data.snippet._id}`,
        { headers: agentHeaders, body: { content: 'Updated greeting' } }
      );
      assert.equal(ownEdit.status, 200, 'AGENT can edit own snippet');

      // 5d. book_slot_action blocks double-booked stylist/client slots
      const bookCustomer = await Customer.findOne({ tenantId: tenant._id, phone: '+919820001111' });
      const bookWf = await Workflow.create({
        tenantId: tenant._id,
        vertical: 'salon',
        name: 'Slot Book Conflict Test',
        triggerEvent: 'appointment_booked',
        isActive: true,
        nodes: [
          { id: 't1', type: 'trigger_manual', label: 'Manual', category: 'trigger', x: 0, y: 0, config: {} },
          {
            id: 'b1',
            type: 'book_slot_action',
            label: 'Book Slot',
            category: 'crm',
            x: 100,
            y: 0,
            config: { offsetHours: 48, durationMinutes: 45, staffName: 'Zara Stylist', serviceName: 'Keratin Spa', chairNumber: 'Station 2' },
          },
        ],
        edges: [{ id: 'e1', source: 't1', target: 'b1' }],
      });
      await triggerWorkflowsForEvent(tid, 'manual', bookCustomer!, { workflowId: bookWf._id.toString() });
      const conflictRunCountBefore = await SalonAppointment.countDocuments({ tenantId: tid, serviceName: 'Keratin Spa' });
      assert.equal(conflictRunCountBefore, 1, 'First book_slot_action should succeed');
      await triggerWorkflowsForEvent(tid, 'manual', bookCustomer!, { workflowId: bookWf._id.toString() });
      const conflictRunCountAfter = await SalonAppointment.countDocuments({ tenantId: tid, serviceName: 'Keratin Spa' });
      assert.equal(conflictRunCountAfter, 1, 'Overlapping second book_slot_action must be blocked cleanly');
    }

    // 6. Wave 2: BUG-84 Pipo CRM Sync, BUG-85 Dynamic Birthday Template, BUG-91 ShortLink Bot Filter, BUG-92 IST Analytics
    {
      console.log('6. Testing Wave 2 fixes (BUG-84 Pipo sync, BUG-85 birthday template, BUG-91 bot filter, BUG-92 ART)...');
      // BUG-84: Pipo send_approved_template respects ctx.branchId, stamps 'Salon Client' + vertical='salon' & syncs SalonClient
      const branchClient = await SalonClient.create({
        tenantId: tid,
        branchId: 'branch_east',
        name: 'East Branch Guest',
        phone: '+919820009770',
        segment: 'New',
      });
      await MetaTemplate.findOneAndUpdate(
        { tenantId: tenant._id, wabaId: 'waba_test_1', name: 'salon_booking_confirmation', language: 'en' },
        { $set: { status: 'APPROVED', category: 'UTILITY', bodyText: 'Hi {{1}}' } },
        { upsert: true }
      );
      const waTool = getToolForVertical('salon', 'salon.whatsapp.send_approved_template')!;
      await waTool.execute(
        {
          resolvedClientId: branchClient._id.toString(),
          resolvedPhone: '+919820009770',
          resolvedClientName: 'East Branch Guest',
          templateName: 'salon_booking_confirmation',
          templateLanguage: 'en',
          templateParams: ['East Branch Guest'],
        },
        {
          tenantId: tid,
          userId: admin._id.toString(),
          userRole: 'principal',
          rawJwtRole: 'TENANT_ADMIN',
          branchId: 'branch_east',
        }
      ).catch(() => {});
      const syncedCust: any = await Customer.findOne({ tenantId: tenant._id, phone: '+919820009770' }).lean();
      assert(syncedCust, 'BUG-84: Customer created for East Branch Guest');
      assert(Array.isArray(syncedCust.tags) && syncedCust.tags.includes('Salon Client'), 'BUG-84: Stamps Salon Client tag');
      assert.equal(syncedCust.customFields?.vertical, 'salon', 'BUG-84: Stamps vertical=salon');

      // BUG-85: Birthday sweep skips outside 24h when no APPROVED template exists, and uses custom salonPolicy mapping when approved
      const todayMmDd = getIstDateKey().slice(5, 10);
      await SalonClient.create({
        tenantId: tid,
        branchId: 'main',
        name: 'Bday Unapproved Outside24h',
        phone: '+919820009771',
        dateOfBirth: `1996-${todayMmDd}`,
      });
      await Customer.create({
        tenantId: tenant._id,
        name: 'Bday Unapproved Outside24h',
        phone: '+919820009771',
        lastMessageReceivedAt: new Date(Date.now() - 48 * 3600 * 1000),
      });
      const skipSweep = await runSalonSweeps(tid);
      assert.equal(skipSweep.birthdaysTriggered, 0, 'BUG-85: Skips birthday dispatch without approved template outside 24h');

      await MetaTemplate.create({
        tenantId: tenant._id,
        wabaId: 'waba_test_1',
        metaTemplateId: 'tpl_vip_bday_custom',
        name: 'vip_bday_custom',
        category: 'MARKETING',
        language: 'en',
        status: 'APPROVED',
        bodyText: 'Happy Birthday {{1}}!',
      });
      await Tenant.updateOne(
        { _id: tenant._id },
        { $set: { 'settings.salonPolicy.notificationTemplateMap.birthday': 'vip_bday_custom' } }
      );
      await SalonClient.create({
        tenantId: tid,
        branchId: 'main',
        name: 'Bday Approved Custom',
        phone: '+919820009772',
        dateOfBirth: `1995-${todayMmDd}`,
      });
      const okSweep = await runSalonSweeps(tid);
      assert.equal(okSweep.birthdaysTriggered, 1, 'BUG-85: Triggers approved mapped birthday template');
      const queuedBday: any = await ScheduledMessage.findOne({
        tenantId: tenant._id,
        recipientPhone: '+919820009772',
        'payload.templateName': 'vip_bday_custom',
      }).lean();
      assert(queuedBday, 'BUG-85: Enqueues mapped APPROVED birthday template');

      // BUG-91: ShortLink skips clickCount increments for bots & HEAD, while validating safety first
      const botShort = await ShortLink.create({
        shortCode: 'botfilter1',
        tenantId: tenant._id,
        targetUrl: 'https://example.com/offer',
        clickCount: 0,
      });
      const waPreviewRes = await fetch(`${baseUrl}/r/botfilter1`, {
        headers: { 'User-Agent': 'WhatsApp/2.24.1 N' },
        redirect: 'manual',
      });
      assert.equal(waPreviewRes.status, 302);
      const headRes = await fetch(`${baseUrl}/r/botfilter1`, {
        method: 'HEAD',
        headers: { 'User-Agent': 'Mozilla/5.0' },
        redirect: 'manual',
      });
      assert.equal(headRes.status, 302);
      const afterBot: any = await ShortLink.findById(botShort._id).setOptions({ controlPlaneBypass: true } as any).lean();
      assert.equal(afterBot.clickCount, 0, 'BUG-91: Bot and HEAD requests must not increment clickCount');

      const humanRes = await fetch(`${baseUrl}/r/botfilter1`, {
        headers: { 'User-Agent': 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)' },
        redirect: 'manual',
      });
      assert.equal(humanRes.status, 302);
      const afterHuman: any = await ShortLink.findById(botShort._id).setOptions({ controlPlaneBypass: true } as any).lean();
      assert.equal(afterHuman.clickCount, 1, 'BUG-91: Real human click increments clickCount once');

      // BUG-92: Analytics ART prefers resolvedAt over updatedAt
      const resCust = await Customer.create({
        tenantId: tenant._id,
        name: 'ART Check Client',
        phone: '+919820009773',
        assignedTo: admin._id,
        chatStatus: 'resolved',
        createdAt: new Date(Date.now() - 40 * 60000),
        resolvedAt: new Date(Date.now() - 20 * 60000),
      });
      assert(resCust._id);
      const agentAnalyticsRes = await httpJson(baseUrl, 'GET', '/api/analytics/agents?days=7', { headers: adminHeaders });
      assert.equal(agentAnalyticsRes.status, 200);
      const adminAgentStats = agentAnalyticsRes.data.agents.find((a: any) => a.agentId === admin._id.toString());
      assert(adminAgentStats && adminAgentStats.avgResolutionMinutes >= 15 && adminAgentStats.avgResolutionMinutes <= 25, 'BUG-92: Uses resolvedAt - createdAt (~20m)');
    }

    console.log('✅ All Phase A4 Pipo AI, Automate, Broadcast & Connectors assertions passed!');
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await disconnectRedis().catch(() => {});
    await mongoose.disconnect().catch(() => {});
    await mongod.stop().catch(() => {});
  }
}

run().catch((err) => {
  console.error('❌ Phase A4 test failed:', err);
  process.exit(1);
});
