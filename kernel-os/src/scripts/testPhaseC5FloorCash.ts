import assert from 'node:assert/strict';
import http from 'node:http';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';

process.env.THARO_SKIP_AUTO_BOOTSTRAP = 'true';
process.env.JWT_ACCESS_SECRET = 'phase-c5-test-access-secret-32byte!';
process.env.JWT_REFRESH_SECRET = 'phase-c5-test-refresh-32byte!';
process.env.PUBLIC_LINK_SECRET = 'phase-c5-test-public-link-32byte!';
process.env.CONNECTOR_ENCRYPTION_KEY = 'phase-c5-test-connector-key-32b!';
process.env.WEDDING_JWT_SECRET = 'phase-c5-test-wedding-secret-32b!';
process.env.BULLMQ_ENABLED = 'false';

import { app } from '../server';
import Tenant from '../core/tenant/Tenant';
import User from '../core/auth/User';
import Membership from '../core/auth/Membership';
import Customer from '../core/messaging/Customer';
import SalonStaff from '../models/salon/SalonStaff';
import SalonClient from '../models/salon/SalonClient';
import SalonAppointment from '../models/salon/SalonAppointment';
import SalonInvoice from '../models/salon/SalonInvoice';
import SalonExpense from '../models/salon/SalonExpense';
import SalonWaitlist from '../models/salon/SalonWaitlist';
import SalonSettings from '../models/salon/SalonSettings';
import SalonCashShift from '../models/salon/SalonCashShift';
import ScheduledMessage from '../core/queue/ScheduledMessage';
import { hashPassword, signAccessToken } from '../core/auth/authService';
import { reconcileSalonPayrollForMonth } from '../core/salon/salonStaffPayrollEngine';
import { getIstMonthKey } from '../core/salon/salonHelpers';
import { runSalonSweeps } from '../core/queue/dispatchEngine';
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
  console.log('🧪 Starting Phase C5 Floor, Multi-Service Cart, Cash Shift Z-Report & Recovery Sweeps Tests...');
  const mongod = await MongoMemoryServer.create();
  await mongoose.connect(mongod.getUri());

  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address() as any;
  const baseUrl = `http://127.0.0.1:${addr.port}`;

  try {
    const passHash = await hashPassword('SecretPass123!');
    const tenant = await Tenant.create({
      name: 'Atelier C5 Salon',
      slug: 'atelier-c5-salon',
      vertical: 'salon',
      planTier: 'ultra',
      active: true,
      billingStatus: 'active',
      subscriptionStatus: 'active',
      seatLimit: 10,
      channelLimit: 5,
    });
    const tid = tenant._id.toString();

    const adminUser = await User.create({
      name: 'Owner C5',
      email: 'owner-c5@atelier.in',
      passwordHash: passHash,
      tenantId: tenant._id,
      role: 'TENANT_ADMIN',
      isActive: true,
    });
    await Membership.create({
      tenantId: tenant._id,
      userId: adminUser._id,
      role: 'owner',
      legacyRole: 'TENANT_ADMIN',
      status: 'active',
    });
    const adminToken = signAccessToken({
      userId: adminUser._id.toString(),
      tenantId: tid,
      role: 'TENANT_ADMIN',
      email: adminUser.email,
      assignedQueues: [],
    });
    const headers = { Authorization: `Bearer ${adminToken}`, 'x-branch-id': 'main' };

    const [stylistA, stylistB] = await Promise.all([
      SalonStaff.create({
        tenantId: tid,
        branchId: 'main',
        name: 'Stylist A',
        phone: '+919876511101',
        role: 'Senior Stylist',
        commissionRate: 20,
        salaryBase: 25000,
        isActive: true,
      }),
      SalonStaff.create({
        tenantId: tid,
        branchId: 'main',
        name: 'Stylist B',
        phone: '+919876511102',
        role: 'Colorist',
        commissionRate: 15,
        salaryBase: 22000,
        isActive: true,
      }),
    ]);

    const client = await SalonClient.create({
      tenantId: tid,
      branchId: 'main',
      name: 'Priya Nair',
      phone: '+919876511199',
    });

    // ── 1. Multi-Service & Multi-Stylist Cart Appointments + Payroll Attribution ──
    console.log('1. Testing multi-service/multi-stylist appointments, chair conflict & payroll credit...');
    const slotStart = new Date(Date.now() + 24 * 60 * 60 * 1000);
    const multiApptRes = await httpJson(baseUrl, 'POST', '/api/salon/appointments', {
      headers,
      body: {
        clientId: client._id.toString(),
        clientName: client.name,
        clientPhone: client.phone,
        scheduledTime: slotStart.toISOString(),
        allowHolidayOverride: true,
        services: [
          {
            serviceName: 'Haircut',
            stylistId: stylistA._id.toString(),
            stylistName: stylistA.name,
            chairNumber: 'Station 1',
            durationMinutes: 45,
            bufferMinutes: 15,
            price: 1000,
          },
          {
            serviceName: 'Balayage Color',
            stylistId: stylistB._id.toString(),
            stylistName: stylistB.name,
            chairNumber: 'Station 2',
            durationMinutes: 60,
            price: 4000,
          },
        ],
      },
    });
    assert.equal(multiApptRes.status, 201);
    assert.equal(multiApptRes.data.appointment.serviceName, 'Haircut + Balayage Color');
    assert.equal(multiApptRes.data.appointment.price, 5000);
    assert.equal(multiApptRes.data.appointment.durationMinutes, 120);
    assert.equal(multiApptRes.data.appointment.services.length, 2);

    // Chair conflict test on Station 2 during segment 2
    const chairConflictRes = await httpJson(baseUrl, 'POST', '/api/salon/appointments', {
      headers,
      body: {
        clientName: 'Other Client',
        clientPhone: '+919876511188',
        serviceName: 'Blow Dry',
        stylistId: stylistA._id.toString(),
        stylistName: stylistA.name,
        chairNumber: 'Station 2',
        scheduledTime: new Date(slotStart.getTime() + 65 * 60000).toISOString(),
        durationMinutes: 30,
        price: 600,
        allowHolidayOverride: true,
      },
    });
    assert.equal(chairConflictRes.status, 409);
    assert.equal(chairConflictRes.data.code, 'CHAIR_CONFLICT');

    // Mark multi-stylist appointment completed and verify BOTH stylists get their own commission
    await SalonAppointment.updateOne(
      { _id: multiApptRes.data.appointment._id, tenantId: tid },
      { $set: { status: 'completed', completedAt: new Date(Date.now() - 3 * 60 * 60 * 1000) } }
    );
    const payroll = await reconcileSalonPayrollForMonth({
      tenantId: tid,
      branchId: 'main',
      month: getIstMonthKey(new Date()),
    });
    const slipA: any = payroll.records.find((r: any) => r.staffId === stylistA._id.toString());
    const slipB: any = payroll.records.find((r: any) => r.staffId === stylistB._id.toString());
    assert.equal(slipA.serviceCommissionEarned, 200, 'Stylist A gets 20% of 1000 = 200');
    assert.equal(slipB.serviceCommissionEarned, 600, 'Stylist B gets 15% of 4000 = 600');

    // ── 2. Cash Register Shift Open / Close / Z-Report ──
    console.log('2. Testing Cash Register Shift open, server-verified Z-Report & variance...');
    await assert.rejects(() => SalonCashShift.find({}), /tenantId/i);

    const openShiftRes = await httpJson(baseUrl, 'POST', '/api/salon/cash-shifts/open', {
      headers,
      body: { openingCash: 2000, notes: 'Morning till float' },
    });
    assert.equal(openShiftRes.status, 201);
    assert.equal(openShiftRes.data.shift.status, 'open');

    // Record cash sale (1500) + petty cash expense (300) during shift
    await SalonInvoice.create({
      tenantId: tid,
      branchId: 'main',
      invoiceId: 'INV-CASH-01',
      clientName: client.name,
      clientPhone: client.phone,
      lineItems: [{ itemType: 'service', itemId: 'svc_cash_01', name: 'Haircut', quantity: 1, unitPrice: 1500, totalPrice: 1500 }],
      subtotal: 1500,
      totalAmount: 1500,
      paymentMethod: 'cash',
      status: 'paid',
      paidAt: new Date(),
    });
    await SalonExpense.create({
      tenantId: tid,
      branchId: 'main',
      expenseId: 'EXP-CASH-01',
      title: 'Tea & Towels',
      amount: 300,
      paymentMethod: 'petty_cash',
      status: 'paid',
      expenseDate: new Date(),
    });

    // Expected cash = 2000 + 1500 - 300 = 3200. Counted = 6*500 + 1*100 = 3100 => variance = -100
    const closeShiftRes = await httpJson(baseUrl, 'POST', '/api/salon/cash-shifts/close', {
      headers,
      body: {
        countedNotes: { 500: 6, 200: 0, 100: 1, 50: 0, 20: 0, 10: 0, coins: 0 },
        notes: 'Closing count',
      },
    });
    assert.equal(closeShiftRes.status, 200);
    assert.equal(closeShiftRes.data.shift.cashSales, 1500);
    assert.equal(closeShiftRes.data.shift.pettyCashExpenses, 300);
    assert.equal(closeShiftRes.data.shift.expectedCash, 3200);
    assert.equal(closeShiftRes.data.shift.actualCash, 3100);
    assert.equal(closeShiftRes.data.shift.variance, -100);

    // ── 3. Waitlist Hold Expiry + T+4h/T+2h Sweeps + Broadcast Unbilled POS Recovery & optedOutCount ──
    console.log('3. Testing Waitlist hold expiry, T+4h/T+2h sweeps & Broadcast Unbilled POS Recovery...');
    const cust = await Customer.create({ tenantId: tenant._id, name: client.name, phone: client.phone });
    await Customer.create({ tenantId: tenant._id, name: 'Opted Out Guest', phone: '+919876511177', optOut: true });

    await SalonWaitlist.create({
      tenantId: tid,
      branchId: 'main',
      clientName: client.name,
      clientPhone: client.phone,
      serviceName: 'Haircut',
      requestedDate: '2026-12-16',
      status: 'Notified',
      holdMinutes: 30,
      offerExpiresAt: new Date(Date.now() - 5 * 60 * 1000),
    });

    await SalonInvoice.create({
      tenantId: tid,
      branchId: 'main',
      invoiceId: 'INV-PEND-T4H',
      clientName: client.name,
      clientPhone: client.phone,
      lineItems: [{ itemType: 'service', itemId: 'svc_pend_01', name: 'Spa', quantity: 1, unitPrice: 1200, totalPrice: 1200 }],
      subtotal: 1200,
      totalAmount: 1200,
      paymentMethod: 'online_link',
      status: 'pending',
      paymentLinkUrl: 'https://tharo.tech/pay/salon/inv-pend-t4h',
      createdAt: new Date(Date.now() - 5 * 60 * 60 * 1000),
    });

    await SalonSettings.findOneAndUpdate(
      { tenantId: tid, branchId: 'main' },
      { $set: { branchName: 'Atelier C5', googleProfile: { reviewUrl: 'https://g.page/r/atelier-c5/review', businessName: 'Atelier C5', placeId: 'p1', rating: 4.9, reviewCount: 10, mapsUrl: '' } } },
      { upsert: true }
    );

    const sweepRes = await runSalonSweeps(tid);
    assert.equal(sweepRes.waitlistOffersExpired, 1);
    assert.equal(sweepRes.paymentRecoveriesQueued, 1);
    assert.equal(sweepRes.rebookingNudgesQueued, 1);

    const queuedCount = await ScheduledMessage.countDocuments({ tenantId: tenant._id, jobType: 'drip_nurture' });
    assert.equal(queuedCount, 2);

    const previewRes = await httpJson(baseUrl, 'POST', '/api/campaigns/preview-audience', {
      headers,
      body: {
        tenantId: tid,
        domainContext: { preset: 'unbilled_pos_recovery' },
      },
    });
    assert.equal(previewRes.status, 200);
    assert.ok(previewRes.data.audienceSize >= 1);
    assert.equal(typeof previewRes.data.optedOutCount, 'number');

    console.log('✅ All Phase C5 Floor, Cash Shift & Recovery Sweep assertions passed!');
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
