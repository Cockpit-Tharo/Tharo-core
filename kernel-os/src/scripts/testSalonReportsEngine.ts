import assert from 'node:assert/strict';
import http from 'node:http';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';

process.env.THARO_SKIP_AUTO_BOOTSTRAP = 'true';
process.env.JWT_ACCESS_SECRET = 'salon-reports-test-jwt-access-32!!';
process.env.JWT_REFRESH_SECRET = 'salon-reports-test-jwt-refresh-32!';
process.env.PUBLIC_LINK_SECRET = 'salon-reports-test-public-link-32!';
process.env.CONNECTOR_ENCRYPTION_KEY = 'salon-reports-test-connector-32!';
process.env.WEDDING_JWT_SECRET = 'salon-reports-test-wedding-secret!';
process.env.BULLMQ_ENABLED = 'false';

import { app } from '../server';
import Tenant from '../core/tenant/Tenant';
import User from '../core/auth/User';
import UserSession from '../core/auth/UserSession';
import Membership from '../core/auth/Membership';
import SalonStaff from '../models/salon/SalonStaff';
import SalonInvoice from '../models/salon/SalonInvoice';
import SalonAppointment from '../models/salon/SalonAppointment';
import SalonWaitlist from '../models/salon/SalonWaitlist';
import SalonExpense from '../models/salon/SalonExpense';
import SalonPayroll from '../models/salon/SalonPayroll';
import SalonProduct from '../models/salon/SalonProduct';
import SalonStockMovement from '../models/salon/SalonStockMovement';
import SalonPurchaseOrder from '../models/salon/SalonPurchaseOrder';
import SalonStockAudit from '../models/salon/SalonStockAudit';
import { hashPassword, signAccessToken } from '../core/auth/authService';
import { disconnectRedis } from '../core/resilience/redisClient';
import { invalidateSalonReportCache } from '../core/salon/salonReportService';

async function httpGet(
  baseUrl: string,
  path: string,
  headers: Record<string, string> = {}
): Promise<{ status: number; data: any }> {
  const res = await fetch(`${baseUrl}${path}`, { method: 'GET', headers });
  let data: any = null;
  try {
    data = await res.json();
  } catch {
    data = null;
  }
  return { status: res.status, data };
}

function istMiddayDaysAgo(daysAgo: number): Date {
  const istOffsetMs = 330 * 60 * 1000;
  const nowIst = new Date(Date.now() + istOffsetMs);
  const utcMidday = Date.UTC(
    nowIst.getUTCFullYear(),
    nowIst.getUTCMonth(),
    nowIst.getUTCDate() - daysAgo,
    12,
    0,
    0,
    0
  );
  return new Date(utcMidday - istOffsetMs);
}

function currentAndPriorMonthKeys(): { curMonth: string; prevMonth: string } {
  const istOffsetMs = 330 * 60 * 1000;
  const d = new Date(Date.now() + istOffsetMs);
  const curMonth = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
  const prevD = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - 1, 15));
  const prevMonth = `${prevD.getUTCFullYear()}-${String(prevD.getUTCMonth() + 1).padStart(2, '0')}`;
  return { curMonth, prevMonth };
}

