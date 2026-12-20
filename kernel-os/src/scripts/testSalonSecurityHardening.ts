import assert from 'node:assert/strict';
import http from 'node:http';
import crypto from 'node:crypto';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';

process.env.THARO_SKIP_AUTO_BOOTSTRAP = 'true';
process.env.JWT_ACCESS_SECRET = 'phase-a1-test-jwt-access-secret-32!';
process.env.JWT_REFRESH_SECRET = 'phase-a1-test-jwt-refresh-secret-32!';
process.env.PUBLIC_LINK_SECRET = 'phase-a1-test-public-link-secret-32!';
process.env.CONNECTOR_ENCRYPTION_KEY = 'phase-a1-test-connector-key-32byte!';
process.env.WEDDING_JWT_SECRET = 'phase-a1-test-wedding-secret-32byte!';
process.env.BULLMQ_ENABLED = 'false';

import { app } from '../server';
import Tenant from '../core/tenant/Tenant';
import User from '../core/auth/User';
import UserSession from '../core/auth/UserSession';
import Membership, { mapMembershipRoleToLegacyRole } from '../core/auth/Membership';
import Invite, { hashInviteToken } from '../core/auth/Invite';
import Customer from '../core/messaging/Customer';
import Message from '../core/messaging/Message';
import Workflow from '../core/automation/Workflow';
import BroadcastGroup from '../core/campaign/BroadcastGroup';
import ShortLink from '../core/campaign/ShortLink';
import SavedInboxView from '../core/messaging/SavedInboxView';
import Snippet from '../core/messaging/Snippet';
import WhatsAppFlow from '../core/messaging/WhatsAppFlow';
import WhatsAppGroup from '../core/messaging/WhatsAppGroup';
import CustomEvent from '../core/automation/CustomEvent';
import SalonStaff from '../models/salon/SalonStaff';
import SalonService from '../models/salon/SalonService';
import SalonAppointment from '../models/salon/SalonAppointment';
import SalonClient from '../models/salon/SalonClient';
import SalonInvoice from '../models/salon/SalonInvoice';
import SalonExpense from '../models/salon/SalonExpense';
import SalonPayroll from '../models/salon/SalonPayroll';
import SalonProduct from '../models/salon/SalonProduct';
import SalonSettings from '../models/salon/SalonSettings';
import { getOrCreateSalonSettings } from '../core/salon/salonHelpers';
import { hashPassword, signAccessToken } from '../core/auth/authService';
import { shouldDeliverRealtimeEvent, maskRealtimePayloadForScope } from '../core/events/realtimeEventHub';
import { generateUPIPaymentLink } from '../connectors/payments/upiConnector';
import { sanitizeSupportImpersonationPayload } from '../core/hq/supportImpersonationMiddleware';
import { exportTenantDataArchive } from '../core/tenant/tenantExportService';
import WorkspaceRole from '../models/WorkspaceRole';
import CallRecord from '../models/telephony/CallRecord';
import { disconnectRedis } from '../core/resilience/redisClient';

async function httpJson(
  baseUrl: string,
  method: string,
  path: string,
  options: { headers?: Record<string, string>; body?: any } = {}
): Promise<{ status: number; headers: Headers; data: any; text: string }> {
  const headers: Record<string, string> = { ...(options.headers || {}) };
  let rawBody: string | undefined;
  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
    rawBody = JSON.stringify(options.body);
  }
  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers,
    body: rawBody,
  });
  const text = await res.text();
  let data: any = null;
  try {
    data = JSON.parse(text);
  } catch {
    data = null;
  }
  return { status: res.status, headers: res.headers, data, text };
}

