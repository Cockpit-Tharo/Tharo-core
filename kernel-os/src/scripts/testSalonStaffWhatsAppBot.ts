import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';

process.env.THARO_SKIP_AUTO_BOOTSTRAP = 'true';

import Tenant from '../core/tenant/Tenant';
import Customer from '../core/messaging/Customer';
import SalonStaff from '../models/salon/SalonStaff';
import SalonAppointment from '../models/salon/SalonAppointment';
import SalonAttendance from '../models/salon/SalonAttendance';
import SalonPayroll from '../models/salon/SalonPayroll';
import SalonInvoice from '../models/salon/SalonInvoice';
import SalonService from '../models/salon/SalonService';
import SalonProduct from '../models/salon/SalonProduct';
import SalonWaitlist from '../models/salon/SalonWaitlist';
import SalonCashShift from '../models/salon/SalonCashShift';
import SalonSettings from '../models/salon/SalonSettings';
import SalonStaffBotLog from '../models/salon/SalonStaffBotLog';
import {
  handleInboundSalonStaffCommand,
  parseSalonStaffCommand,
} from '../core/salon/salonStaffWhatsAppBot';
import { getIstDateKey, getIstDayBounds, getIstMonthKey } from '../core/salon/salonHelpers';
import { DEFAULT_SALON_POLICY, mergeSalonPolicyHierarchy } from '../core/salon/salonPolicy';

