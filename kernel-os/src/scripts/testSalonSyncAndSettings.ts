import assert from 'node:assert/strict';
import http from 'node:http';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';

process.env.THARO_SKIP_AUTO_BOOTSTRAP = 'true';
process.env.JWT_ACCESS_SECRET = 'phase-a3-sync-test-access-secret-32!';
process.env.JWT_REFRESH_SECRET = 'phase-a3-sync-test-refresh-32byte!';
process.env.PUBLIC_LINK_SECRET = 'phase-a3-sync-test-public-link-32!';
process.env.CONNECTOR_ENCRYPTION_KEY = 'phase-a3-sync-test-connector-32!';
process.env.WEDDING_JWT_SECRET = 'phase-a3-sync-test-wedding-secret!';
process.env.BULLMQ_ENABLED = 'false';

import { app } from '../server';
import Tenant from '../core/tenant/Tenant';
import User from '../core/auth/User';
import UserSession from '../core/auth/UserSession';
import Membership from '../core/auth/Membership';
import Customer from '../core/messaging/Customer';
import SalonClient from '../models/salon/SalonClient';
import SalonService from '../models/salon/SalonService';
import SalonStaff from '../models/salon/SalonStaff';
import SalonAppointment from '../models/salon/SalonAppointment';
import SalonInvoice from '../models/salon/SalonInvoice';
import SalonSettings from '../models/salon/SalonSettings';
import WorkspaceRole from '../models/WorkspaceRole';
import { SalonFormTemplate } from '../models/salon/SalonDigitalForm';
import { hashPassword, signAccessToken } from '../core/auth/authService';
import { buildTimeScopeWindow, makeIstDate } from '../core/analytics/timeScopeBuckets';
import { buildSalonGreetingBenchmarks } from '../core/salon/salonGreetingBenchmarks';
import { checkSalonDateClosure, getIstDateKey, getIstDayBounds, getIstMonthKey } from '../core/salon/salonHelpers';
import { reconcileSalonPayrollForMonth } from '../core/salon/salonStaffPayrollEngine';
import { translateErrorToResolution } from '../core/logging/errorTaxonomy';
import { settleSalonInvoiceSideEffects } from '../core/salon/salonInvoiceSettlement';
import { disconnectRedis } from '../core/resilience/redisClient';