async function createAuthedUser(params: {
  tenantId: mongoose.Types.ObjectId;
  email: string;
  role: 'SUPER_ADMIN' | 'TENANT_ADMIN' | 'MANAGER' | 'AGENT' | 'VIEWER';
  canExportCsv?: boolean;
  maskPhoneNumbers?: boolean;
  assignedChannels?: string[];
}): Promise<{ user: any; token: string }> {
  const passwordHash = await hashPassword('TestPass#12345');
  const user = await User.create({
    name: params.email.split('@')[0],
    email: params.email.toLowerCase(),
    passwordHash,
    tenantId: params.tenantId,
    role: params.role,
    isActive: true,
    ...(params.canExportCsv !== undefined ? { canExportCsv: params.canExportCsv } : {}),
    ...(params.maskPhoneNumbers !== undefined ? { maskPhoneNumbers: params.maskPhoneNumbers } : {}),
    ...(params.assignedChannels ? { assignedChannels: params.assignedChannels } : {}),
  });
  const sid = `sid_${crypto.randomBytes(8).toString('hex')}`;
  await UserSession.create({
    userId: user._id,
    tenantId: params.tenantId,
    sid,
    isRevoked: false,
    expiresAt: new Date(Date.now() + 3600_000),
  });
  const token = signAccessToken({
    userId: user._id.toString(),
    tenantId: params.tenantId.toString(),
    role: params.role,
    email: user.email,
    sid,
  });
  return { user, token };
}

