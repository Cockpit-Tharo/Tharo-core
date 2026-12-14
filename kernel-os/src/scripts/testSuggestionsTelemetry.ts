import assert from 'node:assert/strict';
import http from 'node:http';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';

process.env.THARO_SKIP_AUTO_BOOTSTRAP = 'true';
process.env.JWT_ACCESS_SECRET = 'suggestions-test-jwt-access-32chars!';
process.env.JWT_REFRESH_SECRET = 'suggestions-test-jwt-refresh-32ch!';
process.env.PUBLIC_LINK_SECRET = 'suggestions-test-public-link-32ch!';
process.env.CONNECTOR_ENCRYPTION_KEY = 'suggestions-test-connector-32chars!';
process.env.WEDDING_JWT_SECRET = 'suggestions-test-wedding-secret-32!';
process.env.BULLMQ_ENABLED = 'false';

import { app } from '../server';
import Tenant from '../core/tenant/Tenant';
import User from '../core/auth/User';
import UserSession from '../core/auth/UserSession';
import Membership from '../core/auth/Membership';
import Invite from '../core/auth/Invite';
import Customer from '../core/messaging/Customer';
import MetaTemplate from '../core/templates/MetaTemplate';
import BroadcastCampaign from '../core/campaign/BroadcastCampaign';
import Workflow from '../core/automation/Workflow';
import WorkflowRun from '../core/automation/WorkflowRun';
import SalonAppointment from '../models/salon/SalonAppointment';
import SalonWaitlist from '../models/salon/SalonWaitlist';
import SalonProduct from '../models/salon/SalonProduct';
import SalonPurchaseOrder from '../models/salon/SalonPurchaseOrder';
import SalonInvoice from '../models/salon/SalonInvoice';
import SalonPayroll from '../models/salon/SalonPayroll';
import { SalonFormSubmission } from '../models/salon/SalonDigitalForm';
import DentalAppointment from '../models/dental/DentalAppointment';
import DentalLabOrder from '../models/dental/DentalLabOrder';
import RealEstateLead from '../models/real_estate/RealEstateLead';
import RealEstateSiteVisit from '../models/real_estate/RealEstateSiteVisit';
import RealEstateMilestone from '../models/real_estate/RealEstateMilestone';
import { hashPassword, signAccessToken } from '../core/auth/authService';
import { disconnectRedis } from '../core/resilience/redisClient';
import { invalidateSuggestionsTelemetryCache } from '../core/suggestions/suggestionsCache';

async function httpGet(
  baseUrl: string,
  path: string,
  headers: Record<string, string> = {}
): Promise<{ status: number; data: any }> {
  const res = await fetch(`${baseUrl}${path}`, {
    method: 'GET',
    headers,
  });
  let data: any = null;
  try {
    data = await res.json();
  } catch {
    data = null;
  }
  return { status: res.status, data };
}

function getIstDayBounds(): { start: Date; end: Date } {
  const istOffsetMs = 330 * 60 * 1000;
  const nowIst = new Date(Date.now() + istOffsetMs);
  const startUtcMs =
    Date.UTC(nowIst.getUTCFullYear(), nowIst.getUTCMonth(), nowIst.getUTCDate(), 0, 0, 0, 0) -
    istOffsetMs;
  return {
    start: new Date(startUtcMs),
    end: new Date(startUtcMs + 24 * 60 * 60 * 1000 - 1),
  };
}