async function run() {
  console.log('🧪 Starting Salon OS Consolidated Period Reports Engine Tests...');

  const mongod = await MongoMemoryServer.create();
  await mongoose.connect(mongod.getUri());
  await Promise.all([
    Tenant.syncIndexes(),
    User.syncIndexes(),
    UserSession.syncIndexes(),
    Membership.syncIndexes(),
  ]);

  const server = await new Promise<http.Server>((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  const baseUrl = `http://127.0.0.1:${(server.address() as { port: number }).port}`;

  try {
    const pwHash = await hashPassword('Pass@1234!');
    const nowMs = Date.now();

    const adminId = new mongoose.Types.ObjectId();
    const managerId = new mongoose.Types.ObjectId();
    const stylistId = new mongoose.Types.ObjectId();
    const viewerId = new mongoose.Types.ObjectId();

    const tenant = await Tenant.create({
      name: 'Velvet Scissors Studio',
      slug: `velvet-rep-${nowMs}`,
      vertical: 'salon',
      planTier: 'ultra',
      billingStatus: 'active',
      subscriptionStatus: 'active',
    });
    const tid = String(tenant._id);

    await User.create([
      { _id: adminId, tenantId: tenant._id, name: 'Super Owner', email: `admin-${nowMs}@velvet.test`, passwordHash: pwHash, role: 'TENANT_ADMIN', isActive: true },
      { _id: managerId, tenantId: tenant._id, name: 'Kochi Manager', email: `mgr-${nowMs}@velvet.test`, passwordHash: pwHash, role: 'AGENT', isActive: true },
      { _id: stylistId, tenantId: tenant._id, name: 'Junior Stylist', email: `stylist-${nowMs}@velvet.test`, passwordHash: pwHash, role: 'AGENT', isActive: true },
      { _id: viewerId, tenantId: tenant._id, name: 'Audit Viewer', email: `viewer-${nowMs}@velvet.test`, passwordHash: pwHash, role: 'VIEWER', isActive: true },
    ]);

    await Membership.create([
      { userId: adminId, tenantId: tenant._id, role: 'owner', status: 'active' },
      { userId: managerId, tenantId: tenant._id, role: 'manager', status: 'active' },
      { userId: stylistId, tenantId: tenant._id, role: 'sales_rep', status: 'active' },
      { userId: viewerId, tenantId: tenant._id, role: 'viewer', status: 'active' },
    ]);

    // Branch lock Kochi manager strictly to branch_sal_kochi
    await SalonStaff.create([
      {
        tenantId: tid,
        branchId: 'branch_sal_kochi',
        name: 'Kochi Manager',
        phone: '+919820000011',
        email: `mgr-${nowMs}@velvet.test`,
        roleId: 'role_salon_manager',
        roleName: 'Branch Manager',
        isActive: true,
      },
      {
        tenantId: tid,
        branchId: 'main',
        name: 'Junior Stylist',
        phone: '+919820000012',
        email: `stylist-${nowMs}@velvet.test`,
        roleId: 'role_stylist',
        roleName: 'Stylist',
        isActive: true,
      },
    ]);

    const adminSid = `sid_adm_${nowMs}`;
    const mgrSid = `sid_mgr_${nowMs}`;
    const stySid = `sid_sty_${nowMs}`;
    const vwSid = `sid_vw_${nowMs}`;
    await UserSession.create([
      { userId: adminId, tenantId: tenant._id, sid: adminSid, isRevoked: false, expiresAt: new Date(nowMs + 86400_000) },
      { userId: managerId, tenantId: tenant._id, sid: mgrSid, isRevoked: false, expiresAt: new Date(nowMs + 86400_000) },
      { userId: stylistId, tenantId: tenant._id, sid: stySid, isRevoked: false, expiresAt: new Date(nowMs + 86400_000) },
      { userId: viewerId, tenantId: tenant._id, sid: vwSid, isRevoked: false, expiresAt: new Date(nowMs + 86400_000) },
    ]);

    const adminToken = signAccessToken({ userId: String(adminId), email: `admin-${nowMs}@velvet.test`, tenantId: tid, role: 'TENANT_ADMIN', sid: adminSid });
    const mgrToken = signAccessToken({ userId: String(managerId), email: `mgr-${nowMs}@velvet.test`, tenantId: tid, role: 'AGENT', sid: mgrSid });
    const styToken = signAccessToken({ userId: String(stylistId), email: `stylist-${nowMs}@velvet.test`, tenantId: tid, role: 'AGENT', sid: stySid });
    const vwToken = signAccessToken({ userId: String(viewerId), email: `viewer-${nowMs}@velvet.test`, tenantId: tid, role: 'VIEWER', sid: vwSid });

    // Seed Invoices:
    // - Current 7d (yesterday = T-1, T-3): 2 paid bills = 10,000 total
    // - Previous 7d (T-10): 1 paid bill = 5,000 total
    // - Draft & Cancelled inside T-2 (MUST BE EXCLUDED)
    // - Today (T-0): paid bill = 99,999 (MUST BE EXCLUDED from yesterday-anchored Weekly report)
    const todayDate = istMiddayDaysAgo(0);
    const yesterdayDate = istMiddayDaysAgo(1);
    const threeDaysAgo = istMiddayDaysAgo(3);
    const tenDaysAgo = istMiddayDaysAgo(10);

    await SalonInvoice.create([
      { tenantId: tid, branchId: 'main', invoiceId: `INV-T-${nowMs}`, clientName: 'Today Client', clientPhone: '+919800000000', subtotal: 99999, totalAmount: 99999, status: 'paid', paymentMode: 'upi', paidAt: todayDate, items: [] },
      { tenantId: tid, branchId: 'main', invoiceId: `INV-C1-${nowMs}`, clientName: 'Meera', clientPhone: '+919800000001', subtotal: 5000, cgstAmount: 450, sgstAmount: 450, totalAmount: 6000, status: 'paid', paymentMode: 'upi', paidAt: yesterdayDate, items: [] },
      { tenantId: tid, branchId: 'main', invoiceId: `INV-C2-${nowMs}`, clientName: 'Diya', clientPhone: '+919800000002', subtotal: 3500, cgstAmount: 250, sgstAmount: 250, totalAmount: 4000, status: 'paid', paymentMode: 'card', paidAt: threeDaysAgo, items: [] },
      { tenantId: tid, branchId: 'main', invoiceId: `INV-DR-${nowMs}`, clientName: 'Draft Guest', clientPhone: '+919800000003', subtotal: 8888, totalAmount: 8888, status: 'draft', paymentMode: 'cash', createdAt: yesterdayDate, items: [] },
      { tenantId: tid, branchId: 'main', invoiceId: `INV-P1-${nowMs}`, clientName: 'Rohan', clientPhone: '+919800000004', subtotal: 4200, cgstAmount: 400, sgstAmount: 400, totalAmount: 5000, status: 'paid', paymentMode: 'cash', paidAt: tenDaysAgo, items: [] },
    ]);

    // Seed Appointments & Waitlist
    await SalonAppointment.create([
      { tenantId: tid, branchId: 'main', clientName: 'Meera', clientPhone: '+919800000001', serviceName: 'Keratin Spa', stylistName: 'Zoya', chairNumber: 'Chair 1', scheduledTime: yesterdayDate, durationMinutes: 60, price: 6000, status: 'completed' },
      { tenantId: tid, branchId: 'main', clientName: 'Tara', clientPhone: '+919800000005', serviceName: 'Balayage', stylistName: 'Zoya', chairNumber: 'Chair 2', scheduledTime: threeDaysAgo, durationMinutes: 90, price: 4500, status: 'no_show' },
      { tenantId: tid, branchId: 'main', clientName: 'Rohan', clientPhone: '+919800000004', serviceName: 'Keratin Spa', stylistName: 'Zoya', chairNumber: 'Chair 1', scheduledTime: tenDaysAgo, durationMinutes: 60, price: 5000, status: 'completed' },
    ]);
    await SalonWaitlist.create({
      tenantId: tid,
      branchId: 'main',
      clientName: 'Walkin Priya',
      clientPhone: '+919800000009',
      requestedDate: '2026-12-10',
      status: 'Booked',
      createdAt: yesterdayDate,
    });

    // Seed Expenses & Inventory Asset PO Expense + Movements
    await SalonExpense.create([
      { tenantId: tid, branchId: 'main', expenseId: `EXP-1-${nowMs}`, title: 'Salon Rent', category: 'Rent & Lease', amount: 2500, paymentMethod: 'bank_transfer', status: 'paid', expenseDate: threeDaysAgo },
      { tenantId: tid, branchId: 'main', expenseId: `EXP-2-${nowMs}`, title: 'PO Inventory Purchase', category: 'Salon Supplies & Products', amount: 3000, paymentMethod: 'bank_transfer', status: 'paid', purchaseOrderId: 'po_1', expenseDate: yesterdayDate },
      { tenantId: tid, branchId: 'main', expenseId: `EXP-3-${nowMs}`, title: 'Prior Electricity', category: 'Utilities & Electricity', amount: 2000, paymentMethod: 'upi', status: 'paid', expenseDate: tenDaysAgo },
    ]);

    const { curMonth, prevMonth } = currentAndPriorMonthKeys();
    await SalonPayroll.create([
      { tenantId: tid, branchId: 'main', staffId: 'st1', staffName: 'Zoya', role: 'Stylist', month: curMonth, salaryBase: 25000, serviceCommissionEarned: 4500, netPayable: 29500, status: 'paid', paymentMode: 'NEFT/IMPS' },
      { tenantId: tid, branchId: 'main', staffId: 'st1', staffName: 'Zoya', role: 'Stylist', month: prevMonth, salaryBase: 25000, serviceCommissionEarned: 3000, netPayable: 28000, status: 'paid', paymentMode: 'NEFT/IMPS' },
    ]);

    // Inventory snapshot + movements + PO + Audit
    const prod = await SalonProduct.create({
      tenantId: tid,
      branchId: 'main',
      name: 'Olaplex No.3',
      sku: `OLA-${nowMs}`,
      category: 'Retail',
      costPrice: 1000,
      sellingPrice: 1500,
      price: 1500,
      stockLevel: 3,
      lowStockThreshold: 5,
    });
    await SalonStockMovement.create([
      { tenantId: tid, branchId: 'main', productId: prod._id, productName: prod.name, sku: prod.sku, category: 'Retail', type: 'pos_sale', delta: -1, previousStock: 4, newStock: 3, unitCost: 1000, totalCostImpact: 1000, reason: 'POS Checkout', createdAt: yesterdayDate },
      { tenantId: tid, branchId: 'main', productId: prod._id, productName: prod.name, sku: prod.sku, category: 'Retail', type: 'grn_receipt', delta: 4, previousStock: 0, newStock: 4, unitCost: 1000, totalCostImpact: 4000, reason: 'GRN Receive', createdAt: threeDaysAgo },
      { tenantId: tid, branchId: 'main', productId: prod._id, productName: prod.name, sku: prod.sku, category: 'Retail', type: 'pos_sale', delta: -1, previousStock: 2, newStock: 1, unitCost: 1000, totalCostImpact: 1000, reason: 'Prior sale', createdAt: tenDaysAgo },
    ]);
    await SalonPurchaseOrder.create({
      tenantId: tid,
      branchId: 'main',
      poNumber: `PO-${nowMs}`,
      supplierName: 'Beauty Hub',
      totalAmount: 4000,
      status: 'ordered',
      createdAt: yesterdayDate,
      items: [],
    });
    await SalonStockAudit.create({
      tenantId: tid,
      branchId: 'main',
      auditCode: `AUD-${nowMs}`,
      status: 'completed',
      totalVarianceUnits: -1,
      totalVarianceValue: 1000,
      completedAt: yesterdayDate,
    });

    // Test 1: Day scope rejected (400) & Unauthenticated rejected (401)
    const unauth = await httpGet(baseUrl, '/api/salon/reports/summary?scope=week');
    assert.equal(unauth.status, 401);

    const dayRes = await httpGet(baseUrl, '/api/salon/reports/summary?scope=day', {
      Authorization: `Bearer ${adminToken}`,
    });
    assert.equal(dayRes.status, 400, 'Day scope must not allow reporting');

    // Test 2: Junior Stylist (AGENT) & VIEWER denied (403 REPORT_ACCESS_DENIED)
    const styRes = await httpGet(baseUrl, '/api/salon/reports/summary?scope=week', {
      Authorization: `Bearer ${styToken}`,
    });
    assert.equal(styRes.status, 403);
    assert.equal(styRes.data.code, 'REPORT_ACCESS_DENIED');

    const vwRes = await httpGet(baseUrl, '/api/salon/reports/summary?scope=week', {
      Authorization: `Bearer ${vwToken}`,
    });
    assert.equal(vwRes.status, 403);
    assert.equal(vwRes.data.code, 'REPORT_ACCESS_DENIED');

    // Test 3: Kochi Manager blocked from querying 'main' (403 BRANCH_ACCESS_DENIED), allowed on own branch
    const mgrCrossBranch = await httpGet(baseUrl, '/api/salon/reports/summary?scope=week&branchId=main', {
      Authorization: `Bearer ${mgrToken}`,
      'x-branch-id': 'main',
    });
    assert.equal(mgrCrossBranch.status, 403);
    assert.equal(mgrCrossBranch.data.code, 'BRANCH_ACCESS_DENIED');

    const mgrOwnBranch = await httpGet(baseUrl, '/api/salon/reports/summary?scope=week&branchId=branch_sal_kochi', {
      Authorization: `Bearer ${mgrToken}`,
      'x-branch-id': 'branch_sal_kochi',
    });
    assert.equal(mgrOwnBranch.status, 200);
    assert.equal(mgrOwnBranch.data.report.branchId, 'branch_sal_kochi');

    // Test 4: Consolidated Admin Weekly Report accuracy (excludes Today's 99,999 & Draft's 8,888, non-double-counted Net Profit)
    const weekRes = await httpGet(baseUrl, '/api/salon/reports/summary?scope=week&branchId=main', {
      Authorization: `Bearer ${adminToken}`,
      'x-branch-id': 'main',
    });
    assert.equal(weekRes.status, 200);
    const report = weekRes.data.report;
    assert.equal(report.scope, 'week');
    assert.equal(report.sections.length, 5);

    const revSec = report.sections.find((s: any) => s.id === 'overview_revenue');
    const revKpi = revSec.kpis.find((k: any) => k.id === 'rev_settled');
    assert.equal(revKpi.currentValue, 10000, 'Must include 6000 + 4000 and exclude Today 99999 & Draft 8888');
    assert.equal(revKpi.previousValue, 5000);
    assert.equal(revKpi.deltaPct, 100);
    const gstKpi = revSec.kpis.find((k: any) => k.id === 'rev_gst');
    assert.equal(gstKpi.currentValue, 1400);

    // Effective OpEx = (Expenses 5500 - InvAssetPO 3000) + MovCOGS (1000) = 3500 -> Net Profit = 6500
    const profitKpi = revSec.kpis.find((k: any) => k.id === 'rev_net_profit');
    assert.equal(profitKpi.currentValue, 6500, 'Must avoid double-counting PO asset expense against COGS');

    // Verify strictly factual narratives (zero prescriptive "you should")
    for (const sec of report.sections) {
      for (const line of sec.narratives) {
        assert.equal(line.includes('NaN'), false);
        assert.equal(line.includes('Infinity'), false);
        assert.equal(/you should|recommend/i.test(line), false);
      }
    }

    // Verify Inventory Multi-Subsections (5A Snapshot vs 5B/5C Period Deltas)
    const invSec = report.sections.find((s: any) => s.id === 'inventory');
    assert.equal(invSec.subsections.length, 3);
    assert.equal(invSec.subsections[0].badgeText, 'Current Snapshot');
    assert.equal(invSec.subsections[0].kpis[0].isSnapshot, true);
    assert.equal(invSec.subsections[0].kpis[0].currentValue, 3000); // 3 * 1000 cost
    assert.equal(invSec.subsections[1].kpis.find((k: any) => k.id === 'mov_restock').currentValue, 4000);
    assert.equal(invSec.subsections[1].kpis.find((k: any) => k.id === 'mov_retail_cogs').currentValue, 1000);

    // Test 5: Cache check & Zero-activity NaN-safety on fresh tenant
    const emptyTenant = await Tenant.create({
      name: 'Empty Brand New Salon',
      slug: `empty-rep-${nowMs}`,
      vertical: 'salon',
      planTier: 'pro',
    });
    const emptyAdminId = new mongoose.Types.ObjectId();
    const emptySid = `sid_empty_${nowMs}`;
    await User.create({
      _id: emptyAdminId,
      tenantId: emptyTenant._id,
      name: 'Empty Owner',
      email: `empty-${nowMs}@velvet.test`,
      passwordHash: pwHash,
      role: 'TENANT_ADMIN',
      isActive: true,
    });
    await UserSession.create({
      userId: emptyAdminId,
      tenantId: emptyTenant._id,
      sid: emptySid,
      isRevoked: false,
      expiresAt: new Date(nowMs + 86400_000),
    });
    const emptyToken = signAccessToken({
      userId: String(emptyAdminId),
      email: `empty-${nowMs}@velvet.test`,
      tenantId: String(emptyTenant._id),
      role: 'TENANT_ADMIN',
      sid: emptySid,
    });

    const zeroRes = await httpGet(baseUrl, '/api/salon/reports/summary?scope=year', {
      Authorization: `Bearer ${emptyToken}`,
    });
    assert.equal(zeroRes.status, 200);
    assert.equal(zeroRes.data.report.sections[0].kpis[0].deltaPct, null);
    invalidateSalonReportCache(tid);

    console.log('✅ All Salon OS Consolidated Period Reports Engine Tests passed!');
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
