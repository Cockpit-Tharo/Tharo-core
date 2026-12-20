import assert from 'node:assert/strict';
import http from 'node:http';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';

process.env.THARO_SKIP_AUTO_BOOTSTRAP = 'true';
process.env.JWT_ACCESS_SECRET = 'phase-c3-test-access-secret-32byte!';
process.env.JWT_REFRESH_SECRET = 'phase-c3-test-refresh-secret-32byte!';
process.env.PUBLIC_LINK_SECRET = 'phase-c3-test-public-link-32byte!';
process.env.CONNECTOR_ENCRYPTION_KEY = 'phase-c3-test-connector-key-32b!';
process.env.WEDDING_JWT_SECRET = 'phase-c3-test-wedding-secret-32b!';
process.env.BULLMQ_ENABLED = 'false';

import { app } from '../server';
import Tenant from '../core/tenant/Tenant';
import User from '../core/auth/User';
import Membership from '../core/auth/Membership';
import MetaTemplate from '../core/templates/MetaTemplate';
import CustomerUnmaskAudit from '../core/logging/CustomerUnmaskAudit';
import SalonService from '../models/salon/SalonService';
import SalonStaff from '../models/salon/SalonStaff';
import SalonClient from '../models/salon/SalonClient';
import SalonInvoice from '../models/salon/SalonInvoice';
import { SalonFormTemplate, SalonFormSubmission } from '../models/salon/SalonDigitalForm';
import ScheduledMessage from '../core/queue/ScheduledMessage';
import Customer from '../core/messaging/Customer';
import { hashPassword, signAccessToken } from '../core/auth/authService';
import { generateTotpCode } from '../core/hq/totpService';
import { reconcileSalonPayrollForMonth } from '../core/salon/salonStaffPayrollEngine';
import { getIstMonthKey } from '../core/salon/salonHelpers';
import { getIstComponents } from '../core/analytics/timeScopeBuckets';
import { executeClaimedScheduledJob } from '../core/queue/dispatchEngine';
import { resolveSalonWorkflowTemplate } from '../core/messaging/smartInterceptor';
import PipoStagedAction from '../core/pipo/PipoStagedAction';
import { ensureSalonPipoV2Initialized, confirmBrokerStagedAction } from '../core/pipo/v2/index';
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
  console.log('🧪 Starting Phase C3 Salon Governance, 2FA, Quick Wins & BUG-97 BE Tests...');
  const mongod = await MongoMemoryServer.create();
  await mongoose.connect(mongod.getUri());

  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address() as any;
  const baseUrl = `http://127.0.0.1:${addr.port}`;

  try {
    const passHash = await hashPassword('SecretPass123!');
    const tenant = await Tenant.create({
      name: 'Velvet Scissors Studio',
      slug: 'velvet-c3-salon',
      vertical: 'salon',
      planTier: 'ultra',
      active: true,
      billingStatus: 'active',
      subscriptionStatus: 'active',
      seatLimit: 10,
      channelLimit: 5,
      invoicing: { gstin: '32AABCV1234F1Z5', legalName: 'Velvet Scissors LLP', defaultTaxRate: 18 },
    });
    const tid = tenant._id.toString();

    const adminUser = await User.create({
      name: 'Owner Admin',
      email: 'owner-c3@velvetsalon.in',
      passwordHash: passHash,
      tenantId: tenant._id,
      role: 'TENANT_ADMIN',
      maskPhoneNumbers: false,
      canExportCsv: true,
      isActive: true,
    });
    const cashierUser = await User.create({
      name: 'Front Desk Cashier',
      email: 'cashier-c3@velvetsalon.in',
      passwordHash: passHash,
      tenantId: tenant._id,
      role: 'AGENT',
      maskPhoneNumbers: true,
      canExportCsv: false,
      isActive: true,
    });

    await Membership.create([
      { tenantId: tenant._id, userId: adminUser._id, role: 'owner', legacyRole: 'TENANT_ADMIN', status: 'active' },
      { tenantId: tenant._id, userId: cashierUser._id, role: 'sales_rep', legacyRole: 'AGENT', status: 'active' },
    ]);

    const adminToken = signAccessToken({
      userId: adminUser._id.toString(),
      tenantId: tid,
      role: 'TENANT_ADMIN',
      email: adminUser.email,
      assignedQueues: [],
    });
    const cashierToken = signAccessToken({
      userId: cashierUser._id.toString(),
      tenantId: tid,
      role: 'AGENT',
      email: cashierUser.email,
      assignedQueues: [],
    });

    const adminHeaders = { Authorization: `Bearer ${adminToken}`, 'x-branch-id': 'main' };
    const cashierHeaders = { Authorization: `Bearer ${cashierToken}`, 'x-branch-id': 'main' };

    // ── 1. 7-Group Governance Policy Hierarchy (Tenant + Branch Override) ──
    console.log('1. Testing 7-group salonPolicy read/write & branch overrides...');
    const initialSettings = await httpJson(baseUrl, 'GET', `/api/tenants/${tenant.slug}/settings?branchId=main`, {
      headers: adminHeaders,
    });
    assert.equal(initialSettings.status, 200);
    assert.equal(initialSettings.data.settings.salonPolicy.defaultGstSlab, 18);
    assert.equal(initialSettings.data.settings.salonPolicy.packageRedemptionCommissionRule, 'prorated');
    assert.equal(initialSettings.data.settings.salonPolicy.selfBookMinLeadMinutes, 120);

    const savePolicyRes = await httpJson(baseUrl, 'PUT', `/api/tenants/${tenant.slug}/settings`, {
      headers: adminHeaders,
      body: {
        branchId: 'main',
        settings: {
          salonPolicy: {
            roleMaxDiscountPct: { cashier: 10, manager: 25 },
            requireVoidRefundReason: true,
            requireConsentForChemical: true,
            tierAutoDiscounts: { silver: 5, gold: 10, platinum: 15 },
            bulkUnmaskAlertThreshold: 2,
            alertOwnerOnBulkUnmask: true,
            tieredSlabs: [{ minRevenue: 4000, rate: 25 }],
            valuationMethod: 'WAC',
            whatsappQuietHours: { enabled: false, start: '21:00', end: '09:00', timezone: 'Asia/Kolkata' },
            notificationTemplateMap: { bookingConfirm: 'custom_salon_confirm_v2' },
            customBookingDomain: 'book.velvetsalon.in',
          },
        },
      },
    });
    assert.equal(savePolicyRes.status, 200);
    assert.equal(savePolicyRes.data.settings.salonPolicy.roleMaxDiscountPct.cashier, 10);
    assert.equal(savePolicyRes.data.settings.salonPolicy.tierAutoDiscounts.gold, 10);

    // Branch-level override for secondary branch_kochi via /api/salon/schedule/settings
    const kochiHeaders = { Authorization: `Bearer ${adminToken}`, 'x-branch-id': 'branch_kochi' };
    const kochiPut = await httpJson(baseUrl, 'PUT', '/api/salon/schedule/settings', {
      headers: kochiHeaders,
      body: {
        salonPolicy: {
          roleMaxDiscountPct: { cashier: 5, manager: 20 },
          defaultGstSlab: 12,
        },
      },
    });
    assert.equal(kochiPut.status, 200);
    const kochiGet = await httpJson(baseUrl, 'GET', '/api/salon/schedule/settings', { headers: kochiHeaders });
    assert.equal(kochiGet.status, 200);
    assert.equal(kochiGet.data.settings.salonPolicy.roleMaxDiscountPct.cashier, 5);
    assert.equal(kochiGet.data.settings.salonPolicy.defaultGstSlab, 12);
    // Primary branch remains unaffected
    const mainGet = await httpJson(baseUrl, 'GET', '/api/salon/schedule/settings', { headers: adminHeaders });
    assert.equal(mainGet.data.settings.salonPolicy.roleMaxDiscountPct.cashier, 10);

    // ── 2. Real TOTP 2FA Enroll / Verify / Login / Disable ──
    console.log('2. Testing real TOTP 2FA enroll, verify, login enforcement & disable...');
    assert.equal(Boolean((await User.findById(adminUser._id).lean() as any)?.twoFactorEnabled), false);

    const enrollRes = await httpJson(baseUrl, 'POST', '/api/auth/2fa/enroll', {
      headers: adminHeaders,
      body: { issuer: 'Tharo Salon Test' },
    });
    assert.equal(enrollRes.status, 200);
    assert.ok(enrollRes.data.secretBase32);
    assert.ok(String(enrollRes.data.otpauthUrl).startsWith('otpauth://totp/'));

    const badVerify = await httpJson(baseUrl, 'POST', '/api/auth/2fa/verify', {
      headers: adminHeaders,
      body: { code: '000000' },
    });
    // Wait: extremely unlikely 000000 matches, use deterministic non-matching code
    const liveTotp = generateTotpCode(enrollRes.data.secretBase32);
    const wrongCode = liveTotp === '123456' ? '654321' : '123456';
    const badVerify2 = await httpJson(baseUrl, 'POST', '/api/auth/2fa/verify', {
      headers: adminHeaders,
      body: { code: wrongCode },
    });
    assert.equal(badVerify2.status, 400);
    assert.ok(badVerify.status === 400 || liveTotp === '000000');

    const goodVerify = await httpJson(baseUrl, 'POST', '/api/auth/2fa/verify', {
      headers: adminHeaders,
      body: { code: liveTotp },
    });
    assert.equal(goodVerify.status, 200);
    assert.equal(goodVerify.data.twoFactorEnabled, true);

    // Confirm secret not exposed on default select
    const defaultUserFetch: any = await User.findById(adminUser._id).lean();
    assert.equal(defaultUserFetch.totpSecretEnc, undefined);
    assert.equal(defaultUserFetch.twoFactorEnabled, true);

    // Login requires TOTP when 2FA enabled
    const loginNoTotp = await httpJson(baseUrl, 'POST', '/api/auth/login', {
      body: { email: adminUser.email, password: 'SecretPass123!' },
    });
    assert.equal(loginNoTotp.status, 401);
    assert.equal(loginNoTotp.data.requires2FA, true);

    const loginWithTotp = await httpJson(baseUrl, 'POST', '/api/auth/login', {
      body: { email: adminUser.email, password: 'SecretPass123!', totpCode: generateTotpCode(enrollRes.data.secretBase32) },
    });
    assert.equal(loginWithTotp.status, 200);
    assert.ok(loginWithTotp.data.accessToken);

    const disableFail = await httpJson(baseUrl, 'POST', '/api/auth/2fa/disable', {
      headers: adminHeaders,
      body: { code: wrongCode },
    });
    assert.equal(disableFail.status, 401);

    const disableOk = await httpJson(baseUrl, 'POST', '/api/auth/2fa/disable', {
      headers: adminHeaders,
      body: { code: generateTotpCode(enrollRes.data.secretBase32) },
    });
    assert.equal(disableOk.status, 200);
    assert.equal(disableOk.data.twoFactorEnabled, false);

    // ── 3. CustomerUnmaskAudit (tenantQueryPlugin + bulk threshold alert) ──
    console.log('3. Testing CustomerUnmaskAudit tenantQueryPlugin & bulk unmask owner alert...');
    await assert.rejects(
      () => CustomerUnmaskAudit.find({}),
      /tenantId/i,
      'CustomerUnmaskAudit must enforce tenantQueryPlugin'
    );

    const clientGold = await SalonClient.create({
      tenantId: tid,
      branchId: 'main',
      name: 'Gold Tier Meera',
      phone: '+919876501122',
      membershipTier: 'Gold',
      walletBalance: 2000,
      totalVisits: 3,
      totalSpent: 16000,
    });
    const clientFirstVisit = await SalonClient.create({
      tenantId: tid,
      branchId: 'main',
      name: 'First Timer Ananya',
      phone: '+919876501133',
      membershipTier: 'None',
      walletBalance: 0,
      totalVisits: 0,
      totalSpent: 0,
    });

    const unmask1 = await httpJson(baseUrl, 'POST', `/api/salon/clients/${clientGold._id}/unmask`, {
      headers: cashierHeaders,
      body: { reason: 'Confirming appointment' },
    });
    assert.equal(unmask1.status, 200);
    assert.equal(unmask1.data.phone, '+919876501122');
    assert.equal(unmask1.data.alertTriggered, false);

    const unmask2 = await httpJson(baseUrl, 'POST', `/api/salon/clients/${clientFirstVisit._id}/unmask`, {
      headers: cashierHeaders,
      body: { reason: 'Follow-up call' },
    });
    assert.equal(unmask2.status, 200);
    assert.equal(unmask2.data.recentCount, 2);
    assert.equal(unmask2.data.alertTriggered, true);

    const auditCount = await CustomerUnmaskAudit.countDocuments({ tenantId: tenant._id });
    assert.equal(auditCount, 2);

    // ── 4. Runtime Enforcement + Quick Wins ──
    console.log('4. Testing runtime salonPolicy enforcement & quick wins...');
    const haircutSvc = await SalonService.create({
      tenantId: tid,
      branchId: 'main',
      name: 'Signature Haircut',
      category: 'Haircuts & Styling',
      durationMinutes: 45,
      price: 1000,
      isActive: true,
    });
    const keratinSvc = await SalonService.create({
      tenantId: tid,
      branchId: 'main',
      name: 'Keratin Smoothing Treatment',
      category: 'Chemical & Color',
      durationMinutes: 120,
      price: 5000,
      isActive: true,
    });
    const stylist = await SalonStaff.create({
      tenantId: tid,
      branchId: 'main',
      name: 'Zara Khan',
      phone: '+919876509988',
      role: 'Senior Stylist',
      commissionRate: 10,
      salaryBase: 20000,
      isActive: true,
    });

    // 4a. Cashier role max discount cap (10% max for AGENT)
    const cashierOverDisc = await httpJson(baseUrl, 'POST', '/api/salon/invoices', {
      headers: cashierHeaders,
      body: {
        clientId: clientFirstVisit._id.toString(),
        clientName: clientFirstVisit.name,
        clientPhone: clientFirstVisit.phone,
        lineItems: [{ itemType: 'service', itemId: haircutSvc._id.toString(), name: haircutSvc.name, unitPrice: 1000, totalPrice: 1000, quantity: 1, staffId: stylist._id.toString(), staffName: stylist.name }],
        discountType: 'percentage',
        discountValue: 25,
        paymentMethod: 'cash',
        status: 'paid',
      },
    });
    assert.equal(cashierOverDisc.status, 403);
    assert.equal(cashierOverDisc.data.code, 'ROLE_DISCOUNT_LIMIT_EXCEEDED');

    // 4b. Gold tier auto discount (10% auto applied when no coupon/manual discount passed)
    const tierAutoBill = await httpJson(baseUrl, 'POST', '/api/salon/invoices', {
      headers: cashierHeaders,
      body: {
        clientId: clientGold._id.toString(),
        clientName: clientGold.name,
        clientPhone: clientGold.phone,
        lineItems: [{ itemType: 'service', itemId: keratinSvc._id.toString(), name: keratinSvc.name, unitPrice: 5000, totalPrice: 5000, quantity: 1, staffId: stylist._id.toString(), staffName: stylist.name }],
        paymentMethod: 'upi',
        status: 'paid',
      },
    });
    assert.equal(tierAutoBill.status, 201);
    assert.equal(tierAutoBill.data.invoice.discountAmount, 500);

    // 4c. Require void/refund reason
    const refundNoReason = await httpJson(baseUrl, 'PATCH', `/api/salon/invoices/${tierAutoBill.data.invoice._id}/status`, {
      headers: adminHeaders,
      body: { status: 'refunded' },
    });
    assert.equal(refundNoReason.status, 400);
    assert.equal(refundNoReason.data.code, 'REFUND_REASON_REQUIRED');

    const refundWithReason = await httpJson(baseUrl, 'PATCH', `/api/salon/invoices/${tierAutoBill.data.invoice._id}/status`, {
      headers: adminHeaders,
      body: { status: 'refunded', notes: 'Client rescheduled out of town' },
    });
    assert.equal(refundWithReason.status, 200);
    assert.equal(refundWithReason.data.invoice.status, 'refunded');

    // 4d. Require Consent for Chemical booking
    const futureSlot = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
    const blockedChem = await httpJson(baseUrl, 'POST', '/api/salon/appointments', {
      headers: adminHeaders,
      body: {
        clientId: clientGold._id.toString(),
        clientName: clientGold.name,
        clientPhone: clientGold.phone,
        serviceId: keratinSvc._id.toString(),
        serviceName: keratinSvc.name,
        serviceCategory: 'Chemical & Color',
        stylistId: stylist._id.toString(),
        stylistName: stylist.name,
        scheduledTime: futureSlot,
        durationMinutes: 90,
        price: 5000,
        allowHolidayOverride: true,
      },
    });
    assert.equal(blockedChem.status, 409);
    assert.equal(blockedChem.data.code, 'CHEMICAL_CONSENT_REQUIRED');

    const chemForm = await SalonFormTemplate.create({
      tenantId: tid,
      branchId: 'main',
      title: 'Chemical Patch Consent',
      category: 'Chemical & Color',
      fields: [{ id: 'f1', label: 'Patch test done?', type: 'boolean', required: true }],
    });
    await SalonFormSubmission.create({
      tenantId: tid,
      branchId: 'main',
      templateId: chemForm._id.toString(),
      formTitle: chemForm.title,
      category: 'Chemical & Color',
      clientName: clientGold.name,
      clientPhone: clientGold.phone,
      status: 'signed',
      submittedAt: new Date(),
    });

    const allowedChem = await httpJson(baseUrl, 'POST', '/api/salon/appointments', {
      headers: adminHeaders,
      body: {
        clientId: clientGold._id.toString(),
        clientName: clientGold.name,
        clientPhone: clientGold.phone,
        serviceId: keratinSvc._id.toString(),
        serviceName: keratinSvc.name,
        serviceCategory: 'Chemical & Color',
        stylistId: stylist._id.toString(),
        stylistName: stylist.name,
        scheduledTime: futureSlot,
        durationMinutes: 90,
        price: 5000,
        allowHolidayOverride: true,
      },
    });
    assert.equal(allowedChem.status, 201);

    // 4e. First-Visit & Happy Hour Coupons
    const todayIst = getIstComponents(new Date()).isoDate;
    const todayDow = new Date(`${todayIst}T12:00:00Z`).getUTCDay();
    const otherDow = (todayDow + 1) % 7;

    const hhCoupon = await httpJson(baseUrl, 'POST', '/api/salon/coupons', {
      headers: adminHeaders,
      body: { code: 'HAPPYHR20', type: 'percentage', value: 20, validDaysOfWeek: [otherDow] },
    });
    assert.equal(hhCoupon.status, 201);
    const hhReject = await httpJson(baseUrl, 'POST', '/api/salon/invoices/validate-coupon', {
      headers: adminHeaders,
      body: { code: 'HAPPYHR20', subtotal: 1000, clientId: clientFirstVisit._id.toString(), clientPhone: clientFirstVisit.phone },
    });
    assert.equal(hhReject.status, 400);

    const fvCoupon = await httpJson(baseUrl, 'POST', '/api/salon/coupons', {
      headers: adminHeaders,
      body: { code: 'FIRSTVISIT15', type: 'percentage', value: 15, firstVisitOnly: true, validDaysOfWeek: [todayDow] },
    });
    assert.equal(fvCoupon.status, 201);

    const fvFailReturning = await httpJson(baseUrl, 'POST', '/api/salon/invoices/validate-coupon', {
      headers: adminHeaders,
      body: { code: 'FIRSTVISIT15', subtotal: 1000, clientId: clientGold._id.toString(), clientPhone: clientGold.phone },
    });
    assert.equal(fvFailReturning.status, 400);

    const fvPassNew = await httpJson(baseUrl, 'POST', '/api/salon/invoices/validate-coupon', {
      headers: adminHeaders,
      body: { code: 'FIRSTVISIT15', subtotal: 1000, clientId: clientFirstVisit._id.toString(), clientPhone: clientFirstVisit.phone },
    });
    assert.equal(fvPassNew.status, 200);
    assert.equal(fvPassNew.data.coupon.discountAmount, 150);

    // ── 5. BUG-97 BE: Package includedServices + Sell Package 4-Way Split + Recurring Expense + R2 Receipt ──
    console.log('5. Testing BUG-97 BE (includedServices, split package sell, recurring expense, R2 upload)...');
    const tplRes = await httpJson(baseUrl, 'POST', '/api/salon/packages/templates', {
      headers: adminHeaders,
      body: {
        name: 'Hair Ritual 3-Pack',
        sessionsCount: 3,
        validityDays: 90,
        price: 3000,
        originalValue: 4500,
        includedServices: ['Signature Haircut', 'Spa Conditioning'],
      },
    });
    assert.equal(tplRes.status, 201);
    assert.deepEqual(tplRes.data.template.includedServices, ['Signature Haircut', 'Spa Conditioning']);

    // Sell Package with 4-way SplitDetails (3000 + 18% GST = 3540)
    const pkgSellRes = await httpJson(baseUrl, 'POST', '/api/salon/packages/sell', {
      headers: adminHeaders,
      body: {
        clientId: clientGold._id.toString(),
        templateId: tplRes.data.template._id,
        paymentMethod: 'Split',
        splitDetails: { cash: 1000, upi: 1540, card: 500, wallet: 500 },
      },
    });
    assert.equal(pkgSellRes.status, 200);
    assert.equal(pkgSellRes.data.invoice.paymentMethod, 'split');
    assert.equal(pkgSellRes.data.invoice.splitDetails.wallet, 500);
    const updatedGold = await SalonClient.findOne({ _id: clientGold._id, tenantId: tid }).lean() as any;
    assert.equal(updatedGold.walletBalance, 1500);

    const purchasedPkgId = pkgSellRes.data.package._id.toString();
    const blockedRedeem = await httpJson(baseUrl, 'POST', '/api/salon/packages/redeem', {
      headers: adminHeaders,
      body: { clientId: clientGold._id.toString(), packageId: purchasedPkgId, serviceName: 'Keratin Smoothing Treatment' },
    });
    assert.equal(blockedRedeem.status, 400);
    assert.equal(blockedRedeem.data.code, 'SERVICE_NOT_IN_PACKAGE');

    const allowedRedeem = await httpJson(baseUrl, 'POST', '/api/salon/packages/redeem', {
      headers: adminHeaders,
      body: { clientId: clientGold._id.toString(), packageId: purchasedPkgId, serviceName: 'Signature Haircut' },
    });
    assert.equal(allowedRedeem.status, 200);

    // Recurring expense + R2 receipt upload
    const expRes = await httpJson(baseUrl, 'POST', '/api/salon/expenses', {
      headers: adminHeaders,
      body: {
        title: 'Studio Monthly Lease',
        category: 'Rent & Lease',
        amount: 45000,
        isRecurring: true,
        recurrenceRule: 'monthly_1st',
      },
    });
    assert.equal(expRes.status, 201);
    assert.equal(expRes.data.expense.isRecurring, true);
    assert.equal(expRes.data.expense.recurrenceRule, 'monthly_1st');

    const form = new FormData();
    form.append('file', new Blob([Buffer.from('%PDF-1.4 fake-receipt')], { type: 'application/pdf' }), 'rent-receipt.pdf');
    const uploadRes = await fetch(`${baseUrl}/api/salon/expenses/receipt-upload`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${adminToken}` },
      body: form,
    });
    const uploadData: any = await uploadRes.json();
    assert.equal(uploadRes.status, 200);
    assert.equal(uploadData.success, true);
    assert.ok(uploadData.receiptUrl);

    // ── 6. Tiered Slab Payroll + Quiet Hours + Template Map + Pipo Mid-DAG Rollback ──
    console.log('6. Testing tieredSlabs payroll, quietHours, template map & Pipo mid-DAG rollback...');
    // Create a paid bill of ₹5,000 service for stylist Zara (crosses 4,000 threshold -> 25% tiered slab)
    await SalonInvoice.create({
      tenantId: tid,
      branchId: 'main',
      invoiceId: 'INV-SLAB-001',
      clientName: clientGold.name,
      clientPhone: clientGold.phone,
      lineItems: [
        {
          itemType: 'service',
          itemId: keratinSvc._id.toString(),
          name: keratinSvc.name,
          category: 'Chemical & Color',
          quantity: 1,
          unitPrice: 5000,
          totalPrice: 5000,
          gstRate: 0,
          taxInclusive: false,
          netTaxableAmount: 5000,
          staffId: stylist._id.toString(),
          staffName: stylist.name,
          commissionRate: 10,
        },
      ],
      subtotal: 5000,
      discountAmount: 0,
      taxPercentage: 0,
      totalAmount: 5000,
      paymentMethod: 'cash',
      status: 'paid',
      paidAt: new Date(),
    });
    const payrollSlips = await reconcileSalonPayrollForMonth({
      tenantId: tid,
      branchId: 'main',
      month: getIstMonthKey(new Date()),
    });
    const zaraSlip: any = payrollSlips.records.find((p: any) => p.staffId === stylist._id.toString());
    assert.ok(zaraSlip);
    assert.equal(zaraSlip.serviceCommissionEarned, 1250, '25% tiered slab applied on ₹5,000 crossing ₹4,000 minRevenue');

    // Notification template map override in smartInterceptor
    await MetaTemplate.create({
      tenantId: tenant._id,
      wabaId: 'waba_c3_001',
      metaTemplateId: 'meta_tpl_c3_001',
      name: 'custom_salon_confirm_v2',
      language: 'en',
      category: 'UTILITY',
      status: 'APPROVED',
      bodyText: 'Hi {{1}}',
    });
    const tplResolved = await resolveSalonWorkflowTemplate({
      tenantId: tid,
      workflowKey: 'salon_booking_confirmation',
      templateParams: ['Gold Tier Meera', 'Velvet Scissors', 'Haircut', '5:00 PM'],
    });
    assert.equal(tplResolved.templateName, 'custom_salon_confirm_v2');

    // Quiet hours deferral in dispatchEngine
    await Tenant.updateOne(
      { _id: tenant._id },
      { $set: { 'settings.salonPolicy.whatsappQuietHours': { enabled: true, start: '00:00', end: '23:59', timezone: 'Asia/Kolkata' } } }
    );
    const dummyCust = await Customer.create({ tenantId: tenant._id, name: 'QH Client', phone: '+919876501199' });
    const qJob = await ScheduledMessage.create({
      tenantId: tenant._id,
      customerId: dummyCust._id,
      recipientPhone: dummyCust.phone,
      jobType: 'drip_nurture',
      priority: 4,
      scheduledAt: new Date(),
      status: 'processing',
      lockedAt: new Date(),
      payload: { customText: 'Quiet hours test' },
    });
    const qResult = await executeClaimedScheduledJob(qJob);
    assert.equal(qResult.outcome, 'deferred');
    assert.equal(qResult.error, 'DEFERRED_QUIET_HOURS');

    // Pipo V2 Mid-DAG Compensating Rollback (Step 1 creates SalonClient, Step 2 fails)
    const stagedAction = await PipoStagedAction.create({
      stagedActionId: 'stg_c3_rollback_test',
      tenantId: tenant._id,
      userId: adminUser._id.toString(),
      userRole: 'TENANT_ADMIN',
      vertical: 'salon',
      branchId: 'main',
      rawTranscript: 'Create client and fail step 2',
      planTitle: 'Test Rollback Plan',
      planSummary: 'Test compensating rollback',
      riskTier: 'T2',
      steps: [
        {
          stepId: 'step_1',
          order: 1,
          domain: 'clients',
          riskTier: 'T1',
          toolName: 'salon.clients.create',
          title: 'Create Client',
          dependsOnStepIds: [],
          validatedArgs: { name: 'Rollback Temp Client', phone: '+919900112233' },
          previewFields: [],
          preFlightWarnings: [],
          undoSupported: true,
          enabledByDefault: true,
        },
        {
          stepId: 'step_2',
          order: 2,
          domain: 'schedule',
          riskTier: 'T1',
          toolName: 'salon.schedule.update_status',
          title: 'Fail On Missing Appointment',
          dependsOnStepIds: ['step_1'],
          validatedArgs: { clientQuery: 'Missing Client', appointmentId: new mongoose.Types.ObjectId().toString(), status: 'completed' },
          previewFields: [],
          preFlightWarnings: [],
          undoSupported: true,
          enabledByDefault: true,
        },
      ],
      status: 'PENDING',
      expiresAt: new Date(Date.now() + 600000),
    });

    ensureSalonPipoV2Initialized();
    const dagExec = await confirmBrokerStagedAction({
      tenantId: tid,
      userId: adminUser._id.toString(),
      rawJwtRole: 'TENANT_ADMIN',
      stagedActionId: stagedAction.stagedActionId,
    });
    assert.equal(dagExec.rolledBack, true);
    assert.deepEqual(dagExec.rolledBackStepIds, ['step_1']);
    const rollbackClientCount = await SalonClient.countDocuments({ tenantId: tid, phone: '+919900112233' });
    assert.equal(rollbackClientCount, 0, 'Step 1 created client must be rolled back on Step 2 mid-DAG failure');

    console.log('✅ All Phase C3 Salon Governance, 2FA, Quick Wins & BUG-97 BE assertions passed!');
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