async function run() {
  console.log('🧪 Starting Suggestions Telemetry Aggregator & Multi-Vertical Tests...');

  const mongod = await MongoMemoryServer.create();
  await mongoose.connect(mongod.getUri());
  await Promise.all([
    Tenant.syncIndexes(),
    User.syncIndexes(),
    UserSession.syncIndexes(),
    Membership.syncIndexes(),
    Invite.syncIndexes(),
  ]);

  const server = await new Promise<http.Server>((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  const baseUrl = `http://127.0.0.1:${(server.address() as { port: number }).port}`;

  try {
    const pwHash = await hashPassword('Pass@1234!');

    // 1. Seed Salon Tenant with CoEx issues + team + Salon floor records
    const salonOwnerId = new mongoose.Types.ObjectId();
    const salonRepId = new mongoose.Types.ObjectId();
    const salonNoLineRepId = new mongoose.Types.ObjectId();

    const nowMs = Date.now();
    const sixteenDaysAgo = new Date(nowMs - 16 * 24 * 60 * 60 * 1000);
    const twoHoursAgo = new Date(nowMs - 2 * 60 * 60 * 1000);

    const salonTenant = await Tenant.create({
      name: 'Aura Luxe Salon',
      slug: `aura-suggestions-${nowMs}`,
      vertical: 'salon',
      ownerUserId: salonOwnerId,
      billingStatus: 'active',
      subscriptionStatus: 'active',
      planTier: 'standard_pro',
      walletBalance: 450,
      settings: {
        multiNumberEnabled: true,
        allowMemberSelfConnectWhatsapp: true,
        chatVisibilityMode: 'assigned_and_collaborating',
      },
      channels: [
        {
          channelId: 'ch_main',
          label: 'Front Desk CoEx',
          wabaId: 'waba_salon_1',
          phoneNumberId: 'pid_salon_1',
          displayPhoneNumber: '+91 98200 11111',
          accessToken: 'enc_mock_tok_1',
          connectionMode: 'coex',
          assignedAgentId: salonRepId,
          status: 'CONNECTED',
          healthStatus: 'active',
          qualityRating: 'GREEN',
          connectedAt: twoHoursAgo,
          historySyncStatus: 'pending',
          lastAppActivityAt: new Date(nowMs - 10 * 60 * 1000),
          isDefault: true,
        },
        {
          channelId: 'ch_billing',
          label: 'Bridal CoEx Line',
          wabaId: 'waba_salon_2',
          phoneNumberId: 'pid_salon_2',
          displayPhoneNumber: '+91 98200 22222',
          accessToken: 'enc_mock_tok_2',
          connectionMode: 'coex',
          status: 'PAYMENT_ISSUE',
          healthStatus: 'needs_reauth',
          qualityRating: 'RED',
          circuitBreakerReason: 'Meta Error 131042: Billing payment method required',
          lastAppActivityAt: sixteenDaysAgo,
        },
      ],
    });
    const salonTenantId = String(salonTenant._id);

    await User.create([
      {
        _id: salonOwnerId,
        tenantId: salonTenant._id,
        name: 'Salon Owner',
        email: `owner-${nowMs}@aura.test`,
        passwordHash: pwHash,
        role: 'TENANT_ADMIN',
        isActive: true,
      },
      {
        _id: salonRepId,
        tenantId: salonTenant._id,
        name: 'Stylist Lead',
        email: `rep-${nowMs}@aura.test`,
        passwordHash: pwHash,
        role: 'AGENT',
        isActive: true,
        assignedChannelId: 'ch_main',
      },
      {
        _id: salonNoLineRepId,
        tenantId: salonTenant._id,
        name: 'Junior Desk',
        email: `noline-${nowMs}@aura.test`,
        passwordHash: pwHash,
        role: 'AGENT',
        isActive: true,
      },
    ]);

    await Membership.create([
      { userId: salonOwnerId, tenantId: salonTenant._id, role: 'owner', status: 'active' },
      { userId: salonRepId, tenantId: salonTenant._id, role: 'sales_rep', status: 'active', assignedChannelIds: ['ch_main'] },
      { userId: salonNoLineRepId, tenantId: salonTenant._id, role: 'sales_rep', status: 'active' },
    ]);

    await Invite.create({
      tenantId: salonTenant._id,
      email: `invited-${nowMs}@aura.test`,
      role: 'sales_rep',
      tokenHash: `tok_${nowMs}`,
      invitedByUserId: salonOwnerId,
      status: 'pending',
      expiresAt: new Date(nowMs + 7 * 24 * 60 * 60 * 1000),
    });

    const ownerSid = `sid_owner_${nowMs}`;
    const repSid = `sid_rep_${nowMs}`;
    const noLineSid = `sid_noline_${nowMs}`;
    await UserSession.create([
      { userId: salonOwnerId, tenantId: salonTenant._id, sid: ownerSid, isRevoked: false, expiresAt: new Date(nowMs + 86400_000) },
      { userId: salonRepId, tenantId: salonTenant._id, sid: repSid, isRevoked: false, expiresAt: new Date(nowMs + 86400_000) },
      { userId: salonNoLineRepId, tenantId: salonTenant._id, sid: noLineSid, isRevoked: false, expiresAt: new Date(nowMs + 86400_000) },
    ]);

    const ownerToken = signAccessToken({
      userId: String(salonOwnerId),
      email: `owner-${nowMs}@aura.test`,
      tenantId: salonTenantId,
      role: 'TENANT_ADMIN',
      sid: ownerSid,
    });
    const repToken = signAccessToken({
      userId: String(salonRepId),
      email: `rep-${nowMs}@aura.test`,
      tenantId: salonTenantId,
      role: 'AGENT',
      sid: repSid,
    });
    const noLineRepToken = signAccessToken({
      userId: String(salonNoLineRepId),
      email: `noline-${nowMs}@aura.test`,
      tenantId: salonTenantId,
      role: 'AGENT',
      sid: noLineSid,
    });

    // Seed 2 customers awaiting reply: 1 owned by salonRepId, 1 unassigned/other
    const [cust1] = await Customer.create([
      {
        tenantId: salonTenant._id,
        name: 'Kavita Sundaram',
        phone: '+919820002001',
        chatStatus: 'awaiting_reply',
        slaBreached: true,
        assignedTo: salonRepId,
        tags: ['Bridal'],
        customFields: { vertical: 'salon' },
      },
      {
        tenantId: salonTenant._id,
        name: 'Meera Nair',
        phone: '+919820002002',
        chatStatus: 'awaiting_reply',
        slaBreached: false,
        assignedTo: salonNoLineRepId,
        tags: [],
      },
    ]);

    const wf = await Workflow.create({
      tenantId: salonTenant._id,
      name: 'Appointment Confirmation Flow',
      triggerType: 'inbound_message',
      enabled: true,
      nodes: [],
      edges: [],
    });
    await WorkflowRun.create({
      tenantId: salonTenant._id,
      workflowId: wf._id,
      workflowName: wf.name,
      customerId: cust1._id,
      status: 'failed',
      errorMessage: 'Mock missing template fallback',
      completedAt: new Date(nowMs - 60_000),
    });

    await MetaTemplate.create([
      {
        tenantId: salonTenant._id,
        wabaId: 'waba_salon_1',
        metaTemplateId: `mt_1_${nowMs}`,
        name: 'salon_booking_confirm',
        category: 'UTILITY',
        language: 'en',
        status: 'APPROVED',
        body: 'Hi {{1}}',
      },
      {
        tenantId: salonTenant._id,
        wabaId: 'waba_salon_1',
        metaTemplateId: `mt_2_${nowMs}`,
        name: 'salon_promo_draft',
        category: 'MARKETING',
        language: 'en',
        status: 'PENDING',
        body: 'Offer {{1}}',
      },
    ]);

    await BroadcastCampaign.create({
      tenantId: salonTenant._id,
      createdBy: salonOwnerId,
      name: 'Festive Balayage Campaign',
      templateName: 'salon_booking_confirm',
      scheduledAt: new Date(nowMs + 3600_000),
      status: 'paused',
      pauseReason: 'Billing paused 131042',
    });

    const { start: istTodayStart } = getIstDayBounds();
    const safeTodayTime = new Date(istTodayStart.getTime() + 10 * 60 * 1000);
    await SalonAppointment.create([
      {
        tenantId: salonTenantId,
        branchId: 'main',
        clientName: 'Riya Kapoor',
        clientPhone: '+919820009001',
        serviceName: 'Keratin Spa',
        stylistName: 'Zoya Khan',
        chairNumber: 'Chair 1',
        scheduledTime: safeTodayTime,
        durationMinutes: 60,
        price: 3500,
        status: 'booked',
      },
      {
        tenantId: salonTenantId,
        branchId: 'main',
        clientName: 'Ananya Verma',
        clientPhone: '+919820009002',
        serviceName: 'Cut & Blow Dry',
        stylistName: 'Zoya Khan',
        chairNumber: 'Chair 2',
        scheduledTime: safeTodayTime,
        durationMinutes: 45,
        price: 1200,
        status: 'in_chair',
      },
      {
        tenantId: salonTenantId,
        branchId: 'main',
        clientName: 'Pooja Iyer',
        clientPhone: '+919820009003',
        serviceName: 'Facial',
        stylistName: 'Zoya Khan',
        chairNumber: 'Chair 3',
        scheduledTime: safeTodayTime,
        durationMinutes: 60,
        price: 2200,
        status: 'completed',
        crmRecordedByInvoice: false,
      },
    ]);

    await SalonWaitlist.create({
      tenantId: salonTenantId,
      branchId: 'main',
      clientName: 'Neha Joshi',
      clientPhone: '+919820009004',
      requestedDate: '2026-12-13',
      status: 'Waiting',
    });

    await SalonProduct.create([
      {
        tenantId: salonTenantId,
        branchId: 'main',
        name: 'Moroccan Argan Oil',
        sku: `OIL-${nowMs}`,
        stockLevel: 2,
        lowStockThreshold: 5,
        price: 1450,
      },
      {
        tenantId: salonTenantId,
        branchId: 'main',
        name: 'Keratin Mask 500ml',
        sku: `MASK-${nowMs}`,
        stockLevel: 0,
        lowStockThreshold: 4,
        price: 1850,
      },
    ]);

    await SalonPurchaseOrder.create({
      tenantId: salonTenantId,
      branchId: 'main',
      poNumber: `PO-${nowMs}`,
      supplierName: 'Loreal Pro Supply',
      status: 'draft',
      items: [],
    });

    await SalonInvoice.create({
      tenantId: salonTenantId,
      branchId: 'main',
      invoiceId: `INV-${nowMs}`,
      clientName: 'Riya Kapoor',
      clientPhone: '+919820009001',
      subtotal: 1000,
      totalAmount: 1180,
      status: 'pending',
      items: [],
    });

    await SalonPayroll.create({
      tenantId: salonTenantId,
      branchId: 'main',
      staffId: 'stf_1',
      staffName: 'Zoya Khan',
      role: 'Senior Stylist',
      month: '2026-12',
      status: 'draft',
      paymentMode: 'NEFT/IMPS',
    });

    await SalonFormSubmission.create({
      tenantId: salonTenantId,
      branchId: 'main',
      templateId: 'tpl_allergy',
      formTitle: 'Hair Color Allergy Patch Check',
      category: 'Chemical & Color',
      clientName: 'Riya Kapoor',
      clientPhone: '+919820009001',
      status: 'flagged',
      responses: {},
    });

    // Test 1: Unauthenticated blocked
    const unauthRes = await httpGet(baseUrl, '/api/suggestions/telemetry');
    assert.equal(unauthRes.status, 401);

    // Test 2: Owner gets full Salon telemetry, CoEx alerts, Team metrics & Salon radar counts
    const ownerRes = await httpGet(baseUrl, '/api/suggestions/telemetry?vertical=salon&force=1', {
      Authorization: `Bearer ${ownerToken}`,
    });
    assert.equal(ownerRes.status, 200);
    assert.equal(ownerRes.data.workspace.vertical, 'salon');
    assert.equal(ownerRes.data.workspace.isAdminCaller, true);
    assert.equal(ownerRes.data.workspace.canSelfConnectOwnLine, false);
    assert.equal(ownerRes.data.channels.totalChannels, 2);
    assert.equal(ownerRes.data.channels.coexChannelsCount, 2);
    assert.equal(ownerRes.data.channels.billingIssueCount, 1);
    assert.equal(ownerRes.data.channels.needsReauthCount, 1);
    assert.equal(ownerRes.data.channels.redQualityCount, 1);
    assert.equal(ownerRes.data.channels.coexCritical14dCount, 1);
    assert.equal(ownerRes.data.channels.pendingHistorySyncCount, 1);
    assert.equal(ownerRes.data.team.pendingInvitesCount, 1);
    assert.equal(ownerRes.data.team.membersWithoutLineCount, 1);
    assert.equal(ownerRes.data.customersSummary.awaiting, 2);
    assert.equal(ownerRes.data.customersSummary.slaBreached, 1);
    assert.equal(ownerRes.data.workflowSummary.failedLast24hTotal, 1);
    assert.equal(ownerRes.data.templates.length, 2);
    assert.equal(ownerRes.data.campaigns.length, 1);
    assert.equal(ownerRes.data.verticalMetrics.vertical, 'salon');
    assert.equal(ownerRes.data.verticalMetrics.todayUnconfirmedAppointments, 1);
    assert.equal(ownerRes.data.verticalMetrics.todayInChairCount, 1);
    assert.equal(ownerRes.data.verticalMetrics.completedUnbilledCount, 1);
    assert.equal(ownerRes.data.verticalMetrics.waitingWaitlistCount, 1);
    assert.equal(ownerRes.data.verticalMetrics.lowStockCount, 2);
    assert.equal(ownerRes.data.verticalMetrics.outOfStockCount, 1);
    assert.equal(ownerRes.data.verticalMetrics.openPurchaseOrdersCount, 1);
    assert.equal(ownerRes.data.verticalMetrics.pendingInvoicesCount, 1);
    assert.equal(ownerRes.data.verticalMetrics.draftPayrollsCount, 1);
    assert.equal(ownerRes.data.verticalMetrics.flaggedOrPendingFormsCount, 1);

    // Test 3: Sales rep under ASSIGNED_ONLY sees only their own SLA/awaiting customer + already has a line
    const repRes = await httpGet(baseUrl, '/api/suggestions/telemetry?vertical=salon&force=1', {
      Authorization: `Bearer ${repToken}`,
    });
    assert.equal(repRes.status, 200);
    assert.equal(repRes.data.customersSummary.awaiting, 1, 'Rep should only see their assigned customer');
    assert.equal(repRes.data.workspace.canSelfConnectOwnLine, false, 'Rep already has ch_main assigned');

    const noLineRes = await httpGet(baseUrl, '/api/suggestions/telemetry?vertical=salon&force=1', {
      Authorization: `Bearer ${noLineRepToken}`,
    });
    assert.equal(noLineRes.status, 200);
    assert.equal(noLineRes.data.workspace.canSelfConnectOwnLine, true, 'Member without channel should see Connect Own Line prompt');

    // Test 4: Dental & Real Estate operational telemetry
    const dentalOwnerId = new mongoose.Types.ObjectId();
    const dentalTenant = await Tenant.create({
      name: 'Smile Studio',
      slug: `smile-suggestions-${nowMs}`,
      vertical: 'dental',
    });
    const dentalSid = `sid_dental_${nowMs}`;
    await User.create({
      _id: dentalOwnerId,
      tenantId: dentalTenant._id,
      name: 'Dr Mehta',
      email: `dr-${nowMs}@smile.test`,
      passwordHash: pwHash,
      role: 'TENANT_ADMIN',
      isActive: true,
    });
    await UserSession.create({ userId: dentalOwnerId, tenantId: dentalTenant._id, sid: dentalSid, isRevoked: false, expiresAt: new Date(nowMs + 86400_000) });
    const dentalToken = signAccessToken({
      userId: String(dentalOwnerId),
      email: `dr-${nowMs}@smile.test`,
      tenantId: String(dentalTenant._id),
      role: 'TENANT_ADMIN',
      sid: dentalSid,
    });

    await DentalAppointment.create({
      tenantId: String(dentalTenant._id),
      branchId: 'branch_default',
      customerId: String(new mongoose.Types.ObjectId()),
      patientName: 'Aarav Shah',
      patientPhone: '+919820008001',
      doctorId: 'doc_1',
      doctorName: 'Dr Mehta',
      chairId: 'chair_1',
      reasonForVisit: 'Root Canal',
      scheduledTime: safeTodayTime,
      durationMinutes: 30,
      status: 'pending',
    });
    await DentalLabOrder.create({
      tenantId: String(dentalTenant._id),
      customerId: String(new mongoose.Types.ObjectId()),
      patientName: 'Aarav Shah',
      patientPhone: '+919820008001',
      toothNumbers: [16],
      itemType: 'Zirconia Crown',
      shade: 'A2',
      labName: 'Apex Lab',
      cost: 4200,
      expectedDate: new Date(nowMs + 3 * 86400_000),
      status: 'sent_to_lab',
    });

    const dentalRes = await httpGet(baseUrl, '/api/suggestions/telemetry?vertical=dental&force=1', {
      Authorization: `Bearer ${dentalToken}`,
    });
    assert.equal(dentalRes.status, 200);
    assert.equal(dentalRes.data.verticalMetrics.vertical, 'dental');
    assert.equal(dentalRes.data.verticalMetrics.todayUnconfirmedAppointments, 1);
    assert.equal(dentalRes.data.verticalMetrics.pendingLabOrdersCount, 1);

    // Real Estate telemetry (broker_os & developer_os)
    const reOwnerId = new mongoose.Types.ObjectId();
    const reTenant = await Tenant.create({
      name: 'SquareFeet Realty',
      slug: `sf-suggestions-${nowMs}`,
      vertical: 'developer_os',
    });
    const reSid = `sid_re_${nowMs}`;
    await User.create({
      _id: reOwnerId,
      tenantId: reTenant._id,
      name: 'Vikram Dev',
      email: `re-${nowMs}@sf.test`,
      passwordHash: pwHash,
      role: 'TENANT_ADMIN',
      isActive: true,
    });
    await UserSession.create({ userId: reOwnerId, tenantId: reTenant._id, sid: reSid, isRevoked: false, expiresAt: new Date(nowMs + 86400_000) });
    const reToken = signAccessToken({
      userId: String(reOwnerId),
      email: `re-${nowMs}@sf.test`,
      tenantId: String(reTenant._id),
      role: 'TENANT_ADMIN',
      sid: reSid,
    });

    await RealEstateLead.create({
      tenantId: String(reTenant._id),
      name: 'Karan Malhotra',
      phone: '+919820007001',
      developerRegistrations: [
        {
          registrationCode: `REG-${nowMs}`,
          developerName: 'Vikram Dev Co',
          projectName: 'Skyline Towers',
          expiresAt: new Date(nowMs + 86400_000),
          status: 'Submitted',
        },
      ],
    });
    await RealEstateSiteVisit.create({
      tenantId: String(reTenant._id),
      clientName: 'Karan Malhotra',
      clientPhone: '+919820007001',
      agentName: 'Rohan Rep',
      projectNameOrProperty: 'Skyline Towers',
      scheduledAt: new Date(nowMs + 60_000),
      status: 'Scheduled',
    });
    await RealEstateMilestone.create({
      tenantId: String(reTenant._id),
      projectId: 'proj_1',
      projectName: 'Skyline Towers',
      tower: 'Tower A',
      name: 'Slab 14 Pour',
      targetDate: '2026-12-10',
      status: 'Delayed',
    });

    const devRes = await httpGet(baseUrl, '/api/suggestions/telemetry?vertical=developer_os&force=1', {
      Authorization: `Bearer ${reToken}`,
    });
    assert.equal(devRes.status, 200);
    assert.equal(devRes.data.verticalMetrics.vertical, 'developer_os');
    assert.equal(devRes.data.verticalMetrics.delayedMilestonesCount, 1);
    assert.equal(devRes.data.verticalMetrics.overdueOrTodaySiteVisits, 1);
    assert.equal(devRes.data.verticalMetrics.submittedLeadsCount, 1);

    // Test 5: Cross-tenant isolation check
    const crossTenantRes = await httpGet(
      baseUrl,
      `/api/suggestions/telemetry?tenantId=${String(dentalTenant._id)}`,
      { Authorization: `Bearer ${ownerToken}` }
    );
    assert.equal(crossTenantRes.status, 403, 'Owner must not query telemetry for another tenant');

    // Test 6: Cache invalidation works cleanly without throwing
    invalidateSuggestionsTelemetryCache(salonTenantId);

    console.log('✅ All Suggestions Telemetry Aggregator & Multi-Vertical Tests passed!');
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await disconnectRedis().catch(() => {});
    await mongoose.disconnect();
    await mongod.stop();
  }
}

run().catch((err) => {
  console.error('❌ Test failed:', err);
  process.exit(1);
});