async function run() {
  const mongod = await MongoMemoryServer.create();
  await mongoose.connect(mongod.getUri());

  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address() as any;
  const baseUrl = `http://127.0.0.1:${addr.port}`;

  try {
    console.log('1. Seeding tenants & RBAC users...');
    const tenantA = await Tenant.create({
      name: 'Glow Studio Alpha',
      slug: 'glow-alpha',
      vertical: 'salon',
      planTier: 'ultra',
      active: true,
      billingStatus: 'active',
      subscriptionStatus: 'active',
      channels: [
        {
          channelId: 'ch_alpha_1',
          label: 'Alpha Main',
          wabaId: 'waba_alpha_1',
          phoneNumberId: 'pn_alpha_1',
          displayPhoneNumber: '+91 9820001001',
          accessToken: 'test-token-alpha',
          isDefault: true,
        },
      ],
      widgetConfig: {
        enabled: true,
        accentColor: '#ff0000;background:url(javascript:alert(1))',
        welcomeText: 'Welcome to Alpha',
        position: 'bottom-right',
      },
    });
    const tenantB = await Tenant.create({
      name: 'Velvet Salon Beta',
      slug: 'velvet-beta',
      vertical: 'salon',
      active: true,
      billingStatus: 'active',
      subscriptionStatus: 'active',
    });

    const superAdmin = await createAuthedUser({
      tenantId: tenantA._id,
      email: 'super@alpha.test',
      role: 'SUPER_ADMIN',
    });
    const manager = await createAuthedUser({
      tenantId: tenantA._id,
      email: 'manager@alpha.test',
      role: 'MANAGER',
    });
    const agent = await createAuthedUser({
      tenantId: tenantA._id,
      email: 'agent@alpha.test',
      role: 'AGENT',
    });
    const viewer = await createAuthedUser({
      tenantId: tenantA._id,
      email: 'viewer@alpha.test',
      role: 'VIEWER',
    });
    const exporterAgent = await createAuthedUser({
      tenantId: tenantA._id,
      email: 'exporter@alpha.test',
      role: 'AGENT',
      canExportCsv: true,
      maskPhoneNumbers: false,
    });

    // ── Check User defaults & Membership role mapping ───────────────────────
    console.log('2. Verifying User role defaults & Membership mapping...');
    assert.equal(superAdmin.user.canExportCsv, true);
    assert.equal(superAdmin.user.maskPhoneNumbers, false);
    assert.equal(agent.user.canExportCsv, false);
    assert.equal(agent.user.maskPhoneNumbers, true);
    assert.equal(viewer.user.canExportCsv, false);
    assert.equal(viewer.user.maskPhoneNumbers, true);
    assert.equal(mapMembershipRoleToLegacyRole('manager'), 'MANAGER');
    assert.equal(mapMembershipRoleToLegacyRole('supervisor'), 'MANAGER');
    assert.equal(mapMembershipRoleToLegacyRole('owner'), 'TENANT_ADMIN');

    // ── Check tenantQueryPlugin aggregate/distinct & 27 registered models ───
    console.log('3. Verifying tenantQueryPlugin aggregate/distinct & model coverage...');
    const protectedModels: Array<[string, mongoose.Model<any>]> = [
      ['SalonAppointment', SalonAppointment],
      ['SalonInvoice', SalonInvoice],
      ['SalonExpense', SalonExpense],
      ['SalonPayroll', SalonPayroll],
      ['SalonProduct', SalonProduct],
      ['SalonSettings', SalonSettings],
      ['BroadcastGroup', BroadcastGroup],
      ['ShortLink', ShortLink],
      ['SavedInboxView', SavedInboxView],
      ['Snippet', Snippet],
      ['WhatsAppFlow', WhatsAppFlow],
      ['WhatsAppGroup', WhatsAppGroup],
      ['CustomEvent', CustomEvent],
    ];
    for (const [label, Model] of protectedModels) {
      await assert.rejects(
        () => (Model as any).find({}).exec(),
        /Missing required tenantId filter/,
        `${label}.find() should reject without tenantId`
      );
      await assert.rejects(
        () => (Model as any).distinct('_id', {}).exec(),
        /Missing required tenantId filter/,
        `${label}.distinct() should reject without tenantId`
      );
      await assert.rejects(
        () => (Model as any).aggregate([{ $limit: 1 }]).exec(),
        /Missing required leading \$match tenantId filter/,
        `${label}.aggregate() should reject without leading $match tenantId`
      );
    }
    const validAgg = await SalonAppointment.aggregate([
      { $match: { tenantId: tenantA._id.toString() } },
      { $limit: 1 },
    ]);
    assert.ok(Array.isArray(validAgg));

    // ── Check non-demo getOrCreateSalonSettings isolation ───────────────────
    console.log('4. Verifying clean non-demo SalonSettings initialization...');
    const alphaSettings = await getOrCreateSalonSettings(tenantA._id.toString(), 'main');
    assert.equal(alphaSettings.branchName, 'Glow Studio Alpha');
    assert.equal(alphaSettings.gstin, '');
    assert.equal(alphaSettings.coupons.length, 0);
    assert.ok(!String(alphaSettings.address || '').includes('Calicut'));

    // ── Check Public Storefront hardening (/public/info & /public/book) ─────
    console.log('5. Verifying public endpoints projection, anti-enumeration, and no client leak...');
    const noSlugInfo = await httpJson(baseUrl, 'GET', '/api/salon/public/info', {
      headers: { 'x-tenant-id': tenantA._id.toString() },
    });
    assert.ok([400, 404].includes(noSlugInfo.status));

    await SalonStaff.create({
      tenantId: tenantA._id.toString(),
      branchId: 'main',
      name: 'Zoya Khan',
      phone: '+919820009999',
      email: 'zoya.private@alpha.test',
      role: 'Senior Stylist',
      chairNumber: 'Chair 1',
      specialties: ['Balayage'],
      status: 'available',
      salaryBase: 45000,
      bankDetails: { upiId: 'zoya@okicici' },
    });
    const svc = await SalonService.create({
      tenantId: tenantA._id.toString(),
      branchId: 'main',
      name: 'Signature Haircut',
      category: 'Haircuts & Styling',
      durationMinutes: 45,
      price: 900,
      isActive: true,
    });

    const pubInfo = await httpJson(baseUrl, 'GET', '/api/salon/public/info?slug=glow-alpha');
    assert.equal(pubInfo.status, 200);
    assert.equal(pubInfo.headers.has('ratelimit-limit'), true);
    assert.equal(pubInfo.data.stylists.length, 1);
    assert.equal(pubInfo.data.stylists[0].name, 'Zoya Khan');
    assert.equal(pubInfo.data.stylists[0].phone, undefined);
    assert.equal(pubInfo.data.stylists[0].email, undefined);
    assert.equal(pubInfo.data.stylists[0].salaryBase, undefined);
    assert.equal(pubInfo.data.stylists[0].bankDetails, undefined);

    const pubBookDate = new Date(Date.now() + 3 * 86400000 + 330 * 60000);
    if (pubBookDate.getUTCDay() === 0) pubBookDate.setUTCDate(pubBookDate.getUTCDate() + 1);
    const pubBookDateStr = pubBookDate.toISOString().slice(0, 10);

    const pubBook = await httpJson(baseUrl, 'POST', '/api/salon/public/book', {
      body: {
        slug: 'glow-alpha',
        clientName: 'Priya Menon',
        clientPhone: '+919820008888',
        serviceId: svc._id.toString(),
        date: pubBookDateStr,
        timeSlot: '11:00',
      },
    });
    assert.equal(pubBook.status, 201);
    assert.equal(pubBook.data.client, undefined);
    assert.ok(pubBook.data.appointment?._id);

    // ── Check Branch isolation on :id reads/mutations ────────────────────────
    console.log('6. Verifying branchId isolation on :id routes...');
    const mainApptId = pubBook.data.appointment._id;
    const crossBranchUpdate = await httpJson(
      baseUrl,
      'PATCH',
      `/api/salon/appointments/${mainApptId}?branchId=branch_south`,
      {
        headers: { Authorization: `Bearer ${superAdmin.token}` },
        body: { notes: 'Should not cross branches' },
      }
    );
    assert.equal(crossBranchUpdate.status, 404);

    // ── Check ZERO GET DB mutations on /staff & /payroll + RBAC ──────────────
    console.log('7. Verifying zero GET DB mutations on /staff and /payroll + Manager RBAC...');
    const staffWithoutStatutory = await SalonStaff.create({
      tenantId: tenantA._id.toString(),
      branchId: 'main',
      name: 'Riya Verma',
      phone: '+919820007777',
      role: 'Colorist',
      chairNumber: 'Chair 2',
      status: 'available',
    });
    const beforeUpdatedAt = new Date(staffWithoutStatutory.updatedAt).getTime();

    const agentStaffRes = await httpJson(baseUrl, 'GET', '/api/salon/staff', {
      headers: { Authorization: `Bearer ${agent.token}` },
    });
    assert.equal(agentStaffRes.status, 403);

    const agentPayrollRes = await httpJson(baseUrl, 'GET', '/api/salon/payroll?month=2026-12', {
      headers: { Authorization: `Bearer ${agent.token}` },
    });
    assert.equal(agentPayrollRes.status, 403);

    const mgrStaffRes = await httpJson(baseUrl, 'GET', '/api/salon/staff', {
      headers: { Authorization: `Bearer ${manager.token}` },
    });
    assert.equal(mgrStaffRes.status, 200);

    const mgrPayrollRes = await httpJson(baseUrl, 'GET', '/api/salon/payroll?month=2026-12', {
      headers: { Authorization: `Bearer ${manager.token}` },
    });
    assert.equal(mgrPayrollRes.status, 200);

    const afterStaffDoc: any = await SalonStaff.findOne({
      _id: staffWithoutStatutory._id,
      tenantId: tenantA._id.toString(),
    }).lean();
    assert.equal(new Date(afterStaffDoc.updatedAt).getTime(), beforeUpdatedAt);
    assert.equal(afterStaffDoc.pfNumber, undefined);

    // MANAGER has financial Salon + Tally access, NOT full TENANT_ADMIN team invite power
    const agentTally = await httpJson(baseUrl, 'GET', '/api/connectors/ecosystem/tally/export', {
      headers: { Authorization: `Bearer ${agent.token}` },
    });
    assert.equal(agentTally.status, 403);

    const mgrTally = await httpJson(baseUrl, 'GET', '/api/connectors/ecosystem/tally/export', {
      headers: { Authorization: `Bearer ${manager.token}` },
    });
    assert.equal(mgrTally.status, 200);

    const mgrInvite = await httpJson(baseUrl, 'POST', '/api/team/invites', {
      headers: { Authorization: `Bearer ${manager.token}` },
      body: { email: 'newrep@alpha.test', name: 'New Rep', role: 'sales_rep' },
    });
    assert.equal(mgrInvite.status, 403);

    // ── Check Suggestions VIEWER redaction & PII masking ─────────────────────
    console.log('8. Verifying /api/suggestions/telemetry VIEWER redaction & phone masking...');
    const custForAgent = await Customer.create({
      tenantId: tenantA._id,
      phone: '+919820005555',
      name: '=HYPERLINK("http://evil.example","Click")',
      optInStatus: 'opted_in',
      chatStatus: 'awaiting_reply',
      assignedTo: agent.user._id,
      lastChannelPhoneNumberId: 'pn_alpha_1',
    });
    const custOther = await Customer.create({
      tenantId: tenantA._id,
      phone: '+919820006666',
      name: 'Other Owner Lead',
      optInStatus: 'opted_in',
      chatStatus: 'awaiting_reply',
      assignedTo: superAdmin.user._id,
      lastChannelPhoneNumberId: 'pn_alpha_other',
    });

    const viewerSuggest = await httpJson(baseUrl, 'GET', '/api/suggestions/telemetry?force=1', {
      headers: { Authorization: `Bearer ${viewer.token}` },
    });
    assert.equal(viewerSuggest.status, 200);
    assert.equal(viewerSuggest.data.verticalMetrics.draftPayrollsCount, null);
    assert.equal(viewerSuggest.data.verticalMetrics.pendingInvoicesCount, null);
    assert.equal(viewerSuggest.data.verticalMetrics.openPurchaseOrdersCount, null);
    assert.equal(viewerSuggest.data.workspace.walletBalance, null);
    assert.ok(viewerSuggest.data.customers.length > 0);
    const suggestPhone = String(viewerSuggest.data.customers[0].phone || '');
    assert.ok(!suggestPhone.includes('982000') && /[*•]/.test(suggestPhone), `Expected masked phone, got ${suggestPhone}`);

    // ── Check customerRouter phone masking, partial probe rejection, forward internal note block, CSV escaping ──
    console.log('9. Verifying customerRouter PII masking, phone search lock, note-forward block & CSV escaping...');
    const phoneProbe = await httpJson(baseUrl, 'GET', '/api/customers?search=9820005', {
      headers: { Authorization: `Bearer ${agent.token}` },
    });
    assert.equal(phoneProbe.status, 403);
    assert.equal(phoneProbe.data.code, 'PHONE_SEARCH_MASKED');

    const updRes = await httpJson(baseUrl, 'PUT', `/api/customers/${custForAgent._id}`, {
      headers: { Authorization: `Bearer ${agent.token}` },
      body: { tags: ['vip'] },
    });
    assert.equal(updRes.status, 200);
    const updPhone = String(updRes.data.customer.phone || '');
    assert.ok(!updPhone.includes('982000') && /[*•]/.test(updPhone), `Expected masked phone, got ${updPhone}`);

    const exportDenied = await httpJson(
      baseUrl,
      'POST',
      `/api/customers/${custForAgent._id}/export-chats`,
      { headers: { Authorization: `Bearer ${agent.token}` } }
    );
    assert.equal(exportDenied.status, 403);

    const exportCsvRes = await httpJson(baseUrl, 'GET', '/api/customers/export/csv', {
      headers: { Authorization: `Bearer ${exporterAgent.token}` },
    });
    assert.equal(exportCsvRes.status, 200);
    assert.ok(exportCsvRes.text.includes("'=HYPERLINK("));

    const internalNote = await Message.create({
      tenantId: tenantA._id,
      customerId: custForAgent._id,
      direction: 'outbound',
      type: 'text',
      content: 'Private staff-only note',
      isInternalNote: true,
    });
    const fwdInternal = await httpJson(
      baseUrl,
      'POST',
      `/api/customers/${custForAgent._id}/messages/${internalNote._id}/forward`,
      {
        headers: { Authorization: `Bearer ${agent.token}` },
        body: { targetCustomerIds: [custForAgent._id.toString()] },
      }
    );
    assert.equal(fwdInternal.status, 403);

    // ── Check SSE hub scoping & masking across all event types ───────────────
    console.log('10. Verifying SSE hub strict scoping & masking across reactions/deletes...');
    const sseScope = {
      userId: agent.user._id.toString(),
      isAdmin: false,
      mode: 'assigned_and_collaborating' as const,
      boundPhoneIds: ['pn_alpha_1'],
      allowedUserIds: [agent.user._id.toString()],
      assignedQueues: [],
      maskPhoneNumbers: true,
      maskPiiFields: false,
    };
    const crossAgentReactionPayload = {
      tenantId: tenantA._id.toString(),
      eventName: 'message:reaction',
      data: {
        customerId: custOther._id.toString(),
        assignedTo: superAdmin.user._id.toString(),
        lastChannelPhoneNumberId: 'pn_alpha_other',
        customerPhone: '+919820006666',
        agentReaction: '❤️',
      },
      timestamp: new Date().toISOString(),
    };
    assert.equal(shouldDeliverRealtimeEvent(sseScope, crossAgentReactionPayload), false);

    const ownDeletePayload = {
      tenantId: tenantA._id.toString(),
      eventName: 'message:deleted',
      data: {
        customerId: custForAgent._id.toString(),
        assignedTo: agent.user._id.toString(),
        lastChannelPhoneNumberId: 'pn_alpha_1',
        customerPhone: '+919820005555',
        messageId: 'm_1',
      },
      timestamp: new Date().toISOString(),
    };
    assert.equal(shouldDeliverRealtimeEvent(sseScope, ownDeletePayload), true);
    const maskedEvent = maskRealtimePayloadForScope(sseScope, ownDeletePayload);
    const maskedSsePhone = String(maskedEvent.data.customerPhone || '');
    assert.ok(!maskedSsePhone.includes('982000') && /[*•]/.test(maskedSsePhone), `Expected masked SSE phone, got ${maskedSsePhone}`);

    // ── Check SSRF, Widget XSS, UPI, Workflow missing phone, Invites disabled user ──
    console.log('11. Verifying SSRF, embed.js XSS, UPI VPA, workflow webhook, and invite guards...');
    const ssrfRes = await httpJson(baseUrl, 'POST', '/api/salon/reputation/resolve-link', {
      headers: { Authorization: `Bearer ${superAdmin.token}` },
      body: { url: 'http://169.254.169.254/latest/meta-data/' },
    });
    assert.equal(ssrfRes.status, 400);
    assert.equal(ssrfRes.data.code, 'SSRF_BLOCKED');

    const widgetJs = await httpJson(baseUrl, 'GET', '/api/widget/glow-alpha/embed.js');
    assert.equal(widgetJs.status, 200);
    assert.equal(widgetJs.headers.has('ratelimit-limit'), true);
    assert.ok(!widgetJs.text.includes('javascript:alert(1)'));
    assert.ok(widgetJs.text.includes('#25D366'));

    assert.throws(() =>
      generateUPIPaymentLink({
        merchantVpa: 'evil&am=1@okicici',
        merchantName: 'Alpha',
        amount: 500,
        transactionRef: 'INV1',
      })
    );
    const validUpi = generateUPIPaymentLink({
      merchantVpa: 'salon.alpha@okicici',
      merchantName: 'Glow Studio Alpha',
      amount: 500,
      transactionRef: 'INV-1',
    });
    assert.ok(validUpi.intentUrl.includes('pa=salon.alpha%40okicici'));

    const wf = await Workflow.create({
      tenantId: tenantA._id,
      name: 'Webhook Lead Flow',
      triggerType: 'WEBHOOK',
      enabled: true,
      triggerConfig: { hookSecret: 'wf-hook-sec-123' },
      nodes: [],
      edges: [],
    });
    const wfNoPhone = await httpJson(
      baseUrl,
      'POST',
      `/api/workflows/hook/${wf._id}/wf-hook-sec-123`,
      { body: { name: 'Missing Phone Lead' } }
    );
    assert.equal(wfNoPhone.status, 400);

    const disabledUser = await createAuthedUser({
      tenantId: tenantB._id,
      email: 'revoked.rep@alpha.test',
      role: 'AGENT',
    });
    disabledUser.user.isActive = false;
    await disabledUser.user.save();

    const rawInvToken = crypto.randomBytes(24).toString('hex');
    await Invite.create({
      tenantId: tenantA._id,
      email: 'revoked.rep@alpha.test',
      name: 'Revoked Rep',
      role: 'sales_rep',
      tokenHash: hashInviteToken(rawInvToken),
      status: 'pending',
      expiresAt: new Date(Date.now() + 86400_000),
      invitedBy: superAdmin.user._id,
    });
    const acceptDisabled = await httpJson(baseUrl, 'POST', '/api/team/invites/accept', {
      body: { token: rawInvToken, password: 'TestPass#12345' },
    });
    assert.equal(acceptDisabled.status, 403);
    assert.equal(acceptDisabled.data.code, 'USER_INACTIVE');

    // ── Check auth/refresh rate-limit headers, impersonation salary masking, tenantExport & adminRouter ──
    console.log('12. Verifying auth/refresh limiter, support salary masking, 21-model export & admin vertical enum...');
    const refreshProbe = await httpJson(baseUrl, 'POST', '/api/auth/refresh', {});
    assert.equal(refreshProbe.status, 401);
    assert.equal(refreshProbe.headers.has('ratelimit-limit'), true);

    const maskedSupport = sanitizeSupportImpersonationPayload({
      staffName: 'Zoya',
      salaryBase: 50000,
      netPayable: 48200,
      grossEarnings: 52000,
      salaryStructure: { basicPct: 50 },
      upiId: 'zoya@okicici',
    });
    assert.equal(maskedSupport.salaryBase, '[MASKED_SENSITIVE_FIELD]');
    assert.equal(maskedSupport.netPayable, '[MASKED_SENSITIVE_FIELD]');
    assert.equal(maskedSupport.grossEarnings, '[MASKED_SENSITIVE_FIELD]');
    assert.equal(maskedSupport.salaryStructure, '[MASKED_SENSITIVE_FIELD]');
    assert.equal(maskedSupport.upiId, '[MASKED_SENSITIVE_FIELD]');

    const exportBundle = await exportTenantDataArchive(tenantA._id.toString(), {
      includeR2Listing: false,
    });
    for (const expectedCol of [
      'salonClients',
      'salonAppointments',
      'salonInvoices',
      'salonAttendances',
      'salonCoupons',
      'salonFormTemplates',
      'salonFormSubmissions',
      'salonExpenses',
      'salonInventoryBatches',
      'salonInventorySettings',
      'salonPackageTemplates',
      'salonPayrolls',
      'salonProducts',
      'salonPurchaseOrders',
      'salonServices',
      'salonSettings',
      'salonStaff',
      'salonStockAudits',
      'salonStockMovements',
      'salonSuppliers',
      'salonWaitlists',
    ]) {
      assert.ok(
        expectedCol in exportBundle.manifest.collections,
        `Missing exported Salon collection ${expectedCol}`
      );
    }

    const adminCreateDev = await httpJson(baseUrl, 'POST', '/api/admin/tenants', {
      headers: { Authorization: `Bearer ${superAdmin.token}` },
      body: {
        name: 'Skyline Developers',
        slug: 'skyline-dev-a1',
        vertical: 'developer_os',
        adminEmail: 'owner@skyline.test',
        adminName: 'Skyline Owner',
        adminPassword: 'Password#1234',
      },
    });
    assert.equal(adminCreateDev.status, 201);

    // ── Check Wave 1 P0 fixes (Snippets overwrite/SSRF, WABA injection, WorkspaceRole/CallRecord plugin, Branch binding) ──
    console.log('13. Verifying Wave 1 P0 hardening (snippets, WABA, WorkspaceRole/CallRecord tenantQueryPlugin, branch lock)...');
    const createGlobalSnippet = await httpJson(baseUrl, 'POST', `/api/tenants/${tenantA.slug}/snippets`, {
      headers: { Authorization: `Bearer ${superAdmin.token}` },
      body: {
        code: 'promo_global_p0',
        title: 'Promo Global',
        content: 'Flat 20% off!',
        scope: 'everyone',
        mediaUrl: 'https://cdn.example.com/promo.png',
      },
    });
    assert.equal(createGlobalSnippet.status, 201);
    assert.equal(String(createGlobalSnippet.data.snippet.createdBy), String(superAdmin.user._id));

    const agentOverwrite = await httpJson(baseUrl, 'POST', `/api/tenants/${tenantA.slug}/snippets`, {
      headers: { Authorization: `Bearer ${agent.token}` },
      body: {
        code: 'promo_global_p0',
        title: 'Hijacked',
        content: 'Spam link',
        scope: 'everyone',
      },
    });
    assert.equal(agentOverwrite.status, 403);
    assert.equal(agentOverwrite.data.code, 'SNIPPET_OVERWRITE_FORBIDDEN');

    const badSnippetUrl = await httpJson(baseUrl, 'POST', `/api/tenants/${tenantA.slug}/snippets`, {
      headers: { Authorization: `Bearer ${superAdmin.token}` },
      body: {
        code: 'bad_url_p0',
        title: 'Bad URL',
        content: 'Test',
        mediaUrl: 'http://127.0.0.1/internal',
      },
    });
    assert.equal(badSnippetUrl.status, 400);

    const wabaInject = await httpJson(baseUrl, 'POST', `/api/tenants/${tenantA.slug}/templates`, {
      headers: { Authorization: `Bearer ${superAdmin.token}` },
      body: {
        name: 'waba_inject_test',
        bodyText: 'Hello {{1}}',
        wabaId: 'waba_foreign_999',
      },
    });
    assert.equal(wabaInject.status, 403);
    assert.equal(wabaInject.data.code, 'WABA_ACCESS_DENIED');

    await assert.rejects(
      () => WorkspaceRole.find({}).exec(),
      /Missing required tenantId filter/,
      'WorkspaceRole without tenantId filter must reject'
    );
    await assert.rejects(
      () => CallRecord.find({}).exec(),
      /Missing required tenantId filter/,
      'CallRecord without tenantId filter must reject'
    );

    const statusAgentDeny = await httpJson(baseUrl, 'PATCH', '/api/salon/staff/status', {
      headers: { Authorization: `Bearer ${agent.token}` },
      body: { name: 'Zoya Khan', status: 'break' },
    });
    assert.equal(statusAgentDeny.status, 403);

    const statusWrongBranch = await httpJson(baseUrl, 'PATCH', '/api/salon/staff/status?branchId=branch_south', {
      headers: { Authorization: `Bearer ${manager.token}` },
      body: { name: 'Zoya Khan', status: 'break' },
    });
    assert.equal(statusWrongBranch.status, 404);

    // Membership.subEntityId branch lock when no SalonStaff row exists
    const branchLockedRep = await createAuthedUser({
      tenantId: tenantA._id,
      email: 'south.rep@alpha.test',
      role: 'AGENT',
    });
    await Membership.create({
      userId: branchLockedRep.user._id,
      tenantId: tenantA._id,
      role: 'sales_rep',
      status: 'active',
      subEntityId: 'branch_south',
    });
    const crossBranchRepGet = await httpJson(baseUrl, 'GET', '/api/salon/services?branchId=main', {
      headers: { Authorization: `Bearer ${branchLockedRep.token}` },
    });
    assert.equal(crossBranchRepGet.status, 403);
    assert.equal(crossBranchRepGet.data.code, 'BRANCH_ACCESS_DENIED');

    const ownBranchRepGet = await httpJson(baseUrl, 'GET', '/api/salon/services?branchId=branch_south', {
      headers: { Authorization: `Bearer ${branchLockedRep.token}` },
    });
    assert.equal(ownBranchRepGet.status, 200);

    console.log('✅ All Phase A1 Salon Security Hardening assertions passed!');
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await mongoose.disconnect();
    await mongod.stop();
    await disconnectRedis().catch(() => {});
  }
}

run().catch((err) => {
  console.error('❌ testSalonSecurityHardening failed:', err);
  process.exit(1);
});
