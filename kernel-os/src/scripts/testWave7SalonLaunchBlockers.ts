import assert from 'node:assert/strict';
import dns from 'node:dns/promises';
import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import axios from 'axios';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';

process.env.THARO_SKIP_AUTO_BOOTSTRAP = 'true';
process.env.JWT_ACCESS_SECRET = 'wave7-launch-access-secret-32b!';
process.env.JWT_REFRESH_SECRET = 'wave7-launch-refresh-secret-32b!';
process.env.PUBLIC_LINK_SECRET = 'wave7-launch-public-link-32byte!';
process.env.CONNECTOR_ENCRYPTION_KEY = 'wave7-launch-connector-key-32b!';
process.env.WEDDING_JWT_SECRET = 'wave7-launch-wedding-secret-32b!';
process.env.BULLMQ_ENABLED = 'false';

import { app } from '../server';
import Tenant from '../core/tenant/Tenant';
import User from '../core/auth/User';
import Membership from '../core/auth/Membership';
import Customer from '../core/messaging/Customer';
import SalonService from '../models/salon/SalonService';
import SalonStaff from '../models/salon/SalonStaff';
import SalonClient from '../models/salon/SalonClient';
import SalonAppointment from '../models/salon/SalonAppointment';
import SalonInvoice from '../models/salon/SalonInvoice';
import SalonExpense from '../models/salon/SalonExpense';
import SalonGiftCard from '../models/salon/SalonGiftCard';
import SalonProduct from '../models/salon/SalonProduct';
import SalonInventoryBatch from '../models/salon/SalonInventoryBatch';
import SalonPackageTemplate from '../models/salon/SalonPackage';
import { SalonFormTemplate } from '../models/salon/SalonDigitalForm';
import { hashPassword, signAccessToken } from '../core/auth/authService';
import { generateTotpCode } from '../core/hq/totpService';
import { signPublicLinkToken } from '../core/security/publicLinkToken';
import { syncProductRollupFromBatches } from '../core/salon/salonInventoryAccounting';
import {
  computeLineItemCommission,
  evaluateClockInPunctuality,
  reconcileSalonPayrollForMonth,
} from '../core/salon/salonStaffPayrollEngine';
import { getIstMonthKey } from '../core/salon/salonHelpers';
import { disconnectRedis } from '../core/resilience/redisClient';

async function httpJson(
  baseUrl: string,
  method: string,
  urlPath: string,
  options: { headers?: Record<string, string>; body?: any } = {}
): Promise<{ status: number; data: any; headers: Headers }> {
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
  return { status: res.status, data, headers: res.headers };
}