async function httpJson(
  baseUrl: string,
  method: string,
  path: string,
  options: { headers?: Record<string, string>; body?: any } = {}
): Promise<{ status: number; data: any }> {
  const headers: Record<string, string> = { ...(options.headers || {}) };
  let rawBody: string | undefined;
  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
    rawBody = JSON.stringify(options.body);
  }
  const res = await fetch(`${baseUrl}${path}`, { method, headers, body: rawBody });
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
  console.log('🧪 Starting Phase A3 Salon Sync, Schedule, Branches & Settings Tests...');
  const mongod = await MongoMemoryServer.create();
  await mongoose.connect(mongod.getUri());

  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const baseUrl = `http://127.0.0.1:${(server.address() as any).port}`;

  try {
    const pwHash = await hashPassword('SyncPass#123');
    const tenant = await Tenant.create({
      name: 'Velvet Bloom Salon',
      slug: 'velvet-bloom-a3',
      vertical: 'salon',
      planTier: 'standard_pro',
      billingStatus: 'active',
      subscriptionStatus: 'active',
      settings: {
        chatVisibilityMode: 'assigned_and_collaborating',
        allowMemberSelfConnectWhatsapp: true,
      },
    });
    const tid = tenant._id.toString();

    const admin = await User.create({
      tenantId: tenant._id,
      email: 'admin@velvetbloom.in',
      passwordHash: pwHash,
      name: 'Rhea Admin',
      role: 'TENANT_ADMIN',
      isActive: true,
    });
    const staffUser = await User.create({
      tenantId: tenant._id,
      email: 'stylist@velvetbloom.in',
      passwordHash: pwHash,
      name: 'Neha Stylist',
      role: 'AGENT',
      isActive: true,
    });
    const otherAgent = await User.create({
      tenantId: tenant._id,
      email: 'frontdesk@velvetbloom.in',
      passwordHash: pwHash,
      name: 'Kiran Desk',
      role: 'AGENT',
      isActive: true,
    });

    await Membership.create([
      { userId: admin._id, tenantId: tenant._id, role: 'owner', status: 'active' },
      { userId: staffUser._id, tenantId: tenant._id, role: 'sales_rep', status: 'active' },
      { userId: otherAgent._id, tenantId: tenant._id, role: 'sales_rep', status: 'active' },
    ]);

    const adminSid = 'a3-admin-sid';
    const staffSid = 'a3-staff-sid';
    const otherSid = 'a3-other-sid';
    await UserSession.create([
      {
        sid: adminSid,
        userId: admin._id,
        tenantId: tenant._id,
        deviceLabel: 'Admin',
        expiresAt: new Date(Date.now() + 86400000),
      },
      {
        sid: staffSid,
        userId: staffUser._id,
        tenantId: tenant._id,
        deviceLabel: 'Staff',
        expiresAt: new Date(Date.now() + 86400000),
      },
      {
        sid: otherSid,
        userId: otherAgent._id,
        tenantId: tenant._id,
        deviceLabel: 'Desk',
        expiresAt: new Date(Date.now() + 86400000),
      },
    ]);

    const adminToken = signAccessToken({
      userId: admin._id.toString(),
      email: admin.email,
      tenantId: tid,
      role: 'TENANT_ADMIN',
      sid: adminSid,
    });
    const staffToken = signAccessToken({
      userId: staffUser._id.toString(),
      email: staffUser.email,
      tenantId: tid,
      role: 'AGENT',
      sid: staffSid,
    });
    const adminHeaders = {
      Authorization: `Bearer ${adminToken}`,
      'x-active-vertical': 'salon',
    };
    const staffHeaders = {
      Authorization: `Bearer ${staffToken}`,
      'x-active-vertical': 'salon',
    };

    // 1. Bidirectional SalonClient <-> Customer Sync & Phone Normalization
    const createClientRes = await httpJson(baseUrl, 'POST', '/api/salon/clients', {
      headers: adminHeaders,
      body: {
        name: 'Meera Nair',
        phone: '9876543210',
        email: 'meera@example.com',
        dateOfBirth: '1994-05-15',
        tags: ['Balayage'],
      },
    });
    assert.equal(createClientRes.status, 201, 'POST /api/salon/clients creates client');
    const createdClientId = createClientRes.data.client._id;
    let mirroredCustomer = await Customer.findOne({ tenantId: tenant._id, phone: '+919876543210' });
    assert(mirroredCustomer, 'Customer auto-created on SalonClient creation');
    assert.equal(mirroredCustomer!.customFields.get('vertical'), 'salon');
    assert.equal(mirroredCustomer!.customFields.get('salonClientId'), String(createdClientId));

    // PUT /api/salon/clients/:id normalizes unformatted phone & syncs to Customer
    const putClientRes = await httpJson(baseUrl, 'PUT', `/api/salon/clients/${createdClientId}`, {
      headers: adminHeaders,
      body: { name: 'Meera Nair Updated', phone: '98765 00112', tags: ['VIP'] },
    });
    assert.equal(putClientRes.status, 200);
    assert.equal(putClientRes.data.client.phone, '+919876500112', 'PUT /clients/:id normalizes phone to E.164');
    mirroredCustomer = await Customer.findOne({ _id: mirroredCustomer!._id, tenantId: tenant._id });
    assert.equal(mirroredCustomer!.phone, '+919876500112');
    assert.equal(mirroredCustomer!.name, 'Meera Nair Updated');

    // PUT /api/customers/:id syncs back to SalonClient
    const putCustRes = await httpJson(baseUrl, 'PUT', `/api/customers/${mirroredCustomer!._id}`, {
      headers: adminHeaders,
      body: { name: 'Meera From Contacts', tags: ['Bridal'] },
    });
    assert.equal(putCustRes.status, 200);
    const updatedSalonClient = await SalonClient.findOne({ _id: createdClientId, tenantId: tid }).lean() as any;
    assert.equal(updatedSalonClient.name, 'Meera From Contacts', 'Customer PUT syncs back to SalonClient');
    assert(updatedSalonClient.tags.includes('Bridal'));

    // POST /api/customers creates SalonClient
    const postCustRes = await httpJson(baseUrl, 'POST', '/api/customers', {
      headers: adminHeaders,
      body: { name: 'Asha Menon', phone: '+919811122233', tags: ['Walk-in'] },
    });
    assert.equal(postCustRes.status, 201);
    const createdSalonFromCust = await SalonClient.findOne({ tenantId: tid, phone: '+919811122233' }).lean() as any;
    assert(createdSalonFromCust, 'POST /api/customers mirrors into SalonClient for Salon tenants');
    assert.equal(createdSalonFromCust.name, 'Asha Menon');

    // Merge customers -> merges SalonClient LTV/visits/points/tags
    await SalonClient.findOneAndUpdate({ _id: createdClientId, tenantId: tid }, { $set: { loyaltyPoints: 50, totalVisits: 2, totalSpent: 2000 } });
    await SalonClient.findOneAndUpdate({ _id: createdSalonFromCust._id, tenantId: tid }, { $set: { loyaltyPoints: 30, totalVisits: 1, totalSpent: 1500 } });
    const mergeRes = await httpJson(baseUrl, 'POST', '/api/customers/merge', {
      headers: adminHeaders,
      body: { primaryId: mirroredCustomer!._id.toString(), secondaryIds: [postCustRes.data.customer._id] },
    });
    assert.equal(mergeRes.status, 200);
    const mergedSalon = await SalonClient.findOne({ _id: createdClientId, tenantId: tid }).lean() as any;
    assert.equal(mergedSalon.loyaltyPoints, 80, 'Merge combines SalonClient loyaltyPoints');
    assert.equal(mergedSalon.totalVisits, 3, 'Merge combines SalonClient totalVisits');
    assert.equal(mergedSalon.totalSpent, 3500, 'Merge combines SalonClient totalSpent');
    const secRemoved = await SalonClient.findOne({ _id: createdSalonFromCust._id, tenantId: tid });
    assert.equal(secRemoved, null, 'Secondary SalonClient removed after merge');

    // Settlement syncs updated loyaltyPoints back to Customer
    const inv = await SalonInvoice.create({
      tenantId: tid,
      branchId: 'main',
      invoiceId: 'INV-A3-101',
      clientId: String(createdClientId),
      clientName: mergedSalon.name,
      clientPhone: '+919876500112',
      lineItems: [{ itemType: 'service', itemId: 'svc_a3_1', name: 'Spa', quantity: 1, unitPrice: 1000, totalPrice: 1000 }],
      subtotal: 1000,
      totalAmount: 1000,
      paymentMethod: 'upi',
      status: 'paid',
      paidAt: new Date(),
    });
    await settleSalonInvoiceSideEffects({ invoice: inv, tenantId: tid, branchId: 'main' });
    const syncedCustAfterSettle = await Customer.findOne({ _id: mirroredCustomer!._id, tenantId: tenant._id }).lean() as any;
    assert.equal(syncedCustAfterSettle.customFields.loyaltyPoints, 90, 'Settlement syncs loyaltyPoints to Customer');

    // 2. applyVerticalCustomerFilter includes unset/null vertical + CSV Import hardening
    const inboundLeadUnset = await Customer.create({
      tenantId: tenant._id,
      name: 'Unset Lead',
      phone: '+919900110011',
      assignedTo: staffUser._id,
      optOut: true,
    });
    const otherRepCustomer = await Customer.create({
      tenantId: tenant._id,
      name: 'Assigned To Desk',
      phone: '+919900220022',
      assignedTo: otherAgent._id,
      optOut: true,
    });

    const listSalonRes = await httpJson(baseUrl, 'GET', '/api/customers?vertical=salon', {
      headers: adminHeaders,
    });
    assert.equal(listSalonRes.status, 200);
    const listPhones = (listSalonRes.data.customers || []).map((c: any) => c.phone);
    assert(listPhones.includes('+919900110011'), 'GET /customers?vertical=salon includes inbound leads with unset vertical');

    const csvImportRes = await httpJson(baseUrl, 'POST', '/api/customers/import', {
      headers: staffHeaders,
      body: {
        customers: [
          { phone: '+919900110011', name: '+919900110011', optOut: false },
          { phone: '+919900220022', name: 'Hijacked Name', optOut: false },
          { phone: '+919900330033', name: 'Fresh Salon Import' },
        ],
      },
    });
    assert.equal(csvImportRes.status, 200);
    assert(
      csvImportRes.data.errors.some((e: any) => e.phone === '+919900220022'),
      'CSV import enforces caller visibility scope'
    );
    const afterImportUnset = await Customer.findOne({ _id: inboundLeadUnset._id, tenantId: tenant._id }).lean() as any;
    assert.equal(afterImportUnset.name, 'Unset Lead', 'CSV import never overwrites non-empty name with phone fallback');
    assert.equal(afterImportUnset.optOut, true, 'CSV import preserves optOut=true without explicit re-opt-in proof');
    const afterImportOther = await Customer.findOne({ _id: otherRepCustomer._id, tenantId: tenant._id }).lean() as any;
    assert.equal(afterImportOther.name, 'Assigned To Desk', 'Out-of-scope contact untouched');

    // 3. Double-booking validation across stylists
    const svc = await SalonService.create({
      tenantId: tid,
      branchId: 'main',
      name: 'Signature Cut',
      category: 'Haircuts & Styling',
      price: 1200,
      durationMinutes: 60,
    });
    const st1 = await SalonStaff.create({
      tenantId: tid,
      branchId: 'main',
      name: 'Stylist One',
      phone: '+919800001111',
      email: 'st1@velvetbloom.in',
      chairNumber: 'Station 1',
      status: 'available',
    });
    const st2 = await SalonStaff.create({
      tenantId: tid,
      branchId: 'main',
      name: 'Neha Stylist',
      phone: '+919800002222',
      email: 'stylist@velvetbloom.in',
      chairNumber: 'Station 2',
      status: 'available',
    });

    const slotStart = new Date(Date.now() + 2 * 86400000);
    // Avoid Sunday (weeklyOffDays default [0] in IST) so public booking hits double-booking rather than closure
    if (new Date(slotStart.getTime() + 330 * 60000).getUTCDay() === 0) {
      slotStart.setUTCDate(slotStart.getUTCDate() + 1);
    }
    slotStart.setUTCHours(5, 30, 0, 0); // 11:00 AM IST
    const appt1Res = await httpJson(baseUrl, 'POST', '/api/salon/appointments', {
      headers: adminHeaders,
      body: {
        clientId: createdClientId,
        clientName: 'Meera From Contacts',
        clientPhone: '+919876500112',
        serviceId: svc._id.toString(),
        serviceName: svc.name,
        stylistId: st1._id.toString(),
        stylistName: st1.name,
        scheduledTime: slotStart.toISOString(),
        durationMinutes: 60,
        allowHolidayOverride: true,
      },
    });
    assert.equal(appt1Res.status, 201);

    const doubleBookRes = await httpJson(baseUrl, 'POST', '/api/salon/appointments', {
      headers: adminHeaders,
      body: {
        clientId: createdClientId,
        clientName: 'Meera From Contacts',
        clientPhone: '+919876500112',
        serviceId: svc._id.toString(),
        serviceName: svc.name,
        stylistId: st2._id.toString(),
        stylistName: st2.name,
        scheduledTime: new Date(slotStart.getTime() + 30 * 60000).toISOString(),
        durationMinutes: 45,
        allowHolidayOverride: true,
      },
    });
    assert.equal(doubleBookRes.status, 409);
    assert.equal(doubleBookRes.data.code, 'CLIENT_DOUBLE_BOOKING', 'Rejects double booking same client across stylists');

    // Public book double-booking check
    const publicDoubleRes = await httpJson(baseUrl, 'POST', '/api/salon/public/book', {
      body: {
        slug: 'velvet-bloom-a3',
        clientName: 'Meera From Contacts',
        clientPhone: '+919876500112',
        serviceId: svc._id.toString(),
        stylistId: st2._id.toString(),
        scheduledTime: new Date(slotStart.getTime() + 15 * 60000).toISOString(),
      },
    });
    assert.equal(publicDoubleRes.status, 409);
    assert.equal(publicDoubleRes.data.code, 'CLIENT_DOUBLE_BOOKING');

    // Reschedule conflict check
    const nonOverlapRes = await httpJson(baseUrl, 'POST', '/api/salon/appointments', {
      headers: adminHeaders,
      body: {
        clientId: createdClientId,
        clientName: 'Meera From Contacts',
        clientPhone: '+919876500112',
        serviceId: svc._id.toString(),
        serviceName: svc.name,
        stylistId: st2._id.toString(),
        stylistName: st2.name,
        scheduledTime: new Date(slotStart.getTime() + 180 * 60000).toISOString(),
        durationMinutes: 60,
        allowHolidayOverride: true,
      },
    });
    assert.equal(nonOverlapRes.status, 201);
    const reschedConflictRes = await httpJson(baseUrl, 'PUT', `/api/salon/appointments/${nonOverlapRes.data.appointment._id}`, {
      headers: adminHeaders,
      body: {
        scheduledTime: new Date(slotStart.getTime() + 30 * 60000).toISOString(),
        allowHolidayOverride: true,
      },
    });
    assert.equal(reschedConflictRes.status, 409);
    assert.equal(reschedConflictRes.data.code, 'CLIENT_DOUBLE_BOOKING');

    // 4. SalonDigitalForm 'date' enum + auto publicToken
    const tplRes = await httpJson(baseUrl, 'POST', '/api/salon/forms/templates', {
      headers: adminHeaders,
      body: {
        title: 'Bridal Skin Prep',
        category: 'Skin & Spa',
        fields: [
          { id: 'f_date', label: 'Wedding Date', type: 'date', required: true },
          { id: 'f_note', label: 'Allergies', type: 'textarea', required: false },
        ],
      },
    });
    assert.equal(tplRes.status, 201, 'Allows date field type in SalonFormTemplate');
    assert(tplRes.data.template.publicToken, 'Auto-generates publicToken on template creation');
    const savedTpl = await SalonFormTemplate.findOne({ _id: tplRes.data.template._id, tenantId: tid }).lean() as any;
    assert(savedTpl.publicToken, 'Persists publicToken in SalonFormTemplate');

    // 5. Salon Branches CRUD + Settings googleProfile.reviewUrl sync + Staff Session Revocation
    const branchesGet1 = await httpJson(baseUrl, 'GET', '/api/salon/branches', { headers: adminHeaders });
    assert.equal(branchesGet1.status, 200);
    assert(branchesGet1.data.branches.length >= 1, 'GET /api/salon/branches ensures default branch');

    const branchPostRes = await httpJson(baseUrl, 'POST', '/api/salon/branches', {
      headers: adminHeaders,
      body: {
        name: 'Velvet Bloom Indiranagar',
        city: 'Bengaluru',
        state: 'Karnataka',
        chairsCount: 6,
      },
    });
    assert.equal(branchPostRes.status, 201, 'POST /api/salon/branches creates branch');
    const newBranchId = branchPostRes.data.branch.branchId;

    const branchPutRes = await httpJson(baseUrl, 'PUT', `/api/salon/branches/${newBranchId}`, {
      headers: adminHeaders,
      body: { chairsCount: 8, city: 'Bangalore' },
    });
    assert.equal(branchPutRes.status, 200);
    assert.equal(branchPutRes.data.branch.chairsCount, 8);

    const primaryDelRes = await httpJson(baseUrl, 'DELETE', '/api/salon/branches/main', { headers: adminHeaders });
    assert.equal(primaryDelRes.status, 400, 'Blocks deleting primary branch');

    const secDelRes = await httpJson(baseUrl, 'DELETE', `/api/salon/branches/${newBranchId}`, { headers: adminHeaders });
    assert.equal(secDelRes.status, 200);

    // Settings reviewUrl sync via PUT /api/tenants/:slug/settings
    const syncReviewRes = await httpJson(baseUrl, 'PUT', `/api/tenants/${tenant.slug}/settings`, {
      headers: adminHeaders,
      body: {
        settings: {
          googleProfile: {
            reviewUrl: 'https://g.page/r/velvet-bloom-review',
            placeId: 'ChIJ_velvet_123',
          },
        },
      },
    });
    assert.equal(syncReviewRes.status, 200);
    const primarySalonSettings = await SalonSettings.findOne({ tenantId: tid, branchId: 'main' }).lean() as any;
    assert.equal(primarySalonSettings.googleProfile.reviewUrl, 'https://g.page/r/velvet-bloom-review');

    // Staff suspend/deactivate revokes active UserSession immediately
    const beforeRevoke = await httpJson(baseUrl, 'GET', '/api/salon/clients', { headers: staffHeaders });
    assert.equal(beforeRevoke.status, 200);
    const suspendRes = await httpJson(baseUrl, 'PUT', `/api/salon/staff/${st2._id}`, {
      headers: adminHeaders,
      body: { isActive: false },
    });
    assert.equal(suspendRes.status, 200);
    const afterRevoke = await httpJson(baseUrl, 'GET', '/api/salon/clients', { headers: staffHeaders });
    assert.equal(afterRevoke.status, 401, 'Deactivating SalonStaff immediately invalidates active JWT/UserSession');

    // 6. Inverted half-day closure rejection/normalization + IST buckets + 30-day calendar avg + non-synthetic reviews
    const invHolidayRes = await httpJson(baseUrl, 'PUT', '/api/salon/schedule/settings', {
      headers: adminHeaders,
      body: {
        holidays: [{ date: '2026-12-25', name: 'Bad Half Day', isFullDay: false, closedFrom: '18:00', closedTo: '14:00' }],
      },
    });
    assert.equal(invHolidayRes.status, 400);
    assert.equal(invHolidayRes.data.code, 'INVALID_HALF_DAY_RANGE');

    // Even if legacy doc had inverted times, checkSalonDateClosure normalizes instead of blocking full day
    const legacyCheckMorning = checkSalonDateClosure({
      holidays: [{ date: '2026-12-25', name: 'Half Day', isFullDay: false, closedFrom: '18:00', closedTo: '14:00' }],
      startDt: makeIstDate(2026, 11, 25, 10, 0, 0, 0),
      endDt: makeIstDate(2026, 11, 25, 11, 0, 0, 0),
    });
    assert.equal(legacyCheckMorning.closed, false, 'Inverted half-day does NOT close full day');

    // 00:30 IST = previous UTC day 19:00 UTC -> must map to IST date
    const istWin = buildTimeScopeWindow('day', new Date('2026-12-14T19:00:00.000Z')); // 2026-12-15 00:30 IST
    assert.equal(istWin.scopeStart.toISOString(), '2026-12-14T18:30:00.000Z', 'Day window starts at 00:00 IST');

    const benchNow = makeIstDate(2026, 11, 14, 15, 0, 0, 0);
    const bench = buildSalonGreetingBenchmarks({
      now: benchNow,
      timeScope: 'month',
      scopeStart: makeIstDate(2026, 11, 1, 0, 0, 0, 0),
      scopeEnd: makeIstDate(2026, 11, 31, 23, 59, 59, 999),
      prevStart: makeIstDate(2026, 10, 1, 0, 0, 0, 0),
      prevEnd: makeIstDate(2026, 10, 30, 23, 59, 59, 999),
      branchId: 'main',
      branchName: 'Velvet Bloom',
      jwtUser: { userId: admin._id.toString(), role: 'TENANT_ADMIN' },
      appointments: Array.from({ length: 6 }, (_, i) => ({
        status: 'completed',
        scheduledTime: makeIstDate(2026, 11, i < 3 ? 10 : 11, 12, 0, 0, 0),
        durationMinutes: 45,
      })),
      validInvoices: [
        { paidAt: makeIstDate(2026, 11, 10, 14, 0, 0, 0), totalAmount: 3000 },
        { paidAt: makeIstDate(2026, 11, 11, 14, 0, 0, 0), totalAmount: 3000 },
      ],
      expenses: [],
      staffDocs: [],
      attendanceDocs: [],
      waitlistDocs: [],
      lowStockProducts: [],
      avgWaitMins: 0,
      inUseStations: 0,
      totalStations: 2,
    });
    assert.equal(bench.benchmarks.last30DaysAvgDailyCompleted, 0.2, '6 completed over 30 calendar days = 0.2/day (not 3/day)');
    assert.equal(bench.benchmarks.last30DaysAvgDailyGross, 200, '6000 gross over 30 calendar days = 200/day (not 3000/day)');

    // Non-synthetic Google Review telemetry + point-in-time cohort check
    await SalonSettings.findOneAndUpdate(
      { tenantId: tid, branchId: 'main' },
      { $set: { 'googleProfile.rating': 4.8, 'googleProfile.reviewCount': 100, 'googleProfile.directCount': 20 } }
    );
    const telRes = await httpJson(baseUrl, 'GET', '/api/salon/widgets-telemetry?timeScope=month', {
      headers: adminHeaders,
    });
    assert.equal(telRes.status, 200);
    const gRep = telRes.data.telemetry.salon_google_reputation;
    assert.equal(gRep.interceptedCount, '0', 'No fabricated 5% intercepted ratio');
    assert.equal(gRep.invitesSent, '0', 'No fabricated invite count');
    assert.deepEqual(gRep.starDistribution, [], 'No fabricated star distribution');

    // 7. Wave 2 Parity & Hardening (BUG-78, BUG-80, BUG-82, BUG-83, BUG-87/89/90, BUG-93)
    console.log('7. Testing Wave 2 fixes (BUG-78/80/82/83/87/89/90/93)...');
    // BUG-78 BE: Optional DOB + 'all' -> 'main' branch normalization
    const walkinNoDobRes = await httpJson(baseUrl, 'POST', '/api/salon/clients?branchId=all', {
      headers: adminHeaders,
      body: { name: 'Walkin Guest NoDob', phone: '+919820009091' },
    });
    assert.equal(walkinNoDobRes.status, 201, 'Allows walk-in client without DOB');
    assert.equal(walkinNoDobRes.data.client.branchId, 'main', 'Normalizes branchId=all to main on client create');
    assert.equal(walkinNoDobRes.data.client.dateOfBirth, undefined);

    const badDobRes = await httpJson(baseUrl, 'POST', '/api/salon/clients', {
      headers: adminHeaders,
      body: { name: 'Bad Dob', phone: '+919820009092', dateOfBirth: '15-12-2000' },
    });
    assert.equal(badDobRes.status, 400, 'Rejects malformed DOB when supplied');

    // BUG-82: Canonical IST day bounds & month keys
    const dec15Bounds = getIstDayBounds('2026-12-15');
    assert.equal(dec15Bounds.start.toISOString(), '2026-12-14T18:30:00.000Z');
    assert.equal(dec15Bounds.end.toISOString(), '2026-12-15T18:29:59.999Z');

    // BUG-80: Dashboard stylist leaderboard matches official Payroll commission math 1:1
    const commStylist = await SalonStaff.create({
      tenantId: tid,
      branchId: 'main',
      name: 'Parity Stylist',
      phone: '+919820009093',
      email: 'parity@velvet.test',
      role: 'Colorist',
      chairNumber: 'Chair 5',
      commissionRate: 20,
      status: 'available',
      isActive: true,
    });
    const commSvc = await SalonService.create({
      tenantId: tid,
      branchId: 'main',
      name: 'Global Gloss Exclusive',
      category: 'Color',
      durationMinutes: 60,
      price: 1000,
      isActive: true,
      onlineBookable: true,
    });
    await SalonInvoice.create({
      tenantId: tid,
      branchId: 'main',
      invoiceId: 'INV-PARITY-80',
      clientName: 'Parity Client',
      clientPhone: '+919820009094',
      lineItems: [
        {
          itemId: commSvc._id.toString(),
          itemType: 'service',
          name: commSvc.name,
          category: commSvc.category,
          quantity: 1,
          unitPrice: 1000,
          totalPrice: 1000,
          taxInclusive: true,
          gstRate: 18,
          staffId: commStylist._id.toString(),
          staffName: commStylist.name,
        },
      ],
      subtotal: 1000,
      discountAmount: 100,
      taxPercentage: 18,
      totalAmount: 900,
      paymentMethod: 'upi',
      status: 'paid',
      paidAt: new Date(),
    });
    const curMonthIst = getIstMonthKey();
    const [payrollParity, telParityRes] = await Promise.all([
      reconcileSalonPayrollForMonth({ tenantId: tid, branchId: 'main', month: curMonthIst }),
      httpJson(baseUrl, 'GET', '/api/salon/widgets-telemetry?timeScope=month', { headers: adminHeaders }),
    ]);
    assert.equal(telParityRes.status, 200);
    const officialSlip = payrollParity.records.find((r) => r.staffId === commStylist._id.toString())!;
    const leaderboardRow = telParityRes.data.telemetry.salon_stylist_leaderboard.stylists.find(
      (s: any) => s.id === commStylist._id.toString()
    );
    assert(leaderboardRow, 'Stylist present on dashboard leaderboard');
    assert.equal(
      leaderboardRow.commissionEarned,
      officialSlip.serviceCommissionEarned + officialSlip.productCommissionEarned,
      'Dashboard commissionEarned must match official payroll 1:1'
    );

    // BUG-83: Default form template lookup & descriptive allergy flagging
    const defaultTpl = await SalonFormTemplate.create({
      tenantId: 'default',
      branchId: 'main',
      title: 'Shared Global Patch Test',
      category: 'Skin & Spa',
      fields: [{ id: 'f_allergy_txt', label: 'Any chemical allergies?', type: 'textarea', isAllergyTrigger: true }],
    });
    const flaggedSubRes = await httpJson(baseUrl, 'POST', '/api/salon/forms/submit', {
      headers: adminHeaders,
      body: {
        templateId: defaultTpl._id.toString(),
        clientName: 'Allergy Client',
        clientPhone: '+919820009095',
        signatureData: 'data:image/png;base64,SIG1',
        answers: { f_allergy_txt: 'Mild PPD rash last year' },
      },
    });
    assert.equal(flaggedSubRes.status, 201);
    assert.equal(flaggedSubRes.data.submission.status, 'flagged');
    assert.equal(flaggedSubRes.data.submission.hasAllergies, true);

    const clearSubRes = await httpJson(baseUrl, 'POST', '/api/salon/forms/submit', {
      headers: adminHeaders,
      body: {
        templateId: defaultTpl._id.toString(),
        clientName: 'Clear Client',
        clientPhone: '+919820009096',
        signatureData: 'data:image/png;base64,SIG2',
        answers: { f_allergy_txt: 'None' },
      },
    });
    assert.equal(clearSubRes.status, 201);
    assert.equal(clearSubRes.data.submission.status, 'signed');
    assert.equal(clearSubRes.data.submission.hasAllergies, false);

    // BUG-87, BUG-89 BE, BUG-90 BE
    const settingsRes = await httpJson(baseUrl, 'GET', `/api/tenants/${tenant.slug}/settings`, { headers: adminHeaders });
    assert.equal(settingsRes.status, 200);
    assert.equal(settingsRes.data.settings.twoFactorEnabled, false, 'twoFactorEnabled must default to false until enrolled');

    const taxErr = translateErrorToResolution({ message: '24 hour window closed', code: 131045 });
    assert(!taxErr.clientResolution.plainExplanation.toLowerCase().includes('patient'));
    assert(taxErr.clientResolution.plainExplanation.toLowerCase().includes('customer'));

    const renamedRoleDoc = await WorkspaceRole.create({
      tenantId: tid,
      vertical: 'salon',
      roleId: 'role_salon_auditor',
      name: 'Renamed Auditor Lead',
      permissions: { 'Audit & System Logs': { View: true } },
      isActive: true,
    });
    const roleIdUser = await User.create({
      name: 'RoleId Staff',
      email: 'roleid.staff@velvet.test',
      passwordHash: await hashPassword('Pass#12345'),
      tenantId: tenant._id,
      role: 'AGENT',
      isActive: true,
    });
    await SalonStaff.create({
      tenantId: tid,
      branchId: 'main',
      name: 'RoleId Staff',
      phone: '+919820009097',
      email: 'roleid.staff@velvet.test',
      role: 'Old Disconnected Name',
      roleId: renamedRoleDoc.roleId,
      chairNumber: 'Chair 6',
      status: 'available',
      isActive: true,
    });
    const roleIdToken = signAccessToken({
      userId: roleIdUser._id.toString(),
      tenantId: tid,
      role: 'AGENT',
      email: roleIdUser.email,
    });
    const auditAccessRes = await httpJson(baseUrl, 'GET', '/api/roles/audit-access?vertical=salon', {
      headers: { Authorization: `Bearer ${roleIdToken}` },
    });
    assert.equal(auditAccessRes.status, 200);
    assert.equal(auditAccessRes.data.canView, true, 'Canonical SalonStaff.roleId preserves permissions across renames');

    // BUG-93: onlineBookable persisted & honored by GET /public/info
    const hiddenSvcRes = await httpJson(baseUrl, 'POST', '/api/salon/services', {
      headers: adminHeaders,
      body: { name: 'Internal Training Cut', category: 'Hair', price: 500, onlineBookable: false },
    });
    assert.equal(hiddenSvcRes.status, 201);
    assert.equal(hiddenSvcRes.data.service.onlineBookable, false);
    const pubServicesBefore = await httpJson(baseUrl, 'GET', `/api/salon/public/info?slug=${tenant.slug}&date=${getIstDateKey()}`);
    assert.equal(pubServicesBefore.status, 200);
    assert(!pubServicesBefore.data.services.some((s: any) => s._id === hiddenSvcRes.data.service._id));
    const showSvcRes = await httpJson(baseUrl, 'PUT', `/api/salon/services/${hiddenSvcRes.data.service._id}`, {
      headers: adminHeaders,
      body: { onlineBookable: true },
    });
    assert.equal(showSvcRes.status, 200);
    assert.equal(showSvcRes.data.service.onlineBookable, true);

    console.log('✅ All Phase A3 Salon Sync, Schedule, Branches & Settings assertions passed!');
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await disconnectRedis().catch(() => {});
    await mongoose.disconnect();
    await mongod.stop();
  }
}

run().catch((err) => {
  console.error('❌ Phase A3 test suite failed:', err);
  process.exit(1);
});