async function run() {
  console.log('Testing Phase 2: Salon Staff WhatsApp Self-Service Bot...');

  // 1. Strict parser unit tests
  const fixedNow = new Date('2026-12-28T06:00:00.000Z'); // 11:30 AM IST
  assert.equal(parseSalonStaffCommand('  SCHEDULE!  ', null, null, fixedNow)?.triggerKey, 'today');
  assert.equal(parseSalonStaffCommand('Today,', null, null, fixedNow)?.triggerKey, 'today');
  assert.equal(parseSalonStaffCommand('can you send my schedule bro', null, null, fixedNow), null);
  assert.equal(parseSalonStaffCommand('commission kitna milega', null, null, fixedNow), null);
  assert.equal(parseSalonStaffCommand('MENU', null, null, fixedNow)?.triggerKey, 'menu');
  assert.equal(parseSalonStaffCommand('kal', null, null, fixedNow)?.triggerKey, 'tomorrow');

  const commBare = parseSalonStaffCommand('Commission', null, null, fixedNow);
  assert.equal(commBare?.triggerKey, 'commission');
  assert.equal(commBare?.months, undefined);

  const commSingle = parseSalonStaffCommand('  COMMISSION, march! ', null, null, fixedNow);
  assert.equal(commSingle?.triggerKey, 'commission');
  assert.deepEqual(
    commSingle?.months?.map((m) => m.key),
    ['2026-03']
  );

  const commMulti = parseSalonStaffCommand('commission jan, feb, mar', null, null, fixedNow);
  assert.equal(commMulti?.triggerKey, 'commission');
  assert.deepEqual(
    commMulti?.months?.map((m) => m.key),
    ['2026-01', '2026-02', '2026-03']
  );

  const attFeb = parseSalonStaffCommand('attendance feb', null, null, fixedNow);
  assert.equal(attFeb?.triggerKey, 'attendance');
  assert.deepEqual(
    attFeb?.months?.map((m) => m.key),
    ['2026-02']
  );

  const ratesHair = parseSalonStaffCommand('rates hair', null, null, fixedNow);
  assert.equal(ratesHair?.triggerKey, 'rates');
  assert.equal(ratesHair?.categoryQuery, 'hair');

  const interactivePick = parseSalonStaffCommand('', 'salon_staff_cmd:leave', null, fixedNow);
  assert.equal(interactivePick?.triggerKey, 'leave');
  assert.equal(interactivePick?.source, 'interactive');

  const disabledMenu = parseSalonStaffCommand('leave', null, { leave: false }, fixedNow);
  assert.equal(disabledMenu, null);

  // 2. Integration tests against in-memory MongoDB
  const mongod = await MongoMemoryServer.create();
  await mongoose.connect(mongod.getUri());

  try {
    const salonTenant = await Tenant.create({
      name: 'Central Salon Bot Test',
      slug: 'central-salon-bot-test',
      vertical: 'salon',
      active: true,
      planTier: 'pro',
      billingStatus: 'active',
      settings: {
        salonPolicy: mergeSalonPolicyHierarchy(DEFAULT_SALON_POLICY, null),
      },
    });
    const weddingTenant = await Tenant.create({
      name: 'Royal Wedding Co',
      slug: 'royal-wedding-bot-test',
      vertical: 'wedding',
      active: true,
      planTier: 'pro',
      billingStatus: 'active',
    });

    const tid = String(salonTenant._id);
    const todayKey = getIstDateKey(fixedNow);
    const monthKey = getIstMonthKey(fixedNow);
    const dayStart = getIstDayBounds(todayKey).start;

    await SalonSettings.create({
      tenantId: tid,
      branchId: 'branch_hansnagar',
      branchName: 'Hansnagar Branch',
      chairsCount: 4,
      businessHours: { start: '10:00', end: '20:00', timezone: 'Asia/Kolkata' },
    });

    const stylist = await SalonStaff.create({
      tenantId: tid,
      branchId: 'branch_hansnagar',
      name: 'Priya Sharma',
      phone: '+919876543210',
      role: 'Senior Stylist',
      chairNumber: 'Chair 2',
      weeklyOffDay: 'Wednesday',
      shiftHours: { start: '09:30', end: '19:30' },
      commissionRate: 15,
      salaryBase: 25000,
      leaveLedger: {
        earnedTotal: 15,
        earnedUsed: 4,
        sickTotal: 12,
        sickUsed: 2,
        casualTotal: 12,
        casualUsed: 3,
        lopDays: 0,
      },
      isActive: true,
    });

    const manager = await SalonStaff.create({
      tenantId: tid,
      branchId: 'branch_hansnagar',
      name: 'Rohan Manager',
      phone: '+919111222333',
      role: 'Branch Manager',
      chairNumber: 'Desk',
      salaryBase: 40000,
      isActive: true,
    });

    await SalonStaff.create({
      tenantId: tid,
      branchId: 'branch_hansnagar',
      name: 'Inactive Helper',
      phone: '+919000000009',
      role: 'Stylist',
      chairNumber: 'Chair 4',
      salaryBase: 15000,
      isActive: false,
    });

    // Hansnagar appointment for Priya (must NEVER leak clientPhone!)
    await SalonAppointment.create({
      tenantId: tid,
      branchId: 'branch_hansnagar',
      clientName: 'Ananya Verma',
      clientPhone: '+919998887776',
      serviceName: 'Global Colour',
      stylistId: String(stylist._id),
      stylistName: 'Priya Sharma',
      chairNumber: 'Chair 2',
      scheduledTime: new Date(dayStart.getTime() + 12 * 60 * 60 * 1000), // 12:00 PM IST
      durationMinutes: 90,
      price: 3500,
      status: 'confirmed',
    });

    // Another branch appointment (must NEVER appear in Hansnagar queries!)
    await SalonAppointment.create({
      tenantId: tid,
      branchId: 'branch_charai',
      clientName: 'Secret Charai Client',
      clientPhone: '+919990001112',
      serviceName: 'Charai Bridal',
      stylistId: 'other_stylist',
      stylistName: 'Charai Stylist',
      chairNumber: 'Chair 1',
      scheduledTime: new Date(dayStart.getTime() + 13 * 60 * 60 * 1000),
      durationMinutes: 60,
      price: 9000,
      status: 'confirmed',
    });

    // Payroll records for multi-month commission parser
    await SalonPayroll.create([
      {
        tenantId: tid,
        branchId: 'branch_hansnagar',
        staffId: String(stylist._id),
        staffName: 'Priya Sharma',
        role: 'Senior Stylist',
        chairNumber: 'Chair 2',
        month: '2026-01',
        workingDaysInMonth: 26,
        presentDays: 25,
        lateDays: 0,
        halfDays: 0,
        paidLeaveDays: 1,
        weeklyOffDays: 4,
        absentDays: 0,
        lopDays: 0,
        totalWorkedHours: 220,
        overtimeHours: 0,
        salaryBase: 25000,
        basicWage: 15000,
        hraAllowance: 6000,
        otherAllowance: 4000,
        overtimePay: 0,
        bonus: 0,
        serviceCount: 20,
        serviceRevenue: 24000,
        serviceCommissionRate: 15,
        serviceCommissionEarned: 3600,
        productCount: 4,
        productRevenue: 4000,
        productCommissionRate: 10,
        productCommissionEarned: 400,
        attributedItems: [],
        professionalTax: 200,
        epfEmployee: 0,
        epfEmployer: 0,
        esicEmployee: 0,
        esicEmployer: 0,
        tdsRate: 0,
        tdsAmount: 0,
        lopDeduction: 0,
        advanceDeduction: 0,
        totalDeductions: 200,
        grossEarnings: 29000,
        netPayable: 28800,
        status: 'paid',
        paymentMode: 'NEFT/IMPS',
      },
      {
        tenantId: tid,
        branchId: 'branch_hansnagar',
        staffId: String(stylist._id),
        staffName: 'Priya Sharma',
        role: 'Senior Stylist',
        chairNumber: 'Chair 2',
        month: '2026-03',
        workingDaysInMonth: 26,
        presentDays: 24,
        lateDays: 1,
        halfDays: 0,
        paidLeaveDays: 1,
        weeklyOffDays: 4,
        absentDays: 0,
        lopDays: 0,
        totalWorkedHours: 215,
        overtimeHours: 2,
        salaryBase: 25000,
        basicWage: 15000,
        hraAllowance: 6000,
        otherAllowance: 4000,
        overtimePay: 500,
        bonus: 0,
        serviceCount: 28,
        serviceRevenue: 32000,
        serviceCommissionRate: 15,
        serviceCommissionEarned: 4800,
        productCount: 6,
        productRevenue: 6000,
        productCommissionRate: 10,
        productCommissionEarned: 600,
        attributedItems: [],
        professionalTax: 200,
        epfEmployee: 0,
        epfEmployer: 0,
        esicEmployee: 0,
        esicEmployer: 0,
        tdsRate: 0,
        tdsAmount: 0,
        lopDeduction: 0,
        advanceDeduction: 0,
        totalDeductions: 200,
        grossEarnings: 30900,
        netPayable: 30700,
        status: 'paid',
        paymentMode: 'UPI',
      },
    ]);

    await SalonAttendance.create({
      tenantId: tid,
      branchId: 'branch_hansnagar',
      staffId: String(stylist._id),
      staffName: 'Priya Sharma',
      date: todayKey,
      status: 'Present',
      workingHours: 6.5,
      overtimeHours: 0,
      checkInTime: new Date(dayStart.getTime() + 9.5 * 60 * 60 * 1000),
    });

    await SalonService.create({
      tenantId: tid,
      branchId: 'branch_hansnagar',
      name: 'Precision Haircut',
      category: 'Hair',
      durationMinutes: 45,
      price: 850,
      isActive: true,
    });

    await SalonProduct.create({
      tenantId: tid,
      branchId: 'branch_hansnagar',
      name: 'Keratin Serum 250ml',
      sku: 'KRT-250',
      category: 'Professional_Supply',
      stockLevel: 2,
      lowStockThreshold: 5,
      price: 1200,
      isActive: true,
    });

    await SalonWaitlist.create({
      tenantId: tid,
      branchId: 'branch_hansnagar',
      clientName: 'Waiting Neha',
      clientPhone: '+919555666777',
      serviceName: 'Balayage',
      stylistName: 'Priya Sharma',
      requestedDate: todayKey,
      preferredTime: 'Evening',
      status: 'Waiting',
    });

    await SalonInvoice.create({
      tenantId: tid,
      branchId: 'branch_hansnagar',
      invoiceId: 'INV-TEST-101',
      clientName: 'Ananya Verma',
      clientPhone: '+919998887776',
      lineItems: [],
      subtotal: 3500,
      discountAmount: 0,
      taxPercentage: 18,
      cgstAmount: 0,
      sgstAmount: 0,
      igstAmount: 0,
      totalAmount: 3500,
      paymentMethod: 'upi',
      status: 'paid',
      createdAt: fixedNow,
    });

    await SalonInvoice.create({
      tenantId: tid,
      branchId: 'branch_hansnagar',
      invoiceId: 'INV-DUE-202',
      clientName: 'Kabir Sen',
      clientPhone: '+919444555666',
      lineItems: [],
      subtotal: 1800,
      discountAmount: 0,
      taxPercentage: 18,
      cgstAmount: 0,
      sgstAmount: 0,
      igstAmount: 0,
      totalAmount: 1800,
      paymentMethod: 'cash',
      status: 'pending',
      createdAt: fixedNow,
    });

    await SalonCashShift.create({
      tenantId: tid,
      branchId: 'branch_hansnagar',
      status: 'open',
      openingCash: 2000,
      expectedCash: 5500,
    });

    const stylistCustomer = await Customer.create({
      tenantId: salonTenant._id,
      name: 'Priya Sharma',
      phone: '+919876543210',
      needsReply: true,
      slaBreached: true,
      tags: [],
    });
    const managerCustomer = await Customer.create({
      tenantId: salonTenant._id,
      name: 'Rohan Manager',
      phone: '+919111222333',
      needsReply: true,
      slaBreached: true,
      tags: [],
    });

    // Non-salon vertical MUST return handled=false
    const nonSalonRes = await handleInboundSalonStaffCommand({
      tenant: weddingTenant,
      customer: stylistCustomer,
      fromPhone: '+919876543210',
      content: 'schedule',
      now: fixedNow,
      skipWhatsAppSend: true,
    });
    assert.equal(nonSalonRes.handled, false);

    // Inactive staff phone MUST return handled=false
    const inactiveRes = await handleInboundSalonStaffCommand({
      tenant: salonTenant,
      customer: stylistCustomer,
      fromPhone: '+919000000009',
      content: 'schedule',
      now: fixedNow,
      skipWhatsAppSend: true,
    });
    assert.equal(inactiveRes.handled, false);

    // Stylist 'schedule' -> own Hansnagar appt, NO client phone, NO Charai leak, SLA cleared, thread tagged
    const schedRes = await handleInboundSalonStaffCommand({
      tenant: salonTenant,
      customer: stylistCustomer,
      fromPhone: '+919876543210',
      content: '  SCHEDULE! ',
      now: fixedNow,
      skipWhatsAppSend: true,
    });
    assert.equal(schedRes.handled, true);
    assert.match(schedRes.replyText || '', /Global Colour/);
    assert.match(schedRes.replyText || '', /Ananya/);
    assert.doesNotMatch(schedRes.replyText || '', /9998887776/);
    assert.doesNotMatch(schedRes.replyText || '', /Charai/);
    assert.equal(stylistCustomer.needsReply, false);
    assert.equal(stylistCustomer.slaBreached, false);
    assert.ok(stylistCustomer.tags.includes('staff_self_service'));

    // Stylist 'floor' -> own branch only, zero Charai, zero phones, zero revenue
    const floorRes = await handleInboundSalonStaffCommand({
      tenant: salonTenant,
      customer: stylistCustomer,
      fromPhone: '+919876543210',
      content: 'floor',
      now: fixedNow,
      skipWhatsAppSend: true,
    });
    assert.equal(floorRes.handled, true);
    assert.match(floorRes.replyText || '', /Hansnagar Branch/);
    assert.doesNotMatch(floorRes.replyText || '', /Charai/);
    assert.doesNotMatch(floorRes.replyText || '', /9998887776/);
    assert.doesNotMatch(floorRes.replyText || '', /3,500/);

    // Stylist 'commission mar' & 'commission jan, mar'
    const commMarRes = await handleInboundSalonStaffCommand({
      tenant: salonTenant,
      customer: stylistCustomer,
      fromPhone: '+919876543210',
      content: 'commission mar',
      now: fixedNow,
      skipWhatsAppSend: true,
    });
    assert.match(commMarRes.replyText || '', /5,400/);
    assert.match(commMarRes.replyText || '', /PAID/);

    const commMultiRes = await handleInboundSalonStaffCommand({
      tenant: salonTenant,
      customer: stylistCustomer,
      fromPhone: '+919876543210',
      content: 'commission jan, mar',
      now: fixedNow,
      skipWhatsAppSend: true,
    });
    assert.match(commMultiRes.replyText || '', /4,000/);
    assert.match(commMultiRes.replyText || '', /5,400/);
    assert.match(commMultiRes.replyText || '', /9,400/);

    // Stylist 'waitlist', 'rates hair', 'stock', 'leave', 'attendance'
    const wlRes = await handleInboundSalonStaffCommand({
      tenant: salonTenant,
      customer: stylistCustomer,
      fromPhone: '+919876543210',
      content: 'waitlist',
      now: fixedNow,
      skipWhatsAppSend: true,
    });
    assert.match(wlRes.replyText || '', /Balayage/);
    assert.doesNotMatch(wlRes.replyText || '', /9555666777/);

    const ratesRes = await handleInboundSalonStaffCommand({
      tenant: salonTenant,
      customer: stylistCustomer,
      fromPhone: '+919876543210',
      content: 'rates hair',
      now: fixedNow,
      skipWhatsAppSend: true,
    });
    assert.match(ratesRes.replyText || '', /Precision Haircut/);

    const stockRes = await handleInboundSalonStaffCommand({
      tenant: salonTenant,
      customer: stylistCustomer,
      fromPhone: '+919876543210',
      content: 'stock',
      now: fixedNow,
      skipWhatsAppSend: true,
    });
    assert.match(stockRes.replyText || '', /Keratin Serum/);

    const leaveRes = await handleInboundSalonStaffCommand({
      tenant: salonTenant,
      customer: stylistCustomer,
      fromPhone: '+919876543210',
      content: 'leave',
      now: fixedNow,
      skipWhatsAppSend: true,
    });
    assert.match(leaveRes.replyText || '', /11.*left/);

    const attRes = await handleInboundSalonStaffCommand({
      tenant: salonTenant,
      customer: stylistCustomer,
      fromPhone: '+919876543210',
      content: 'attendance',
      now: fixedNow,
      skipWhatsAppSend: true,
    });
    assert.match(attRes.replyText || '', new RegExp(monthKey.slice(0, 4)));
    assert.match(attRes.replyText || '', /Present: 1/);

    // Manager-only gating: stylist blocked on 'eod' & 'dues', manager succeeds
    const stylistEod = await handleInboundSalonStaffCommand({
      tenant: salonTenant,
      customer: stylistCustomer,
      fromPhone: '+919876543210',
      content: 'eod',
      now: fixedNow,
      skipWhatsAppSend: true,
    });
    assert.equal(stylistEod.replyStatus, 'denied_role');
    assert.doesNotMatch(stylistEod.replyText || '', /3,500/);

    const mgrEod = await handleInboundSalonStaffCommand({
      tenant: salonTenant,
      customer: managerCustomer,
      fromPhone: '+919111222333',
      content: 'eod',
      now: fixedNow,
      skipWhatsAppSend: true,
    });
    assert.equal(mgrEod.replyStatus, 'sent');
    assert.match(mgrEod.replyText || '', /3,500/);
    assert.match(mgrEod.replyText || '', /5,500/);

    const mgrDues = await handleInboundSalonStaffCommand({
      tenant: salonTenant,
      customer: managerCustomer,
      fromPhone: '+919111222333',
      content: 'dues',
      now: fixedNow,
      skipWhatsAppSend: true,
    });
    assert.match(mgrDues.replyText || '', /INV-DUE-202/);
    assert.match(mgrDues.replyText || '', /Kabir/);
    assert.doesNotMatch(mgrDues.replyText || '', /9444555666/);

    // Audit log persisted for Super Admin visibility
    const logCount = await SalonStaffBotLog.countDocuments({ tenantId: tid });
    assert.ok(logCount >= 11, `Expected >= 11 audit logs, got ${logCount}`);

    console.log(`✅ All Phase 2 Salon Staff WhatsApp Bot tests PASSED! (${logCount} audit logs verified)`);
  } finally {
    await mongoose.disconnect();
    await mongod.stop();
  }
}

run().catch((err) => {
  console.error('❌ Test failed:', err);
  process.exit(1);
});
