import assert from 'node:assert/strict';
import http from 'node:http';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';

process.env.THARO_SKIP_AUTO_BOOTSTRAP = 'true';
process.env.NODE_ENV = 'test';
process.env.JWT_ACCESS_SECRET = 'salon-tier-access-secret-32bytes!!';
process.env.JWT_REFRESH_SECRET = 'salon-tier-refresh-secret-32bytes!';
process.env.PUBLIC_LINK_SECRET = 'salon-tier-public-link-32bytes!!';
process.env.CONNECTOR_ENCRYPTION_KEY = 'salon-tier-connector-key-32bytes';
process.env.WEDDING_JWT_SECRET = 'salon-tier-wedding-secret-32bytes!';
process.env.BULLMQ_ENABLED = 'false';

import { app } from '../server';
import Tenant, { invalidateTenantCache } from '../core/tenant/Tenant';
import User from '../core/auth/User';
import Membership from '../core/auth/Membership';
import SalonService from '../models/salon/SalonService';
import SalonStaff from '../models/salon/SalonStaff';
import SalonClient from '../models/salon/SalonClient';
import SalonAppointment from '../models/salon/SalonAppointment';
import SalonProduct from '../models/salon/SalonProduct';
import SalonInventoryBatch from '../models/salon/SalonInventoryBatch';
import { hashPassword, signAccessToken } from '../core/auth/authService';
import { buildEntitlementsForPlanTier } from '../core/billing/planCatalog';
import { syncProductRollupFromBatches } from '../core/salon/salonInventoryAccounting';
import { invalidateSalonTierCache, invalidateSalonPersonaCache } from '../core/salon/salonTierAndRoleGuards';
import { invalidateSalonBranchCache } from '../core/salon/salonRouter';
import { disconnectRedis } from '../core/resilience/redisClient';

async function httpJson(
  baseUrl: string,
  method: string,
  urlPath: string,
  options: { headers?: Record<string, string>; body?: any } = {}
): Promise<{ status: number; data: any }> {
  const headers: Record<string, string> = { ...(options.headers || {}) };
  let rawBody: string | undefined;
  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
    rawBody = JSON.stringify(options.body);
  }
  const res = await fetch(`${baseUrl}${urlPath}`, { method, headers, body: rawBody });
  const text = await res.text();
  let data: any = null;
  try {
    data = JSON.parse(text);
  } catch {
    data = { raw: text };
  }
  return { status: res.status, data };
}