async function run() {
  console.log('🧪 Starting Wave 7/8 Salon Launch-Blocker Regression Suite...');
  const mongod = await MongoMemoryServer.create();
  await mongoose.connect(mongod.getUri());

  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address() as any;
  const baseUrl = `http://127.0.0.1:${addr.port}`;

  const createdFiles: string[] = [];

  try {
    const passHash = await hashPassword('SecretPass123!');
    const tenant = await Tenant.create({
      name: 'Noir Atelier Salon',
      slug: 'noir-atelier-w7',
      vertical: 'salon',
      planTier: 'ultra',
      active: true,
      billingStatus: 'active',
      subscriptionStatus: 'active',
      seatLimit: 10,
      channelLimit: 5,
    });
    const tid = tenant._id.toString();

    const [adminUser, agentUser] = await Promise.all([
      User.create({
        name: 'Noir Owner',
        email: 'owner-w7@noir.in',
        passwordHash: passHash,
        tenantId: tenant._id,
        role: 'TENANT_ADMIN',
        isActive: true,
      }),
      User.create({
        name: 'Noir Stylist Agent',
        email: 'agent-w7@noir.in',
        passwordHash: passHash,
        tenantId: tenant._id,
        role: 'AGENT',
        isActive: true,
      }),
    ]);

    await Promise.all([
      Membership.create({
        tenantId: tenant._id,
        userId: adminUser._id,
        role: 'owner',
        legacyRole: 'TENANT_ADMIN',
        status: 'active',
        subEntityId: 'main',
      }),
      Membership.create({
        tenantId: tenant._id,
        userId: agentUser._id,
        role: 'agent',
        legacyRole: 'AGENT',
        status: 'active',
        subEntityId: 'main',
      }),
    ]);

    const adminToken = signAccessToken({
      userId: adminUser._id.toString(),
      email: adminUser.email,
      role: 'TENANT_ADMIN',
      tenantId: tid,
    });
    const agentToken = signAccessToken({
      userId: agentUser._id.toString(),
      email: agentUser.email,
      role: 'AGENT',
      tenantId: tid,
    });

    const adminHeaders = {
      Authorization: `Bearer ${adminToken}`,
      'x-tenant-id': tid,
      'x-branch-id': 'main',
    };
    const agentHeaders = {
      Authorization: `Bearer ${agentToken}`,
      'x-tenant-id': tid,
      'x-branch-id': 'main',
    };

    // -------------------------------------------------------------------------
    // 1. BUG-98: 2FA Re-Auth Guard & Login Challenge Contract
    // -------------------------------------------------------------------------
    console.log('  1. Testing BUG-98 (/2fa/enroll re-auth + /login TOTP challenge)...');
    const enroll1 = await httpJson(baseUrl, 'POST', '/api/auth/2fa/enroll', {
      headers: adminHeaders,
      body: { issuer: 'Noir Salon' },
    });
    assert.equal(enroll1.status, 200);
    const verify1 = await httpJson(baseUrl, 'POST', '/api/auth/2fa/verify', {
      headers: adminHeaders,
      body: { code: generateTotpCode(enroll1.data.secretBase32) },
    });
    assert.equal(verify1.status, 200);
    assert.equal(verify1.data.twoFactorEnabled, true);

    // Overwriting active 2FA without password or OTP must return 403 REAUTH_REQUIRED
    const overwriteDenied = await httpJson(baseUrl, 'POST', '/api/auth/2fa/enroll', {
      headers: adminHeaders,
      body: { issuer: 'Hijacker' },
    });
    assert.equal(overwriteDenied.status, 403);
    assert.equal(overwriteDenied.data.code, 'REAUTH_REQUIRED');

    // Re-enroll with valid currentPassword succeeds
    const overwriteWithPass = await httpJson(baseUrl, 'POST', '/api/auth/2fa/enroll', {
      headers: adminHeaders,
      body: { issuer: 'Noir Salon Rotated', currentPassword: 'SecretPass123!' },
    });
    assert.equal(overwriteWithPass.status, 200);
    const newSecret = overwriteWithPass.data.secretBase32;

    // Login without TOTP returns 401 requires2FA: true (TOTP_REQUIRED)
    const loginNoCode = await httpJson(baseUrl, 'POST', '/api/auth/login', {
      body: { email: adminUser.email, password: 'SecretPass123!' },
    });
    assert.equal(loginNoCode.status, 401);
    assert.equal(loginNoCode.data.requires2FA, true);
    assert.equal(loginNoCode.data.code, 'TOTP_REQUIRED');

    // Login with valid 6-digit TOTP succeeds
    const loginOk = await httpJson(baseUrl, 'POST', '/api/auth/login', {
      body: {
        email: adminUser.email,
        password: 'SecretPass123!',
        totpCode: generateTotpCode(newSecret),
      },
    });
    assert.equal(loginOk.status, 200);
    assert.ok(loginOk.data.accessToken);

    // Disable 2FA cleanly so later flows stay unaffected
    await httpJson(baseUrl, 'POST', '/api/auth/2fa/disable', {
      headers: adminHeaders,
      body: { code: generateTotpCode(newSecret) },
    });

    // -------------------------------------------------------------------------
    // 2. BUG-100 & BUG-78: Schemas Persistence & Client Clear Fields
    // -------------------------------------------------------------------------
    console.log('  2. Testing BUG-100 & BUG-78 (Service GST, Client Milestones/Clear, GiftCard fields)...');
    const svcRes = await httpJson(baseUrl, 'POST', '/api/salon/services', {
      headers: adminHeaders,
      body: {
        name: 'Botanical Haircut',
        category: 'Hair Cut',
        price: 1200,
        gstRate: 5,
        taxInclusive: true,
        hsnSac: '9997',
        commissionRate: 20,
      },
    });
    assert.equal(svcRes.status, 201);
    assert.equal(svcRes.data.service.gstRate, 5);
    assert.equal(svcRes.data.service.taxInclusive, true);
    assert.equal(svcRes.data.service.hsnSac, '9997');

    const cliRes = await httpJson(baseUrl, 'POST', '/api/salon/clients', {
      headers: adminHeaders,
      body: {
        name: 'Tara Nair',
        phone: '+919820771122',
        email: 'tara@example.com',
        dateOfBirth: '1994-05-12',
        anniversaryDate: '2022-11-20',
        referralSource: 'Instagram Reel',
        colorFormulaNotes: '7N + 20vol',
      },
    });
    assert.equal(cliRes.status, 201);
    assert.equal(cliRes.data.client.anniversaryDate, '2022-11-20');
    assert.equal(cliRes.data.client.referralSource, 'Instagram Reel');

    const clientId = cliRes.data.client._id;
    const clearCliRes = await httpJson(baseUrl, 'PUT', `/api/salon/clients/${clientId}`, {
      headers: adminHeaders,
      body: {
        email: '',
        anniversaryDate: null,
        clearFields: ['colorFormulaNotes', 'referralSource'],
      },
    });
    assert.equal(clearCliRes.status, 200);
    assert.equal(clearCliRes.data.client.email, undefined);
    assert.equal(clearCliRes.data.client.anniversaryDate, undefined);
    assert.equal(clearCliRes.data.client.referralSource, undefined);
    assert.equal(clearCliRes.data.client.colorFormulaNotes, undefined);

    const syncedCust: any = await Customer.findOne({ tenantId: tenant._id, phone: '+919820771122' }).lean();
    assert.ok(syncedCust);
    assert.equal(syncedCust.email, undefined, 'Cleared email must clear on synced Customer');

    // -------------------------------------------------------------------------
    // 3. BUG-101: Gift Card + Z-Report Cash Math & liveSummary
    // -------------------------------------------------------------------------
    console.log('  3. Testing BUG-101 (Gift Card cash math + liveSummary vs close)...');
    const shiftOpen = await httpJson(baseUrl, 'POST', '/api/salon/cash-shifts/open', {
      headers: adminHeaders,
      body: { openingCash: 1000 },
    });
    assert.equal(shiftOpen.status, 201);

    // Cash Gift Card (1500) + Complimentary Gift Card (800) -> only 1500 in drawer cash, 0 fake invoices
    const cashGcRes = await httpJson(baseUrl, 'POST', '/api/salon/gift-cards', {
      headers: adminHeaders,
      body: { code: 'CASHGC1500', initialBalance: 1500, paymentMethod: 'cash' },
    });
    assert.equal(cashGcRes.status, 201);
    assert.equal(cashGcRes.data.giftCard.issuedBy, 'owner-w7@noir.in');
    assert.equal(cashGcRes.data.giftCard.paymentMethod, 'cash');

    const compGcRes = await httpJson(baseUrl, 'POST', '/api/salon/gift-cards', {
      headers: adminHeaders,
      body: { code: 'COMPGC800', initialBalance: 800, paymentMethod: 'complimentary' },
    });
    assert.equal(compGcRes.status, 201);
    assert.equal(compGcRes.data.giftCard.paymentMethod, 'complimentary');

    const invCountBefore = await SalonInvoice.countDocuments({ tenantId: tid });
    assert.equal(invCountBefore, 0, 'Gift card issuance must not create duplicate SalonInvoice');

    // Petty cash expense ₹250
    await SalonExpense.create({
      tenantId: tid,
      branchId: 'main',
      expenseId: 'EXP-W7-PETTY',
      title: 'Towel Laundry Cash',
      category: 'Laundry & Towel Service',
      amount: 250,
      paymentMethod: 'cash',
      status: 'paid',
      expenseDate: new Date(),
    });

    // Invoice of ₹2000 paid via ₹1200 Gift Card + ₹800 Cash -> net cash inflow = ₹800
    const cashSplitInv = await httpJson(baseUrl, 'POST', '/api/salon/invoices', {
      headers: adminHeaders,
      body: {
        clientId,
        clientName: 'Tara Nair',
        clientPhone: '+919820771122',
        lineItems: [
          {
            itemType: 'service',
            itemId: svcRes.data.service._id,
            name: 'Botanical Haircut',
            quantity: 1,
            unitPrice: 2000,
            gstRate: 0,
            taxInclusive: true,
          },
        ],
        adminPriceOverride: true,
        applyGst: false,
        taxPercentage: 0,
        paymentMethod: 'cash',
        giftCardCode: 'CASHGC1500',
        giftCardAmount: 1200,
      },
    });
    assert.equal(cashSplitInv.status, 201);

    // Expected cash = 1000 (opening) + 800 (net cash invoice) + 1500 (cash GC sale) - 250 (petty cash) = 3050
    const liveShiftRes = await httpJson(baseUrl, 'GET', '/api/salon/cash-shifts', {
      headers: adminHeaders,
    });
    assert.equal(liveShiftRes.status, 200);
    assert.equal(liveShiftRes.data.liveSummary.cashSales, 800);
    assert.equal(liveShiftRes.data.liveSummary.giftCardCashSales, 1500);
    assert.equal(liveShiftRes.data.liveSummary.pettyCashExpenses, 250);
    assert.equal(liveShiftRes.data.liveSummary.expectedCash, 3050);

    const closeShiftRes = await httpJson(baseUrl, 'POST', '/api/salon/cash-shifts/close', {
      headers: adminHeaders,
      body: { actualCash: 3050 },
    });
    assert.equal(closeShiftRes.status, 200);
    assert.equal(closeShiftRes.data.shift.cashSales, 800);
    assert.equal(closeShiftRes.data.shift.giftCardCashSales, 1500);
    assert.equal(closeShiftRes.data.shift.expectedCash, 3050);
    assert.equal(closeShiftRes.data.shift.variance, 0);

    // -------------------------------------------------------------------------
    // 4. BUG-102 & BUG-05/40/80/81/82: Payroll Refunds, Package, Backbar Qty, IST & Slabs
    // -------------------------------------------------------------------------
    console.log('  4. Testing BUG-102 & BUG-05/40/80/81/82 (Payroll refunds, package, qtyx2 backbar, IST & slabs)...');
    // IST punctuality: 04:30 UTC === 10:00 AM IST -> Late for 09:30 + 15m, Present for 09:45 + 15m
    const tenAmIstUtc = new Date(Date.UTC(2026, 11, 16, 4, 30, 0));
    assert.equal(evaluateClockInPunctuality(tenAmIstUtc, '09:30', 15), 'Late');
    assert.equal(evaluateClockInPunctuality(tenAmIstUtc, '09:45', 15), 'Present');

    // Backbar qty=2 deducts 2x unitLoadCost
    const qty2Comm = computeLineItemCommission({
      lineItem: { itemType: 'service', name: 'Spa Treatment', quantity: 2, totalPrice: 2000 },
      invoice: { subtotal: 2000, discountAmount: 0, taxPercentage: 0 },
      staff: { commissionRate: 20 },
      matchedService: { category: 'Hair Spa', productLoadCost: 150 },
      inventorySettings: {
        commissionBasis: 'net_ex_gst',
        deductBackbarFromServiceCommission: true,
        defaultGstRate: 0,
      },
    });
    // 2000 - (150 * 2) = 1700; 20% = 340
    assert.equal(qty2Comm.commission, 340);

    const stylist = await SalonStaff.create({
      tenantId: tid,
      branchId: 'main',
      name: 'Aria Stylist',
      phone: '+919820773344',
      role: 'Senior Stylist',
      commissionRate: 10,
      salaryBase: 25000,
      isActive: true,
    });

    const pkgTpl = await SalonPackageTemplate.create({
      tenantId: tid,
      branchId: 'main',
      name: 'Silk Ritual 4x',
      price: 4000,
      originalValue: 6000,
      sessionsCount: 4,
      validityDays: 90,
    });

    // Enable tiered slab (minRevenue: 2000 -> 25% rate)
    await Tenant.updateOne(
      { _id: tenant._id },
      {
        $set: {
          'settings.salonPolicy.tieredSlabs': [{ minRevenue: 2000, rate: 25 }],
          'settings.salonPolicy.packageRedemptionCommissionRule': 'prorated',
        },
      }
    );

    const slotFuture = new Date(Date.now() + 2 * 86400000);
    // Refunded visit: appointment stays completed after invoice refund -> must pay 0 commission
    const refundedAppt = await SalonAppointment.create({
      tenantId: tid,
      branchId: 'main',
      clientId,
      clientName: 'Tara Nair',
      clientPhone: '+919820771122',
      serviceId: svcRes.data.service._id,
      serviceName: 'Botanical Haircut',
      stylistId: stylist._id.toString(),
      stylistName: stylist.name,
      chairNumber: 'Station 1',
      scheduledTime: new Date(),
      durationMinutes: 45,
      price: 1200,
      status: 'completed',
    });
    await SalonInvoice.create({
      tenantId: tid,
      branchId: 'main',
      invoiceId: 'INV-REFUND-W7',
      appointmentId: refundedAppt._id.toString(),
      clientId,
      clientName: 'Tara Nair',
      clientPhone: '+919820771122',
      lineItems: [
        {
          itemType: 'service',
          itemId: svcRes.data.service._id,
          name: 'Botanical Haircut',
          staffId: stylist._id.toString(),
          staffName: stylist.name,
          quantity: 1,
          unitPrice: 1200,
          totalPrice: 1200,
        },
      ],
      subtotal: 1200,
      discountAmount: 0,
      taxPercentage: 0,
      cgstAmount: 0,
      sgstAmount: 0,
      igstAmount: 0,
      totalAmount: 1200,
      paymentMethod: 'upi',
      status: 'refunded',
    });

    // Multi-service appointment with Package Redemption (prorated 4000/4 = 1000) + paid service invoice (1500) => completedServiceRevenue = 2500 -> triggers 25% slab (625)
    await SalonAppointment.create({
      tenantId: tid,
      branchId: 'main',
      clientId,
      clientName: 'Tara Nair',
      clientPhone: '+919820771122',
      serviceName: 'Silk Session',
      stylistId: stylist._id.toString(),
      stylistName: stylist.name,
      chairNumber: 'Station 1',
      scheduledTime: new Date(),
      durationMinutes: 45,
      price: 0,
      notes: 'Package Redemption: Silk Ritual 4x (Remaining: 3)',
      status: 'completed',
      services: [
        {
          serviceName: 'Silk Session',
          stylistId: stylist._id.toString(),
          stylistName: stylist.name,
          chairNumber: 'Station 1',
          durationMinutes: 45,
          bufferMinutes: 0,
          price: 0,
        },
      ],
    });
    // Upfront package sale ₹5000 (commission 10% = 500) + service ₹1500 (slab checks completedServiceRevenue = 1000 + 1500 = 2500 >= 2000)
    await SalonInvoice.create({
      tenantId: tid,
      branchId: 'main',
      invoiceId: 'INV-SLAB-W7',
      clientId,
      clientName: 'Tara Nair',
      clientPhone: '+919820771122',
      lineItems: [
        {
          itemType: 'package',
          itemId: pkgTpl._id.toString(),
          name: 'Silk Ritual 4x',
          staffId: stylist._id.toString(),
          staffName: stylist.name,
          quantity: 1,
          unitPrice: 5000,
          totalPrice: 5000,
        },
        {
          itemType: 'service',
          itemId: svcRes.data.service._id,
          name: 'Botanical Haircut',
          staffId: stylist._id.toString(),
          staffName: stylist.name,
          quantity: 1,
          unitPrice: 1500,
          totalPrice: 1500,
        },
      ],
      subtotal: 6500,
      discountAmount: 0,
      taxPercentage: 0,
      cgstAmount: 0,
      sgstAmount: 0,
      igstAmount: 0,
      totalAmount: 6500,
      paymentMethod: 'upi',
      status: 'paid',
      paidAt: new Date(),
    });

    const payrollRes = await reconcileSalonPayrollForMonth({
      tenantId: tid,
      branchId: 'main',
      month: getIstMonthKey(new Date()),
    });
    const ariaSlip: any = payrollRes.records.find((p: any) => String(p.staffId) === stylist._id.toString());
    assert.ok(ariaSlip);
    // Performed services: Silk Session (1000) + Botanical Haircut (1500) = 2500 -> 25% = 625; Upfront package 5000 * 10% = 500 -> total serviceCommissionEarned = 1125; refundedAppt excluded!
    assert.equal(ariaSlip.serviceCommissionEarned, 1125);
    const attrSum = (ariaSlip.attributedItems || []).reduce((s: number, it: any) => s + Number(it.commission || 0), 0);
    assert.equal(attrSum, ariaSlip.serviceCommissionEarned, 'Attributed line commissions must sum to serviceCommissionEarned');
    assert.equal((await SalonAppointment.findOne({ _id: refundedAppt._id, tenantId: tid }).lean() as any).status, 'completed');

    // -------------------------------------------------------------------------
    // 5. BUG-103: Atomic Two-Phase Multi-SKU Stock Transfer
    // -------------------------------------------------------------------------
    console.log('  5. Testing BUG-103 (Atomic preflight blocks partial transfer)...');
    const [prodA, prodB] = await Promise.all([
      SalonProduct.create({
        tenantId: tid,
        branchId: 'main',
        name: 'Kerastase Shampoo',
        category: 'Retail',
        sku: 'KER-SH-01',
        stockLevel: 10,
        lowStockThreshold: 2,
        unitOfMeasure: 'bottle',
        price: 2400,
        costPrice: 1200,
        isActive: true,
      }),
      SalonProduct.create({
        tenantId: tid,
        branchId: 'main',
        name: 'Kerastase Mask',
        category: 'Retail',
        sku: 'KER-MK-02',
        stockLevel: 2,
        lowStockThreshold: 1,
        unitOfMeasure: 'bottle',
        price: 3200,
        costPrice: 1600,
        isActive: true,
      }),
    ]);
    await Promise.all([
      SalonInventoryBatch.create({
        tenantId: tid,
        branchId: 'main',
        productId: prodA._id.toString(),
        sku: prodA.sku,
        batchNumber: 'LOT-A-10',
        totalPieces: 10,
        remainingPieces: 10,
        status: 'active',
      }),
      SalonInventoryBatch.create({
        tenantId: tid,
        branchId: 'main',
        productId: prodB._id.toString(),
        sku: prodB.sku,
        batchNumber: 'LOT-B-2',
        totalPieces: 2,
        remainingPieces: 2,
        status: 'active',
      }),
    ]);
    await Promise.all([
      syncProductRollupFromBatches(prodA._id.toString(), tid, 'main'),
      syncProductRollupFromBatches(prodB._id.toString(), tid, 'main'),
    ]);

    const failedAtomicTransfer = await httpJson(baseUrl, 'POST', '/api/salon/inventory/transfers', {
      headers: adminHeaders,
      body: {
        fromBranchId: 'main',
        toBranchId: 'bandra',
        items: [
          { productId: prodA._id.toString(), quantity: 4 },
          { productId: prodB._id.toString(), quantity: 5 }, // exceeds 2 available
        ],
      },
    });
    assert.equal(failedAtomicTransfer.status, 409);
    const prodAAfter: any = await SalonProduct.findOne({ _id: prodA._id, tenantId: tid }).lean();
    assert.equal(prodAAfter.stockLevel, 10, 'Item #1 stock must remain 100% untouched when item #2 fails preflight');

    // -------------------------------------------------------------------------
    // 6. BUG-99, BUG-83, BUG-105, BUG-106, BUG-108, BUG-110 (Consent)
    // -------------------------------------------------------------------------
    console.log('  6. Testing BUG-99, BUG-83, BUG-105, BUG-106, BUG-108 & BUG-110 consent...');
    await Tenant.updateOne(
      { _id: tenant._id },
      {
        $set: {
          'settings.salonPolicy.pointsEarnPer100Inr': 5,
          'settings.salonPolicy.commissionBasis': 'gross',
          'settings.salonPolicy.selfBookMinLeadMinutes': 120,
          'settings.salonPolicy.requireConsentForChemical': true,
          'ecosystemConnectors.googleReviews': { reviewUrl: '' },
        },
      }
    );

    const settingsCheck = await httpJson(baseUrl, 'GET', `/api/tenants/${tenant.slug}/settings`, {
      headers: adminHeaders,
    });
    assert.equal(settingsCheck.status, 200);
    assert.ok(Array.isArray(settingsCheck.data.unimplementedSalonPolicyKeys));
    assert.ok(settingsCheck.data.unimplementedSalonPolicyKeys.includes('maskCustomerPhoneForNonAdmin'));

    // GET /clients must keep returning unmasked phones
    const clientsList = await httpJson(baseUrl, 'GET', '/api/salon/clients', {
      headers: agentHeaders,
    });
    assert.equal(clientsList.status, 200);
    const listedTara = clientsList.data.clients.find((c: any) => c._id === clientId);
    assert.equal(listedTara.phone, '+919820771122', 'Salon GET /clients must remain unmasked');

    // Custom pointsEarnPer100Inr = 5 -> 400 invoice = 20 points
    const ptsClientBefore: any = await SalonClient.findOne({ _id: clientId, tenantId: tid }).lean();
    const ptsBefore = Number(ptsClientBefore?.loyaltyPoints || 0);
    const ptsInv = await httpJson(baseUrl, 'POST', '/api/salon/invoices', {
      headers: adminHeaders,
      body: {
        clientId,
        clientName: 'Tara Nair',
        clientPhone: '+919820771122',
        lineItems: [
          {
            itemType: 'service',
            itemId: svcRes.data.service._id,
            name: 'Botanical Haircut',
            quantity: 1,
            unitPrice: 400,
            gstRate: 0,
          },
        ],
        adminPriceOverride: true,
        applyGst: false,
        taxPercentage: 0,
        paymentMethod: 'upi',
      },
    });
    assert.equal(ptsInv.status, 201);
    const ptsClientAfter: any = await SalonClient.findOne({ _id: clientId, tenantId: tid }).lean();
    assert.equal(Number(ptsClientAfter.loyaltyPoints), ptsBefore + 20, '5 pts/₹100 must award 20 pts on ₹400');

    // selfBookMinLeadMinutes rejection (< 120 mins from now)
    const tooSoonRes = await httpJson(baseUrl, 'POST', '/api/salon/public/book', {
      body: {
        slug: tenant.slug,
        clientName: 'Soon Client',
        clientPhone: '+919820779900',
        serviceId: svcRes.data.service._id,
        scheduledTime: new Date(Date.now() + 20 * 60000).toISOString(),
      },
    });
    assert.equal(tooSoonRes.status, 400);
    assert.equal(tooSoonRes.data.code, 'MIN_LEAD_TIME');

    // BUG-83: default form submit without tenantSlug -> 400 TENANT_SLUG_REQUIRED
    const defForm = await SalonFormTemplate.create({
      tenantId: 'default',
      branchId: 'main',
      title: 'Default Chemical Patch Test',
      category: 'Chemical & Color',
      fields: [{ id: 'q1', label: 'Any allergy?', type: 'boolean', isAllergyTrigger: true }],
    });
    const defToken = signPublicLinkToken({ scope: 'salon_form', resourceId: defForm._id.toString() });
    const missingSlugFormRes = await httpJson(
      baseUrl,
      'POST',
      `/api/salon/public/forms/${defForm._id}/submit?token=${encodeURIComponent(defToken)}`,
      {
        body: {
          clientName: 'Tara Nair',
          clientPhone: '+919820771122',
          signatureData: 'data:image/png;base64,SIG',
          answers: { q1: 'no' },
        },
      }
    );
    assert.equal(missingSlugFormRes.status, 400);
    assert.equal(missingSlugFormRes.data.code, 'TENANT_SLUG_REQUIRED');

    // BUG-105: Authenticated local vault/receipt read handler
    const vaultDir = path.resolve(process.cwd(), 'uploads', 'salon-client-vault');
    await fs.mkdir(vaultDir, { recursive: true });
    const testVaultFile = path.join(vaultDir, 'w7-vault-sample.txt');
    await fs.writeFile(testVaultFile, 'vault-ok');
    createdFiles.push(testVaultFile);
    const vaultReadRes = await fetch(`${baseUrl}/api/salon/clients/vault-files/w7-vault-sample.txt`, {
      headers: adminHeaders,
    });
    assert.equal(vaultReadRes.status, 200);
    assert.equal(await vaultReadRes.text(), 'vault-ok');

    // BUG-106: Unsigned /confirm-staged -> 410, and Pipo /command ignores caller vertical spoofing
    const stagedGone = await httpJson(baseUrl, 'POST', '/api/pipo/confirm-staged', {
      headers: adminHeaders,
      body: { templateName: 'hello_world', phone: '+919820771122' },
    });
    assert.equal(stagedGone.status, 410);
    assert.equal(stagedGone.data.errorCode, 'DEPRECATED_USE_SIGNED_STAGED_ACTION');

    const pipoSpoofRes = await httpJson(baseUrl, 'POST', '/api/pipo/command', {
      headers: { ...adminHeaders, 'x-vertical': 'broker_os' },
      body: { transcript: 'Open salon schedule', vertical: 'broker_os' },
    });
    assert.notEqual(pipoSpoofRes.status, 500);
    assert.notEqual(pipoSpoofRes.data?.vertical, 'broker_os');

    // BUG-108: Google Sheets non-200 returns 502 { ok: false }
    const origDnsLookup = dns.lookup;
    const origAxiosRequest = axios.request;
    try {
      (dns as any).lookup = async (hostname: string, opts?: any) => {
        if (hostname === 'script.google.com') {
          if (opts && typeof opts === 'object' && opts.all) {
            return [{ address: '93.184.216.34', family: 4 }];
          }
          return { address: '93.184.216.34', family: 4 };
        }
        return (origDnsLookup as any).call(dns, hostname, opts);
      };
      (axios as any).request = async (cfg: any) => {
        if (String(cfg?.url || '').includes('script.google.com')) {
          return { status: 500, data: 'Internal Script Error', headers: {} };
        }
        return (origAxiosRequest as any).call(axios, cfg);
      };
      await Tenant.updateOne(
        { _id: tenant._id },
        {
          $set: {
            'ecosystemConnectors.googleSheets.webhookUrl': 'https://script.google.com/macros/s/test-non-200/exec',
          },
        }
      );
      const gsTestRes = await httpJson(baseUrl, 'POST', '/api/connectors/ecosystem/google-sheets/test', {
        headers: adminHeaders,
        body: {},
      });
      assert.equal(gsTestRes.status, 502);
      assert.equal(gsTestRes.data.ok, false);
    } finally {
      (dns as any).lookup = origDnsLookup;
      (axios as any).request = origAxiosRequest;
    }

    // BUG-110: Multi-service chemical consent check on Service #2
    const chemBookRes = await httpJson(baseUrl, 'POST', '/api/salon/appointments', {
      headers: adminHeaders,
      body: {
        clientId,
        clientName: 'Tara Nair',
        clientPhone: '+919820771122',
        serviceId: svcRes.data.service._id,
        serviceName: 'Botanical Haircut',
        serviceCategory: 'Hair Cut',
        stylistId: stylist._id.toString(),
        stylistName: stylist.name,
        scheduledTime: slotFuture.toISOString(),
        durationMinutes: 60,
        allowHolidayOverride: true,
        services: [
          {
            serviceId: svcRes.data.service._id,
            serviceName: 'Botanical Haircut',
            category: 'Hair Cut',
            stylistId: stylist._id.toString(),
            stylistName: stylist.name,
            durationMinutes: 30,
            price: 1200,
          },
          {
            serviceName: 'Global Hair Color & Balayage',
            category: 'Color',
            stylistId: stylist._id.toString(),
            stylistName: stylist.name,
            durationMinutes: 60,
            price: 4500,
          },
        ],
      },
    });
    assert.equal(chemBookRes.status, 409);
    assert.equal(chemBookRes.data.code, 'CHEMICAL_CONSENT_REQUIRED');

    console.log('✅ All Wave 7/8 Salon Launch-Blocker Assertions PASSED cleanly!');
  } finally {
    await Promise.all(createdFiles.map((f) => fs.unlink(f).catch(() => {})));
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await disconnectRedis().catch(() => {});
    await mongoose.disconnect();
    await mongod.stop();
  }
}

run().catch((err) => {
  console.error('❌ Wave 7/8 Salon Launch-Blocker Suite Failed:', err);
  process.exit(1);
});
