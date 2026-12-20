import assert from 'node:assert/strict';
import http from 'node:http';
import crypto from 'node:crypto';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';

process.env.THARO_SKIP_AUTO_BOOTSTRAP = 'true';
process.env.JWT_ACCESS_SECRET = 'phase-a2-finance-test-access-secret-32!';
process.env.JWT_REFRESH_SECRET = 'phase-a2-finance-test-refresh-32byte!';
process.env.PUBLIC_LINK_SECRET = 'phase-a2-finance-test-public-link-32!';
process.env.CONNECTOR_ENCRYPTION_KEY = 'phase-a2-finance-test-connector-32!';
process.env.WEDDING_JWT_SECRET = 'phase-a2-finance-test-wedding-secret!';
process.env.BULLMQ_ENABLED = 'false';

import { app } from '../server';
import Tenant from '../core/tenant/Tenant';
import User from '../core/auth/User';
import UserSession from '../core/auth/UserSession';
import Membership from '../core/auth/Membership';
import SalonService from '../models/salon/SalonService';
import SalonProduct from '../models/salon/SalonProduct';
import SalonInventoryBatch from '../models/salon/SalonInventoryBatch';
import SalonInventorySettings from '../models/salon/SalonInventorySettings';
import SalonStockMovement from '../models/salon/SalonStockMovement';
import SalonPurchaseOrder from '../models/salon/SalonPurchaseOrder';
import SalonSupplier from '../models/salon/SalonSupplier';
import SalonStaff from '../models/salon/SalonStaff';
import SalonAttendance from '../models/salon/SalonAttendance';
import SalonClient from '../models/salon/SalonClient';
import SalonAppointment from '../models/salon/SalonAppointment';
import SalonInvoice from '../models/salon/SalonInvoice';
import SalonCoupon from '../models/salon/SalonCoupon';
import SalonPackageTemplate from '../models/salon/SalonPackage';
import SalonExpense from '../models/salon/SalonExpense';
import SalonPayroll from '../models/salon/SalonPayroll';
import { hashPassword, signAccessToken } from '../core/auth/authService';
import { appendPublicLinkToken } from '../core/security/publicLinkToken';
import { onPaymentConfirmed } from '../core/billing/zeroGlueLoopService';
import { reconcileSalonPayrollForMonth, settleSalonPayrollPayout } from '../core/salon/salonStaffPayrollEngine';
import { depleteProductBatches } from '../core/salon/salonInventoryAccounting';
import { generateSalonReport } from '../core/salon/salonReportService';
import { createSimplePdfBuffer } from '../connectors/documents/pdfConnector';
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
  console.log('🧪 Starting Phase A2 Salon Financial Math & Webhook Precision Tests...');
  const mongod = await MongoMemoryServer.create();
  await mongoose.connect(mongod.getUri());

  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const baseUrl = `http://127.0.0.1:${(server.address() as any).port}`;

  try {
    const pwHash = await hashPassword('FinancePass#123');
    const tenant = await Tenant.create({
      name: 'Atelier Finance Studio',
      slug: 'atelier-finance',
      vertical: 'salon',
      planTier: 'ultra',
      active: true,
      billingStatus: 'active',
      subscriptionStatus: 'active',
      paymentGateways: {
        razorpay: {
          enabled: true,
          keyId: 'rzp_test_key123',
          keySecret: 'rzp_test_secret_xyz',
        },
      },
    });
    const tid = tenant._id.toString();

    const admin = await User.create({
      name: 'Finance Owner',
      email: 'owner@atelier.test',
      passwordHash: pwHash,
      tenantId: tenant._id,
      role: 'TENANT_ADMIN',
      isActive: true,
    });
    await Membership.create({ userId: admin._id, tenantId: tenant._id, role: 'owner', status: 'active' });
    const sid = `sid_${crypto.randomBytes(8).toString('hex')}`;
    await UserSession.create({
      userId: admin._id,
      tenantId: tenant._id,
      sid,
      isRevoked: false,
      expiresAt: new Date(Date.now() + 86400_000),
    });
    const adminToken = signAccessToken({
      userId: admin._id.toString(),
      tenantId: tid,
      role: 'TENANT_ADMIN',
      email: admin.email,
      sid,
    });
    const authHeaders = { Authorization: `Bearer ${adminToken}` };

    await SalonInventorySettings.create({
      tenantId: tid,
      branchId: 'main',
      valuationMethod: 'wac',
      gstInputCreditEligible: false,
      defaultGstRate: 18,
      commissionBasis: 'net_ex_gst',
    });

    const svc = await SalonService.create({
      tenantId: tid,
      branchId: 'main',
      name: 'Signature Keratin Treatment',
      category: 'Keratin & Hair Spa',
      durationMinutes: 60,
      price: 1200,
      isActive: true,
      commissionRate: 10,
    });

    const retailProd = await SalonProduct.create({
      tenantId: tid,
      branchId: 'main',
      name: 'Moroccan Serum 100ml',
      sku: 'SKU-SER-100',
      category: 'Retail',
      price: 500,
      sellingPrice: 500,
      mrp: 500,
      costPrice: 200,
      stockLevel: 10,
      gstRate: 18,
      taxInclusive: true,
      isActive: true,
    });

    const backbarProd = await SalonProduct.create({
      tenantId: tid,
      branchId: 'main',
      name: 'Backbar Cream 500ml',
      sku: 'SKU-BB-500',
      category: 'Professional_Supply',
      unitOfMeasure: 'ml',
      netContentValue: 500,
      contentUnit: 'ml',
      price: 1000,
      costPrice: 500,
      stockLevel: 5,
      gstRate: 18,
      isActive: true,
    });

    const pkgService = await SalonService.create({
      tenantId: tid,
      branchId: 'main',
      name: 'Bridal Hair Spa Session',
      category: 'Haircuts & Styling',
      durationMinutes: 45,
      price: 0,
      isActive: true,
      consumables: [{ productId: backbarProd._id.toString(), productName: backbarProd.name, qtyPerService: 100, unit: 'ml' }],
    });

    const pkgTpl = await SalonPackageTemplate.create({
      tenantId: tid,
      branchId: 'main',
      name: '3x Glow Package',
      category: 'Bridal & Wellness',
      sessionsCount: 3,
      validityDays: 90,
      price: 3000,
      originalValue: 4000,
      savingsAmount: 1000,
      servicesIncluded: [{ serviceName: pkgService.name, quantity: 1 }],
      isActive: true,
    });

    const stylistZeroBase = await SalonStaff.create({
      tenantId: tid,
      branchId: 'main',
      name: 'Commission Stylist',
      phone: '+919820001100',
      role: 'Senior Stylist',
      chairNumber: 'Chair 1',
      status: 'available',
      salaryBase: 0,
      commissionRate: 10,
      employmentType: 'Full-Time',
      isActive: true,
    });

    const stylistEsic = await SalonStaff.create({
      tenantId: tid,
      branchId: 'main',
      name: 'Junior ESIC Stylist',
      phone: '+919820001101',
      role: 'Stylist',
      chairNumber: 'Chair 2',
      status: 'available',
      salaryBase: 18000,
      commissionRate: 20,
      employmentType: 'Full-Time',
      isActive: true,
    });

    const coupon = await SalonCoupon.create({
      tenantId: tid,
      branchId: 'main',
      code: 'SVC10',
      title: '10% Off Services',
      type: 'percentage',
      value: 10,
      maxDiscountAmount: 500,
      applicableTo: 'services',
      totalMaxUses: 1,
      perUserLimit: 0,
      usedCount: 0,
      active: true,
    });

    const client = await SalonClient.create({
      tenantId: tid,
      branchId: 'main',
      name: 'Ananya Sharma',
      phone: '+919820002222',
      totalVisits: 0,
      totalSpent: 0,
      loyaltyPoints: 0,
    });

    // ── 1. Authoritative POS Billing, Scoped Coupon, GST after discount, splitDetails validation ──
    console.log('1. Testing authoritative POS pricing, scoped coupon, GST & splitDetails validation...');
    const badSplit = await httpJson(baseUrl, 'POST', '/api/salon/invoices', {
      headers: authHeaders,
      body: {
        clientId: client._id.toString(),
        clientName: client.name,
        clientPhone: client.phone,
        lineItems: [{ itemId: svc._id.toString(), itemType: 'service', name: svc.name, quantity: 1, unitPrice: 1, totalPrice: 1 }],
        paymentMethod: 'split',
        splitDetails: { cash: -10, upi: 200 },
      },
    });
    assert.equal(badSplit.status, 400);

    const posRes = await httpJson(baseUrl, 'POST', '/api/salon/invoices', {
      headers: authHeaders,
      body: {
        clientId: client._id.toString(),
        clientName: client.name,
        clientPhone: client.phone,
        couponCode: 'SVC10',
        lineItems: [
          // Attacker tries sending tampered ₹1 price; server must restore authoritative ₹1200!
          { itemId: svc._id.toString(), itemType: 'service', name: svc.name, quantity: 1, unitPrice: 1, totalPrice: 1, staffId: stylistZeroBase._id.toString(), staffName: stylistZeroBase.name },
          { itemId: retailProd._id.toString(), itemType: 'product', name: retailProd.name, quantity: 1, unitPrice: 5, totalPrice: 5 },
        ],
        paymentMethod: 'upi',
      },
    });
    assert.equal(posRes.status, 201);
    const inv1 = posRes.data.invoice;
    assert.equal(inv1.subtotal, 1700); // 1200 + 500
    // SVC10 applies ONLY to 1200 service -> 120 (NOT 170!)
    assert.equal(inv1.discountAmount, 120);
    // Service after discount: 1080 + 18% GST (194.4) = 1274.4; Retail inclusive 500 -> total 1774.4
    assert.equal(inv1.totalAmount, 1774.4);
    assert.equal(inv1.igstAmount, 0);
    assert.ok(inv1.cgstAmount > 0 && inv1.sgstAmount > 0);

    // Exhausted global coupon (totalMaxUses: 1) rejects second attempt
    const exhaustedCoupon = await httpJson(baseUrl, 'POST', '/api/salon/invoices', {
      headers: authHeaders,
      body: {
        clientId: client._id.toString(),
        clientName: client.name,
        clientPhone: client.phone,
        couponCode: 'SVC10',
        lineItems: [{ itemId: svc._id.toString(), itemType: 'service', name: svc.name, quantity: 1, unitPrice: 1200, totalPrice: 1200 }],
        paymentMethod: 'cash',
      },
    });
    assert.equal(exhaustedCoupon.status, 400);

    // Inter-state IGST test
    const igstPos = await httpJson(baseUrl, 'POST', '/api/salon/invoices', {
      headers: authHeaders,
      body: {
        clientId: client._id.toString(),
        clientName: client.name,
        clientPhone: client.phone,
        isInterState: true,
        lineItems: [{ itemId: svc._id.toString(), itemType: 'service', name: svc.name, quantity: 1, unitPrice: 1200, totalPrice: 1200 }],
        paymentMethod: 'card',
      },
    });
    assert.equal(igstPos.status, 201);
    assert.equal(igstPos.data.invoice.cgstAmount, 0);
    assert.equal(igstPos.data.invoice.sgstAmount, 0);
    assert.equal(igstPos.data.invoice.igstAmount, 216);

    // ── 2. Refund reversions (packages revoked, treatmentHistory reverted, coupon cleaned, lock refunded->paid) ──
    console.log('2. Testing refund reversals, coupon cleanup & refunded->paid block...');
    const pkgInvRes = await httpJson(baseUrl, 'POST', '/api/salon/invoices', {
      headers: authHeaders,
      body: {
        clientId: client._id.toString(),
        clientName: client.name,
        clientPhone: client.phone,
        lineItems: [{ itemId: pkgTpl._id.toString(), itemType: 'package', name: pkgTpl.name, quantity: 1, unitPrice: 3000, totalPrice: 3000 }],
        paymentMethod: 'upi',
      },
    });
    assert.equal(pkgInvRes.status, 201);
    let clientAfterPkg: any = await SalonClient.findOne({ _id: client._id, tenantId: tid }).lean();
    assert.equal(clientAfterPkg.packages.length, 1);
    assert.equal(clientAfterPkg.packages[0].isActive, true);

    const refundPkg = await httpJson(baseUrl, 'PATCH', `/api/salon/invoices/${pkgInvRes.data.invoice._id}/status`, {
      headers: authHeaders,
      body: { status: 'refunded' },
    });
    assert.equal(refundPkg.status, 200);
    clientAfterPkg = await SalonClient.findOne({ _id: client._id, tenantId: tid }).lean();
    assert.equal(clientAfterPkg.packages[0].isActive, false);
    assert.equal(clientAfterPkg.packages[0].remainingSessions, 0);

    // Block refunded -> paid
    const reopenRefund = await httpJson(baseUrl, 'PATCH', `/api/salon/invoices/${pkgInvRes.data.invoice._id}/status`, {
      headers: authHeaders,
      body: { status: 'paid' },
    });
    assert.equal(reopenRefund.status, 400);
    assert.equal(reopenRefund.data.code, 'INVOICE_ALREADY_REFUNDED');

    // Refund inv1 to verify treatmentHistory & coupon redemptions cleanup
    const visitsBeforeRefund = clientAfterPkg.totalVisits;
    const refundInv1 = await httpJson(baseUrl, 'PATCH', `/api/salon/invoices/${inv1._id}/status`, {
      headers: authHeaders,
      body: { status: 'refunded' },
    });
    assert.equal(refundInv1.status, 200);
    const clientAfterInv1Refund: any = await SalonClient.findOne({ _id: client._id, tenantId: tid }).lean();
    assert.equal(clientAfterInv1Refund.totalVisits, Math.max(0, visitsBeforeRefund - 1));
    assert.ok(!clientAfterInv1Refund.treatmentHistory.some((t: any) => t.notes === `POS Bill #${inv1.invoiceId}`));
    const couponAfterRefund: any = await SalonCoupon.findOne({ _id: coupon._id, tenantId: tid }).lean();
    assert.equal(couponAfterRefund.usedCount, 0);
    assert.equal(couponAfterRefund.redemptions.length, 0);

    // ── 3. Appointment Complete + POS Bill Idempotency ──────────────────────
    console.log('3. Testing Appointment completion -> POS checkout CRM idempotency...');
    const idempClient = await SalonClient.create({
      tenantId: tid,
      branchId: 'main',
      name: 'Riya Idemp',
      phone: '+919820003333',
      totalVisits: 0,
      totalSpent: 0,
      loyaltyPoints: 0,
    });
    const appt = await SalonAppointment.create({
      tenantId: tid,
      branchId: 'main',
      clientId: idempClient._id.toString(),
      clientName: idempClient.name,
      clientPhone: idempClient.phone,
      serviceId: svc._id.toString(),
      serviceName: svc.name,
      stylistId: stylistEsic._id.toString(),
      stylistName: stylistEsic.name,
      chairNumber: 'Chair 2',
      scheduledTime: new Date(),
      durationMinutes: 60,
      price: 1200,
      status: 'confirmed',
    });
    const compRes = await httpJson(baseUrl, 'PATCH', `/api/salon/appointments/${appt._id}/status`, {
      headers: authHeaders,
      body: { status: 'completed', completionAction: 'complete_only' },
    });
    assert.equal(compRes.status, 200);
    const posApptRes = await httpJson(baseUrl, 'POST', '/api/salon/invoices', {
      headers: authHeaders,
      body: {
        appointmentId: appt._id.toString(),
        clientId: idempClient._id.toString(),
        clientName: idempClient.name,
        clientPhone: idempClient.phone,
        lineItems: [{ itemId: svc._id.toString(), itemType: 'service', name: svc.name, quantity: 1, unitPrice: 1200, totalPrice: 1200, staffId: stylistEsic._id.toString(), staffName: stylistEsic.name }],
        paymentMethod: 'upi',
      },
    });
    assert.equal(posApptRes.status, 201);
    const updatedIdempClient: any = await SalonClient.findOne({ _id: idempClient._id, tenantId: tid }).lean();
    assert.equal(updatedIdempClient.totalVisits, 1); // NOT 2!
    assert.equal(updatedIdempClient.totalSpent, 1416); // NOT 1200 + 1416!
    assert.equal(updatedIdempClient.treatmentHistory.length, 1); // NOT 2!

    // ── 4. Package Sell (GST aligned) & Redeem (visit + history + backbar) ──
    console.log('4. Testing POST /packages/sell GST & POST /packages/redeem backbar depletion...');
    const pkgSellRes = await httpJson(baseUrl, 'POST', '/api/salon/packages/sell', {
      headers: authHeaders,
      body: {
        clientId: idempClient._id.toString(),
        templateId: pkgTpl._id.toString(),
        paymentMethod: 'UPI',
      },
    });
    assert.equal(pkgSellRes.status, 200);
    assert.equal(pkgSellRes.data.invoice.taxPercentage, 18);
    assert.equal(pkgSellRes.data.invoice.cgstAmount, 270);
    assert.equal(pkgSellRes.data.invoice.sgstAmount, 270);
    assert.equal(pkgSellRes.data.invoice.totalAmount, 3540);

    const visitsBeforeRedeem = updatedIdempClient.totalVisits + 0;
    const redeemRes = await httpJson(baseUrl, 'POST', '/api/salon/packages/redeem', {
      headers: authHeaders,
      body: {
        clientId: idempClient._id.toString(),
        packageId: pkgSellRes.data.package._id,
        serviceId: pkgService._id.toString(),
        serviceName: pkgService.name,
      },
    });
    assert.equal(redeemRes.status, 200);
    assert.equal(redeemRes.data.remainingSessions, 2);
    assert.equal(redeemRes.data.backbarDeducted, 1);
    const afterRedeemClient: any = await SalonClient.findOne({ _id: idempClient._id, tenantId: tid }).lean();
    assert.equal(afterRedeemClient.totalVisits, visitsBeforeRedeem + 1);
    assert.ok(afterRedeemClient.treatmentHistory.some((h: any) => h.notes?.includes('Package Redemption:')));

    // ── 5. Public Online Razorpay Verify & Zero-Glue Webhook Settlement ─────
    console.log('5. Testing public invoice Razorpay verify & Zero-Glue webhook Salon settlement...');
    const pendingInvRes = await httpJson(baseUrl, 'POST', '/api/salon/invoices', {
      headers: authHeaders,
      body: {
        clientId: idempClient._id.toString(),
        clientName: idempClient.name,
        clientPhone: idempClient.phone,
        lineItems: [{ itemId: pkgTpl._id.toString(), itemType: 'package', name: pkgTpl.name, quantity: 1, unitPrice: 3000, totalPrice: 3000 }],
        status: 'pending',
        paymentMethod: 'online_link',
      },
    });
    assert.equal(pendingInvRes.status, 201);
    const pendingInv = pendingInvRes.data.invoice;
    const linkToken = new URL(pendingInv.paymentLinkUrl).searchParams.get('token')!;

    const badSigVerify = await httpJson(
      baseUrl,
      'POST',
      `/api/salon/public/invoices/${pendingInv._id}/verify?token=${encodeURIComponent(linkToken)}`,
      { body: { provider: 'razorpay', razorpay_order_id: 'ord_1', razorpay_payment_id: 'pay_1', razorpay_signature: 'invalid' } }
    );
    assert.equal(badSigVerify.status, 401);

    const rzpSig = crypto.createHmac('sha256', 'rzp_test_secret_xyz').update('ord_1|pay_1').digest('hex');
    const okSigVerify = await httpJson(
      baseUrl,
      'POST',
      `/api/salon/public/invoices/${pendingInv._id}/verify?token=${encodeURIComponent(linkToken)}`,
      { body: { provider: 'razorpay', razorpay_order_id: 'ord_1', razorpay_payment_id: 'pay_1', razorpay_signature: rzpSig } }
    );
    assert.equal(okSigVerify.status, 200);
    assert.equal(okSigVerify.data.verified, true);
    assert.equal(okSigVerify.data.enrolledPackages.length, 1);

    // Zero-Glue webhook side effects on a pending invoice
    const zgInv = await SalonInvoice.create({
      tenantId: tid,
      branchId: 'main',
      invoiceId: 'INV-SLN-ZG-1',
      clientId: idempClient._id.toString(),
      clientName: idempClient.name,
      clientPhone: idempClient.phone,
      lineItems: [{ itemId: pkgTpl._id.toString(), itemType: 'package', name: pkgTpl.name, category: 'Packages', quantity: 1, unitPrice: 3000, totalPrice: 3000 }],
      subtotal: 3000,
      discountAmount: 0,
      taxPercentage: 18,
      cgstAmount: 270,
      sgstAmount: 270,
      igstAmount: 0,
      totalAmount: 3540,
      paymentMethod: 'online_link',
      status: 'pending',
    });
    const zgRes = await onPaymentConfirmed({
      tenantId: tid,
      amountInr: 3540,
      paymentRef: 'cf_pay_zg_1',
      provider: 'cashfree',
      invoiceId: zgInv._id.toString(),
    });
    assert.equal(zgRes.invoiceSettled, true);
    const zgAfter: any = await SalonInvoice.findOne({ _id: zgInv._id, tenantId: tid }).lean();
    assert.equal(zgAfter.status, 'paid');
    assert.equal(zgAfter.crmSettled, true);
    assert.equal(zgAfter.packagesProvisioned, true);

    // ── 6. Payroll Precision (0 salaryBase, net_ex_gst exclusive, halfDays LOP, ESIC gross, Employer Expense & Reopen) ──
    console.log('6. Testing payroll precision (salaryBase ?? 22000, tax-exclusive comm, halfDays LOP, ESIC, reopen)...');
    const curMonth = new Date().toISOString().slice(0, 7);
    await SalonAttendance.create([
      { tenantId: tid, branchId: 'main', staffId: stylistEsic._id.toString(), staffName: stylistEsic.name, date: `${curMonth}-05`, status: 'Half_Day', workingHours: 4.5, overtimeHours: 0 },
      { tenantId: tid, branchId: 'main', staffId: stylistEsic._id.toString(), staffName: stylistEsic.name, date: `${curMonth}-06`, status: 'Half_Day', workingHours: 4.5, overtimeHours: 0 },
    ]);
    // Also seed a tax-exclusive ₹1,000 service invoice attributed to stylistZeroBase (no appointment) -> commission = 10% of 1000 = 100 (NOT 85!)
    await SalonInvoice.create({
      tenantId: tid,
      branchId: 'main',
      invoiceId: 'INV-SLN-COMM-EX',
      clientName: 'Walkin Excl',
      clientPhone: '+919820004444',
      lineItems: [
        {
          itemId: svc._id.toString(),
          itemType: 'service',
          name: svc.name,
          category: svc.category,
          quantity: 1,
          unitPrice: 1000,
          totalPrice: 1000,
          taxInclusive: false,
          netTaxableAmount: 1000,
          staffId: stylistZeroBase._id.toString(),
          staffName: stylistZeroBase.name,
          commissionRate: 10,
        },
      ],
      subtotal: 1000,
      discountAmount: 0,
      taxPercentage: 18,
      cgstAmount: 90,
      sgstAmount: 90,
      igstAmount: 0,
      totalAmount: 1180,
      paymentMethod: 'cash',
      status: 'paid',
      paidAt: new Date(),
      inventoryDeducted: true,
      crmSettled: true,
    });

    const payRes = await reconcileSalonPayrollForMonth({ tenantId: tid, branchId: 'main', month: curMonth });
    const recZero = payRes.records.find((r) => r.staffId === stylistZeroBase._id.toString())!;
    const recEsic = payRes.records.find((r) => r.staffId === stylistEsic._id.toString())!;
    assert.equal(recZero.salaryBase, 0); // NOT 22000!
    assert.equal(recZero.serviceCommissionEarned, 100); // 10% of 1000 (not 85!)
    assert.equal(recEsic.lopDays, 1); // 2 halfDays * 0.5 = 1
    assert.ok(recEsic.lopDeduction > 0);
    // stylistEsic has 18000 + 240 (comm) - lop (~692) = ~17548 <= 21000 -> ESIC applies on grossEarnedWages
    assert.ok(recEsic.esicEmployee > 0);

    const settledPay = await settleSalonPayrollPayout({
      payrollDoc: recEsic,
      tenantId: tid,
      paymentMode: 'UPI',
    });
    const expectedEmployerCost = Math.round(
      recEsic.grossEarnings - recEsic.lopDeduction + recEsic.epfEmployer + recEsic.esicEmployer
    );
    assert.equal(settledPay.expense.amount, expectedEmployerCost);

    const reopenPay = await httpJson(baseUrl, 'PUT', `/api/salon/payroll/${recEsic._id}`, {
      headers: authHeaders,
      body: { status: 'approved' },
    });
    assert.equal(reopenPay.status, 200);
    const voidedExp: any = await SalonExpense.findOne({ _id: settledPay.expense._id, tenantId: tid }).lean();
    assert.equal(voidedExp.status, 'cancelled');
    assert.equal(voidedExp.amount, 0);

    // ── 7. Inventory Precision (allowExpiredFallback, WAC conservation, Partial GRN, Manual restock ITC) ──
    console.log('7. Testing inventory WAC conservation, allowExpiredFallback=false, partial GRN & ITC restock...');
    const wacProd = await SalonProduct.create({
      tenantId: tid,
      branchId: 'main',
      name: 'WAC Test Cleanser',
      sku: 'SKU-WAC-1',
      category: 'Retail',
      price: 500,
      costPrice: 150,
      stockLevel: 20,
      totalBatchValue: 3000,
      isActive: true,
    });
    await SalonInventoryBatch.create([
      { tenantId: tid, branchId: 'main', productId: wacProd._id.toString(), sku: wacProd.sku, batchNumber: 'LOT-A', totalPieces: 10, remainingPieces: 10, landedCostPerPiece: 100, batchTotalCost: 1000, remainingValue: 1000, status: 'active' },
      { tenantId: tid, branchId: 'main', productId: wacProd._id.toString(), sku: wacProd.sku, batchNumber: 'LOT-B', totalPieces: 10, remainingPieces: 10, landedCostPerPiece: 200, batchTotalCost: 2000, remainingValue: 2000, status: 'active' },
    ]);
    const depletedWac = await depleteProductBatches({
      tenantId: tid,
      branchId: 'main',
      product: wacProd,
      requestedQty: 4,
      qtyKind: 'pieces',
      valuationMethod: 'wac',
      allowExpiredFallback: false,
    });
    assert.equal(depletedWac.totalCostImpact, 600); // 4 * 150
    const wacAfter: any = await SalonProduct.findOne({ _id: wacProd._id, tenantId: tid }).lean();
    assert.equal(wacAfter.costPrice, 150); // Zero WAC drift!
    assert.equal(wacAfter.totalBatchValue, 2400);

    // Verify allowExpiredFallback=false strictly skips expired batches
    const expOnlyProd = await SalonProduct.create({
      tenantId: tid,
      branchId: 'main',
      name: 'Expired Guard Serum',
      sku: 'SKU-EXP-ONLY',
      category: 'Retail',
      price: 300,
      costPrice: 100,
      stockLevel: 5,
      isActive: true,
    });
    await SalonInventoryBatch.create({
      tenantId: tid,
      branchId: 'main',
      productId: expOnlyProd._id.toString(),
      sku: expOnlyProd.sku,
      batchNumber: 'LOT-EXP',
      totalPieces: 5,
      remainingPieces: 5,
      landedCostPerPiece: 100,
      batchTotalCost: 500,
      remainingValue: 500,
      expiryDate: new Date(Date.now() - 86400_000),
      status: 'expired',
    });
    const expGuardDeplete = await depleteProductBatches({
      tenantId: tid,
      branchId: 'main',
      product: expOnlyProd,
      requestedQty: 2,
      qtyKind: 'pieces',
      valuationMethod: 'fefo',
      allowExpiredFallback: false,
    });
    assert.equal(expGuardDeplete.actualPiecesDeducted, 0);

    // Simplified PO partial GRN freight pro-rata when po.subtotal === 0
    const sup = await SalonSupplier.create({ tenantId: tid, branchId: 'main', name: 'Loreal Supply' });
    const po = await SalonPurchaseOrder.create({
      tenantId: tid,
      branchId: 'main',
      poNumber: 'PO-SLN-A2-1',
      supplierId: sup._id.toString(),
      supplierName: sup.name,
      status: 'ordered',
      subtotal: 0,
      discountAmount: 0,
      freightCharges: 1000,
      totalAmount: 1000,
      items: [{ productId: wacProd._id.toString(), productName: wacProd.name, sku: wacProd.sku, orderedQty: 10, receivedQty: 0, damagedQty: 0, unitCost: 0, lineTotal: 0 }],
    });
    const grnRes = await httpJson(baseUrl, 'POST', `/api/salon/inventory/purchase-orders/${po._id}/receive`, {
      headers: authHeaders,
      body: {
        items: [{ productId: wacProd._id.toString(), receivedQty: 4, unitCost: 100, gstRate: 0 }],
      },
    });
    assert.equal(grnRes.status, 200);
    // 4/10 ordered * 1000 freight = ₹400 allocated -> ₹100 freight/unit -> landedCostPerPiece = 100 + 100 = 200 (NOT 350!)
    const grnBatches = await SalonInventoryBatch.find({ tenantId: tid, branchId: 'main', purchaseOrderId: po._id.toString() }).lean();
    assert.equal(grnBatches[0].freightPerPiece, 100);
    assert.equal(grnBatches[0].landedCostPerPiece, 200);

    // Manual restock ITC capitalization when gstInputCreditEligible: false
    const itcProd = await SalonProduct.create({
      tenantId: tid,
      branchId: 'main',
      name: 'ITC Prod',
      sku: 'SKU-ITC',
      category: 'Retail',
      price: 200,
      costPrice: 100,
      stockLevel: 0,
      gstRate: 18,
      isActive: true,
    });
    const restockRes = await httpJson(baseUrl, 'PATCH', `/api/salon/products/${itcProd._id}/stock`, {
      headers: authHeaders,
      body: { delta: 5, unitCost: 100, recordExpense: true, reason: 'Cash purchase' },
    });
    assert.equal(restockRes.status, 200);
    const itcBatch: any = await SalonInventoryBatch.findOne({ tenantId: tid, productId: itcProd._id.toString() }).lean();
    assert.equal(itcBatch.landedCostPerPiece, 118); // Non-ITC dealer capitalizes 18% GST into batch cost!
    assert.equal(restockRes.data.expense.amount, 590); // 5 * 118 vendor outlay

    // ── 8. Reports Engine & PDF Rupee Escaping ──────────────────────────────
    console.log('8. Testing Salon report tender grouping, positive audit surplus, COGS & PDF INR...');
    await SalonStockMovement.create({
      tenantId: tid,
      branchId: 'main',
      productId: itcProd._id.toString(),
      productName: itcProd.name,
      sku: itcProd.sku,
      category: 'Retail',
      type: 'audit_adjustment',
      delta: 2,
      previousStock: 5,
      newStock: 7,
      unitCost: 118,
      totalCostImpact: 236, // Positive surplus!
    });
    const report = await generateSalonReport({
      tenantId: tid,
      branchId: 'main',
      businessName: tenant.name,
      scope: 'week',
      roleScope: 'admin',
      wallNow: new Date(Date.now() + 86400_000),
    });
    const revSec = report.sections.find((s) => s.id === 'overview_revenue')!;
    const tenderChart = revSec.charts.find((c) => c.id === 'chart_tenders');
    assert.ok(tenderChart && tenderChart.data.length > 0);
    // Should include UPI / CARD / CASH from $paymentMethod, NOT all 'CASH'
    assert.ok(tenderChart!.data.some((d: any) => d.mode !== 'CASH'));
    const invSec = report.sections.find((s) => s.id === 'inventory')!;
    const invSubMov = invSec.subsections!.find((s) => s.id === 'inv_sub_movements')!;
    const shrinkKpi = invSubMov.kpis.find((k) => k.id === 'mov_shrinkage')!;
    assert.equal(shrinkKpi.currentValue, 0); // Positive audit surplus must NOT become shrinkage loss!

    const pdfBuf = createSimplePdfBuffer({
      tenantId: tid,
      businessName: 'Atelier Salon',
      customerName: 'Ananya',
      customerPhone: '+919820002222',
      documentTitle: 'Tax Invoice',
      referenceNumber: 'INV-SLN-PDF-1',
      date: new Date(),
      items: [{ name: 'Hair Spa (₹1,200)', quantity: 1, rate: 1200, total: 1200 }],
      subtotal: 1200,
      tax: 216,
      grandTotal: 1416,
    });
    const pdfStr = pdfBuf.toString('latin1');
    assert.ok(pdfStr.includes('INR 1,200') || pdfStr.includes('INR 1,416'));

    // ── 9. Wave 1 P0: 4-Way Split on PATCH /status, Refund Appointment Unlock + Customer Sync, Package Redemption Commission & Uncapped Items ──
    console.log('9. Testing Wave 1 P0: PATCH /invoices/:id/status splitDetails, refund unlock/sync, package commission & >40 items...');
    const splitClient = await SalonClient.create({
      tenantId: tid,
      branchId: 'main',
      name: 'Split Wallet Client',
      phone: '+919820007111',
      walletBalance: 500,
    });
    const pendingSplitInvRes = await httpJson(baseUrl, 'POST', '/api/salon/invoices', {
      headers: authHeaders,
      body: {
        clientId: splitClient._id.toString(),
        clientName: splitClient.name,
        clientPhone: splitClient.phone,
        lineItems: [{ itemId: svc._id.toString(), itemType: 'service', name: svc.name, quantity: 1, unitPrice: 1200, totalPrice: 1200, staffId: stylistZeroBase._id.toString(), staffName: stylistZeroBase.name }],
        status: 'pending',
        paymentMethod: 'upi',
      },
    });
    assert.equal(pendingSplitInvRes.status, 201);
    const pendingSplitInvId = pendingSplitInvRes.data.invoice._id;

    const badSumSplit = await httpJson(baseUrl, 'PATCH', `/api/salon/invoices/${pendingSplitInvId}/status`, {
      headers: authHeaders,
      body: {
        status: 'paid',
        paymentMethod: 'split',
        splitDetails: { cash: 100, upi: 100, card: 100, wallet: 0 },
      },
    });
    assert.equal(badSumSplit.status, 400);

    const overWalletSplit = await httpJson(baseUrl, 'PATCH', `/api/salon/invoices/${pendingSplitInvId}/status`, {
      headers: authHeaders,
      body: {
        status: 'paid',
        paymentMethod: 'split',
        splitDetails: { cash: 400, upi: 200, card: 200, wallet: 616 },
      },
    });
    assert.equal(overWalletSplit.status, 400);

    const okSplitPay = await httpJson(baseUrl, 'PATCH', `/api/salon/invoices/${pendingSplitInvId}/status`, {
      headers: authHeaders,
      body: {
        status: 'paid',
        paymentMethod: 'split',
        splitDetails: { cash: 416, upi: 500, card: 200, wallet: 300 },
      },
    });
    assert.equal(okSplitPay.status, 200);
    assert.equal(okSplitPay.data.invoice.paymentMethod, 'split');
    assert.equal(okSplitPay.data.invoice.splitDetails.cash, 416);
    assert.equal(okSplitPay.data.invoice.splitDetails.wallet, 300);
    const splitClientAfter: any = await SalonClient.findOne({ _id: splitClient._id, tenantId: tid }).lean();
    assert.equal(splitClientAfter.walletBalance, 200);

    // Refund appointment invoice & assert SalonAppointment unlock + Customer sync
    const refundApptInvRes = await httpJson(baseUrl, 'PATCH', `/api/salon/invoices/${posApptRes.data.invoice._id}/status`, {
      headers: authHeaders,
      body: { status: 'refunded' },
    });
    assert.equal(refundApptInvRes.status, 200);
    const apptAfterRefund: any = await SalonAppointment.findOne({ _id: appt._id, tenantId: tid }).lean();
    assert.equal(apptAfterRefund.crmRecordedByInvoice, false);
    assert.equal(apptAfterRefund.completionProcessed, false);

    // Package Redemption Commission (prorated vs full_menu vs zero) & >40 uncapped attributedItems
    const pkgMenuSvc = await SalonService.create({
      tenantId: tid,
      branchId: 'main',
      name: 'Keratin Spa Therapy',
      category: svc.category,
      durationMinutes: 60,
      price: 1500,
      isActive: true,
    });
    await SalonAppointment.create({
      tenantId: tid,
      branchId: 'main',
      clientId: idempClient._id.toString(),
      clientName: idempClient.name,
      clientPhone: idempClient.phone,
      serviceId: pkgMenuSvc._id.toString(),
      serviceName: pkgMenuSvc.name,
      serviceCategory: pkgMenuSvc.category,
      stylistId: stylistZeroBase._id.toString(),
      stylistName: stylistZeroBase.name,
      chairNumber: 'Chair 1',
      scheduledTime: new Date(),
      durationMinutes: 60,
      price: 0,
      status: 'completed',
      notes: `Package Redemption: ${pkgTpl.name} (1 left)`,
    });

    // Add 45 distinct invoice line items for stylistZeroBase to verify >40 attributedItems are NOT truncated
    const bulkLineItems = Array.from({ length: 45 }, (_, idx) => ({
      itemId: svc._id.toString(),
      itemType: 'service' as const,
      name: `${svc.name} Bulk #${idx + 1}`,
      category: svc.category,
      quantity: 1,
      unitPrice: 100,
      totalPrice: 100,
      taxInclusive: false,
      netTaxableAmount: 100,
      staffId: stylistZeroBase._id.toString(),
      staffName: stylistZeroBase.name,
      commissionRate: 10,
    }));
    await SalonInvoice.create({
      tenantId: tid,
      branchId: 'main',
      invoiceId: 'INV-SLN-BULK-45',
      clientName: 'Bulk Client',
      clientPhone: '+919820007222',
      lineItems: bulkLineItems,
      subtotal: 4500,
      discountAmount: 0,
      taxPercentage: 18,
      cgstAmount: 405,
      sgstAmount: 405,
      igstAmount: 0,
      totalAmount: 5310,
      paymentMethod: 'cash',
      status: 'paid',
      paidAt: new Date(),
      inventoryDeducted: true,
      crmSettled: true,
    });

    const proratedPay = await reconcileSalonPayrollForMonth({
      tenantId: tid,
      branchId: 'main',
      month: curMonth,
      packageRedemptionCommissionRule: 'prorated',
    });
    const recZeroProrated = proratedPay.records.find((r) => r.staffId === stylistZeroBase._id.toString())!;
    assert.ok(recZeroProrated.attributedItems.length > 40, `Expected >40 items, got ${recZeroProrated.attributedItems.length}`);
    assert.equal(recZeroProrated.attributedItemsTotalCount, recZeroProrated.attributedItems.length);
    const pkgItemProrated = recZeroProrated.attributedItems.find((it) => it.amount === 1000 && it.invoiceId.startsWith('APPT-'));
    assert.ok(pkgItemProrated && pkgItemProrated.commission === 100, 'Expected prorated pkg unit=1000 & comm=100');

    const zeroRulePay = await reconcileSalonPayrollForMonth({
      tenantId: tid,
      branchId: 'main',
      month: curMonth,
      packageRedemptionCommissionRule: 'zero',
    });
    const recZeroNone = zeroRulePay.records.find((r) => r.staffId === stylistZeroBase._id.toString())!;
    assert.ok(recZeroNone.serviceCommissionEarned < recZeroProrated.serviceCommissionEarned);

    const fullMenuPay = await reconcileSalonPayrollForMonth({
      tenantId: tid,
      branchId: 'main',
      month: curMonth,
      packageRedemptionCommissionRule: 'full_menu',
    });
    const recZeroFull = fullMenuPay.records.find((r) => r.staffId === stylistZeroBase._id.toString())!;
    assert.ok(recZeroFull.serviceCommissionEarned > recZeroProrated.serviceCommissionEarned);

    console.log('✅ All Phase A2 Salon Financial Math & Webhook Precision tests passed!');
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await mongoose.disconnect();
    await mongod.stop();
    await disconnectRedis().catch(() => {});
  }
}

run().catch((err) => {
  console.error('❌ testSalonFinancialMath failed:', err);
  process.exit(1);
});