async function run() {
  console.log('🧪 Starting Salon Pricing Tiers & 6-Role Data Access Matrix Test...');
  const mongod = await MongoMemoryServer.create();
  await mongoose.connect(mongod.getUri());

  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address() as any;
  const baseUrl = `http://127.0.0.1:${addr.port}`;

  try {
    const passHash = await hashPassword('TierPass123!');
    const basicSpec = buildEntitlementsForPlanTier('basic');

    // Create Workspace A on Basic (1 branch, 12 staff)
    const tenant = await Tenant.create({
      name: 'Santosh Tier Test Salon',
      slug: 'santosh-tier-test',
      vertical: 'salon',
      planTier: 'basic',
      active: true,
      billingStatus: 'active',
      subscriptionStatus: 'active',
      entitlements: basicSpec.entitlements,
      pipoCredits: {
        planTierKey: basicSpec.pipoTierKey,
        monthlyQuota: basicSpec.monthlyPipoCredits,
        monthlyRemaining: basicSpec.monthlyPipoCredits,
      },
    });
    const tid = tenant._id.toString();

    const [ownerUser, stylistUser, receptionistUser, accountantUser] = await Promise.all([
      User.create({
        name: 'Santosh Owner',
        email: 'owner@santosh-tier.in',
        passwordHash: passHash,
        tenantId: tenant._id,
        role: 'TENANT_ADMIN',
        isActive: true,
      }),
      User.create({
        name: 'Meera Stylist',
        email: 'meera@santosh-tier.in',
        passwordHash: passHash,
        tenantId: tenant._id,
        role: 'AGENT',
        isActive: true,
      }),
      User.create({
        name: 'Riya Desk',
        email: 'riya@santosh-tier.in',
        passwordHash: passHash,
        tenantId: tenant._id,
        role: 'AGENT',
        isActive: true,
      }),
      User.create({
        name: 'Arvind CA',
        email: 'arvind@santosh-tier.in',
        passwordHash: passHash,
        tenantId: tenant._id,
        role: 'AGENT',
        isActive: true,
      }),
    ]);

    await Promise.all([
      Membership.create({
        tenantId: tenant._id,
        userId: ownerUser._id,
        role: 'owner',
        legacyRole: 'TENANT_ADMIN',
        status: 'active',
        subEntityId: 'main',
      }),
      Membership.create({
        tenantId: tenant._id,
        userId: stylistUser._id,
        role: 'agent',
        legacyRole: 'AGENT',
        status: 'active',
        subEntityId: 'main',
      }),
      Membership.create({
        tenantId: tenant._id,
        userId: receptionistUser._id,
        role: 'agent',
        legacyRole: 'AGENT',
        status: 'active',
        subEntityId: 'main',
      }),
      Membership.create({
        tenantId: tenant._id,
        userId: accountantUser._id,
        role: 'agent',
        legacyRole: 'AGENT',
        status: 'active',
        subEntityId: 'main',
      }),
    ]);

    const stylistStaff = await SalonStaff.create({
      tenantId: tid,
      branchId: 'main',
      userId: stylistUser._id.toString(),
      name: 'Meera Stylist',
      phone: '+919820000101',
      email: 'meera@santosh-tier.in',
      role: 'Senior Stylist',
      roleId: 'role_master_stylist',
      commissionRate: 20,
      salaryBase: 24000,
      status: 'available',
      isActive: true,
    });
    const otherStylist = await SalonStaff.create({
      tenantId: tid,
      branchId: 'main',
      name: 'Karan Stylist',
      phone: '+919820000102',
      email: 'karan@santosh-tier.in',
      role: 'Senior Stylist',
      roleId: 'role_master_stylist',
      commissionRate: 20,
      salaryBase: 24000,
      status: 'available',
      isActive: true,
    });
    await SalonStaff.create({
      tenantId: tid,
      branchId: 'main',
      userId: receptionistUser._id.toString(),
      name: 'Riya Desk',
      phone: '+919820000103',
      email: 'riya@santosh-tier.in',
      role: 'Front Desk & Cashier',
      roleId: 'role_front_desk',
      salaryBase: 18000,
      status: 'available',
      isActive: true,
    });
    await SalonStaff.create({
      tenantId: tid,
      branchId: 'main',
      userId: accountantUser._id.toString(),
      name: 'Arvind CA',
      phone: '+919820000104',
      email: 'arvind@santosh-tier.in',
      role: 'Accounts & Audit Manager',
      roleId: 'role_inventory_accountant',
      salaryBase: 30000,
      status: 'available',
      isActive: true,
    });

    const ownerHeaders = {
      Authorization: `Bearer ${signAccessToken({
        userId: ownerUser._id.toString(),
        email: ownerUser.email,
        role: 'TENANT_ADMIN',
        tenantId: tid,
      })}`,
      'x-branch-id': 'main',
    };
    const stylistHeaders = {
      Authorization: `Bearer ${signAccessToken({
        userId: stylistUser._id.toString(),
        email: stylistUser.email,
        role: 'AGENT',
        tenantId: tid,
      })}`,
      'x-branch-id': 'main',
    };
    const receptionistHeaders = {
      Authorization: `Bearer ${signAccessToken({
        userId: receptionistUser._id.toString(),
        email: receptionistUser.email,
        role: 'AGENT',
        tenantId: tid,
      })}`,
      'x-branch-id': 'main',
    };
    const accountantHeaders = {
      Authorization: `Bearer ${signAccessToken({
        userId: accountantUser._id.toString(),
        email: accountantUser.email,
        role: 'AGENT',
        tenantId: tid,
      })}`,
      'x-branch-id': 'main',
    };

    // -------------------------------------------------------------------------
    // 1. BASIC TIER ENFORCEMENT
    // -------------------------------------------------------------------------
    console.log('1. Testing Basic Tier limits & upgrades...');
    const basicBranches = await httpJson(baseUrl, 'GET', '/api/salon/branches', { headers: ownerHeaders });
    assert.equal(basicBranches.status, 200);
    assert.equal(basicBranches.data.planTier, 'BASIC');
    assert.equal(basicBranches.data.canonicalPlanTier, 'basic');
    assert.equal(basicBranches.data.branchLimit, 1);
    assert.equal(basicBranches.data.maxRosterStaff, 12);

    const branch2Denied = await httpJson(baseUrl, 'POST', '/api/salon/branches', {
      headers: ownerHeaders,
      body: { name: 'Second Studio', branchId: 'branch_two' },
    });
    assert.equal(branch2Denied.status, 403);
    assert.equal(branch2Denied.data.code, 'BRANCH_LIMIT_REACHED');
    assert.equal(branch2Denied.data.requiredTier, 'pro');

    // Fill roster from 4 to 12 active staff, then assert 13th is rejected
    for (let i = 5; i <= 12; i++) {
      await SalonStaff.create({
        tenantId: tid,
        branchId: 'main',
        name: `Roster Staff ${i}`,
        phone: `+9198200001${String(i).padStart(2, '0')}`,
        role: 'Junior Stylist',
        status: 'available',
        isActive: true,
      });
    }
    const staff13Denied = await httpJson(baseUrl, 'POST', '/api/salon/staff', {
      headers: ownerHeaders,
      body: { name: 'Staff Thirteen', phone: '+919820000913', role: 'Stylist' },
    });
    assert.equal(staff13Denied.status, 403);
    assert.equal(staff13Denied.data.code, 'STAFF_ROSTER_LIMIT_REACHED');

    // Pro+ gated routes on Basic must return 403 PLAN_UPGRADE_REQUIRED
    const repBasic = await httpJson(baseUrl, 'GET', '/api/salon/reports/summary?scope=week', {
      headers: ownerHeaders,
    });
    assert.equal(repBasic.status, 403);
    assert.equal(repBasic.data.code, 'PLAN_UPGRADE_REQUIRED');

    const pkgTplBasic = await httpJson(baseUrl, 'POST', '/api/salon/packages/templates', {
      headers: ownerHeaders,
      body: { name: 'Bridal Glow Pack', price: 4999, sessionsCount: 3 },
    });
    assert.equal(pkgTplBasic.status, 403);
    assert.equal(pkgTplBasic.data.code, 'PLAN_UPGRADE_REQUIRED');

    const gcBasic = await httpJson(baseUrl, 'POST', '/api/salon/gift-cards', {
      headers: ownerHeaders,
      body: { initialBalance: 2000, paymentMethod: 'upi' },
    });
    assert.equal(gcBasic.status, 403);
    assert.equal(gcBasic.data.code, 'PLAN_UPGRADE_REQUIRED');

    const couponBasic = await httpJson(baseUrl, 'POST', '/api/salon/coupons', {
      headers: ownerHeaders,
      body: { code: 'BASIC10', type: 'percentage', value: 10 },
    });
    assert.equal(couponBasic.status, 403);
    assert.equal(couponBasic.data.code, 'PLAN_UPGRADE_REQUIRED');

    const poBasic = await httpJson(baseUrl, 'POST', '/api/salon/inventory/purchase-orders', {
      headers: ownerHeaders,
      body: { supplierName: 'Loreal India', items: [{ productName: 'Mask', quantity: 5, unitCost: 400 }] },
    });
    assert.equal(poBasic.status, 403);
    assert.equal(poBasic.data.code, 'PLAN_UPGRADE_REQUIRED');

    const auditBasic = await httpJson(baseUrl, 'POST', '/api/salon/inventory/audits', {
      headers: ownerHeaders,
      body: { scope: 'all' },
    });
    assert.equal(auditBasic.status, 403);
    assert.equal(auditBasic.data.code, 'PLAN_UPGRADE_REQUIRED');

    const recExpBasic = await httpJson(baseUrl, 'POST', '/api/salon/expenses', {
      headers: ownerHeaders,
      body: { title: 'Shop Rent', amount: 25000, isRecurring: true, recurrenceRule: 'monthly' },
    });
    assert.equal(recExpBasic.status, 403);
    assert.equal(recExpBasic.data.code, 'PLAN_UPGRADE_REQUIRED');

    const simpleExpBasic = await httpJson(baseUrl, 'POST', '/api/salon/expenses', {
      headers: ownerHeaders,
      body: { title: 'Tea & Milk', amount: 300, paymentMethod: 'cash' },
    });
    assert.equal(simpleExpBasic.status, 201);

    const campBasic = await httpJson(baseUrl, 'POST', '/api/campaigns', {
      headers: ownerHeaders,
      body: {
        tenantId: tid,
        name: 'Summer Promo',
        templateName: 'salon_offer',
        vertical: 'salon',
        csvRecipients: [{ phone: '+919820001001', name: 'Neha VIP' }],
        scheduledAt: new Date(Date.now() + 3600_000).toISOString(),
      },
    });
    assert.equal(campBasic.status, 201);

    // Basic includes up to 4 automation workflows; the 5th is gated to Pro
    for (let i = 1; i <= 4; i++) {
      const wfOk = await httpJson(baseUrl, 'POST', '/api/workflows', {
        headers: ownerHeaders,
        body: {
          name: `Basic Flow ${i}`,
          triggerType: 'inbound_message',
          enabled: false,
          nodes: [{ id: `n-${i}`, type: 'trigger_message', category: 'trigger', label: 'Trigger', x: 100, y: 100 }],
          edges: [],
        },
      });
      assert.equal(wfOk.status, 201);
    }
    const wfBasicCap = await httpJson(baseUrl, 'POST', '/api/workflows', {
      headers: ownerHeaders,
      body: {
        name: 'Basic Flow 5 (Blocked)',
        triggerType: 'inbound_message',
        enabled: false,
        nodes: [{ id: 'n-5', type: 'trigger_message', category: 'trigger', label: 'Trigger', x: 100, y: 100 }],
        edges: [],
      },
    });
    assert.equal(wfBasicCap.status, 403);
    assert.equal(wfBasicCap.data.code, 'PLAN_UPGRADE_REQUIRED');
    assert.equal(wfBasicCap.data.feature, 'maxAutomationWorkflows');
    assert.equal(wfBasicCap.data.maxAutomationWorkflows, 4);

    // Basic daily workflow (Service, Client, Appointment, POS Invoice, Cash Shift) works cleanly
    const svcRes = await httpJson(baseUrl, 'POST', '/api/salon/services', {
      headers: ownerHeaders,
      body: { name: 'Haircut Signature', category: 'Hair', durationMinutes: 45, price: 800, gstRate: 18 },
    });
    assert.equal(svcRes.status, 201);

    const clientMeera = await SalonClient.create({
      tenantId: tid,
      branchId: 'main',
      name: 'Neha VIP',
      phone: '+919820001001',
    });
    const clientOther = await SalonClient.create({
      tenantId: tid,
      branchId: 'main',
      name: 'Pooja Other',
      phone: '+919820001002',
    });

    const galleryBasic = await httpJson(baseUrl, 'GET', `/api/salon/clients/${clientMeera._id}/gallery`, {
      headers: ownerHeaders,
    });
    assert.equal(galleryBasic.status, 403);
    assert.equal(galleryBasic.data.code, 'PLAN_UPGRADE_REQUIRED');

    const prodMain = await SalonProduct.create({
      tenantId: tid,
      branchId: 'main',
      name: 'Kerastase Serum',
      sku: 'KER-SER-01',
      category: 'Retail',
      costPrice: 900,
      price: 1800,
      sellingPrice: 1800,
      mrp: 1800,
      stockLevel: 10,
      isActive: true,
    });
    await SalonInventoryBatch.create({
      tenantId: tid,
      branchId: 'main',
      productId: prodMain._id.toString(),
      sku: 'KER-SER-01',
      batchNumber: 'BATCH-M1',
      batchCount: 1,
      piecesPerBatch: 10,
      totalPieces: 10,
      remainingPieces: 10,
      purchaseUnitCost: 900,
      landedCostPerPiece: 900,
      receivedAt: new Date(),
      status: 'active',
    });
    await syncProductRollupFromBatches(tid, 'main', String(prodMain._id));

    await SalonAppointment.create({
      tenantId: tid,
      branchId: 'main',
      clientId: clientMeera._id.toString(),
      clientName: clientMeera.name,
      clientPhone: clientMeera.phone,
      serviceId: svcRes.data.service._id,
      serviceName: 'Haircut Signature',
      stylistId: stylistStaff._id.toString(),
      stylistName: stylistStaff.name,
      chairNumber: 'Chair 1',
      scheduledTime: new Date(Date.now() - 3600_000),
      durationMinutes: 45,
      price: 800,
      status: 'completed',
    });
    await SalonAppointment.create({
      tenantId: tid,
      branchId: 'main',
      clientId: clientOther._id.toString(),
      clientName: clientOther.name,
      clientPhone: clientOther.phone,
      serviceId: svcRes.data.service._id,
      serviceName: 'Haircut Signature',
      stylistId: otherStylist._id.toString(),
      stylistName: otherStylist.name,
      chairNumber: 'Chair 2',
      scheduledTime: new Date(Date.now() - 1800_000),
      durationMinutes: 45,
      price: 800,
      status: 'booked',
    });

    const shiftOpenBasic = await httpJson(baseUrl, 'POST', '/api/salon/cash-shifts/open', {
      headers: receptionistHeaders,
      body: { openingCash: 1000 },
    });
    assert.equal(shiftOpenBasic.status, 201);

    const posInvRes = await httpJson(baseUrl, 'POST', '/api/salon/invoices', {
      headers: receptionistHeaders,
      body: {
        clientId: clientMeera._id.toString(),
        clientName: clientMeera.name,
        clientPhone: clientMeera.phone,
        lineItems: [
          {
            type: 'service',
            itemId: svcRes.data.service._id,
            name: 'Haircut Signature',
            staffId: stylistStaff._id.toString(),
            staffName: stylistStaff.name,
            qty: 1,
            price: 800,
          },
        ],
        paymentMethod: 'cash',
        totalAmount: 944,
      },
    });
    assert.equal(posInvRes.status, 201);
    const createdInvoiceId = posInvRes.data.invoice._id;

    // -------------------------------------------------------------------------
    // 2. 6-ROLE DATA ACCESS & ANTI-POACHING MATRIX
    // -------------------------------------------------------------------------
    console.log('2. Testing 6-Role Data Access & Anti-Poaching Matrix...');

    // Stylist: scoped appts + clients, own commissions only, NO COGS, NO invoices/expenses/payroll/reports/shifts
    const styAppts = await httpJson(baseUrl, 'GET', '/api/salon/appointments', { headers: stylistHeaders });
    assert.equal(styAppts.status, 200);
    assert.equal(styAppts.data.appointments.length, 1);
    assert.equal(styAppts.data.appointments[0].clientName, 'Neha VIP');

    const styClients = await httpJson(baseUrl, 'GET', '/api/salon/clients', { headers: stylistHeaders });
    assert.equal(styClients.status, 200);
    assert.equal(styClients.data.clients.length, 1);
    assert.equal(styClients.data.clients[0].phone, '+919820001001'); // Phones stay unmasked!

    const styMyComm = await httpJson(baseUrl, 'GET', '/api/salon/staff/my-commissions', { headers: stylistHeaders });
    assert.equal(styMyComm.status, 200);
    assert.equal(styMyComm.data.records.length, 1);
    assert.equal(styMyComm.data.records[0].staffName, 'Meera Stylist');

    const styProducts = await httpJson(baseUrl, 'GET', '/api/salon/products', { headers: stylistHeaders });
    assert.equal(styProducts.status, 200);
    const styProdRow = styProducts.data.products.find((p: any) => p.sku === 'KER-SER-01');
    assert.ok(styProdRow);
    assert.equal(styProdRow.costPrice, undefined);
    assert.equal(styProdRow.totalBatchValue, undefined);

    assert.equal((await httpJson(baseUrl, 'GET', '/api/salon/invoices', { headers: stylistHeaders })).status, 403);
    assert.equal((await httpJson(baseUrl, 'GET', '/api/salon/expenses', { headers: stylistHeaders })).status, 403);
    assert.equal((await httpJson(baseUrl, 'GET', '/api/salon/payroll', { headers: stylistHeaders })).status, 403);
    assert.equal((await httpJson(baseUrl, 'GET', '/api/salon/staff/commissions', { headers: stylistHeaders })).status, 403);
    assert.equal((await httpJson(baseUrl, 'GET', '/api/salon/cash-shifts', { headers: stylistHeaders })).status, 403);
    assert.equal(
      (await httpJson(baseUrl, 'GET', '/api/salon/reports/summary?scope=week', { headers: stylistHeaders })).status,
      403
    );

    // Receptionist: NO refund, NO payroll, NO expenses, NO reports, NO product COGS
    const recRefund = await httpJson(baseUrl, 'PATCH', `/api/salon/invoices/${createdInvoiceId}/status`, {
      headers: receptionistHeaders,
      body: { status: 'refunded' },
    });
    assert.equal(recRefund.status, 403);
    assert.equal(recRefund.data.code, 'ROLE_ACCESS_DENIED');
    assert.equal((await httpJson(baseUrl, 'GET', '/api/salon/payroll', { headers: receptionistHeaders })).status, 403);
    assert.equal((await httpJson(baseUrl, 'GET', '/api/salon/expenses', { headers: receptionistHeaders })).status, 403);
    assert.equal(
      (await httpJson(baseUrl, 'GET', '/api/salon/reports/summary?scope=week', { headers: receptionistHeaders })).status,
      403
    );

    const recProducts = await httpJson(baseUrl, 'GET', '/api/salon/products', { headers: receptionistHeaders });
    assert.equal(recProducts.data.products.find((p: any) => p.sku === 'KER-SER-01').costPrice, undefined);

    // Accountant: blocked from photo vault, forms, appointment creation; ALLOWED invoices, expenses, payroll, reports, tally (once Ultra)
    assert.equal(
      (await httpJson(baseUrl, 'GET', `/api/salon/clients/${clientMeera._id}/gallery`, { headers: accountantHeaders }))
        .status,
      403
    );
    assert.equal(
      (await httpJson(baseUrl, 'GET', '/api/salon/forms/submissions', { headers: accountantHeaders })).status,
      403
    );
    assert.equal(
      (
        await httpJson(baseUrl, 'POST', '/api/salon/appointments', {
          headers: accountantHeaders,
          body: { clientName: 'Test', clientPhone: '9820001001', serviceId: svcRes.data.service._id },
        })
      ).status,
      403
    );
    assert.equal((await httpJson(baseUrl, 'GET', '/api/salon/invoices', { headers: accountantHeaders })).status, 200);
    assert.equal((await httpJson(baseUrl, 'GET', '/api/salon/expenses', { headers: accountantHeaders })).status, 200);
    assert.equal((await httpJson(baseUrl, 'GET', '/api/salon/payroll', { headers: accountantHeaders })).status, 200);

    // -------------------------------------------------------------------------
    // 3. PRO TIER (UP TO 3 BRANCHES) + ULTRA WALLS
    // -------------------------------------------------------------------------
    console.log('3. Upgrading tenant to Salon Pro & testing Pro unlocks + Ultra gates...');
    const upPro = await httpJson(baseUrl, 'PUT', '/api/salon/plan', {
      headers: ownerHeaders,
      body: { planTier: 'pro' },
    });
    assert.equal(upPro.status, 200);
    assert.equal(upPro.data.planTier, 'PRO');
    assert.equal(upPro.data.branchLimit, 3);

    // Accountant can now read branch report on Pro
    const accReportPro = await httpJson(baseUrl, 'GET', '/api/salon/reports/summary?scope=week&branchId=main', {
      headers: accountantHeaders,
    });
    assert.equal(accReportPro.status, 200);

    // Branches #2 and #3 succeed; Branch #4 blocked with requiredTier='ultra'
    assert.equal(
      (
        await httpJson(baseUrl, 'POST', '/api/salon/branches', {
          headers: ownerHeaders,
          body: { name: 'Vashi Studio', branchId: 'branch_2' },
        })
      ).status,
      201
    );
    assert.equal(
      (
        await httpJson(baseUrl, 'POST', '/api/salon/branches', {
          headers: ownerHeaders,
          body: { name: 'Bandra Studio', branchId: 'branch_3' },
        })
      ).status,
      201
    );
    const branch4Denied = await httpJson(baseUrl, 'POST', '/api/salon/branches', {
      headers: ownerHeaders,
      body: { name: 'Juhu Studio', branchId: 'branch_4' },
    });
    assert.equal(branch4Denied.status, 403);
    assert.equal(branch4Denied.data.code, 'BRANCH_LIMIT_REACHED');
    assert.equal(branch4Denied.data.requiredTier, 'ultra');

    // Pro features succeed
    const tplPro = await httpJson(baseUrl, 'POST', '/api/salon/packages/templates', {
      headers: ownerHeaders,
      body: { name: '3x Haircut Club', price: 2100, sessionsCount: 3, validityDays: 180 },
    });
    assert.equal(tplPro.status, 201);

    const sellPkgPro = await httpJson(baseUrl, 'POST', '/api/salon/packages/sell', {
      headers: ownerHeaders,
      body: { clientId: clientMeera._id.toString(), templateId: tplPro.data.template._id, paymentMethod: 'upi' },
    });
    assert.ok(sellPkgPro.status === 200 || sellPkgPro.status === 201);
    const soldPkgId = sellPkgPro.data.package._id;

    const gcPro = await httpJson(baseUrl, 'POST', '/api/salon/gift-cards', {
      headers: ownerHeaders,
      body: { code: 'PRO-GIFT-2000', initialBalance: 2000, paymentMethod: 'upi' },
    });
    assert.equal(gcPro.status, 201);
    const gcDocId = gcPro.data.giftCard._id;

    assert.equal(
      (
        await httpJson(baseUrl, 'POST', '/api/salon/coupons', {
          headers: ownerHeaders,
          body: { code: 'PRO20', type: 'percentage', value: 20 },
        })
      ).status,
      201
    );
    assert.equal(
      (
        await httpJson(baseUrl, 'POST', '/api/salon/expenses', {
          headers: ownerHeaders,
          body: { title: 'Salon Rent', amount: 30000, isRecurring: true, recurrenceRule: 'monthly' },
        })
      ).status,
      201
    );

    // Ultra gates on Pro must return 403 PLAN_UPGRADE_REQUIRED requiredTier='ultra'
    const allReportPro = await httpJson(baseUrl, 'GET', '/api/salon/reports/summary?scope=week&branchId=all', {
      headers: ownerHeaders,
    });
    assert.equal(allReportPro.status, 403);
    assert.equal(allReportPro.data.requiredTier, 'ultra');

    const transferPro = await httpJson(baseUrl, 'POST', '/api/salon/inventory/transfers', {
      headers: ownerHeaders,
      body: {
        fromBranchId: 'main',
        toBranchId: 'branch_2',
        items: [{ productId: prodMain._id.toString(), quantity: 2 }],
      },
    });
    assert.equal(transferPro.status, 403);
    assert.equal(transferPro.data.requiredTier, 'ultra');

    const roamPkgPro = await httpJson(baseUrl, 'POST', '/api/salon/packages/redeem', {
      headers: { ...ownerHeaders, 'x-branch-id': 'branch_2' },
      body: { clientId: clientMeera._id.toString(), packageId: soldPkgId },
    });
    assert.equal(roamPkgPro.status, 403);
    assert.equal(roamPkgPro.data.requiredTier, 'ultra');

    const roamGcPro = await httpJson(baseUrl, 'POST', `/api/salon/gift-cards/${gcDocId}/redeem`, {
      headers: { ...ownerHeaders, 'x-branch-id': 'branch_2' },
      body: { amount: 500 },
    });
    assert.equal(roamGcPro.status, 403);
    assert.equal(roamGcPro.data.requiredTier, 'ultra');

    const tallyPro = await httpJson(baseUrl, 'GET', '/api/connectors/ecosystem/tally/export', {
      headers: accountantHeaders,
    });
    assert.equal(tallyPro.status, 403);
    assert.equal(tallyPro.data.requiredTier, 'ultra');

    const byokPro = await httpJson(baseUrl, 'POST', '/api/ai/config', {
      headers: ownerHeaders,
      body: { keyMode: 'byok', provider: 'openai', customApiKey: 'sk-test-1234567890' },
    });
    assert.equal(byokPro.status, 403);
    assert.equal(byokPro.data.requiredTier, 'ultra');

    // -------------------------------------------------------------------------
    // 4. ULTRA TIER UNLOCKS
    // -------------------------------------------------------------------------
    console.log('4. Upgrading tenant to Salon Ultra & verifying chain capabilities...');
    const upUltra = await httpJson(baseUrl, 'PUT', '/api/salon/plan', {
      headers: ownerHeaders,
      body: { planTier: 'ultra' },
    });
    assert.equal(upUltra.status, 200);
    assert.equal(upUltra.data.planTier, 'ULTRA');
    assert.equal(upUltra.data.branchLimit, 15);

    const allReportUltra = await httpJson(baseUrl, 'GET', '/api/salon/reports/summary?scope=week&branchId=all', {
      headers: ownerHeaders,
    });
    assert.equal(allReportUltra.status, 200);

    const transferUltra = await httpJson(baseUrl, 'POST', '/api/salon/inventory/transfers', {
      headers: ownerHeaders,
      body: {
        fromBranchId: 'main',
        toBranchId: 'branch_2',
        items: [{ productId: prodMain._id.toString(), quantity: 2 }],
      },
    });
    assert.equal(transferUltra.status, 200);

    const roamPkgUltra = await httpJson(baseUrl, 'POST', '/api/salon/packages/redeem', {
      headers: { ...ownerHeaders, 'x-branch-id': 'branch_2' },
      body: { clientId: clientMeera._id.toString(), packageId: soldPkgId },
    });
    assert.equal(roamPkgUltra.status, 200);

    const roamGcUltra = await httpJson(baseUrl, 'POST', `/api/salon/gift-cards/${gcDocId}/redeem`, {
      headers: { ...ownerHeaders, 'x-branch-id': 'branch_2' },
      body: { amount: 500 },
    });
    assert.equal(roamGcUltra.status, 200, `Expected 200 for Ultra gift card redeem, got ${roamGcUltra.status}: ${JSON.stringify(roamGcUltra.data)}`);
    assert.equal(roamGcUltra.data.giftCard.remainingBalance, 1500);

    const tallyUltra = await httpJson(baseUrl, 'GET', '/api/connectors/ecosystem/tally/export', {
      headers: accountantHeaders,
    });
    assert.equal(tallyUltra.status, 200, `Expected 200 for Ultra Tally export, got ${tallyUltra.status}: ${JSON.stringify(tallyUltra.data)}`);

    const byokUltra = await httpJson(baseUrl, 'POST', '/api/ai/config', {
      headers: ownerHeaders,
      body: { keyMode: 'byok', provider: 'openai', customApiKey: 'sk-test-ultra-1234567890' },
    });
    assert.equal(byokUltra.status, 200, `Expected 200 for Ultra BYOK config, got ${byokUltra.status}: ${JSON.stringify(byokUltra.data)}`);

    await invalidateTenantCache(tenant);
    invalidateSalonTierCache(tid);
    invalidateSalonPersonaCache(tid);
    invalidateSalonBranchCache(tid);

    console.log('✅ All Salon Pricing Tiers & 6-Role Data Access Matrix tests passed!');
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await disconnectRedis().catch(() => {});
    await mongoose.disconnect().catch(() => {});
    await mongod.stop().catch(() => {});
  }
}

run().catch((err) => {
  console.error('❌ Test failed:', err);
  process.exit(1);
});
